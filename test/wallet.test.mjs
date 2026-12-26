// The wallet Pay button: build a payment from a (pretend) wallet's coins, sign it like a wallet would, check the result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createWalletPay } from '../chains/cardano-wallet.mjs';

const params = JSON.parse(readFileSync(new URL('./fixtures/epoch_params.json', import.meta.url)));
const wp = createWalletPay({ network: 'testnet', fetchJson: async () => [params], post: async () => ({ ok: true, text: async () => '' }), log: () => {} });
const C = wp._lib();
const skip = !C;

// a throwaway buyer wallet
const root = C && C.Bip32PrivateKey.from_bip39_entropy(randomBytes(32), Buffer.alloc(0));
const h = (n) => (n | 0x80000000) >>> 0;
const acct = root && root.derive(h(1852)).derive(h(1815)).derive(h(0));
const payKey = acct && acct.derive(0).derive(0);
const stakeKey = acct && acct.derive(2).derive(0);
const buyer = C && C.BaseAddress.new(0, C.Credential.from_keyhash(payKey.to_public().to_raw_key().hash()), C.Credential.from_keyhash(stakeKey.to_public().to_raw_key().hash())).to_address();
const shop = 'addr_test1qpx2ckxseyc8lqrxh0ej3ethukvmfe59pgeftmmal6rekg3v3ranmvaem6w8usmc33xl28m9hnqdyfas9jztpcyhrc3qrnnwhr';
const TOKEN = '31dde3db98ad05feb688d4dbb146b3b6054e1246cbcef98c79b0bf665553444378';
function utxo(lovelace, token = 0) {
  const v = C.Value.new(C.BigNum.from_str(String(lovelace)));
  if (token) {
    const ma = C.MultiAsset.new(), a = C.Assets.new();
    a.insert(C.AssetName.new(Buffer.from(TOKEN.slice(56), 'hex')), C.BigNum.from_str(String(token)));
    ma.insert(C.ScriptHash.from_hex(TOKEN.slice(0, 56)), a); v.set_multiasset(ma);
  }
  return C.TransactionUnspentOutput.new(C.TransactionInput.new(C.TransactionHash.from_bytes(randomBytes(32)), 0), C.TransactionOutput.new(buyer, v)).to_hex();
}
function walletSign(txHex) {   // what a CIP-30 wallet's signTx returns: a witness set
  const ft = C.FixedTransaction.from_hex(txHex);
  const ws = C.TransactionWitnessSet.new(), vk = C.Vkeywitnesses.new();
  vk.add(C.make_vkey_witness(ft.transaction_hash(), payKey.to_raw_key()));
  ws.set_vkeys(vk);
  return ws.to_hex();
}
const outputsOf = (hex) => { const b = C.FixedTransaction.from_hex(hex).body(); const o = b.outputs(); return Array.from({ length: o.len() }, (_, i) => o.get(i)); };

test('ADA payment: exact amount to the order address, change back, signature kept', { skip }, async () => {
  const r = await wp.build({ order: 'ord_a', address: shop, unit: 'lovelace', amount: '32830000', utxos: [utxo(20_000_000), utxo(50_000_000)], change: buyer.to_hex(), tip: { slot: 1000 } });
  const outs = outputsOf(r.tx);
  const toShop = outs.find((o) => o.address().to_bech32('addr_test') === shop);
  assert.equal(toShop.amount().coin().to_str(), '32830000');
  assert.ok(outs.some((o) => o.address().to_hex() === buyer.to_hex()), 'change goes back to the buyer');
  assert.ok(Number(r.fee) > 150000 && Number(r.fee) < 400000, 'normal fee: ' + r.fee);
  const done = wp.finish({ order: 'ord_a', tx: r.tx, witness: walletSign(r.tx) });
  assert.equal(done.hash, r.hash);
  const signed = C.FixedTransaction.from_hex(done.signed);
  assert.equal(signed.transaction_hash().to_hex(), r.hash);
  assert.equal(signed.witness_set().vkeys().len(), 1);
  assert.equal(await wp.submit(done.signed), true);
});

test('token payment (USDCx): exact tokens plus the little ADA Cardano needs', { skip }, async () => {
  const r = await wp.build({ order: 'ord_b', address: shop, unit: TOKEN, amount: '5000000', utxos: [utxo(5_000_000, 12_000_000)], change: buyer.to_hex(), tip: { slot: 1000 } });
  const toShop = outputsOf(r.tx).find((o) => o.address().to_bech32('addr_test') === shop);
  const ma = toShop.amount().multiasset();
  assert.equal(ma.get_asset(C.ScriptHash.from_hex(TOKEN.slice(0, 56)), C.AssetName.new(Buffer.from(TOKEN.slice(56), 'hex'))).to_str(), '5000000');
  assert.ok(Number(r.extra_ada) >= 900000 && Number(r.extra_ada) <= 1600000, 'min ADA ' + r.extra_ada);
});

