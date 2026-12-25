// Ethereum family against a pretend JSON-RPC chain: wallet-button payment (pending, then mined), USDC via Transfer
// events, a failed transaction, the second-server check, checksums and payment links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createEvmChain, tokenUnit } from '../chains/evm.mjs';
import { createEngine } from '../core/engine.mjs';
import { validate } from '../core/settings.mjs';
import { usdToUnits } from '../core/util.mjs';

const SHOP = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const h = (n) => '0x' + BigInt(n).toString(16);
const pad = (a) => '0x' + a.toLowerCase().replace(/^0x/, '').padStart(64, '0');

function fakeChain({ id = 'eth', spb } = {}) {
  const st = { tip: 1000, credits: [], blocks: {}, txs: {}, receipts: {}, logs: [], disagree: false, spb: spb ?? 12, noHistory: false, calls: {} };
  // balance at a block = every coin credit mined at or before it (servers can answer for past blocks unless noHistory)
  const balanceAt = (n) => st.credits.filter(([b]) => b <= n).reduce((t, [, v]) => t + v, 0n);
  const fetchImpl = async (url, init) => {
    const { method, params } = JSON.parse(init.body);
    st.calls[method] = (st.calls[method] || 0) + 1;
    const second = !url.includes('publicnode');
    let result = null;
    if (method === 'eth_blockNumber') result = h(st.tip);
    else if (method === 'eth_getBalance') {
      const n = params[1] === 'latest' ? st.tip : Number(params[1]);
      if (st.noHistory && n < st.tip - 5) return { status: 200, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'missing trie node' } }) };
      result = h(balanceAt(Math.min(n, st.tip)));
    }
    else if (method === 'eth_getBlockByNumber') result = { timestamp: h(Math.round(Number(params[0]) * st.spb)), transactions: [], ...(st.blocks[Number(params[0])] || {}) };
    else if (method === 'eth_getTransactionByHash') result = st.txs[params[0]] || null;
    else if (method === 'eth_getTransactionReceipt') { result = st.receipts[params[0]] || null; if (result && second && st.disagree) result = { ...result, status: '0x0' }; }
    else if (method === 'eth_getLogs') {
      const f = params[0];
      result = st.logs.filter((l) => Number(l.blockNumber) >= Number(f.fromBlock) && Number(l.blockNumber) <= Number(f.toBlock) && f.address.includes(l.address.toLowerCase()) && l.topics[2] === f.topics[2]);
    }
    return { status: 200, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result }) };
  };
  const chain = createEvmChain(id, { tokens: () => [{ contract: USDC }], fetchImpl, log: () => {} });
  let n = 0;
  const hash = () => '0x' + (++n).toString(16).padStart(64, 'e');
  return {
    st, chain, fetchImpl,
    sendCoin(value, { mined = true, from = '0x2222222222222222222222222222222222222222' } = {}) {
      const tx = { hash: hash(), from, to: SHOP.toLowerCase(), value: h(value), input: '0x', blockNumber: mined ? h(st.tip) : null };
      st.txs[tx.hash] = tx;
      if (mined) { st.receipts[tx.hash] = { status: '0x1', blockNumber: tx.blockNumber, logs: [] }; (st.blocks[st.tip] ||= { transactions: [] }).transactions.push(tx); st.credits.push([st.tip, BigInt(value)]); }
      return tx;
    },
    mine(tx) {
      tx.blockNumber = h(st.tip);
      st.receipts[tx.hash] = { status: '0x1', blockNumber: tx.blockNumber, logs: [] };
      (st.blocks[st.tip] ||= { transactions: [] }).transactions.push(tx);
      st.credits.push([st.tip, BigInt(tx.value)]);
    },
    sendUsdc(amount, from = '0x1111111111111111111111111111111111111111') {
      const txh = hash();
      const lg = { address: USDC.toLowerCase(), topics: [TRANSFER, pad(from), pad(SHOP)], data: h(amount), blockNumber: h(st.tip), transactionHash: txh };
      st.logs.push(lg);
      st.txs[txh] = { hash: txh, from, to: USDC.toLowerCase(), value: '0x0', input: '0xa9059cbb' + pad(SHOP).slice(2) + pad(h(amount)).slice(2), blockNumber: h(st.tip) };
      st.receipts[txh] = { status: '0x1', blockNumber: h(st.tip), logs: [lg] };
      return txh;
    },
  };
}

