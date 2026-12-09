#!/usr/bin/env node
/**
 * capture_screenshots.mjs — regenerates docs/screenshots/ from the built site.
 *
 * Committed beside its output so no image here can drift from the interface it
 * claims to show. Viewport shots at 1440×960 so the sidebar fills the frame;
 * the home poster is the hero region only. Fails if any page throws, if any
 * request errors, or if a page renders without its main heading.
 *
 *   (cd web && npm run build) && node scripts/build_site.mjs
 *   npx playwright install chromium     # once
 *   node scripts/capture_screenshots.mjs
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

// [route, file, clip height (null = viewport)]
const SHOTS = [
  ['home', 'poster', 1060],
  ['panel', 'issue-panel', null],
  ['register', 'register-console', null],
  ['evidence', 'recorded-evidence', null],
  ['mcp', 'mcp-check', null],
  ['rovo', 'rovo-capture', null],
  ['validator', 'workflow-gate', null],
  ['how', 'how-it-works', null],
  ['usecases', 'use-cases', null],
  ['stack', 'atlassian-stack', null],
];

const env = process.env.PLAYWRIGHT_MODULE;
let chromium;
try { ({ chromium } = env ? (await import(env)).default : await import('playwright')); }
catch { console.error('playwright is not installed: npm i -D playwright && npx playwright install chromium'); process.exit(1); }

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  try { res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(await readFile(join(SITE, p))); }
  catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, r));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1.5 });
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

for (const [route, name, clipH] of SHOTS) {
  await page.goto(`http://localhost:${PORT}/#${route}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(650); // let the page-enter animation settle
  if (!(await page.locator('main h1').count())) problems.push(`${route}: no main heading rendered`);
  if (await page.locator('[data-missing-packs]').count()) problems.push(`${route}: built from an incomplete evidence set`);
  await page.screenshot({ path: join(OUT, `${name}.png`), ...(clipH ? { clip: { x: 0, y: 0, width: 1440, height: clipH } } : {}) });
  console.log(`  docs/screenshots/${name}.png`);
}
await browser.close(); server.close();
if (problems.length) { console.error('\nproblems:\n  ' + problems.join('\n  ')); process.exit(1); }
console.log('\nall screens captured, no page errors.');
