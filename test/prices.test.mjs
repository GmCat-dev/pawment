import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrices, MAX_AGE } from '../core/prices.mjs';

const settings = () => ({ coins: [
  { id: 'ADA', chain: 'cardano', kind: 'native', enabled: true, price: { fixed: 0.5 } },
  { id: 'GMGM', chain: 'cardano', kind: 'token', enabled: true, price: { pool: 'minswap' } },
] });
const chains = { cardano: { poolPrice: async () => ({ price: 0.00001, sources: { pools: 0.00001 } }) } };

test('prices survive a restart, keeping the time they were really read', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pay-prices-')), file = join(dir, 'prices.json');
  let t = 1_000_000;
  const a = createPrices({ settings, chains, fetchJson: async () => ({}), log: () => {}, now: () => t, file });
  await a.refresh();
  assert.ok(a.get('GMGM'));
  t += 60;   // restart a minute later: available at once, before any refresh
  const b = createPrices({ settings, chains, fetchJson: async () => ({}), log: () => {}, now: () => t, file });
  assert.equal(b.get('GMGM').usd, a.get('GMGM').usd);
  assert.equal(b.get('GMGM').at, 1_000_000);
  t = 1_000_000 + MAX_AGE + 1;   // still the same 30-minute limit from the real reading
  const c = createPrices({ settings, chains, fetchJson: async () => ({}), log: () => {}, now: () => t, file });
  assert.equal(c.get('GMGM'), null);
});

test('a broken or odd prices file is ignored', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pay-prices-')), file = join(dir, 'prices.json');
  writeFileSync(file, '{not json');
  assert.equal(createPrices({ settings, chains, fetchJson: async () => ({}), log: () => {}, now: () => 5, file }).get('ADA'), null);
  writeFileSync(file, JSON.stringify({ ADA: { usd: -1, at: 5 }, GMGM: { usd: 1, at: 99 } }));   // negative price, time in the future
  const p = createPrices({ settings, chains, fetchJson: async () => ({}), log: () => {}, now: () => 5, file });
  assert.equal(p.get('ADA'), null); assert.equal(p.get('GMGM'), null);
});
