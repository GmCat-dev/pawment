// A payment that was seen and then dropped by the chain (a rollback) must never be counted. Idea: an answer on the Cardano Forum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createEngine } from '../core/engine.mjs';
import { validate } from '../core/settings.mjs';
import { createCardano } from '../chains/cardano.mjs';
import { createCardanoSource } from '../chains/cardano-source.mjs';
import { createUtxoChain } from '../chains/utxo.mjs';
import { createElectrumPool } from '../chains/electrum.mjs';

const ref = JSON.parse(readFileSync(new URL('./fixtures/keys.json', import.meta.url)));
const GMGM = 'e4e55840913a7b5058e8591fc3d4d19574511e137b50e82f754a2ac3476d436174';
const USDCX = '1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e345553444378';

function rig({ second = null, settings: extra = {} } = {}) {
  let clock = 1_800_000_000;
  const now = () => clock;
  const chainState = { tip: 1000, utxos: [], txs: {} };
  const real = createCardano({ network: 'mainnet', fetchJson: async () => { throw new Error('offline'); } });
  const fake = {
    ...real,
    second_source: second !== null,
    tip: async () => chainState.tip,
    incoming: async (addrs) => chainState.utxos.filter((u) => addrs.includes(u.address)),
    transaction: async (tx) => chainState.txs[tx] || null,
    confirm: async () => (chainState.second === undefined ? second : chainState.second),
  };
  let n = 0;
  const pay = (address, amounts, { height = chainState.tip } = {}) => {
    const tx = (++n).toString(16).padStart(64, 'a');
    const row = { ref: tx + '#0', tx, address, block_height: height, amounts: Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, BigInt(v)])) };
    chainState.utxos.push(row);
    chainState.txs[tx] = [row];
    return tx;
  };
  const s = validate({
    name: 'Test Pay', public_url: 'https://pay.test', featured: 'GMGM',
    coins: [
      { id: 'GMGM', chain: 'cardano', unit: GMGM, decimals: 0, name: '$GMGM', price: { pool: 'minswap' }, discount: 25 },
      { id: 'ADA', chain: 'cardano', unit: 'lovelace', decimals: 6, name: 'ADA', kind: 'native', price: { feeds: [] } },
      { id: 'USDCx', chain: 'cardano', unit: USDCX, decimals: 6, name: 'USDCx', kind: 'stable', price: { fixed: 1 } },
    ],
    sites: { shop: { name: 'Shop', notify_url: 'https://shop.test/paid' } },
    ...extra,
  });
  const sent = [];
  const priceMap = { ADA: 0.5, GMGM: 0.01, USDCx: 1 };
  const engine = createEngine({
    db: new DatabaseSync(':memory:'), settings: () => s, chains: { cardano: fake },
    prices: { get: (id) => (priceMap[id] ? { usd: priceMap[id], at: clock } : null) },
    siteSecret: () => ({ webhook_secret: 'whsec' }),
    post: async (url, init) => { sent.push({ url, ...init }); return { status: 200 }; },
    alert: async (subject, text) => sent.push({ alert: subject, text }), now, log: () => {},
  });
  return { engine, chainState, pay, sent, tick: (sec) => { clock += sec; }, s, priceMap, now };
}

async function setup(opts) {
  const r = rig(opts);
  await r.engine.setWallet('cardano', { account_key: ref.xpub });
  await r.engine.sweep();   // checks the first fresh addresses on the chain
  return r;
}


async function paidOnce(opts) {
  const r = await setup(opts);
  const o = r.engine.createOrder('shop', { amount: 10 }), q = r.engine.quote(o.id, 'ADA').quote;
  const tx = r.pay(q.address, { lovelace: q.units });
  await r.engine.sweep();
  return { ...r, o, q, tx, status: () => r.engine.publicView(o.id).status, alerts: () => r.sent.filter((x) => /a payment needs you/.test(x.alert || '')),
    vanish: () => { r.gone = r.chainState.utxos.splice(0); r.chainState.txs = {}; },
    back: (height) => { const row = { ...r.gone[0], block_height: height }; r.chainState.utxos.push(row); r.chainState.txs[tx] = [row]; },
    rounds: async (n, sec = 20) => { for (let i = 0; i < n; i++) { r.tick(sec); r.chainState.tip++; await r.engine.sweep(); } } };
}

