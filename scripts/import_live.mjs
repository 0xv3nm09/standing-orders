#!/usr/bin/env node
/**
 * Bring a proof bundle or a receipt exported from the deployed app into
 * evidence/live/, where the web build's Live on Jira page reads it.
 *
 *   make live-import FILE=~/Downloads/proof.json
 *
 * The app exports these from its own UI: Audit → Build proof bundle, or
 * View receipt JSON after a check. This script only validates and files
 * them; it never edits their content. The file name comes from the content
 * (schema and timestamp), so importing the same export twice is a no-op.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/import_live.mjs <exported.json>');
  process.exit(2);
}
let doc;
try {
  doc = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`not JSON: ${file} (${e.message})`);
  process.exit(1);
}

const KINDS = {
  'standing-orders/proof-bundle@1': { stamp: 'exportedAt', prefix: 'bundle', need: ['register', 'audit'] },
  'standing-orders/receipt@1': { stamp: 'checkedAt', prefix: 'receipt', need: ['verdict', 'trace'] },
};
const kind = KINDS[doc.schema];
if (!kind) {
  console.error(`unknown schema "${doc.schema}" — expected one of: ${Object.keys(KINDS).join(', ')}`);
  process.exit(1);
}
const missing = kind.need.filter((k) => !(k in doc));
if (missing.length || typeof doc[kind.stamp] !== 'string') {
  console.error(`incomplete ${doc.schema}: missing ${[...missing, kind.stamp].join(', ')}`);
  process.exit(1);
}

const stamp = doc[kind.stamp].replace(/[:.]/g, '-');
const dir = join('evidence', 'live');
mkdirSync(dir, { recursive: true });
const out = join(dir, `${kind.prefix}-${stamp}.json`);
if (existsSync(out)) {
  console.log(`already imported: ${out}`);
  process.exit(0);
}
writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
console.log(`imported ${doc.schema} → ${out}`);
console.log('next: make site (or make dev) — the Live on Jira page lists it.');
