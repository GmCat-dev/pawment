// Dogecoin and XRP: wallet maker vectors (checked against Trust Wallet's wallet-core numbers and an independent
// derivation), Pay's server code agreeing with the browser, and XRP destination tags end to end on a pretend ledger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createEngine } from '../core/engine.mjs';
import { validate } from '../core/settings.mjs';
import { createUtxoChain } from '../chains/utxo.mjs';
import { createXrpChain, checkXrpAddress, splitXrp } from '../chains/xrp.mjs';

new Function(readFileSync(new URL('../public/admin/wallet-maker.js', import.meta.url), 'utf8'))();
const W = globalThis.PayWalletMaker;
const ABOUT = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'.split(' ');

test('wallet maker: Dogecoin (dgub) and XRP from the 12 words, same as Trust Wallet', async () => {
  const d = await W.dogeAccount(ABOUT);
  assert.match(d.account_key, /^dgub/);
  assert.equal(d.first, 'DBus3bamQjgJULBJtYXpEzDWQRwF5iwxgC');            // wallet-core's Dogecoin test address
  assert.equal(await W.xrpAddress(ABOUT), 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3');   // wallet-core's XRP test address
  const wl = createUtxoChain('DOGE', { pool: { close() {} } }).wallet({ account_key: d.account_key });   // the server's own code
  assert.equal(wl.kind, 'account'); assert.equal(wl.address(0), d.first);
  const nw = await W.newWallet();
  assert.match(nw.doge.account_key, /^dgub/); assert.match(nw.doge.first, /^D/); assert.match(nw.xrp, /^r/);
  assert.equal(checkXrpAddress(nw.xrp), nw.xrp);
  assert.ok(!JSON.stringify({ d: nw.doge, x: nw.xrp }).includes(nw.words[0] + ' '));
});

test('Dogecoin: private keys and other coins\' keys are refused', () => {
  const c = createUtxoChain('DOGE', { pool: { close() {} } });
  assert.throws(() => c.wallet({ account_key: 'dgpv51eADS3spNJh8qd8KgFeT3V2QZBDSkYUqbaKDwZpDN4jd3uLcR7i6CruVDsb8wCkY4rJ6ib9Mq7CP5ew9TCNinP6f6PcfLCvRgaJ8wGgpvN' }), /PRIVATE/);
  assert.throws(() => c.wallet({ account_key: 'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs' }), /not for this coin/);
  assert.equal(c.checkAddress('DBus3bamQjgJULBJtYXpEzDWQRwF5iwxgC'), 'DBus3bamQjgJULBJtYXpEzDWQRwF5iwxgC');
  assert.throws(() => c.checkAddress('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'), /not for Dogecoin/);
});

test('XRP addresses: checksums, X-addresses refused, tags read', () => {
  assert.equal(checkXrpAddress('rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3'), 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3');
  assert.throws(() => checkXrpAddress('rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v4'), /not a valid/);
  assert.throws(() => checkXrpAddress('XVLhHMPHU98es4dbozjVtdWzVrDjtV18pX8yuPT7y4xaEHi'), /classic/);
  assert.deepEqual(splitXrp('rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3 tag 42'), { address: 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3', tag: 42 });
  assert.deepEqual(splitXrp('rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3?dt=7'), { address: 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3', tag: 7 });
  assert.throws(() => createXrpChain().wallet({ address: 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3?dt=5' }), /without a destination tag/);
});

/** a pretend XRP Ledger answering the JSON-RPC calls Pay makes */
function fakeLedger() {
  const L = { ledger: 5000, txs: [] };
  let n = 0;
  L.pay = (to, drops, { tag, delivered, from = 'rnrbiYDUYTJS4JVdSV5FtyCj4HFuRjfLKM', result = 'tesSUCCESS', type = 'Payment' } = {}) => {
    const hash = (++n).toString(16).toUpperCase().padStart(64, 'A');
    const tx = { hash, TransactionType: type, Account: from, Destination: to, Amount: String(drops), ...(tag != null ? { DestinationTag: tag } : {}), ledger_index: ++L.ledger };
    L.txs.push({ tx, meta: { TransactionResult: result, delivered_amount: String(delivered ?? drops) }, validated: true });
    return hash;
  };
  L.fetch = async (url, init) => {
    const { method, params: [p] } = JSON.parse(init.body);
    let result;
    if (method === 'ledger') result = { ledger_index: L.ledger, validated: true };
    else if (method === 'account_tx') result = { ledger_index_max: L.ledger, transactions: L.txs.filter((e) => e.tx.Destination === p.account && e.tx.ledger_index >= p.ledger_index_min).map((e) => ({ tx: e.tx, meta: e.meta, validated: true })) };
    else if (method === 'tx') { const e = L.txs.find((x) => x.tx.hash === p.transaction); result = e ? { ...e.tx, meta: e.meta, validated: true } : { status: 'error', error: 'txnNotFound' }; }
    return { status: 200, text: async () => JSON.stringify({ result: { status: 'success', ...result } }) };
  };
  return L;
}

test('XRP end to end: each order gets its own tag; wrong tag, missing tag, partial payments and dust handled', async () => {
  let clock = 1_800_000_000;
  const L = fakeLedger();
  const xrp = createXrpChain({ fetchImpl: L.fetch, log: () => {} });
  const s = validate({ public_url: 'https://pay.test', coins: [{ id: 'XRP', chain: 'xrp', unit: 'drop', decimals: 6, kind: 'native', price: { feeds: [] } }], sites: { shop: {} } });
  const sent = [];
  const engine = createEngine({ db: new DatabaseSync(':memory:'), settings: () => s, chains: { xrp }, prices: { get: () => ({ usd: 0.5, at: clock }) }, siteSecret: () => ({ webhook_secret: 'w' }),
    post: async (url) => { sent.push(url); return { status: 200 }; }, alert: async (subj) => sent.push({ alert: subj }), now: () => clock, log: () => {} });
  const ME = 'rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3';
  const p = engine.previewWallet('xrp', { address: ME });
  assert.equal(p.kind, 'account'); assert.equal(p.first_addresses[1], ME + '?dt=100001');
  await engine.setWallet('xrp', { address: ME });
  await engine.sweep();

  const order = (usd) => { const o = engine.createOrder('shop', { amount: usd }); return { o, q: engine.quote(o.id, 'XRP').quote }; };
  const a = order(5), b = order(5), c = order(5), d = order(5);
  for (const x of [a, b, c, d]) { assert.equal(x.q.address, ME); assert.ok(x.q.tag > 100000); assert.equal(x.q.shared, false); assert.match(x.q.uri, /^ripple:r.+&dt=\d+$/); }
  assert.equal(new Set([a, b, c, d].map((x) => x.q.tag)).size, 4);
  assert.equal(new Set([a, b, c, d].map((x) => x.q.units)).size, 4);   // amounts unique across the account too (the backup if a tag is forgotten)
  assert.ok(Number(a.q.amount) > 10 && Number(a.q.amount) < 10.03);   // only a tiny extra on $5 at $0.50
  const units = (x) => BigInt(x.q.units);

  L.pay(ME, units(a), { tag: a.q.tag });                                     // a: right tag
  L.pay(ME, units(b), { tag: b.q.tag, delivered: 10 });                      // b: "partial payment" trick: Amount says 10 XRP, 10 drops delivered
  L.pay(ME, units(c));                                                       // c: tag forgotten, exact amount -> matched by amount
  L.pay(ME, units(d), { tag: 555555555 });                                   // d's amount but someone else's tag: not ours
  L.pay(ME, 1);                                                              // dust spam
  L.pay(ME, units(d), { tag: d.q.tag, result: 'tecPATH_DRY' });              // d: failed transaction
  await engine.sweep(); await engine.sweep();

  assert.equal(engine.publicView(a.o.id).status, 'paid');
  assert.notEqual(engine.publicView(b.o.id).status, 'paid');
  assert.equal(engine.publicView(b.o.id).quote.received, '0.00001');
  assert.equal(engine.publicView(c.o.id).status, 'paid', 'a forgotten tag with the exact amount still pays the order');
  assert.notEqual(engine.publicView(d.o.id).status, 'paid');
  assert.equal(sent.filter((x) => x.alert && /needs you/.test(x.alert)).length, 0);   // nothing for a person: no emails

  // tag forgotten AND the amount a bit off (an exchange took its fee): a person looks, one email
  const f = order(5);
  L.pay(ME, units(f) - 20_000n);
  await engine.sweep(); await engine.sweep();
  assert.ok([d, f].some((x) => engine.publicView(x.o.id).status === 'check'), 'the closest waiting order is put in front of a person');   // d is also still waiting at a similar amount
  assert.equal(sent.filter((x) => x.alert && /needs you/.test(x.alert)).length, 1);

  // "I already paid" with the transaction id works too
  const e = order(5);
  const h = L.pay(ME, units(e), { tag: e.q.tag });
  const r = await engine.claim(e.o.id, h);
  assert.ok(r.view || r.message);
  await engine.sweep(); await engine.sweep();
  assert.equal(engine.publicView(e.o.id).status, 'paid');
});
