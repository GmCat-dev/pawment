// XRP Ledger plug-in. Watch-only: one ordinary classic r… address; each order gets its own destination tag (a number
// the buyer's wallet sends along), so orders don't need odd amounts. Inside Pay an order's "address" is written
// r…?dt=<tag>; the checkout shows the address and the tag separately.
// Payments are read with account_tx from public XRP Ledger servers (validated ledgers only: those are final), and each
// payment is checked again on a different server before it counts.
// Lessons from BitAddy: count meta.delivered_amount (never Amount: "partial payments" can deliver far less), only
// tesSUCCESS Payments to our address, XRP only (issued tokens are ignored).
import { createHash } from 'node:crypto';

const CFG = {
  mainnet: { name: 'XRP Ledger', explorer: 'https://livenet.xrpl.org/transactions/', servers: ['https://xrplcluster.com/', 'https://s1.ripple.com:51234/', 'https://s2.ripple.com:51234/'] },
  testnet: { name: 'XRP Ledger (test)', explorer: 'https://testnet.xrpl.org/transactions/', servers: ['https://s.altnet.rippletest.net:51234/', 'https://testnet.xrpl-labs.com/'] },
};
export const TAG_START = 100000;          // order tags are 100001, 100002, …: short to type, and far from BitAddy's 9-10 digit tags
const LOOKBACK_LEDGERS = 300;             // when an address is first watched, look about 15-20 minutes back (a ledger closes every 3-4 seconds)
const RESUME_MAX = 25000;                 // after a restart, look back at most about a day

