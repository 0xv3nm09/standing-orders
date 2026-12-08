#!/usr/bin/env node
/**
 * capture_screenshots.mjs — regenerates docs/screenshots/ from the built site.
 *
 * Committed next to its output so no image in this repo is a hand-made artifact
 * that can drift from the UI it claims to show. Re-run it after any change to
 * preview/.
 *
 *   node scripts/build_site.mjs
 *   npx playwright install chromium     # once
 *   node scripts/capture_screenshots.mjs
 *
 * Shots are 1280 CSS px at 1.6x, which stays readable at the README's 820px
 * width without bloating the repo, then quantised to a 256-colour palette
 * (flat UI, no visible loss, roughly a third of the bytes).
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, '_site');
const OUT = join(ROOT, 'docs', 'screenshots');
const PORT = 4399;

const SHOTS = [
  ['panel', 'issue-panel', false],
  ['console', 'register-console', false],
  ['evidence', 'recorded-evidence', true],
  ['agent', 'mcp-check', false],
  ['rovo', 'rovo-capture', false],
  ['validator', 'workflow-refusal', false],
  ['arch', 'architecture', false],
];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('playwright is not installed. npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  try {
    const body = await readFile(join(SITE, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(PORT, r));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.6 });

const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

await page.goto(`http://localhost:${PORT}/preview/index.html`, { waitUntil: 'networkidle' });

for (const [screen, name, full] of SHOTS) {
  await page.click(`.switcher [data-screen="${screen}"]`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full });
  console.log(`  docs/screenshots/${name}.png`);
}

// The evidence screen must have read the artifact, not fallen back. A
// screenshot of the fallback message would be worse than no screenshot.
const ok = await page.evaluate(() => document.getElementById('ev-fallback')?.hidden === true
  && document.querySelectorAll('#ev-body .evidence-row').length > 0);
if (!ok) problems.push('the evidence screen showed its fallback — run `npm run bench` first');

await browser.close();
server.close();

if (problems.length) {
  console.error('\nproblems:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('\nall screens captured, no page errors.');
console.log('Now quantise to keep the repo small, e.g.:');
console.log("  python3 -c \"from PIL import Image;import glob;[Image.open(f).convert('RGB').quantize(colors=256).save(f,optimize=True) for f in glob.glob('docs/screenshots/*.png')]\"");
