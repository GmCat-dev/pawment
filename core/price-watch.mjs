// Tells the owner when a coin that is switched on has gone without a price for an hour: without a price it quietly
// disappears from the checkout, and nobody would notice. One email per outage (coins that fail together share it),
// and one when the price has been back for half an hour. What was already told is kept in a file, so a restart
// neither repeats an email nor forgets an outage.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { MAX_AGE } from './prices.mjs';

export const TELL_AFTER = 3600;    // seconds since the last good price
export const BACK_AFTER = 1800;    // seconds of good prices before "it is back" (a price that comes and goes stays one outage)
const TOGETHER = 600;              // coins this close to the hour go into the same email
const RETRY = 600;                 // wait this long after an email that could not be sent
const GAP = 3600;                  // no look for this long = we were not running: that time does not count as an outage (a slow round can take many minutes)

export function createPriceWatch({ settings, prices, alert, now, file = null, log = console.log }) {
  const coins = {};   // coin id -> {since, told, good}
  let looked = 0, retryAt = 0, busy = false, written = null;
  if (file) {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      for (const [id, e] of Object.entries(saved.coins || {})) {
        if (e && Number.isFinite(e.since) && e.since <= now()) coins[id] = { since: e.since, told: Boolean(e.told), good: Number.isFinite(e.good) ? e.good : null };
      }
      looked = Number.isFinite(saved.looked) && saved.looked <= now() ? saved.looked : 0;
    } catch { /* nothing saved yet */ }
  }
  function save() {
    if (!file) return;
    const text = JSON.stringify({ looked, coins });
    if (text === written) return;
    try { writeFileSync(file + '.tmp', text, { mode: 0o640 }); renameSync(file + '.tmp', file); written = text; }
    catch (e) { log('price watch: could not save: ' + e.message); }
  }

  const inUse = (s, c) => c.enabled || Object.values(s.sites || {}).some((x) => x.coins?.[c.id]?.enabled);
  const nameOf = (c) => c.symbol || c.id;
  const list = (cs) => { const n = cs.map(nameOf); return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n.at(-1); };
  const time = (t) => new Date(t * 1000).toUTCString();

  async function send(subject, text) {
    try { await alert(subject, text); return true; }
    catch (e) { retryAt = now() + RETRY; log('price watch: the email could not be sent (' + e.message + '), trying again in 10 minutes'); return false; }
  }

  async function look() {
    const s = settings(), t = now(), st = prices.status();
    const on = s.coins.filter((c) => inUse(s, c)), ids = new Set(on.map((c) => c.id));
    const away = t - looked > GAP;
    for (const id of Object.keys(coins)) {
      if (!ids.has(id)) delete coins[id];   // switched off or removed: no longer our business
      else if (away) { if (!coins[id].told) coins[id].since = t; coins[id].good = null; }
    }
    const due = [], soon = [], back = [];
    for (const c of on) {
      const p = st[c.id] || {}, e = coins[c.id];
      if (p.fresh && !p.error) {
        if (!e) continue;
        if (!e.told) { delete coins[c.id]; continue; }
        e.good ??= t;
        if (t - e.good >= BACK_AFTER) back.push(c);
        continue;
      }
      const x = coins[c.id] ??= { since: p.at && t - p.at <= MAX_AGE + GAP ? p.at : t, told: false, good: null };
      x.good = null;
      if (x.told || p.fresh) continue;
      if (t - x.since >= TELL_AFTER) due.push(c);
      else if (t - x.since >= TELL_AFTER - TOGETHER) soon.push(c);
    }
    looked = t;
    if (due.length && t >= retryAt) {
      const all = [...due, ...soon], many = all.length > 1;
      const text = `${s.name} has had no price for ${list(all)} for about an hour, so ${many ? 'these coins are' : 'this coin is'} not offered at the checkout right now. ` +
        'Other coins keep working, and orders that already have a price are not affected.\n\n' +
        all.map((c) => `${nameOf(c)}: last good price ${time(coins[c.id].since)}\n  Reason: ${st[c.id]?.error || 'no answer from the price source'}`).join('\n') +
        `\n\nIt keeps trying by itself. You get one more email when ${many ? 'the prices are' : 'the price is'} back.`;
      if (await send(`${s.name}: no price for ${list(all)}`, text)) for (const c of all) coins[c.id].told = true;
    }
    if (back.length && t >= retryAt) {
      const text = `${s.name} has had a good price for ${list(back)} again for half an hour, so ${back.length > 1 ? 'these coins are' : 'this coin is'} back at the checkout. Nothing to do.\n\n` +
        back.map((c) => `${nameOf(c)}: $${Number(st[c.id].usd).toPrecision(4)}, was without a price since ${time(coins[c.id].since)}`).join('\n');
      if (await send(`${s.name}: price is back for ${list(back)}`, text)) for (const c of back) delete coins[c.id];
    }
    save();
  }

  /** Look at every price once; call it after each price refresh. Never throws: payments must go on whatever happens here. */
  async function check() {
    if (busy) return;
    busy = true;
    try { await look(); } catch (e) { log('price watch: ' + e.message); } finally { busy = false; }
  }
  return { check, state: () => coins };
}