// XRP's own base58 alphabet (not Bitcoin's)
const ALPHA = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
const sha256 = (b) => createHash('sha256').update(b).digest();
function b58decode(s) {
  let n = 0n;
  for (const ch of s) { const i = ALPHA.indexOf(ch); if (i < 0) throw new Error('bad character'); n = n * 58n + BigInt(i); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const lead = s.match(/^r*/)[0].length;   // 'r' is XRP's zero digit
  return Buffer.concat([Buffer.alloc(lead), Buffer.from(n ? hex : '', 'hex')]);
}

/** a typed classic XRP address -> the same, checked; throws with a plain message */
export function checkXrpAddress(input) {
  const s = String(input || '').trim();
  if (/^[XT][1-9A-HJ-NP-Za-km-z]{40,50}$/.test(s)) throw new Error('Please use a classic XRP address (it starts with r), not an X-address.');
  let raw;
  try { raw = b58decode(s); } catch { throw new Error('That is not a valid XRP address (a character may be wrong or missing).'); }
  if (raw.length !== 25 || raw[0] !== 0 || !sha256(sha256(raw.subarray(0, 21))).subarray(0, 4).equals(raw.subarray(21))) {
    throw new Error('That is not a valid XRP address (a character may be wrong or missing).');
  }
  return s;
}

/** "r…?dt=123" (or "r… 123", "r… tag 123") -> {address, tag|null} */
export function splitXrp(input) {
  const s = String(input || '').trim();
  const m = s.match(/^(r[1-9A-HJ-NP-Za-km-z]{24,34})(?:\s*(?:\?dt=|[:\s,]+(?:tag\s*:?\s*)?)(\d{1,10}))?$/i);
  if (!m) return { address: checkXrpAddress(s), tag: null };
  const tag = m[2] != null ? Number(m[2]) : null;
  if (tag != null && !(tag >= 0 && tag <= 4294967295)) throw new Error('A destination tag is a number up to 4294967295.');
  return { address: checkXrpAddress(m[1]), tag };
}
const join = (address, tag) => (tag == null ? address : `${address}?dt=${tag}`);

export function createXrpChain({ network = 'mainnet', fetchImpl = fetch, log = console.log } = {}) {
  const c = CFG[network] || CFG.mainnet;
  async function rpc(i, method, params) {
    const r = await fetchImpl(c.servers[i], { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Pawment/1' },
      body: JSON.stringify({ method, params: [params] }), signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    let j; try { j = JSON.parse(t); } catch { throw new Error(new URL(c.servers[i]).host + ' answered ' + r.status); }
    const res = j.result || {};
    if (r.status >= 400 || res.status === 'error') throw new Error(new URL(c.servers[i]).host + ': ' + String(res.error_message || res.error || r.status).slice(0, 120));
    return res;
  }
  /** ask servers in turn; returns {result, i} */
  async function ask(method, params, { skip = -1 } = {}) {
    let last;
    for (let i = 0; i < c.servers.length; i++) {
      if (i === skip) continue;
      try { return { result: await rpc(i, method, params), i }; } catch (e) { last = e; }
    }
    throw last || new Error('no XRP Ledger server answered');
  }

  /** one transaction (+ its meta) -> a row if it is a successful, validated XRP payment to `address` */
  function rowOf(tx, meta, validated, watchBase) {
    if (!tx || tx.TransactionType !== 'Payment' || !validated) return null;
    if (!meta || meta.TransactionResult !== 'tesSUCCESS') return null;
    if (watchBase && tx.Destination !== watchBase) return null;
    const got = meta.delivered_amount;
    if (typeof got !== 'string' || !/^\d+$/.test(got) || got === '0') return null;   // issued tokens are objects: not taken
    const tag = Number.isInteger(tx.DestinationTag) ? tx.DestinationTag : null;
    const height = Number(tx.ledger_index || tx.inLedger) || null;
    return { ref: `${tx.hash}:drop:${tx.Destination}:${tag ?? ''}`, tx: tx.hash, address: join(tx.Destination, tag), block_height: height, amounts: { drop: BigInt(got) }, from: tx.Account };
  }
  const state = new Map();   // base address -> {from: ledger index}
  const tipNow = async () => Number((await ask('ledger', { ledger_index: 'validated' })).result.ledger_index);

  return {
    id: 'xrp', name: c.name, network, nativeUnit: 'drop', second_source: c.servers.length > 1,
    wallet(spec) {
      if (spec.account_key) throw new Error('XRP wallets use one ordinary r… address here (orders get their own destination tag).');
      const { address: base, tag } = splitXrp(spec.address);
      if (tag != null) throw new Error('Please give just the r… address, without a destination tag: Pay gives each order its own tag.');
      // index 0 is the plain address (a shared fallback, matched by exact amount); orders get index 1, 2, … = tags 100001, 100002, …
      return { kind: 'account', fingerprint: 'xrp:' + base, address: (i) => (i === 0 ? base : join(base, TAG_START + i)),
        label: 'one XRP address (each order gets its own destination tag)' };
    },
    checkAddress(a) { const { address, tag } = splitXrp(a); return join(address, tag); },
    split: (a) => splitXrp(a),
    tip: () => tipNow(),
    async incoming(addresses) {
      const rows = [];
      const bases = [...new Set(addresses.map((a) => splitXrp(a).address))];
      let tip = null;
      for (const base of bases) {
        let st = state.get(base);
        if (!st || st.cap) {
          tip ??= await tipNow();
          if (!st) { st = { from: tip - LOOKBACK_LEDGERS }; state.set(base, st); } else { st.from = Math.max(st.from, tip - RESUME_MAX); st.cap = false; }
        }
        let marker, newest = st.from, pages = 0;
        do {
          const r = (await ask('account_tx', { account: base, ledger_index_min: Math.max(0, st.from - 5), ledger_index_max: -1, limit: 200, forward: true, ...(marker ? { marker } : {}) })).result;
          for (const e of r.transactions || []) {
            const tx = e.tx || e.tx_json, meta = e.meta;
            if (tx && !tx.hash && e.hash) tx.hash = e.hash;
            if (tx && e.ledger_index && !tx.ledger_index) tx.ledger_index = e.ledger_index;
            const row = rowOf(tx, meta, e.validated, base);
            if (row) rows.push(row);
            if (e.validated && Number(tx?.ledger_index) > newest) newest = Number(tx.ledger_index);
          }
          if (Number(r.ledger_index_max) > newest) newest = Number(r.ledger_index_max);
          marker = r.marker;
        } while (marker && ++pages < 20);
        st.from = newest;
      }
      return rows;
    },
    async transaction(txid) {
      const id = String(txid).trim().toUpperCase();
      if (!/^[0-9A-F]{64}$/.test(id)) return null;
      const r = (await ask('tx', { transaction: id, binary: false }).catch(() => ({ result: null }))).result;
      if (!r || !r.hash) return null;
      const row = rowOf(r, r.meta, r.validated, null);
      return row ? [row] : [];
    },
    /** second opinion from a different server: validated, succeeded and delivered exactly this to this address + tag */
    async confirm(ref, address, unit, amount) {
      const txid = ref.split(':')[0];
      let first;
      try { first = await ask('tx', { transaction: txid, binary: false }); } catch { return null; }
      try {
        const r = (await ask('tx', { transaction: txid, binary: false }, { skip: first.i })).result;
        const row = rowOf(r, r.meta, r.validated, null);
        return Boolean(row) && row.address === address && row.amounts[unit] === BigInt(amount);
      } catch { return null; }
    },
    exportState: () => Object.fromEntries([...state].map(([a, st]) => [a, { from: st.from }])),
    importState(saved, { savedAt, now } = {}) {
      const stale = savedAt && now && now - savedAt > 86400;   // a long stop: look back at most about a day
      for (const [a, st] of Object.entries(saved || {})) state.set(a, { from: Number(st.from), cap: Boolean(stale) });
    },
    depthNeeded: () => 1,   // a validated ledger is final
    minutesPerBlock: 0.06,
    explorer: (tx) => c.explorer + tx,
    paymentUri(address, coin, units) {
      const { address: a, tag } = splitXrp(address);
      const amt = (Number(units) / 1e6).toFixed(6).replace(/\.?0+$/, '');
      return `ripple:${a}?amount=${amt}${tag != null ? '&dt=' + tag : ''}`;
    },
    payInfo() { return { type: 'xrp' }; },
    async poolPrice() { throw new Error('not a token'); },
  };
}
