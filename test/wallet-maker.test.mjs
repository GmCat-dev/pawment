// "Make me a new wallet" (public/admin/wallet-maker.js): BIP39 words + the Ethereum-family address Trust Wallet / MetaMask show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
new Function(readFileSync(new URL('../public/admin/wallet-maker.js', import.meta.url), 'utf8'))();
const W = globalThis.PayWalletMaker;
const words = (s) => s.split(' ');

test('official BIP39 word list is complete', () => { assert.equal(W.wordCount, 2048); assert.ok(W.isWord('abandon') && W.isWord('zoo') && !W.isWord('gmcat')); });

test('BIP39 test vectors: entropy -> words', async () => {
  const hexb = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
  assert.equal((await W._entropyToWords(hexb('00000000000000000000000000000000'))).join(' '), 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  assert.equal((await W._entropyToWords(hexb('7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f'))).join(' '), 'legal winner thank year wave sausage worth useful legal winner thank yellow');
  assert.equal((await W._entropyToWords(hexb('80808080808080808080808080808080'))).join(' '), 'letter advice cage absurd amount doctor acoustic avoid letter advice cage above');
  assert.equal((await W._entropyToWords(hexb('ffffffffffffffffffffffffffffffff'))).join(' '), 'zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo wrong');
});

test('well-known phrases give the addresses every wallet app shows', async () => {
  assert.equal(await W.evmAddress(words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'), 0), '0x9858EfFD232B4033E47d90003D41EC34EcaEda94');
  assert.equal(await W.evmAddress(words('test test test test test test test test test test test junk'), 0), '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
  assert.equal(await W.evmAddress(words('test test test test test test test test test test test junk'), 1), '0x70997970C51812dc3A010C7d01b50e0d17dc79C8');
});

test('checksum: a wrong or swapped word is caught', async () => {
  assert.equal(await W.wordsOk(words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about')), true);
  assert.equal(await W.wordsOk(words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon')), false);
  assert.equal(await W.wordsOk(words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about abandon')), false);
  assert.equal(await W.wordsOk(words('abandon abandon gmcat')), false);
});

test('new wallets: 12 valid words, never the same twice, address matches the words', async () => {
  const a = await W.newWallet(), b = await W.newWallet();
  assert.equal(a.words.length, 12); assert.ok(await W.wordsOk(a.words)); assert.notEqual(a.words.join(' '), b.words.join(' '));
  assert.match(a.address, /^0x[0-9a-fA-F]{40}$/); assert.equal(await W.evmAddress(a.words, 0), a.address);
});

test('server: one address set for the whole Ethereum family, one alert, bad input refused', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { createEngine } = await import('../core/engine.mjs');
  const { validate } = await import('../core/settings.mjs');
  const { createEvmChain } = await import('../chains/evm.mjs');
  const off = async () => { throw new Error('offline'); };
  const chains = Object.fromEntries(['eth', 'base', 'polygon'].map((id) => [id, createEvmChain(id, { fetchImpl: off, log: () => {} })]));
  const s = validate({ public_url: 'https://pay.test', coins: [{ id: 'ETH', chain: 'eth', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } }], sites: { shop: {} } });
  const alerts = [];
  const engine = createEngine({ db: new DatabaseSync(':memory:'), settings: () => s, chains, prices: { get: () => null }, siteSecret: () => null,
    post: async () => ({ status: 200 }), alert: async (subj) => alerts.push(subj), log: () => {} });
  const addr = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
  const r = await engine.setEvmFamily(addr);
  assert.deepEqual(r.chains, ['eth', 'base', 'polygon']); assert.equal(r.changed.length, 3); assert.equal(alerts.length, 1);
  for (const c of r.chains) assert.equal(engine.activeWallet(c).impl.address(0).toLowerCase(), addr.toLowerCase());
  const again = await engine.setEvmFamily(addr); assert.equal(again.changed.length, 0); assert.equal(alerts.length, 1);   // same wallet: no change, no email
  await assert.rejects(engine.setEvmFamily('0x9858EfFD232B4033E47d90003D41EC34EcaEda95'));   // checksum typo: refused before anything changes
  assert.equal(engine.activeWallet('eth').impl.address(0).toLowerCase(), addr.toLowerCase());
});