function rig() {
  const f = fakeChain();
  let clock = 1_800_000_000;
  const s = validate({ coins: [
    { id: 'ETH', chain: 'eth', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } },
    { id: 'USDC', chain: 'eth', unit: tokenUnit(USDC), decimals: 6, kind: 'stable', price: { fixed: 1 } },
  ], sites: { shop: {} } });
  const engine = createEngine({ db: new DatabaseSync(':memory:'), settings: () => s, chains: { eth: f.chain },
    prices: { get: (id) => ({ usd: id === 'ETH' ? 2000 : 1, at: clock }) }, siteSecret: () => null, alert: async () => {}, now: () => clock, log: () => {} });
  return { ...f, engine };
}

test('exact amounts for 18-decimal coins', () => {
  assert.equal(usdToUnits(10, 2000, 18).toString(), '5000000000000000');
  assert.equal(usdToUnits(10, 1, 18).toString(), '10000000000000000000');   // BNB Chain USDT has 18 decimals
  assert.equal(usdToUnits(10, 3, 18).toString(), '3333333333333333334');
});

test('wallet only takes a checksummed 0x address', async () => {
  const { engine } = rig();
  await assert.rejects(engine.setWallet('eth', { account_key: 'xpub123' }), /one ordinary 0x address/);
  await assert.rejects(engine.setWallet('eth', { address: '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAee' }), /typo/);
  const w = await engine.setWallet('eth', { address: SHOP.toLowerCase() });
  assert.equal(w.first_addresses[0], SHOP);
});

test('ETH via the wallet button: seen while pending, counted once mined and double-checked', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();   // first look: notes the balance
  const o = r.engine.createOrder('shop', { amount: 10 });
  const q = r.engine.quote(o.id, 'ETH').quote;
  assert.ok(q.shared);
  assert.equal(q.pay.chain_id, 1);
  assert.match(q.uri, /^ethereum:0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed@1\?value=\d+$/);
  const tx = r.sendCoin(q.units, { mined: false });
  const claim = await r.engine.claim(o.id, tx.hash);
  assert.equal(claim.found, true);
  assert.equal(r.engine.publicView(o.id).status, 'seen');
  r.st.tip += 1; r.mine(tx); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'paid');
});

test('USDC found through its Transfer event', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 25 });
  const q = r.engine.quote(o.id, 'USDC').quote;
  assert.match(q.uri, /^ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48@1\/transfer\?address=0x5aAeb/i);
  assert.equal(q.pay.contract, USDC);
  r.st.tip += 1; r.sendUsdc(q.units); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'paid');
});

test('a coin payment without the button is found when the balance moves', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 10 });
  const q = r.engine.quote(o.id, 'ETH').quote;
  r.st.tip += 1; r.sendCoin(q.units); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'paid');
});

test('failed transactions pay nothing; servers disagreeing goes to checking', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 10 });
  const q = r.engine.quote(o.id, 'ETH').quote;
  const tx = r.sendCoin(q.units);
  r.st.receipts[tx.hash].status = '0x0';
  assert.equal((await r.engine.claim(o.id, tx.hash)).found, false);
  const o2 = r.engine.createOrder('shop', { amount: 10 });
  const q2 = r.engine.quote(o2.id, 'ETH').quote;
  r.st.disagree = true;
  r.st.tip += 1; r.sendCoin(q2.units); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o2.id).status, 'check');
});

test('a coin payment made while the server was restarting is still found', async () => {
  const f = fakeChain();
  const db = new DatabaseSync(':memory:');
  let clock = 1_800_000_000;
  const s = validate({ coins: [{ id: 'ETH', chain: 'eth', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } }], sites: { shop: {} } });
  const mk = (chain) => createEngine({ db, settings: () => s, chains: { eth: chain }, prices: { get: () => ({ usd: 2000, at: clock }) }, siteSecret: () => null, alert: async () => {}, now: () => clock, log: () => {} });
  const e1 = mk(f.chain);
  await e1.setWallet('eth', { address: SHOP });
  const o = e1.createOrder('shop', { amount: 10 });
  const q = e1.quote(o.id, 'ETH').quote;
  await e1.sweep();                      // reading position saved
  // "restart": a brand-new plug-in; meanwhile, 40 blocks pass and the payment lands in one of them
  f.st.tip += 20; f.sendCoin(q.units); f.st.tip += 20;
  const chain2 = createEvmChain('eth', { tokens: () => [{ contract: USDC }], fetchImpl: f.fetchImpl, log: () => {} });
  const e2 = mk(chain2);
  await e2.sweep();
  assert.equal(e2.publicView(o.id).status, 'paid');
});

// ---- agents (2026-12-06): "I will pay from this address" on a shared 0x address, so amounts don't have to be exact
const AGENT = '0x3333333333333333333333333333333333333333';
const THIEF = '0x4444444444444444444444444444444444444444';

