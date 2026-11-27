// robots.txt, sitemap.xml and llms.txt (2026-11-26): public only when there is a home page and the site is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

async function withServer(port, change, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'pay-agent-files-'));
  const settings = { ...JSON.parse(readFileSync(join(ROOT, 'settings.example.json'), 'utf8')), network: 'testnet', public_url: 'https://pay.example.org/', ...change };
  writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings));
  mkdirSync(join(dir, 'data'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PAY_SIM: '1', PAY_DATA: join(dir, 'data'), PAY_SETTINGS: join(dir, 'settings.json'), PAY_PORT: String(port) }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { await new Promise((r) => setTimeout(r, 150)); try { up = (await fetch(base + '/api/health')).ok; } catch {} }
    assert.ok(up, 'test server started');
    await fn(base);
  } finally { child.kill(); rmSync(dir, { recursive: true, force: true }); }
}

const HOME_PAGE = existsSync(join(ROOT, 'public', 'home', 'index.html'));   // an install without a public home page stays closed

test('open site: robots allows only the public pages, sitemap lists them, llms.txt explains the checkout', { skip: !HOME_PAGE && 'this copy has no public home page' }, async () => {
  await withServer(4991, { coming_soon: false, name: 'Testpay' }, async (base) => {
    let r = await fetch(base + '/robots.txt'), t = await r.text();
    assert.equal(r.status, 200);
    assert.match(t, /Allow: \/\$/); assert.match(t, /Disallow: \/\n/); assert.match(t, /Sitemap: https:\/\/pay\.example\.org\/sitemap\.xml/);
    assert.ok(!/Allow: \/o\//.test(t), 'checkout links are never opened to crawlers');
    r = await fetch(base + '/sitemap.xml'); t = await r.text();
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /xml/);
    assert.deepEqual([...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), ['https://pay.example.org/', 'https://pay.example.org/privacy', 'https://pay.example.org/terms']);
    r = await fetch(base + '/llms.txt'); t = await r.text();
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/plain/);
    assert.match(t, /^# Testpay\n/); assert.match(t, /Coins accepted here: ADA/);
    assert.match(t, /GET https:\/\/pay\.example\.org\/api\/pay\/<order id>/); assert.match(t, /cannot be undone/);
    assert.ok(!/\n\n\n/.test(t), 'no double blank lines');
    assert.ok(!/sk_|Bearer [A-Za-z0-9]{12,}/.test(t), 'no key in the file');
    assert.equal((await fetch(base + '/api/pay/ord_doesnotexist0000')).status, 404, 'the buyer lookup the file describes exists and refuses unknown ids');
  });
});

test('coming soon: robots closes everything and the other two files are not served', async () => {
  await withServer(4992, { coming_soon: true }, async (base) => {
    const r = await fetch(base + '/robots.txt');
    assert.equal(r.status, 200); assert.equal(await r.text(), 'User-agent: *\nDisallow: /\n');
    assert.equal((await fetch(base + '/sitemap.xml', { redirect: 'manual' })).status, 404);
    assert.equal((await fetch(base + '/llms.txt', { redirect: 'manual' })).status, 404);
  });
});
