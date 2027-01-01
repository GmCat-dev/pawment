// Ethereum-family plug-in (Ethereum, BNB Smart Chain, Polygon, Base): the coin itself (ETH / BNB / POL) and ERC-20 tokens
// (USDT, USDC). Watch-only: the owner gives one ordinary 0x address; orders on it are told apart by exact amounts,
// and the checkout's wallet button (MetaMask-style) sends the exact amount and hands back the transaction id.
// Reads public JSON-RPC servers (no keys); every payment is checked again on a second server before it counts.
//   tokens: Transfer events to our address (eth_getLogs), every sweep
//   coin:   the address balance is checked every sweep; when it changes, the block(s) where it changed are found by asking
//           the balance at earlier blocks (halving the range each time), and only those blocks are read. Whole-block
//           scanning is the fallback when a server can't answer balances at past blocks.
//   Block times are measured from the chain itself (Base went from 2 s to 0.2 s blocks); blockSeconds is only the start value.
import { toChecksum, checkEvmAddress } from '../core/keccak.mjs';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const EVM = {
  eth: { name: 'Ethereum', chainId: 1, symbol: 'ETH', explorer: 'https://etherscan.io/tx/', blockSeconds: 12,
    rpcs: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'], depth: (u) => (u <= 500 ? 3 : u <= 5000 ? 12 : 32),
    add: { chainName: 'Ethereum', rpcUrls: ['https://ethereum-rpc.publicnode.com'], blockExplorerUrls: ['https://etherscan.io'] },
    testnet: { name: 'Ethereum Sepolia', chainId: 11155111, explorer: 'https://sepolia.etherscan.io/tx/', rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'], add: { chainName: 'Sepolia', rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com'], blockExplorerUrls: ['https://sepolia.etherscan.io'] } } },
  bsc: { name: 'BNB Smart Chain', chainId: 56, symbol: 'BNB', explorer: 'https://bscscan.com/tx/', blockSeconds: 0.45,
    rpcs: ['https://bsc-rpc.publicnode.com', 'https://1rpc.io/bnb', 'https://bsc-dataseed.bnbchain.org'], depth: (u) => (u <= 500 ? 15 : u <= 5000 ? 30 : 60),
    add: { chainName: 'BNB Smart Chain', rpcUrls: ['https://bsc-dataseed.bnbchain.org'], blockExplorerUrls: ['https://bscscan.com'] },
    testnet: { name: 'BNB Smart Chain testnet', chainId: 97, explorer: 'https://testnet.bscscan.com/tx/', rpcs: ['https://bsc-testnet-rpc.publicnode.com', 'https://bsc-testnet.drpc.org'], add: { chainName: 'BNB Smart Chain Testnet', rpcUrls: ['https://bsc-testnet-rpc.publicnode.com'], blockExplorerUrls: ['https://testnet.bscscan.com'] } } },
  polygon: { name: 'Polygon', chainId: 137, symbol: 'POL', explorer: 'https://polygonscan.com/tx/', blockSeconds: 1.5,
    rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://1rpc.io/matic'], depth: (u) => (u <= 500 ? 20 : u <= 5000 ? 40 : 64),
    add: { chainName: 'Polygon', rpcUrls: ['https://polygon-bor-rpc.publicnode.com'], blockExplorerUrls: ['https://polygonscan.com'] },
    testnet: { name: 'Polygon Amoy', chainId: 80002, explorer: 'https://amoy.polygonscan.com/tx/', rpcs: ['https://polygon-amoy-bor-rpc.publicnode.com', 'https://polygon-amoy.drpc.org'], add: { chainName: 'Polygon Amoy', rpcUrls: ['https://polygon-amoy-bor-rpc.publicnode.com'], blockExplorerUrls: ['https://amoy.polygonscan.com'] } } },
  // Base (Coinbase's layer 2): the coin is ETH; USDC is Circle's native USDC (developers.circle.com/stablecoins/usdc-contract-addresses).
  // Only publicnode answers 800-block log questions for free; drpc allows 100, 1rpc 50 (log ranges shrink on their own when refused).
  // Base blocks are 0.2 s (measured 2026-12-09; they were 2 s), so its safety wait is set in seconds, not blocks.
  base: { name: 'Base', chainId: 8453, symbol: 'ETH', explorer: 'https://basescan.org/tx/', blockSeconds: 0.2,
    rpcs: ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://1rpc.io/base', 'https://mainnet.base.org'], depthSeconds: (u) => (u <= 500 ? 20 : u <= 5000 ? 60 : 120),
    add: { chainName: 'Base', rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] },
    testnet: { name: 'Base Sepolia', chainId: 84532, explorer: 'https://sepolia.basescan.org/tx/', rpcs: ['https://base-sepolia-rpc.publicnode.com', 'https://sepolia.base.org', 'https://base-sepolia.drpc.org'], add: { chainName: 'Base Sepolia', rpcUrls: ['https://sepolia.base.org'], blockExplorerUrls: ['https://sepolia.basescan.org'] } } },
};
const LOG_RANGE = 800;          // blocks per eth_getLogs question
const SMALL_LOG_RANGE = 40;     // ... when every server that answered refuses big ranges
const SCAN_PER_SWEEP = 240;     // most blocks scanned for coin transfers in one sweep, in the fallback (the rest next time)
const BISECT_CALLS = 300;       // most "balance at block N" questions per address per sweep while looking for where it changed
const MEASURE_EVERY = 6 * 3600 * 1000;   // re-measure the chain's block time this often
const LOOKBACK_SECONDS = 600;   // when an address is first watched (or after a restart), look this far back for token transfers
const LOG_CALLS_PER_SWEEP = 120; // most token questions per address in one sweep (the rest next time), so one chain never holds up the others
const COIN_LOOKBACK_SECONDS = 600;  // … and for coin transfers (the balance is asked at past blocks, so this is cheap)