test('agent says which address it pays from: a round, larger amount counts (extra listed)', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 5 });
  const q = r.engine.quote(o.id, 'USDC', { from: AGENT }).quote;
  assert.equal(q.from, AGENT);
  assert.notEqual(q.units, '6000000');
  r.st.tip += 1; r.sendUsdc(6_000_000n, AGENT); r.st.tip += 3;   // pays a round 6 USDC instead of the exact 5.00x
  await r.engine.sweep();
  const v = r.engine.publicView(o.id);
  assert.equal(v.status, 'paid');
  assert.ok(Number(v.extra) > 0.9);
});

test('agent pays less: part paid, then the rest from the same address completes it', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 10 });
  r.engine.quote(o.id, 'USDC', { from: AGENT });
  r.st.tip += 1; r.sendUsdc(4_000_000n, AGENT); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'part_paid');
  r.st.tip += 1; r.sendUsdc(6_100_000n, AGENT); r.st.tip += 3;
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'paid');
});

test('a payment from some other address does not count for the agent order, even if claimed', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 5 });
  r.engine.quote(o.id, 'USDC', { from: AGENT });
  r.st.tip += 1; const txh = r.sendUsdc(7_000_000n, THIEF); r.st.tip += 3;   // someone else's payment, round amount
  await r.engine.claim(o.id, txh);
  await r.engine.sweep();
  assert.notEqual(r.engine.publicView(o.id).status, 'paid');
});

test('ETH from the agent address counts with a round amount too; the same wallet cannot hold two waiting orders', async () => {
  const r = rig();
  await r.engine.setWallet('eth', { address: SHOP });
  await r.engine.sweep();
  const o = r.engine.createOrder('shop', { amount: 10 });
  r.engine.quote(o.id, 'ETH', { from: AGENT });
  const o2 = r.engine.createOrder('shop', { amount: 3 });
  assert.throws(() => r.engine.quote(o2.id, 'ETH', { from: AGENT }), /already has another order/);
  assert.throws(() => r.engine.quote(o2.id, 'ETH', { from: '0x12' }), /valid address/);
  r.st.tip += 1; r.sendCoin(6_000_000_000_000_000n, { from: AGENT }); r.st.tip += 3;   // 0.006 ETH = $12 at $2000
  await r.engine.sweep();
  assert.equal(r.engine.publicView(o.id).status, 'paid');
});