test('refuses: not enough money, wrong network, unknown transaction, missing signature', { skip }, async () => {
  await assert.rejects(wp.build({ order: 'o', address: shop, unit: 'lovelace', amount: '90000000', utxos: [utxo(10_000_000)], change: buyer.to_hex(), tip: { slot: 1 } }), /enough/);
  const mainBuyer = C.BaseAddress.new(1, C.Credential.from_keyhash(payKey.to_public().to_raw_key().hash()), C.Credential.from_keyhash(stakeKey.to_public().to_raw_key().hash())).to_address();
  await assert.rejects(wp.build({ order: 'o', address: shop, unit: 'lovelace', amount: '1000000', utxos: [utxo(10_000_000)], change: mainBuyer.to_hex(), tip: { slot: 1 } }), /main network/);
  const r = await wp.build({ order: 'ord_c', address: shop, unit: 'lovelace', amount: '2000000', utxos: [utxo(10_000_000)], change: buyer.to_hex(), tip: { slot: 1 } });
  assert.throws(() => wp.finish({ order: 'ord_other', tx: r.tx, witness: walletSign(r.tx) }), /run out of time/);
  assert.throws(() => wp.finish({ order: 'ord_c', tx: r.tx, witness: C.TransactionWitnessSet.new().to_hex() }), /signature/);
});

/* ---- reaching for more coins when the first choice leaves no room for the change (found 2026-12-25 with a real wallet) ---- */
const tokenIn = (o, unit = TOKEN) => { const m = o.amount().multiasset(); return m ? BigInt(m.get_asset(C.ScriptHash.from_hex(unit.slice(0, 56)), C.AssetName.new(Buffer.from(unit.slice(56), 'hex'))).to_str()) : 0n; };
const inputsOf = (hex) => C.FixedTransaction.from_hex(hex).body().inputs().len();

test('given tokens on a coin with only 2 ADA and two more ADA coins, when most of the tokens are paid, then another coin is taken along and the rest comes back', { skip }, async () => {
  // the wallet as it really was: a swap had just delivered the tokens with 2 ADA, next to 2.201389 and 2.0 ADA
  const r = await wp.build({ order: 'ord_d', address: shop, unit: TOKEN, amount: '9600000', utxos: [utxo(2_201_389), utxo(2_000_000), utxo(2_000_000, 11_523_941)], change: buyer.to_hex(), tip: { slot: 1000 } });
  const outs = outputsOf(r.tx), toShop = outs.filter((o) => o.address().to_bech32('addr_test') === shop), back = outs.filter((o) => o.address().to_hex() === buyer.to_hex());
  assert.equal(toShop.length, 1);
  assert.equal(tokenIn(toShop[0]), 9_600_000n);
  assert.equal(toShop.length + back.length, outs.length, 'nothing goes anywhere else');
  assert.equal(back.reduce((n, o) => n + tokenIn(o), 0n), 1_923_941n, 'the rest of the tokens comes back');
  assert.equal(inputsOf(r.tx), 2, 'the token coin and one ADA coin');
  assert.ok(Number(r.fee) > 150000 && Number(r.fee) < 250000, 'normal fee: ' + r.fee);
  assert.equal(wp.finish({ order: 'ord_d', tx: r.tx, witness: walletSign(r.tx) }).hash, r.hash);
});

test('given a leftover too small to send back and another coin in the wallet, when paying, then the other coin is taken along and the fee stays normal', { skip }, async () => {
  const r = await wp.build({ order: 'ord_e', address: shop, unit: TOKEN, amount: '9600000', utxos: [utxo(2_000_000, 9_600_000), utxo(2_000_000)], change: buyer.to_hex(), tip: { slot: 1000 } });
  assert.ok(Number(r.fee) < 250000, 'the leftover is not lost in the fee: ' + r.fee);
  assert.equal(inputsOf(r.tx), 2);
  const alone = await wp.build({ order: 'ord_f', address: shop, unit: TOKEN, amount: '9600000', utxos: [utxo(2_000_000, 9_600_000)], change: buyer.to_hex(), tip: { slot: 1000 } });
  assert.equal(inputsOf(alone.tx), 1, 'with no other coin it is still paid, as before');
});

