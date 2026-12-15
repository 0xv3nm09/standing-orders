#!/usr/bin/env node
/**
 * WCAG 2.2 contrast audit for the interface's palette.
 *
 * Reads the colours from web/tailwind.config.js, the only place they are
 * defined, and checks every foreground/background pair the pages actually
 * use. Text needs 4.5:1 (1.4.3; the large-text exemption is not used). Status
 * fills and focus rings need 3:1 (1.4.11). Exits non-zero on any failure.
 *
 *   node scripts/contrast_audit.mjs
 *
 * When a page starts using a new pair, add it here. A pair that is not audited
 * is a claim nobody has checked.
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const config = (await import(pathToFileURL(resolve('web/tailwind.config.js')).href)).default;
const flat = {};
for (const [k, v] of Object.entries(config.theme.extend.colors)) {
  if (typeof v === 'string') flat[k] = v;
  else for (const [kk, vv] of Object.entries(v)) flat[kk === 'DEFAULT' ? k : `${k}-${kk}`] = vv;
}
flat.white = '#ffffff';

const TEXT = 4.5;
const UI = 3.0;
const PAIRS = [
  ['ink', 'bg', TEXT, 'body text on the page'],
  ['ink', 'surface', TEXT, 'body text on a card'],
  ['muted', 'bg', TEXT, 'secondary text on the page'],
  ['muted', 'surface', TEXT, 'secondary text on a card'],
  ['muted', 'raised', TEXT, 'secondary text on a raised card'],
  ['faint', 'bg', TEXT, 'tertiary text (ids, timestamps, table heads) on the page'],
  ['faint', 'surface', TEXT, 'tertiary text on a card'],
  ['faint', 'raised', TEXT, 'tertiary text on a raised card'],
  ['white/55', 'night', TEXT, 'the dimmest text on the dark band and sidebar'],
  ['accent', 'bg', TEXT, 'kicker and link text on the page'],
  ['accent', 'raised', TEXT, 'link text on a card'],
  ['white', 'accent', TEXT, 'label on a primary button'],
  ['white', 'ink', TEXT, 'label on an ink button'],
  ['white', 'night', TEXT, 'text on the dark band and sidebar'],
  ['bind-fg', 'bind-tint', TEXT, 'Binding / ALLOW pill'],
  ['replaced-fg', 'replaced-tint', TEXT, 'Replaced / advisory pill'],
  ['blocked-fg', 'blocked-tint', TEXT, 'BLOCK / REFUSED pill'],
  ['draft-fg', 'draft-tint', TEXT, 'Draft pill'],
  ['info-fg', 'info-tint', TEXT, 'Scheduled / info pill'],
  ['accent-deep', 'info-tint', TEXT, 'notice text on the info band'],
  ['bind', 'raised', UI, 'binding status rail'],
  ['replaced', 'raised', UI, 'replaced status rail'],
  ['info', 'raised', UI, 'scheduled status rail'],
  ['draft', 'raised', UI, 'draft status rail'],
  ['accent', 'bg', UI, 'focus ring'],
];

/** 'white/55' → white at 55% over the pair's background, as Tailwind renders it. */
const resolveColour = (name, over) => {
  const m = /^([a-z-]+)\/(\d+)$/.exec(name);
  if (!m) return flat[name];
  const [fg, a] = [flat[m[1]], Number(m[2]) / 100];
  const [p, q] = [parseInt(fg.slice(1), 16), parseInt(over.slice(1), 16)];
  const mix = [16, 8, 0].map((sh) => Math.round(((p >> sh) & 255) * a + ((q >> sh) & 255) * (1 - a)));
  return '#' + mix.map((v) => v.toString(16).padStart(2, '0')).join('');
};

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => lin(x / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

let failed = 0;
for (const [fg, bg, min, what] of PAIRS) {
  const fgHex = flat[bg] && resolveColour(fg, flat[bg]);
  if (!fgHex || !flat[bg]) {
    console.error(`missing colour: ${!flat[bg] ? bg : fg}`);
    failed++;
    continue;
  }
  const r = ratio(fgHex, flat[bg]);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.toFixed(2).padStart(5)}:1 ≥ ${min}  ${fg} on ${bg} — ${what}`);
}
if (failed) {
  console.error(`\ncontrast: ${failed} pair(s) below their minimum`);
  process.exit(1);
}
console.log(`\ncontrast ok — ${PAIRS.length} pairs`);
