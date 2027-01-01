import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardanoSource, serviceOf, serviceUrl } from '../chains/cardano-source.mjs';
import { createCardano } from '../chains/cardano.mjs';
const DK = 'blockfrost1abcdefghij0123456', BK = 'mainnetAbCdEfGhIjKlMnOpQrStUvWx';
const TX = 'f'.repeat(64), UNIT = 'ab'.repeat(28) + '01';

test('the saved key decides the service: Demeter or Blockfrost', async () => {
  assert.equal(serviceOf(DK), 'Demeter'); assert.equal(serviceOf(BK), 'Blockfrost');
  assert.match(serviceUrl(DK, 'mainnet'), /^https:\/\/cardano-mainnet\.blockfrost-m1\.dmtr\.host\/api\/v0$/);
  assert.match(serviceUrl(DK, 'testnet'), /cardano-preprod\.blockfrost-m1\.dmtr\.host/);
  assert.match(serviceUrl(BK, 'mainnet'), /cardano-mainnet\.blockfrost\.io/);
  let key = BK; const seen = [];
  const src = createCardanoSource({ fetchJson: async (u, b, h) => { seen.push([new URL(u).host, h.project_id]); return {}; }, blockfrostKey: () => key, gap: 0, log: () => {} });
  await src.blockfrost('/blocks/latest'); assert.equal(src.status().service, 'Blockfrost');
  key = DK;   // swapped while running: no restart needed
  await src.blockfrost('/blocks/latest'); assert.equal(src.status().service, 'Demeter');
  assert.match(src.blockfrostUrl, /dmtr\.host/);
  assert.deepEqual(seen, [['cardano-mainnet.blockfrost.io', BK], ['cardano-mainnet.blockfrost-m1.dmtr.host', DK]]);
});

test('Demeter is never asked more than 5 times in a second, also when many payments ask at once', async () => {
  const at = [];
  const src = createCardanoSource({ fetchJson: async () => { at.push(Date.now()); return {}; }, blockfrostKey: DK, log: () => {} });
  await Promise.all(Array.from({ length: 9 }, () => src.blockfrost('/x')));
  for (let i = 5; i < at.length; i++) assert.ok(at[i] - at[i - 5] >= 1000, 'six questions within ' + (at[i] - at[i - 5]) + ' ms');
});

test('second opinion through Demeter: agrees, disagrees, and no answer is said in the log', async () => {
  const lines = []; let mode = 'ok';
  const fetchJson = async (u) => {
    assert.match(u, /dmtr\.host/);
    if (mode === 'down') throw new Error('cardano-mainnet.blockfrost-m1.dmtr.host answered 503');
    return { outputs: [{ output_index: 0, address: 'addr_a', amount: [{ unit: 'lovelace', quantity: '1200000' }, { unit: UNIT, quantity: '700' }] }] };
  };
  const c = createCardano({ fetchJson, blockfrostKey: DK, log: (l) => lines.push(l) });
  assert.equal(c.second_source, true);
  assert.equal(await c.confirm(TX + '#0', 'addr_a', UNIT, '700'), true);
  assert.equal(await c.confirm(TX + '#0', 'addr_a', UNIT, '701'), false);
  assert.equal(await c.confirm(TX + '#0', 'addr_b', UNIT, '700'), false);
  mode = 'down';
  assert.equal(await c.confirm(TX + '#0', 'addr_a', UNIT, '700'), null);
  assert.match(lines.join('\n'), /no second opinion on ffffffffffff .*503.*Koios alone/);
});

test('the wallet button\'s backup send goes to Demeter with its key when Koios rests, and never shows Koios the key', async () => {
  const { createWalletPay } = await import('../chains/cardano-wallet.mjs');
  let t = 1000; const posts = [];
  const src = createCardanoSource({ fetchJson: async (u) => { if (u.includes('koios')) throw new Error('api.koios.rest answered 429'); return { height: 5 }; }, blockfrostKey: DK, gap: 0, log: () => {}, clock: () => t });
  const w = createWalletPay({ fetchJson: async () => ({}), source: src, log: () => {}, post: async (u, o) => { posts.push([new URL(u).host, o.headers.project_id]); return { ok: true, text: async () => '' }; } });
  await w.submit('00');
  await src.pick(async () => { throw new Error('api.koios.rest answered 429'); }, () => src.blockfrost('/blocks/latest'));
  await w.submit('00');
  assert.deepEqual(posts, [['api.koios.rest', undefined], ['cardano-mainnet.blockfrost-m1.dmtr.host', DK]]);
});

test('pool price: a moved staking part still counts, a pile without the pool token does not (Minswap moved on 30 Dec 2026)', async () => {
  const coin = { id: 'GMGM', chain: 'cardano', unit: 'e4e55840913a7b5058e8591fc3d4d19574511e137b50e82f754a2ac3476d436174', decimals: 0 };
  const V1 = 'e1317b152faac13426e6a83e06ff88a4d62cce3c1634ab0a5ec13309', M = ['13aa2accf2e1561723aa26871e071fdf32c867cff7e7d50ad470d62f', '4d494e53574150'];
  const gm = (q) => ({ policy_id: coin.unit.slice(0, 56), asset_name: coin.unit.slice(56), quantity: String(q) });
  const real = { address: 'addr1_any_new_staking_part', payment_cred: V1, value: '4000000000', asset_list: [gm(4_000_000_000), { policy_id: M[0], asset_name: M[1], quantity: '1' }] };
  const fake = { address: 'addr1_fake', payment_cred: V1, value: '900000000000', asset_list: [gm(1000)] };
  const c = createCardano({ fetchJson: async (u) => { assert.match(u, /payment_cred=in\./); return [real, fake]; }, log: () => {} });
  assert.equal((await c.poolPrice(coin)).price, 1e-6);
  const only = createCardano({ fetchJson: async () => [fake], log: () => {} });
  await assert.rejects(() => only.poolPrice(coin), /no Minswap pool/);
  const row = (x) => ({ amount: [{ unit: 'lovelace', quantity: x.value }, ...x.asset_list.map((a) => ({ unit: a.policy_id + a.asset_name, quantity: a.quantity }))] });
  const viaSecond = createCardano({ blockfrostKey: DK, log: () => {}, fetchJson: async (u) => { if (u.includes('koios')) throw new Error('api.koios.rest answered 429'); return u.includes('/script1uychk9') ? [row(real), row(fake)] : []; } });
  assert.equal((await viaSecond.poolPrice(coin)).price, 1e-6);
});