test('Base: chain id 8453, payment links and the wallet button use it', () => {
  const base = createEvmChain('base', { tokens: () => [{ contract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' }], log: () => {} });
  assert.equal(base.chainId, 8453);
  assert.equal(base.name, 'Base');
  assert.match(base.paymentUri(SHOP, { unit: tokenUnit('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') }, 5000000n), /^ethereum:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913@8453\/transfer\?address=/);
  assert.equal(base.payInfo('wei').add.chainId, '0x2105');
  assert.equal(base.explorer('0xab'), 'https://basescan.org/tx/0xab');
  const test = createEvmChain('base', { network: 'testnet', log: () => {} });
  assert.equal(test.chainId, 84532);
});

test('log questions shrink when servers only answer short ranges', async () => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    const { method, params } = JSON.parse(init.body);
    let result = null, error = null;
    if (method === 'eth_blockNumber') result = h(5000);
    else if (method === 'eth_getBalance') result = '0x0';
    else if (method === 'eth_getLogs') {
      const span = Number(params[0].toBlock) - Number(params[0].fromBlock) + 1;
      asked.push(span);
      if (span > 50) error = { code: -32602, message: 'eth_getLogs is limited to 0 - 50 blocks range' }; else result = [];
    } else if (method === 'eth_getBlockByNumber') result = { transactions: [] };
    return { status: 200, text: async () => JSON.stringify(error ? { jsonrpc: '2.0', id: 1, error } : { jsonrpc: '2.0', id: 1, result }) };
  };
  const c = createEvmChain('base', { tokens: () => [{ contract: USDC }], fetchImpl, log: () => {} });
  await c.incoming([SHOP]);
  assert.ok(asked.some((n) => n > 50));
  assert.ok(asked.filter((n) => n <= 50).length >= 2);
});

// ---- fast chains (Base makes a block every 0.2 s; it used to be 2 s). Found in a real test, 2026-12-09.
function baseRig() {
  const f = fakeChain({ id: 'base', spb: 0.2 });
  f.st.tip = 50_000_000;
  let clock = 1_800_000_000;
  const s = validate({ coins: [{ id: 'ETHbase', chain: 'base', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } }], sites: { shop: {} } });
  const mk = (chain) => createEngine({ db: f.db ||= new DatabaseSync(':memory:'), settings: () => s, chains: { base: chain }, prices: { get: () => ({ usd: 3000, at: clock }) }, siteSecret: () => null, alert: async () => {}, now: () => clock, log: () => {} });
  return { f, mk, tick: (sec) => { clock += sec; } };
}

test('Base: block time is measured (0.2 s), so the safety wait is about 20 seconds, not 2', async () => {
  const { f } = baseRig();
  await f.chain.incoming([SHOP]);
  assert.ok(Math.abs(f.chain.secondsPerBlock - 0.2) < 0.001);
  assert.equal(f.chain.depthNeeded(10), 100);        // 20 s of 0.2 s blocks
  assert.equal(f.chain.depthNeeded(1000), 300);      // 60 s
  assert.ok(Math.abs(f.chain.minutesPerBlock - 0.2 / 60) < 1e-9);
});

test('Base: a plain ETH payment is found even when thousands of blocks pass before the next look (the real-test miss)', async () => {
  const { f, mk, tick } = baseRig();
  const e = mk(f.chain);
  await e.setWallet('base', { address: SHOP });
  const o = e.createOrder('shop', { amount: 2 });
  await e.sweep();                                   // watching starts, balance noted
  const q = e.quote(o.id, 'ETHbase').quote;
  await e.sweep();                                   // the loop looks right after the price is given
  f.st.tip += 637; f.sendCoin(q.units); f.st.tip += 3000;   // like the real payment: then 10 minutes of Base blocks
  f.st.calls = {};
  await e.sweep();
  assert.equal(e.publicView(o.id).payments.length, 1, 'payment found');
  assert.ok((f.st.calls.eth_getBlockByNumber || 0) <= 3, 'only the block with the payment is read, not thousands: ' + f.st.calls.eth_getBlockByNumber);
  assert.ok((f.st.calls.eth_getBalance || 0) <= 40, 'a few dozen balance questions at most: ' + f.st.calls.eth_getBalance);
  f.st.tip += 200; tick(60); await e.sweep();
  assert.equal(e.publicView(o.id).status, 'paid');
});

test('Base: two plain ETH payments in different blocks between looks are both found', async () => {
  const { f, mk } = baseRig();
  const e = mk(f.chain);
  await e.setWallet('base', { address: SHOP });
  const o1 = e.createOrder('shop', { amount: 2 }), o2 = e.createOrder('shop', { amount: 3 });
  await e.sweep();
  const q1 = e.quote(o1.id, 'ETHbase').quote, q2 = e.quote(o2.id, 'ETHbase').quote;
  await e.sweep();
  f.st.tip += 50; f.sendCoin(q1.units); f.st.tip += 900; f.sendCoin(q2.units); f.st.tip += 400;
  await e.sweep();
  f.st.tip += 200; await e.sweep();
  assert.equal(e.publicView(o1.id).status, 'paid');
  assert.equal(e.publicView(o2.id).status, 'paid');
});

test('Base: a payment made while the server was down for a while is found after the restart', async () => {
  const { f, mk } = baseRig();
  const e1 = mk(f.chain);
  await e1.setWallet('base', { address: SHOP });
  const o = e1.createOrder('shop', { amount: 2 });
  await e1.sweep();
  const q = e1.quote(o.id, 'ETHbase').quote;
  await e1.sweep();                                   // reading position saved
  const chain2 = createEvmChain('base', { tokens: () => [{ contract: USDC }], fetchImpl: f.fetchImpl, log: () => {} });
  f.st.tip += 5000; f.sendCoin(q.units); f.st.tip += 9000;   // ~45 minutes down
  const e2 = mk(chain2);
  await e2.sweep();
  f.st.tip += 200; await e2.sweep();
  assert.equal(e2.publicView(o.id).status, 'paid');
});

test('Base: a server that can not answer balances at past blocks falls back to reading the blocks', async () => {
  const { f, mk } = baseRig();
  const e = mk(f.chain);
  await e.setWallet('base', { address: SHOP });
  const o = e.createOrder('shop', { amount: 2 });
  await e.sweep();
  const q = e.quote(o.id, 'ETHbase').quote;
  await e.sweep();
  f.st.noHistory = true;
  f.st.tip += 100; f.sendCoin(q.units); f.st.tip += 300;
  for (let i = 0; i < 4; i++) { await e.sweep(); f.st.tip += 10; }
  f.st.tip += 200; await e.sweep();
  assert.equal(e.publicView(o.id).status, 'paid');
});

// ---- a quiet week on Base, then a new order (found in a real $1 test, 2026-12-24): the reader went back over the whole
// quiet time (3.5 million blocks) in one sweep, and every other coin's payments waited behind it.
function quietRig() {
  const { f, tick } = baseRig();
  const seen = { logs: 0 };
  // like the real free servers: only short ranges are answered
  const fetchImpl = async (url, init) => {
    const { method, params } = JSON.parse(init.body);
    if (method === 'eth_getLogs') {
      seen.logs++;
      if (seen.logs > 5000) throw new Error('too many questions');
      if (Number(params[0].toBlock) - Number(params[0].fromBlock) + 1 > 50) return { status: 200, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'eth_getLogs is limited to 0 - 50 blocks range' } }) };
    }
    return f.fetchImpl(url, init);
  };
  let clock = 1_800_000_000;
  const s = validate({ coins: [
    { id: 'ETHbase', chain: 'base', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } },
    { id: 'USDCbase', chain: 'base', unit: tokenUnit(USDC), decimals: 6, kind: 'stable', price: { fixed: 1 } },
  ], sites: { shop: {} } });
  const db = new DatabaseSync(':memory:');
  const mk = () => createEngine({ db, settings: () => s, chains: { base: createEvmChain('base', { tokens: () => [{ contract: USDC }], fetchImpl, log: () => {} }) },
    prices: { get: (id) => ({ usd: id === 'ETHbase' ? 3000 : 1, at: clock }) }, siteSecret: () => null, alert: async () => {}, now: () => clock, log: () => {} });
  return { f, seen, mk, pass: (sec) => { clock += sec; f.st.tip += Math.round(sec / 0.2); } };
}

