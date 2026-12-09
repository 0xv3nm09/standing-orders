#!/usr/bin/env node
/**
 * build_site.mjs — assembles _site/, the read-only demo surface.
 *
 * The interface is the React app in web/ (React + Vite + Tailwind, the same
 * stack as the Mandate and Determination frontends). Vite hashes every asset
 * filename, so a republished site can never be served from a stale cache —
 * the redirect stub and its cache-busting are no longer needed.
 *
 * The recorded runs travel with the site, so every receipt the interface
 * mentions is also browsable as raw JSON beside it.
 *
 *   (cd web && npm ci && npm run build) && node scripts/build_site.mjs [outDir]
 */
import { copyFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, process.argv[2] ?? '_site');
const DIST = join(ROOT, 'web', 'dist');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('web/dist is missing — build the interface first:  cd web && npm ci && npm run build');
  process.exit(1);
}
for (const p of ['evidence', 'eval_results', 'eval_cases']) {
  if (!existsSync(join(ROOT, p))) { console.error(`missing ${p}/ — run npm run bench first`); process.exit(1); }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/** File-by-file: cpSync(dir, {recursive:true}) carries source mode bits onto
 *  directories it creates, which some mounted filesystems refuse with EACCES. */
function copyTree(from, to) {
  for (const name of readdirSync(from)) {
    if (name === '.DS_Store') continue;
    const src = join(from, name), dst = join(to, name);
    if (statSync(src).isDirectory()) { mkdirSync(dst, { recursive: true }); copyTree(src, dst); }
    else { mkdirSync(dirname(dst), { recursive: true }); copyFileSync(src, dst); }
  }
}
copyTree(DIST, OUT);
for (const p of ['evidence', 'eval_results', 'eval_cases']) {
  mkdirSync(join(OUT, p), { recursive: true });
  copyTree(join(ROOT, p), join(OUT, p));
}

let files = 0, bytes = 0;
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else { files++; bytes += s.size; } } };
walk(OUT);
console.log(`_site built — ${files} files, ${(bytes / 1024).toFixed(0)} KB`);
console.log('  /            → the interface (web/dist)');
console.log('  /evidence/   → the per-case receipts as raw JSON');
console.log('  /eval_results/, /eval_cases/ → the artifacts the interface was built from');
