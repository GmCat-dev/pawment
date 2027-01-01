import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardanoSource } from '../chains/cardano-source.mjs';
import { createCardano } from '../chains/cardano.mjs';
const DK = 'blockfrost1abcdefghij0123456', TX = 'f'.repeat(64), SLOW = 'The operation was aborted due to timeout';
const BUSY = { id: 'BUSY', unit: 'ab'.repeat(28) + '01', decimals: 0 }, CALM = { id: 'CALM', unit: 'cd'.repeat(28) + '02', decimals: 0 };
const V1 = 'e1317b152faac13426e6a83e06ff88a4d62cce3c1634ab0a5ec13309', M = '13aa2accf2e1561723aa26871e071fdf32c867cff7e7d50ad470d62f4d494e53574150';

function rig({ key = DK } = {}) {
  const r = { t: 1000, asked: [], lines: [], poolError: SLOW, koiosDown: false };
  const fetchJson = async (u, body) => {
    const url = new URL(u), koios = url.host.includes('koios'); r.asked.push((koios ? 'koios ' : 'second ') + url.pathname.split('/').pop());
    if (koios && r.koiosDown) throw new Error('api.koios.rest answered 503');
    if (url.pathname.endsWith('/asset_utxos')) {
      const unit = body._asset_list[0].join(''); if (unit === BUSY.unit && r.poolError) throw new Error(r.poolError);
      return [{ payment_cred: V1, value: '1000000000', asset_list: [{ policy_id: unit.slice(0, 56), asset_name: unit.slice(56), quantity: '1000' }, { policy_id: M.slice(0, 56), asset_name: M.slice(56), quantity: '1' }] }];
    }
    if (url.pathname.endsWith('/address_utxos')) return [];
    if (url.pathname.endsWith('/tx_info')) return [{ block_height: 5, outputs: [{ tx_index: 0, payment_addr: { bech32: 'addr_a' }, value: '700', asset_list: [] }] }];
    if (url.pathname.endsWith('/' + TX + '/utxos')) return { outputs: [{ output_index: 0, address: 'addr_a', amount: [{ unit: 'lovelace', quantity: '700' }] }] };
    if (url.pathname.includes('/script1uychk9')) { const unit = url.pathname.split('/').pop(); return [{ amount: [{ unit: 'lovelace', quantity: '1000000000' }, { unit, quantity: '1000' }, { unit: M, quantity: '1' }] }]; }
    return [];
  };
  const log = (l) => r.lines.push(l);
  r.src = createCardanoSource({ fetchJson, blockfrostKey: key, gap: 0, log, clock: () => r.t });
  r.c = createCardano({ fetchJson, source: r.src, log });
  r.take = () => r.asked.splice(0);
  return r;
}

test('a price question too big for Koios goes to the second service, and payments stay on Koios', async () => {
  const r = rig();
  assert.equal((await r.c.poolPrice(BUSY)).price, 1);
  assert.equal(r.src.koiosPaused(), false); assert.match(r.lines.join(), /Koios is too slow for the pools of BUSY .*Demeter.*6 hours/);
  r.take(); await r.c.incoming(['addr_a']); assert.deepEqual(r.take(), ['koios address_utxos']);
  for (let i = 0; i < 50; i++) { r.t += 420; await r.c.poolPrice(BUSY); }   // nearly six hours of price rounds
  assert.ok(r.take().every((a) => a.startsWith('second')), 'Koios is not asked again'); assert.equal(r.lines.length, 1);
  await r.c.poolPrice(CALM); assert.deepEqual(r.take(), ['koios asset_utxos'], 'other tokens still ask Koios');
  r.t += 3600; r.poolError = null; await r.c.poolPrice(BUSY); assert.deepEqual(r.take(), ['koios asset_utxos'], 'tried there again later');
});

test('over the limit (429) still sets Koios aside for everything; an outage is found by the payment question itself', async () => {
  const r = rig(); r.poolError = 'api.koios.rest answered 429';
  await r.c.poolPrice(BUSY); assert.equal(r.src.koiosPaused(), true);
  const o = rig(); o.koiosDown = true;
  await o.c.poolPrice(CALM); assert.equal(o.src.koiosPaused(), false);
  await o.c.incoming(['addr_a']); assert.equal(o.src.koiosPaused(), true);
});

test('without a second service nothing changes: Koios is asked, and its error is passed on', async () => {
  const r = rig({ key: '' });
  await assert.rejects(() => r.c.poolPrice(BUSY), /timeout/); await assert.rejects(() => r.c.poolPrice(BUSY), /timeout/);
  assert.equal(r.take().length, 2);
});

test('the second opinion always comes from the service that did not find the payment', async () => {
  const r = rig();
  await r.c.incoming(['addr_a']); r.take();
  assert.equal(await r.c.confirm(TX + '#0', 'addr_a', 'lovelace', '700'), true); assert.deepEqual(r.take(), ['second utxos']);
  await r.src.pick(async () => { throw new Error(SLOW); }, async () => null);   // Koios set aside: the second service finds payments now
  await r.c.incoming(['addr_a']); assert.deepEqual(r.take(), ['second utxos']);
  assert.equal(await r.c.confirm(TX + '#0', 'addr_a', 'lovelace', '700'), true); assert.deepEqual(r.take(), ['koios tx_info']);
});