for (const second of [null, true]) test(`a payment that vanishes during the wait is never counted (second service: ${second})`, async () => {
  const r = await paidOnce({ second });
  assert.equal(r.status(), 'seen');
  r.vanish(); await r.rounds(100);
  assert.equal(r.status(), 'seen'); assert.equal(r.alerts().length, 0);
  await r.rounds(30, 300);   // gone for more than two hours: the owner is told, once
  assert.equal(r.status(), 'check');
  assert.equal(r.alerts().length, 1); assert.match(r.alerts()[0].text, /not been on the blockchain for two hours/);
  await r.rounds(30, 300); assert.equal(r.alerts().length, 1);
});

test('a payment that comes back in a later block waits again from there, then counts', async () => {
  const r = await paidOnce({ second: true });
  r.vanish(); await r.rounds(5); assert.equal(r.status(), 'seen');
  r.back(r.chainState.tip + 1);
  await r.rounds(2); assert.equal(r.status(), 'seen', 'only 2 blocks deep in its new place');
  await r.rounds(1); assert.equal(r.status(), 'paid');
  assert.equal(r.alerts().length, 0);
});

test('a payment moved to a later block without a gap also waits again', async () => {
  const r = await paidOnce({ second: true });
  const row = r.chainState.utxos[0]; row.block_height += 2; await r.rounds(3); assert.equal(r.status(), 'seen');
  await r.rounds(1); assert.equal(r.status(), 'paid');
});

test('the second service does not know the payment yet: wait, count when it does', async () => {
  const r = await paidOnce({ second: true }); r.chainState.second = 'missing';
  await r.rounds(20); assert.equal(r.status(), 'seen');
  r.chainState.second = true; await r.rounds(1); assert.equal(r.status(), 'paid'); assert.equal(r.alerts().length, 0);
});

test('a short outage only delays; time gone is counted from the last time it was there', async () => {
  const r = await paidOnce({ second: true });
  for (let i = 0; i < 3; i++) { r.chainState.second = 'missing'; await r.rounds(15, 300); r.chainState.second = null; if (i < 2) { const row = r.chainState.utxos[0]; row.block_height = r.chainState.tip; await r.rounds(1); } }
  assert.equal(r.alerts().length, 0); assert.equal(r.status(), 'seen');
  await r.rounds(3); assert.equal(r.status(), 'paid', 'a silent second service still does not block a payment that is there');
});

test('an older database gets the new column', async () => {
  const db = new DatabaseSync(':memory:');
  const mk = () => createEngine({ db, settings: () => validate({ coins: [], sites: {} }), chains: {}, prices: { get: () => null }, siteSecret: () => null, post: async () => ({ status: 200 }), alert: async () => {}, now: () => 5, log: () => {} });
  mk(); db.exec('ALTER TABLE payments DROP COLUMN missing_at'); mk(); mk();
  assert.ok(db.prepare('PRAGMA table_info(payments)').all().some((c) => c.name === 'missing_at'));
});

test('Cardano: "no such transaction" is an answer of its own, from either service', async () => {
  const TX = 'f'.repeat(64), lines = [];
  const make = (fetchJson) => { const source = createCardanoSource({ fetchJson, blockfrostKey: 'blockfrost1abcdefghij0123456', gap: 0, log: () => {} }); return [source, createCardano({ fetchJson, source, log: (l) => lines.push(l) })]; };
  const [, a] = make(async () => { throw new Error('x answered 404'); });
  assert.equal(await a.confirm(TX + '#0', 'addr', 'lovelace', '5'), 'missing');
  const [s, b] = make(async (u) => { if (u.includes('tx_info')) return []; throw new Error('x answered 404'); });
  await s.pick(async () => { throw new Error('timeout'); }, async () => null);
  assert.equal(await b.confirm(TX + '#0', 'addr', 'lovelace', '5'), 'missing');
  assert.equal(lines.length, 0);
});

test('Bitcoin family: a server that knows no such transaction is not the same as no server', async () => {
  const fixtures = JSON.parse(readFileSync(new URL('./fixtures/btc-family.json', import.meta.url)));
  const addr = fixtures.find((f) => f.name === 'btc-zpub').addrs[1];
  const chain = (other) => createUtxoChain('BTC', { pool: { on: async () => ({ result: '', server: 'a' }), other: async () => other, close() {} } });
  assert.equal(await chain({ missing: true }).confirm('ab'.repeat(32) + ':0', addr, 'sat', '5'), 'missing');
  assert.equal(await chain(null).confirm('ab'.repeat(32) + ':0', addr, 'sat', '5'), null);
  const none = createElectrumPool([]); assert.equal(await none.other('x', [], null), null); none.close();
});
