#!/usr/bin/env node
/**
 * check_links.mjs — every relative link and image in every tracked .md must
 * resolve, matched CASE-SENSITIVELY against git's index.
 *
 * Case-sensitivity is the whole point. This repo is written on macOS, where the
 * filesystem is case-insensitive: a link to docs/ARCHITECTURE.md opens
 * docs/architecture.md quite happily, and a checker that hits the filesystem
 * passes. GitHub is case-sensitive and serves a 404. That exact bug shipped
 * once — git tracked the docs in lowercase while the disk showed uppercase, so
 * every docs link in the README was broken on GitHub and green locally.
 *
 * Matching against `git ls-files` rather than the filesystem is what makes this
 * honest, and running it in CI on Linux is the backstop.
 *
 *   node scripts/check_links.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const tracked = new Set(
  execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean)
);
const markdown = [...tracked].filter((f) => f.endsWith('.md')).sort();

const LINK = /!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HTML_SRC = /<img[^>]+src="([^"]+)"/g;

let broken = 0;
let checked = 0;

for (const md of markdown) {
  const text = readFileSync(md, 'utf8');
  const targets = [
    ...[...text.matchAll(LINK)].map((m) => m[2]),
    ...[...text.matchAll(HTML_SRC)].map((m) => m[1]),
  ];
  for (const raw of targets) {
    const target = raw.split('#')[0].trim();
    if (!target || /^(https?:|mailto:|data:|#)/.test(target)) continue;
    checked++;
    const resolved = posix.normalize(posix.join(posix.dirname(md), target));
    if (tracked.has(resolved)) continue;
    const asDir = resolved.replace(/\/$/, '') + '/';
    if ([...tracked].some((f) => f.startsWith(asDir))) continue;
    console.error(`  BROKEN  ${md}  ->  ${target}`);
    broken++;
  }
}

if (broken) {
  console.error(
    `\n${broken} broken link(s) of ${checked} checked across ${markdown.length} files.` +
      `\nNote: these are matched case-sensitively, as GitHub resolves them. A link that` +
      `\nopens fine on macOS can still be broken here.`
  );
  process.exit(1);
}
console.log(`links ok — ${checked} relative links across ${markdown.length} markdown files, case-sensitive`);