const hex = (n) => '0x' + BigInt(n).toString(16);
const pad32 = (h) => h.toLowerCase().replace(/^0x/, '').padStart(64, '0');
export const tokenUnit = (contract) => 'erc20:' + contract.toLowerCase();

export function createEvmChain(id, { network = 'mainnet', tokens = () => [], fetchImpl = fetch, log = console.log } = {}) {
  const base = EVM[id];
  if (!base) throw new Error('unknown chain ' + id);
  const p = network === 'testnet' ? { ...base, ...base.testnet } : base;
  const healthy = p.rpcs.map(() => 0);   // time of last failure per server

  async function rpcOn(i, method, params) {
    const r = await fetchImpl(p.rpcs[i], { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Pawment/1' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20000) });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { throw new Error(new URL(p.rpcs[i]).host + ' answered ' + r.status); }
    if (j.error) throw new Error(new URL(p.rpcs[i]).host + ': ' + String(j.error.message || '').slice(0, 120));
    return j.result;
  }
  /** first server that answers (servers that failed recently go last); returns {result, i} */
  async function rpc(method, params, { skip = -1 } = {}) {
    const order = p.rpcs.map((_, i) => i).filter((i) => i !== skip).sort((a, b) => (healthy[a] > Date.now() - 300000) - (healthy[b] > Date.now() - 300000));
    let last;
    for (const i of order) {
      try { return { result: await rpcOn(i, method, params), i }; } catch (e) { last = e; healthy[i] = Date.now(); }
    }
    throw last || new Error('no server answered');
  }
  const call = async (m, params) => (await rpc(m, params)).result;
  const tokenList = () => tokens().map((t) => t.contract.toLowerCase());
  const state = new Map();   // address -> {logFrom, coinFrom, balance, balBlock}
  // Which addresses this sweep and the one before asked about. An address nobody was watching (no open order) is not
  // read back over the whole quiet time when a new order comes: that order is younger than the sweep before.
  let sweepTip = null, lastTip = null, asked = new Set(), askedBefore = new Set();
  let logRange = LOG_RANGE, logRangeSince = 0;
  // seconds per block: measured from block timestamps (start value from the table above)
  let spb = p.blockSeconds, spbAt = 0;
  async function measure(tip) {
    if (Date.now() - spbAt < MEASURE_EVERY || tip < 1001) return;
    spbAt = Date.now();
    try {
      const [a, b] = await Promise.all([call('eth_getBlockByNumber', [hex(tip), false]), call('eth_getBlockByNumber', [hex(tip - 1000), false])]);
      const s = (Number(a?.timestamp) - Number(b?.timestamp)) / 1000;
      if (Number.isFinite(s) && s >= 0.05 && s <= 120) {
        if (Math.abs(s - spb) / spb > 0.2) log(`${p.name}: a block every ${s.toFixed(2)} s now (was ${spb} s)`);
        spb = s;
      }
    } catch { /* keep the last value */ }
  }
  const blocksFor = (seconds) => Math.max(1, Math.ceil(seconds / spb));
  const balAt = async (address, n) => BigInt(await call('eth_getBalance', [address, hex(n)]));
  /** blocks in (a, b] where the balance changed, by halving; a change and an equal opposite change in one half go unseen (rare: "I already paid" covers it) */
  async function changeBlocks(address, a, ba, b, bb, out, budget) {
    if (ba === bb) return;
    if (b - a <= 1) { out.push(b); return; }
    if (budget.left-- <= 0) throw new Error('too many balance changes to look through');
    const m = Math.floor((a + b) / 2);
    const bm = await balAt(address, m);
    await changeBlocks(address, a, ba, m, bm, out, budget);
    await changeBlocks(address, m, bm, b, bb, out, budget);
  }

  function rowsFromReceipt(txHash, receipt, watch) {
    const sums = new Map(), senders = new Map();
    for (const lg of receipt.logs || []) {
      if (lg.topics?.[0] !== TRANSFER || lg.topics.length !== 3) continue;
      const contract = lg.address.toLowerCase();
      if (!tokenList().includes(contract)) continue;
      const to = toChecksum('0x' + lg.topics[2].slice(26));
      if (watch && !watch.has(to.toLowerCase())) continue;
      const key = contract + '|' + to;
      sums.set(key, (sums.get(key) || 0n) + BigInt(lg.data));
      if (!senders.has(key)) senders.set(key, '0x' + lg.topics[1].slice(26).toLowerCase());
    }
    const height = receipt.blockNumber ? Number(receipt.blockNumber) : null;
    return [...sums].map(([key, amount]) => {
      const [contract, to] = key.split('|');
      const unit = tokenUnit(contract);
      return { ref: `${txHash}:${unit}:${to.toLowerCase()}`, tx: txHash, address: to, from: senders.get(key), block_height: height, amounts: { [unit]: amount } };
    });
  }
  const coinRow = (tx) => ({ ref: `${tx.hash}:wei:${tx.to.toLowerCase()}`, tx: tx.hash, address: toChecksum(tx.to), from: tx.from ? tx.from.toLowerCase() : null, block_height: tx.blockNumber ? Number(tx.blockNumber) : null, amounts: { wei: BigInt(tx.value) } });

  return {
    id, name: p.name, network, nativeUnit: 'wei', second_source: p.rpcs.length > 1, chainId: p.chainId, senderKnown: true,
    wallet(spec) {
      if (spec.account_key) throw new Error('Ethereum-style wallets use one ordinary 0x address here (the same one works on Ethereum, BNB Smart Chain, Polygon and Base).');
      const a = checkEvmAddress(spec.address);
      return { kind: 'single', fingerprint: 'evm:' + a.toLowerCase(), address: () => a, label: 'one 0x address (orders told apart by exact amount)' };
    },
    checkAddress: (a) => checkEvmAddress(a),
    async tip() {   // the engine asks this once at the start of each sweep
      const t = Number(await call('eth_blockNumber', []));
      lastTip = sweepTip; sweepTip = t; askedBefore = asked; asked = new Set();
      return t;
    },
    async incoming(addresses) {
      const tip = Number(await call('eth_blockNumber', []));
      await measure(tip);
      const rows = [];
      for (const address of [...new Set(addresses.map((a) => toChecksum(a)))]) {
        let st = state.get(address);
        const from = Math.min(tip, lastTip ?? tip);   // the sweep before this one (long ago if that sweep was slow)
        if (st && lastTip !== null && !askedBefore.has(address) && !asked.has(address) && st.logFrom < from - blocksFor(LOOKBACK_SECONDS)) st = null;   // watched again after a quiet time: start fresh
        asked.add(address);
        if (st?.catchUp) {   // first sweep after a restart: look back over the downtime (tokens and coin: up to a day)
          st.catchUp = false;
          const day = tip - blocksFor(86400);
          st.logFrom = Math.max(st.logFrom, day);
          if (st.balBlock == null || st.balBlock < day || st.balBlock > tip || st.balance === null) { st.balance = null; st.balBlock = null; }
          if (st.fallback) st.coinFrom = Math.max(st.coinFrom, day);
        }
        if (!st) { st = { logFrom: Math.max(0, from - blocksFor(LOOKBACK_SECONDS)), coinFrom: tip + 1, balance: null, balBlock: null, fallback: false }; state.set(address, st); }
        // tokens
        const list = tokenList();
        if (list.length) {
          for (let calls = LOG_CALLS_PER_SWEEP; st.logFrom <= tip && calls > 0; calls--) {
            const to = Math.min(tip, st.logFrom + logRange - 1);
            let logs;
            try {
              logs = await call('eth_getLogs', [{ fromBlock: hex(st.logFrom), toBlock: hex(to), address: list, topics: [TRANSFER, null, '0x' + pad32(address)] }]);
            } catch (e) {
              // some free servers only answer short ranges (Base: drpc 100 blocks, 1rpc 50): ask again in smaller pieces
              if (logRange > SMALL_LOG_RANGE && /range|limit|block/i.test(e.message)) { logRange = SMALL_LOG_RANGE; logRangeSince = Date.now(); continue; }
              throw e;
            }
            if (logRange < LOG_RANGE && Date.now() - logRangeSince > 600000) logRange = LOG_RANGE;   // try big pieces again after 10 minutes
            const byTx = new Map();
            for (const lg of logs) { if (!byTx.has(lg.transactionHash)) byTx.set(lg.transactionHash, []); byTx.get(lg.transactionHash).push(lg); }
            for (const [txh, lgs] of byTx) rows.push(...rowsFromReceipt(txh, { logs: lgs, blockNumber: lgs[0].blockNumber }, new Set([address.toLowerCase()])));
            st.logFrom = to + 1;
          }
        }
        // the coin itself: the balance at this block; if it moved since the last look, find the block(s) where
        const bal = await balAt(address, tip);
        if (st.balance === null) {   // first look (or after a long downtime): what arrived in the last minute counts too
          st.balBlock = Math.max(0, from - blocksFor(COIN_LOOKBACK_SECONDS));
          try { st.balance = await balAt(address, st.balBlock); } catch { st.balance = bal; st.balBlock = tip; }
        }
        if (!st.fallback && bal !== st.balance) {
          const found = [];
          try {
            await changeBlocks(address, st.balBlock, st.balance, tip, bal, found, { left: BISECT_CALLS });
            for (const n of found) {
              const b = await call('eth_getBlockByNumber', [hex(n), true]);
              for (const tx of b?.transactions || []) if (tx.to && tx.to.toLowerCase() === address.toLowerCase() && BigInt(tx.value) > 0n) rows.push(coinRow({ ...tx, blockNumber: tx.blockNumber || hex(n) }));
            }
          } catch (e) {
            log(`${p.name}: can't pin down a balance change (${e.message}); reading the blocks instead`);
            st.fallback = true; st.coinFrom = st.balBlock + 1;
          }
        }
        if (st.fallback) {   // read whole blocks, a slice per sweep, until caught up
          const end = Math.min(tip, st.coinFrom + SCAN_PER_SWEEP - 1);
          for (let n = st.coinFrom; n <= end; n++) {
            const b = await call('eth_getBlockByNumber', [hex(n), true]);
            for (const tx of b?.transactions || []) if (tx.to && tx.to.toLowerCase() === address.toLowerCase() && BigInt(tx.value) > 0n) rows.push(coinRow(tx));
          }
          st.coinFrom = end + 1;
          if (st.coinFrom > tip) st.fallback = false;
        }
        if (!st.fallback) { st.balance = bal; st.balBlock = tip; st.coinFrom = tip + 1; }   // next time only the new blocks are asked about
      }
      return rows;
    },
    /** one transaction (for "I already paid" and the wallet button); pending ones come back without a block height */
    async transaction(txHash) {
      if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return null;
      const tx = await call('eth_getTransactionByHash', [txHash]).catch(() => null);
      if (!tx) return null;
      const receipt = await call('eth_getTransactionReceipt', [txHash]).catch(() => null);
      if (receipt && receipt.status === '0x0') return [];   // failed: nothing was paid
      const rows = [];
      if (tx.to && BigInt(tx.value) > 0n) rows.push(coinRow(tx));
      if (receipt) rows.push(...rowsFromReceipt(tx.hash, receipt, null));
      else if (tx.to && tokenList().includes(tx.to.toLowerCase()) && /^0xa9059cbb/i.test(tx.input) && tx.input.length >= 138) {
        // still waiting: read the token transfer from the call itself
        const to = toChecksum('0x' + tx.input.slice(34, 74)), amount = BigInt('0x' + tx.input.slice(74, 138)), unit = tokenUnit(tx.to);
        rows.push({ ref: `${tx.hash}:${unit}:${to.toLowerCase()}`, tx: tx.hash, address: to, from: tx.from ? tx.from.toLowerCase() : null, block_height: null, amounts: { [unit]: amount } });
      }
      return rows;
    },
    /** second opinion from a different server: mined, succeeded, and paid exactly this to this address */
    async confirm(ref, address, unit, amount) {
      const txHash = ref.split(':')[0];
      let first;
      try { first = await rpc('eth_getTransactionReceipt', [txHash]); } catch { return null; }
      let receipt, tx;
      try {
        receipt = (await rpc('eth_getTransactionReceipt', [txHash], { skip: first.i })).result;
        if (unit === 'wei') tx = (await rpc('eth_getTransactionByHash', [txHash], { skip: first.i })).result;
      } catch { return null; }
      if (!receipt) return 'missing';
      if (receipt.status !== '0x1') return false;
      if (unit === 'wei') return Boolean(tx) && tx.to?.toLowerCase() === address.toLowerCase() && BigInt(tx.value) === BigInt(amount);
      const got = rowsFromReceipt(txHash, receipt, new Set([address.toLowerCase()])).filter((r) => r.amounts[unit] !== undefined);
      return got.length === 1 && got[0].amounts[unit] === BigInt(amount);
    },
    exportState: () => Object.fromEntries([...state].map(([a, st]) => [a, { logFrom: st.logFrom, coinFrom: st.coinFrom, balance: st.balance === null ? null : String(st.balance), balBlock: st.balBlock ?? null, fallback: Boolean(st.fallback) }])),
    /** after a restart: carry on from where reading stopped (catch-up over the downtime capped at about a day) */
    importState(saved) {
      for (const [a, st] of Object.entries(saved || {})) {
        const balBlock = st.balBlock != null ? Number(st.balBlock) : st.balance !== null ? Number(st.coinFrom) - 1 : null;   // older saves: the block before the next one to read
        state.set(a, { logFrom: Number(st.logFrom), coinFrom: Number(st.coinFrom), balance: st.balance === null ? null : BigInt(st.balance), balBlock, fallback: Boolean(st.fallback), catchUp: true });
      }
    },
    depthNeeded: (usd) => (p.depthSeconds ? blocksFor(p.depthSeconds(usd)) : p.depth(usd)),
    get minutesPerBlock() { return spb / 60; },
    get secondsPerBlock() { return spb; },
    explorer: (tx) => p.explorer + tx,
    /** EIP-681 payment link (MetaMask mobile, Trust Wallet and others read these) */
    paymentUri(address, coin, units) {
      if (!coin.unit || coin.unit === 'wei') return `ethereum:${address}@${p.chainId}?value=${BigInt(units)}`;
      return `ethereum:${coin.unit.slice(6)}@${p.chainId}/transfer?address=${address}&uint256=${BigInt(units)}`;
    },
    /** what the checkout's wallet button needs */
    payInfo(unit) {
      return { type: 'evm', chain_id: p.chainId, chain_name: p.name, native: p.symbol, contract: unit && unit !== 'wei' ? toChecksum(unit.slice(6)) : null, add: { chainId: '0x' + p.chainId.toString(16), nativeCurrency: { name: p.symbol, symbol: p.symbol, decimals: 18 }, ...p.add } };
    },
    async poolPrice() { throw new Error('not a pool token'); },
  };
}
