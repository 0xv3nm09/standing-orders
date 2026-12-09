#!/usr/bin/env node
/**
 * build_site.mjs — assembles _site/, the read-only demo surface.
 *
 * Used by BOTH `make dev` and .github/workflows/pages.yml, so what a reviewer
 * opens on localhost is byte-identical to what GitHub Pages serves. The
 * recorded runs travel with it, which is why the preview's Recorded-evidence
 * screen can fetch ../eval_results/latest.json on either.
 *
 *   node scripts/build_site.mjs [outDir]    # default: _site
 */
import { copyFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, process.argv[2] ?? '_site');

const required = ['index.html', 'preview', 'evidence', 'eval_results'];
const missing = required.filter((p) => !existsSync(join(ROOT, p)));
if (missing.length) {
  console.error(`cannot build the site — missing: ${missing.join(', ')}`);
  if (missing.includes('evidence') || missing.includes('eval_results')) {
    console.error('run `npm run bench` first: the snapshot carries the recorded runs.');
  }
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/**
 * Copy a file, creating its parent. Deliberately file-by-file rather than
 * cpSync(dir, {recursive:true}): the recursive form copies source mode bits
 * when it creates directories, which some mounted/network filesystems refuse
 * with EACCES even where mkdir itself succeeds.
 */
function copyFile(relFrom, relTo = relFrom) {
  const dest = join(OUT, relTo);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(ROOT, relFrom), dest);
}

/** Copy a directory tree, one file at a time. */
function copyTree(rel) {
  const walk = (sub) => {
    for (const name of readdirSync(join(ROOT, sub))) {
      if (name === '.DS_Store') continue;
      const relPath = `${sub}/${name}`;
      if (statSync(join(ROOT, relPath)).isDirectory()) walk(relPath);
      else copyFile(relPath);
    }
  };
  walk(rel);
}

// The entry stub carries a build id so a republished preview is never served
// from a stale cache. Stamped here rather than committed, so the source stays
// a template and the id always matches the build that produced the site.
{
  const stub = readFileSync(join(ROOT, 'index.html'), 'utf8')
    .replaceAll('__BUILD__', String(Date.now()));
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), stub);
}
copyTree('preview');
copyTree('evidence');
copyTree('eval_results');
// The expectations ship too, so a reader can check them against the results
// without cloning the repo.
copyFile('eval_cases/cases.json');

let files = 0;
let bytes = 0;
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else { files++; bytes += st.size; }
  }
};
walk(OUT);
console.log(`_site built — ${files} files, ${(bytes / 1024).toFixed(0)} KB`);
console.log('  /                      → redirects into the preview');
console.log('  /preview/index.html    → all six surfaces');
console.log('  /eval_results/         → the machine artifact the evidence screen reads');
console.log('  /evidence/             → the per-case receipts');
