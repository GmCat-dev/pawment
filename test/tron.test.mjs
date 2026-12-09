// TRON: address checks, and TRX + USDT payments found, double-checked and counted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createTronChain, checkTronAddress } from '../chains/tron.mjs';
import { createEngine } from '../core/engine.mjs';
import { validate } from '../core/settings.mjs';

const SHOP = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';   // any valid T-address works for the test (this one is the USDT contract)
const USDT = 'TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj';
test('TRON addresses: checksum and prefix', () => {
  assert.equal(checkTronAddress(SHOP), SHOP);
  assert.throws(() => checkTronAddress(SHOP.slice(0, -1) + (SHOP.endsWith('t') ? 'u' : 't')), /not a valid TRON/);
  assert.throws(() => checkTronAddress('1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA'), /not a TRON address/);
});

test('TRON: TRX and USDT payments found, double-checked, and counted', async () => {
  const chain0 = createTronChain({ tokens: () => [] });
  const shopHex = chain0._toHex(SHOP), usdtHex = chain0._toHex(USDT);
  const st = { tip: 5000, trx: [], trc20: [], txs: {}, infos: {} };
  const fetchImpl = async (url, init) => {
    const u = new URL(url); const body = init.body ? JSON.parse(init.body) : {};
    let j = {};
    if (u.pathname === '/wallet/getnowblock') j = { block_header: { raw_data: { number: st.tip } } };
    else if (u.pathname.endsWith('/transactions/trc20')) j = { data: st.trc20 };
    else if (u.pathname.endsWith('/transactions')) j = { data: st.trx };
    else if (u.pathname === '/wallet/gettransactionbyid') j = st.txs[body.value] || {};
    else if (u.pathname === '/wallet/gettransactioninfobyid') j = st.infos[body.value] || {};
    return { status: 200, text: async () => JSON.stringify(j) };
  };
  const chain = createTronChain({ tokens: () => [{ contract: USDT }], fetchImpl, log: () => {} });
  let clock = 1_800_000_000;
  const s = validate({ coins: [
    { id: 'TRX', chain: 'trx', unit: 'sun', decimals: 6, kind: 'native', price: { feeds: [] } },
    { id: 'USDTtrx', chain: 'trx', unit: 'trc20:' + USDT, decimals: 6, kind: 'stable', price: { fixed: 1 } }], sites: { shop: {} } });
  const engine = createEngine({ db: new DatabaseSync(':memory:'), settings: () => s, chains: { trx: chain }, prices: { get: (id) => ({ usd: id === 'TRX' ? 0.25 : 1, at: clock }) },
    siteSecret: () => null, alert: async () => {}, now: () => clock, log: () => {} });
  await engine.setWallet('trx', { address: SHOP });
  const o1 = engine.createOrder('shop', { amount: 10 }), q1 = engine.quote(o1.id, 'TRX').quote;
  const o2 = engine.createOrder('shop', { amount: 10 }), q2 = engine.quote(o2.id, 'USDTtrx').quote;
  const t1 = 'a1'.repeat(32), t2 = 'b2'.repeat(32);
  const trxTx = { txID: t1, ret: [{ contractRet: 'SUCCESS' }], blockNumber: 5001, raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { to_address: shopHex, amount: Number(q1.units) } } }] } };
  st.trx.push(trxTx); st.txs[t1] = trxTx; st.infos[t1] = { id: t1, blockNumber: 5001, receipt: {} };
  const data = 'a9059cbb' + shopHex.slice(2).padStart(64, '0') + BigInt(q2.units).toString(16).padStart(64, '0');
  st.txs[t2] = { txID: t2, ret: [{ contractRet: 'SUCCESS' }], raw_data: { contract: [{ type: 'TriggerSmartContract', parameter: { value: { contract_address: usdtHex, data } } }] } };
  st.infos[t2] = { id: t2, blockNumber: 5002, receipt: { result: 'SUCCESS' } };
  st.trc20.push({ transaction_id: t2, to: SHOP, type: 'Transfer', value: q2.units, token_info: { address: USDT } });
  st.tip = 5030;
  await engine.sweep();
  assert.equal(engine.publicView(o1.id).status, 'paid');
  assert.equal(engine.publicView(o2.id).status, 'paid');
  // a failed transaction pays nothing
  const o3 = engine.createOrder('shop', { amount: 10 }), q3 = engine.quote(o3.id, 'TRX').quote;
  const t3 = 'c3'.repeat(32);
  st.txs[t3] = { txID: t3, ret: [{ contractRet: 'OUT_OF_ENERGY' }], raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { to_address: shopHex, amount: Number(q3.units) } } }] } };
  assert.equal((await engine.claim(o3.id, t3)).found, false);
});