for (const coin of ['ETHbase', 'USDCbase']) test(`Base: ${coin} after nine quiet days is counted in a couple of sweeps, without reading the quiet time`, async () => {
  const { f, seen, mk, pass } = quietRig();
  const e = mk();
  await e.setWallet('base', { address: SHOP });
  const old = e.createOrder('shop', { amount: 2 });
  await e.sweep(); e.quote(old.id, 'ETHbase'); await e.sweep();
  for (let d = 0; d < 9; d++) { pass(86400); await e.sweep(); }   // days pass; after a week the address is not watched any more
  pass(30); await e.sweep(); pass(30); await e.sweep();
  f.sendCoin(777n); f.st.tip += 10;                               // the owner's own money arrives meanwhile
  pass(30); await e.sweep();
  seen.logs = 0;
  const o = e.createOrder('shop', { amount: 1 });
  const q = e.quote(o.id, coin).quote;
  pass(20);
  if (coin === 'ETHbase') f.sendCoin(q.units); else f.sendUsdc(q.units);
  pass(5); await e.sweep();
  assert.equal(e.publicView(o.id).payments.length, 1, 'payment found in the first sweep');
  assert.ok(seen.logs <= 125, 'token questions in that sweep: ' + seen.logs);
  pass(30); await e.sweep();
  assert.equal(e.publicView(o.id).status, 'paid');
});

test('Base: after a day of downtime no sweep asks more than its share, and the payment is still found', async () => {
  const { f, seen, mk, pass } = quietRig();
  const e1 = mk();
  await e1.setWallet('base', { address: SHOP });
  const o = e1.createOrder('shop', { amount: 1 });
  await e1.sweep(); const q = e1.quote(o.id, 'USDCbase').quote; await e1.sweep();
  pass(3600); f.sendUsdc(q.units); pass(7200);                    // three hours down
  const e2 = mk();
  let sweeps = 0;
  while (e2.publicView(o.id).status !== 'paid' && sweeps < 40) { seen.logs = 0; await e2.sweep(); sweeps++; assert.ok(seen.logs <= 125, 'questions: ' + seen.logs); f.st.tip += 150; }
  assert.equal(e2.publicView(o.id).status, 'paid');
});

test('Base: a new order right after one very slow sweep still finds a payment made during it', async () => {
  const { f, mk, pass } = quietRig();
  const e = mk();
  await e.setWallet('base', { address: SHOP });
  const old = e.createOrder('shop', { amount: 2 });
  await e.sweep(); e.quote(old.id, 'ETHbase'); await e.sweep();
  for (let d = 0; d < 9; d++) { pass(86400); await e.sweep(); }
  pass(30); await e.sweep();
  const o = e.createOrder('shop', { amount: 1 });                 // another chain keeps the loop busy for 40 minutes
  const q = e.quote(o.id, 'ETHbase').quote;
  pass(60); f.sendCoin(q.units); pass(2400);
  await e.sweep(); pass(30); await e.sweep();
  assert.equal(e.publicView(o.id).status, 'paid');
});
