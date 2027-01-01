import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrices } from '../core/prices.mjs';
import { createPriceWatch } from '../core/price-watch.mjs';

/** The real price reader and the real watch on a pretend clock. fail = coin ids whose source does not answer. */
function rig({ file = null, pricesFile = null, start = 1_000_000 } = {}) {
  const r = { t: start, fail: new Set(), mails: [], mailDown: false, lines: [] };
  const coin = (id, extra = {}) => ({ id, symbol: '$' + id, chain: 'cardano', kind: 'token', enabled: true, price: { pool: 'minswap' }, ...extra });
  r.settings = { name: 'Shop Pay', sites: {}, coins: [coin('ADA', { kind: 'native', price: { fixed: 0.5 } }), coin('GMGM'), coin('SNEK')] };
  const chains = { cardano: { poolPrice: async (c) => { if (r.fail.has(c.id)) throw new Error('no Minswap pool found'); return { price: 0.00001, sources: {} }; } } };
  const log = (l) => r.lines.push(l), now = () => r.t;
  r.boot = () => {
    r.prices = createPrices({ settings: () => r.settings, chains, fetchJson: async () => ({}), log, now, file: pricesFile });
    r.watch = createPriceWatch({ settings: () => r.settings, prices: r.prices, now, log, file, alert: async (subject, text) => { if (r.mailDown) throw new Error('email service answered 500'); r.mails.push({ at: r.t, subject, text }); } });
  };
  r.run = async (rounds, every = 60) => { for (let i = 0; i < rounds; i++) { r.t += every; await r.prices.refresh(); await r.watch.check(); } };
  r.boot();
  return r;
}
const subjects = (r) => r.mails.map((m) => m.subject);

test('the 30 December case: one coin loses its price for a day, one email after an hour and one when it is back', async () => {
  const r = rig(); await r.run(5);
  const lastGood = r.t;
  r.fail.add('GMGM'); await r.run(59); assert.deepEqual(r.mails, []);
  await r.run(24 * 60);
  assert.deepEqual(subjects(r), ['Shop Pay: no price for $GMGM']);
  assert.equal(r.mails[0].at - lastGood, 3600);
  assert.match(r.mails[0].text, /not offered at the checkout/); assert.match(r.mails[0].text, /Reason: no Minswap pool found/);
  assert.ok(r.mails[0].text.includes(new Date(lastGood * 1000).toUTCString()));
  r.fail.clear(); await r.run(29); assert.equal(r.mails.length, 1);
  await r.run(60);
  assert.deepEqual(subjects(r).slice(1), ['Shop Pay: price is back for $GMGM']);
  r.fail.add('GMGM'); await r.run(61);   // a new outage is told again
  assert.equal(r.mails.length, 3);
});

test('short gaps are not worth an email', async () => {
  const r = rig(); await r.run(2);
  for (let i = 0; i < 10; i++) { r.fail.add('GMGM'); await r.run(50); r.fail.clear(); await r.run(5); }
  assert.deepEqual(r.mails, []);
});

test('coins that fail together share one email, also when they stopped minutes apart', async () => {
  const r = rig(); await r.run(2);
  r.fail.add('GMGM'); await r.run(4); r.fail.add('SNEK'); await r.run(180);
  assert.deepEqual(subjects(r), ['Shop Pay: no price for $GMGM and $SNEK']);
  r.fail.clear(); await r.run(40);
  assert.deepEqual(subjects(r).slice(1), ['Shop Pay: price is back for $GMGM and $SNEK']);
});

test('a price that comes and goes stays one outage', async () => {
  const r = rig(); await r.run(2); r.fail.add('GMGM'); await r.run(70);
  for (let i = 0; i < 12; i++) { r.fail.clear(); await r.run(10); r.fail.add('GMGM'); await r.run(50); }
  assert.equal(r.mails.length, 1);
});

test('a restart neither repeats the email nor forgets the outage', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pay-watch-'));
  const r = rig({ file: join(dir, 'watch.json'), pricesFile: join(dir, 'prices.json') }); await r.run(2);
  r.fail.add('GMGM'); await r.run(40); r.boot(); await r.run(20);   // restarted 40 minutes in: still told after one hour
  assert.equal(r.mails.length, 1);
  for (let i = 0; i < 4; i++) { r.boot(); await r.run(30); }
  assert.equal(r.mails.length, 1);
  r.fail.clear(); r.boot(); await r.run(31);
  assert.deepEqual(subjects(r).slice(1), ['Shop Pay: price is back for $GMGM']);
});

test('time the server was off is not an outage', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pay-watch-'));
  const r = rig({ file: join(dir, 'watch.json'), pricesFile: join(dir, 'prices.json') }); await r.run(2);
  r.fail.add('GMGM'); await r.run(10);
  r.t += 8 * 3600; r.boot(); await r.run(59); assert.deepEqual(r.mails, []);
  await r.run(3); assert.equal(r.mails.length, 1);
});

test('slow rounds (7 or 25 minutes apart) still tell, once, within a round of the hour', async () => {
  for (const every of [420, 1500]) {
    const r = rig(); await r.run(3, every);
    const lastGood = r.t; r.fail.add('GMGM'); await r.run(40, every);
    assert.equal(r.mails.length, 1); assert.ok(r.mails[0].at - lastGood < 3600 + every, every + ': ' + (r.mails[0].at - lastGood));
    r.fail.clear(); await r.run(12, every); assert.equal(r.mails.length, 2);
  }
});

test('coins that are switched off are left alone; one a single site uses is watched', async () => {
  const r = rig(); await r.run(2);
  r.settings.coins[1].enabled = false; r.fail.add('GMGM'); await r.run(200); assert.deepEqual(r.mails, []);
  r.settings.sites = { shop: { coins: { GMGM: { enabled: true } } } }; await r.run(62); assert.equal(r.mails.length, 1);
  r.settings.sites = {}; r.fail.clear(); await r.run(60); assert.equal(r.mails.length, 1);   // switched off during the outage: no "back" email
});

test('an email that cannot be sent is tried again every 10 minutes, and sent once', async () => {
  const r = rig(); await r.run(2); r.mailDown = true; r.fail.add('GMGM'); await r.run(95);
  assert.deepEqual(r.mails, []);
  const tries = r.lines.filter((l) => l.includes('could not be sent')).length; assert.ok(tries >= 3 && tries <= 4, 'tries: ' + tries);
  r.mailDown = false; await r.run(120); assert.equal(r.mails.length, 1);
});

test('a broken saved file or a broken price list never stops the payment loop', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pay-watch-')), file = join(dir, 'watch.json');
  for (const bad of ['{not json', 'null', '{"coins":{"GMGM":null,"SNEK":{"since":"x"}},"looked":9e99}']) { writeFileSync(file, bad); const r = rig({ file }); await r.run(3); assert.deepEqual(r.mails, []); }
  const w = createPriceWatch({ settings: () => { throw new Error('odd'); }, prices: {}, alert: async () => {}, now: () => 5, log: () => {} });
  await w.check();
});