test('given a wallet that cannot pay, when asked, then it says which thing is short', { skip }, async () => {
  const say = (utxos, amount) => wp.build({ order: 'o', address: shop, unit: TOKEN, amount, utxos, change: buyer.to_hex(), tip: { slot: 1 } }).then(() => 'built', (e) => e.code + ': ' + e.message);
  assert.match(await say([utxo(9_000_000, 5_000_000), utxo(5_000_000)], '9600000'), /^funds: This wallet doesn't hold enough of this coin/);
  assert.match(await say([utxo(2_000_000, 11_523_941)], '9600000'), /^funds: This wallet has the coin but not enough ADA/);
});

test('200 made-up wallets: every payment built is exact, complete and wastes nothing; every refusal is a wallet that cannot pay even with all its coins', { skip }, async () => {
  let seed = 20261225; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const OTHERS = ['a'.repeat(56) + '4f4e45', 'b'.repeat(56) + '54574f', 'c'.repeat(56) + '5448524545'];
  const cost = C.DataCost.new_coins_per_byte(C.BigNum.from_str(String(params.coins_per_utxo_size)));
  const valueOf = (ada, toks) => { const v = C.Value.new(C.BigNum.from_str(String(ada))); const ma = C.MultiAsset.new(); let any = false;
    for (const [u, q] of Object.entries(toks)) { if (!q) continue; any = true; const pol = C.ScriptHash.from_hex(u.slice(0, 56)); const a = ma.get(pol) || C.Assets.new(); a.insert(C.AssetName.new(Buffer.from(u.slice(56), 'hex')), C.BigNum.from_str(String(q))); ma.insert(pol, a); }
    if (any) v.set_multiasset(ma); return v; };
  const totals = (list) => { const t = { lovelace: 0n }; for (const [ada, toks] of list) { t.lovelace += BigInt(ada); for (const [u, q] of Object.entries(toks)) t[u] = (t[u] || 0n) + BigInt(q); } return t; };
  const allUnits = (o) => { const out = {}, m = o.amount().multiasset(); if (!m) return out; const ps = m.keys(); for (let i = 0; i < ps.len(); i++) { const as = m.get(ps.get(i)), ns = as.keys(); for (let j = 0; j < ns.len(); j++) out[ps.get(i).to_hex() + Buffer.from(ns.get(j).name()).toString('hex')] = BigInt(as.get(ns.get(j)).to_str()); } return out; };
  let builtN = 0, refusedN = 0, moreCoins = 0;
  for (let n = 0; n < 200; n++) {
    const coins = Array.from({ length: int(1, 7) }, () => { const toks = {}; if (rnd() < 0.45) toks[TOKEN] = int(1, 12) * 1_000_000; if (rnd() < 0.25) for (const o of OTHERS.slice(0, int(1, 3))) toks[o] = int(1, 500); return [Object.keys(toks).length ? int(1_500_000, 6_000_000) : int(1_000_000, 30_000_000), toks]; });
    const byHex = new Map(coins.map((c) => { const u = C.TransactionUnspentOutput.new(C.TransactionInput.new(C.TransactionHash.from_bytes(randomBytes(32)), int(0, 3)), C.TransactionOutput.new(buyer, valueOf(c[0], c[1]))); return [u.input().to_hex(), [u, c]]; }));
    const utxos = [...byHex.values()].map(([u]) => u.to_hex());
    const token = rnd() < 0.6, unit = token ? TOKEN : 'lovelace', amount = String(token ? int(1, 14) * 1_000_000 : int(1_000_000, 40_000_000));
    const have = totals(coins);
    // "can it be paid at all?", asked the plainest way: put EVERY coin in
    const everything = (() => { const b = C.TransactionBuilder.new(C.TransactionBuilderConfigBuilder.new().fee_algo(C.LinearFee.new(C.BigNum.from_str(String(params.min_fee_a)), C.BigNum.from_str(String(params.min_fee_b)))).pool_deposit(C.BigNum.from_str(String(params.pool_deposit))).key_deposit(C.BigNum.from_str(String(params.key_deposit))).max_value_size(Number(params.max_val_size)).max_tx_size(Number(params.max_tx_size)).coins_per_utxo_byte(C.BigNum.from_str(String(params.coins_per_utxo_size))).ref_script_coins_per_byte(C.UnitInterval.new(C.BigNum.from_str('15000'), C.BigNum.from_str('1000'))).prefer_pure_change(true).build());
      try { const to = C.Address.from_bech32(shop); b.add_output(token ? C.TransactionOutputBuilder.new().with_address(to).next().with_asset_and_min_required_coin_by_utxo_cost(valueOf(0, { [TOKEN]: amount }).multiasset(), cost).build() : C.TransactionOutput.new(to, C.Value.new(C.BigNum.from_str(amount))));
        for (const [u] of byHex.values()) b.add_regular_input(u.output().address(), u.input(), u.output().amount()); b.set_ttl_bignum(C.BigNum.from_str('4601')); return { change: b.add_change_if_needed(buyer) }; } catch { return null; } })();
    let r = null, why = '';
    try { r = await wp.build({ order: 'p' + n, address: shop, unit, amount, utxos, change: buyer.to_hex(), tip: { slot: 1001 } }); } catch (e) { why = e.message; assert.equal(e.code, 'funds', 'case ' + n + ': ' + e.message); }
    const tag = 'case ' + n + ' (' + JSON.stringify(coins) + ' pays ' + amount + ' ' + (token ? 'tokens' : 'lovelace') + ')';
    if (!r) { refusedN++; assert.equal(everything, null, tag + ' was refused, but all its coins together can pay');
      if (token) assert.equal(/doesn't hold enough of this coin/.test(why), (have[TOKEN] || 0n) < BigInt(amount), tag + ' gave the wrong reason: ' + why);
      continue; }
    builtN++; assert.ok(everything, tag + ' was built although all coins together cannot pay');
    const body = C.FixedTransaction.from_hex(r.tx).body(), ins = body.inputs(), outs = outputsOf(r.tx), fee = BigInt(body.fee().to_str());
    const used = new Set(); const inTotal = { lovelace: 0n };
    for (let i = 0; i < ins.len(); i++) { const k = ins.get(i).to_hex(); assert.ok(byHex.has(k), tag + ' spends a coin that is not the wallet\'s'); assert.ok(!used.has(k), tag + ' spends a coin twice'); used.add(k); const c = byHex.get(k)[1]; inTotal.lovelace += BigInt(c[0]); for (const [u, q] of Object.entries(c[1])) inTotal[u] = (inTotal[u] || 0n) + BigInt(q); }
    const outTotal = { lovelace: fee }; let toShop = 0;
    for (const o of outs) { const mine = o.address().to_hex() === buyer.to_hex(), theirs = o.address().to_bech32('addr_test') === shop; assert.ok(mine || theirs, tag + ' sends something to a stranger');
      const coin = BigInt(o.amount().coin().to_str()), units = allUnits(o); outTotal.lovelace += coin; for (const [u, q] of Object.entries(units)) outTotal[u] = (outTotal[u] || 0n) + q;
      assert.ok(coin >= BigInt(C.min_ada_for_output(o, cost).to_str()), tag + ' makes a coin with too little ADA to exist');
      if (theirs) { toShop++; if (token) { assert.deepEqual(units, { [TOKEN]: BigInt(amount) }, tag + ' pays the wrong tokens'); assert.equal(String(coin), r.extra_ada); } else { assert.equal(String(coin), amount, tag + ' pays the wrong amount'); assert.deepEqual(units, {}); } } }
    assert.equal(toShop, 1, tag + ' must pay the order exactly once');
    for (const u of new Set([...Object.keys(inTotal), ...Object.keys(outTotal)])) assert.equal(outTotal[u] || 0n, inTotal[u] || 0n, tag + ': what goes in must come out (' + u.slice(0, 8) + ')');
    const signed = C.FixedTransaction.from_hex(wp.finish({ order: 'p' + n, tx: r.tx, witness: walletSign(r.tx) }).signed);
    const least = BigInt(C.min_fee(C.Transaction.from_hex(signed.to_hex()), C.LinearFee.new(C.BigNum.from_str(String(params.min_fee_a)), C.BigNum.from_str(String(params.min_fee_b)))).to_str());
    assert.ok(fee >= least, tag + ' pays less than the network fee: ' + fee + ' < ' + least);
    if (fee - least > 10_000n) assert.equal(everything.change, false, tag + ' loses ' + (fee - least) + ' in the fee although its coins could bring it home');
    if (ins.len() > 1) moreCoins++;
  }
  assert.ok(builtN > 80 && refusedN > 15 && moreCoins > 20, 'the made-up wallets cover both outcomes: built ' + builtN + ', refused ' + refusedN + ', several coins ' + moreCoins);
});
