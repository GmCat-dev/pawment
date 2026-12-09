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

test('Bitcoin + Litecoin: official BIP84 vector, and Pay\'s own server code makes the same addresses', async () => {
  const w = words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  const hex = (b) => Buffer.from(b).toString('hex');
  assert.equal(hex(W._ripemd160(new Uint8Array(0))), '9c1185a5c5e9fc54612808977ee8f548b2258d31');
  assert.equal(hex(W._ripemd160(new TextEncoder().encode('abc'))), '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc');
  const btc = await W.segwitAccount(w, 'btc');
  assert.equal(btc.account_key, 'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs');   // BIP84 spec
  assert.equal(btc.first, 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
  const ltc = await W.segwitAccount(w, 'ltc');
  assert.equal(ltc.first, 'ltc1qjmxnz78nmc8nq77wuxh25n2es7rzm5c2rkk4wh');
  const { createUtxoChain } = await import('../chains/utxo.mjs');
  for (const [id, a] of [['BTC', btc], ['LTC', ltc]]) {
    const wl = createUtxoChain(id, { pool: { close() {} } }).wallet({ account_key: a.account_key });
    assert.equal(wl.kind, 'account'); assert.equal(wl.address(0), a.first);
  }
  const t = await W.segwitAccount(w, 'btc', true); assert.match(t.account_key, /^vpub/); assert.match(t.first, /^tb1q/);   // demo / test networks
  const nw = await W.newWallet(); assert.match(nw.btc.account_key, /^zpub/); assert.match(nw.ltc.first, /^ltc1q/);
  assert.ok(!JSON.stringify({ btc: nw.btc, ltc: nw.ltc }).includes(nw.words[0] + ' '));   // only public parts
});

test('server: new wallet sets Ethereum family + Bitcoin + Litecoin with one alert; a private key is refused first', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { createEngine } = await import('../core/engine.mjs');
  const { validate } = await import('../core/settings.mjs');
  const { createEvmChain } = await import('../chains/evm.mjs');
  const { createUtxoChain } = await import('../chains/utxo.mjs');
  const off = async () => { throw new Error('offline'); };
  const chains = { eth: createEvmChain('eth', { fetchImpl: off, log: () => {} }), btc: createUtxoChain('BTC', { pool: { close() {} } }), ltc: createUtxoChain('LTC', { pool: { close() {} } }) };
  const s = validate({ public_url: 'https://pay.test', coins: [{ id: 'ETH', chain: 'eth', unit: 'wei', decimals: 18, kind: 'native', price: { feeds: [] } }], sites: { shop: {} } });
  const alerts = [];
  const engine = createEngine({ db: new DatabaseSync(':memory:'), settings: () => s, chains, prices: { get: () => null }, siteSecret: () => null,
    post: async () => ({ status: 200 }), alert: async (subj) => alerts.push(subj), log: () => {} });
  const w = words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  const pp = await W.publicParts(w);
  await assert.rejects(engine.setNewWallet({ evm: pp.evm, btc: 'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi' }));
  assert.equal(engine.activeWallet('eth'), null);   // nothing changed
  const r = await engine.setNewWallet({ evm: pp.evm, btc: pp.btc.account_key, ltc: pp.ltc.account_key });
  assert.deepEqual(r.chains, ['eth', 'btc', 'ltc']); assert.equal(alerts.length, 1);
  assert.equal(engine.activeWallet('btc').impl.address(0), 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
  assert.equal(engine.activeWallet('ltc').impl.address(0), 'ltc1qjmxnz78nmc8nq77wuxh25n2es7rzm5c2rkk4wh');
});

test('Cardano: Trust Wallet\'s own test phrases give Trust Wallet\'s addresses (Icarus, m/1852\'/1815\'/0\')', async () => {
  const { parseAccountKey, baseAddress } = await import('../chains/cardano-keys.mjs');
  const vectors = [   // from Trust Wallet's wallet-core tests/chains/Cardano/AddressTests.cpp
    ['civil void tool perfect avocado sweet immense fluid arrow aerobic boil flash', 'addr1q94zzrtl32tjp8j96auatnhxd2y35fnk6wuxqvqm9364vp9spdkjdsmyfhvfagjzh4uzp9zs6p5djw89jac2g0ujs2eqsuy7pu'],
    ['cost dash dress stove morning robust group affair stomach vacant route volume yellow salute laugh', 'addr1qxxe304qg9py8hyyqu8evfj4wln7dnms943wsugpdzzsxnkvvjljtzuwxvx0pnwelkcruy95ujkq3aw6rl0vvg32x35qc92xkq'],
    ['youth away raise north opinion slice dash bus soldier dizzy bitter increase saddle live champion', 'addr1q83nm9ntq3eaz8dya49txxtle6nn8geq4gmyylrzhzs7v0qjdwm6zuahwwds6c7mj8t6a09rup6m2cnh6zvzddnafp2slmcu95'],
  ];
  for (const [m, want] of vectors) { const acct = await W.cardanoAccount(words(m)); assert.match(acct, /^[0-9a-f]{128}$/); assert.equal(baseAddress(parseAccountKey(acct), 0), want); }
  const { createCardano } = await import('../chains/cardano.mjs');
  const ada = createCardano({ network: 'mainnet', fetchJson: async () => { throw new Error('offline'); } });
  assert.equal(ada.wallet({ account_key: await W.cardanoAccount(words(vectors[0][0])) }).address(0), vectors[0][1]);
  const nw = await W.newWallet(); assert.match(nw.cardano, /^[0-9a-f]{128}$/);
});

test('Cardano: first address made in the browser = Trust Wallet\'s = Pay server\'s (main and test network)', async () => {
  assert.equal(await W.cardanoFirst(words('civil void tool perfect avocado sweet immense fluid arrow aerobic boil flash')), 'addr1q94zzrtl32tjp8j96auatnhxd2y35fnk6wuxqvqm9364vp9spdkjdsmyfhvfagjzh4uzp9zs6p5djw89jac2g0ujs2eqsuy7pu');
  const { createCardano } = await import('../chains/cardano.mjs');
  for (const network of ['mainnet', 'preprod']) {
    const ada = createCardano({ network, fetchJson: async () => { throw new Error('offline'); } });
    for (let i = 0; i < 3; i++) { const w = (await W.newWallet()).words;
      assert.equal(await W.cardanoFirst(w, network !== 'mainnet'), ada.wallet({ account_key: await W.cardanoAccount(w) }).address(0)); }
  }
});

test('TRON: Trust Wallet\'s key examples, the standard test phrase, and Pay\'s own TRON check accepts it', async () => {
  assert.equal(await W._tronFromKey(0x2d8f68944bdbfbc0769542fba8fc2d2a3de67393334471624364c7006da2aa54n), 'TJRyWwFs9wTFGZg3JbrVriFbNfCug5tDeC');   // wallet-core tests/chains/Tron/AddressTests.cpp
  assert.equal(await W._tronFromKey(0xBE88DF1D0BF30A923CB39C3BB953178BAAF3726E8D3CE81E7C8462E046E0D835n), 'THRF3GuPnvvPzKoaT8pJex5XHmo8NNbCb3');
  assert.equal(await W.tronAddress(words('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about')), 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH');
  const { createTronChain } = await import('../chains/tron.mjs');
  const trx = createTronChain({ fetchImpl: async () => { throw new Error('offline'); }, log: () => {} });
  const a = (await W.newWallet()).trx; assert.equal(trx.wallet({ address: a }).address(0), a);
});
