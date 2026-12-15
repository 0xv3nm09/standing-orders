#!/usr/bin/env node
/**
 * Every count a document states must match the thing it counts.
 *
 * numbers-in-sync guards docs/RESULTS.md, which is generated. This guards the
 * figures people type: test and suite totals, the resolver count, and the
 * README's result badges. Review 01 found five documents disagreeing because
 * nothing checked them.
 *
 *   node scripts/check_counts.mjs            # runs the suite once to count it
 *
 * Exits non-zero, naming file and line, on any mismatch.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// ── What is true ──────────────────────────────────────────────────────────
const out = join(tmpdir(), `so-vitest-${process.pid}.json`);
try {
  execFileSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${out}`], { stdio: 'ignore' });
} catch {
  // a failing suite is the test job's to report; still count what ran
}
const run = JSON.parse(readFileSync(out, 'utf8'));
rmSync(out, { force: true });
const truth = {
  tests: run.numTotalTests,
  suites: run.testResults.length,
  resolvers: (readFileSync('src/frontend/resolver.ts', 'utf8').match(/resolver\.define\('/g) ?? []).length,
};
const latest = JSON.parse(readFileSync('eval_results/latest.json', 'utf8')).metrics;

// ── What the documents say ───────────────────────────────────────────────
// History files record what was true on a date, and CLONE-CHECK counts other
// entrants' repos; both are exempt.
const EXEMPT = new Set(['docs/RECORDS.md', 'docs/CLONE-CHECK.md', 'docs/FEEDBACK.md']);
const files = execFileSync('git', ['ls-files', '*.md'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !EXEMPT.has(f));

const RULES = [
  [/\b(\d+) tests\b/g, 'tests'],
  [/\b(\d+) suites\b/g, 'suites'],
  [/\bacross (\d+) (?:files|suites)\b/g, 'suites'],
  [/\b(\d+) resolvers\b/g, 'resolvers'],
];

const problems = [];
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const [re, key] of RULES) {
      for (const m of line.matchAll(re)) {
        if (Number(m[1]) !== truth[key]) problems.push(`${f}:${i + 1}  says ${m[0]}, true count is ${truth[key]}`);
      }
    }
  });
}

// README result badges against the artifact they summarise.
const readme = readFileSync('README.md', 'utf8');
const badges = [
  ['false%20allows-', String(latest.false_allows)],
  ['expectations%20met-', String(latest.verdict_match).replace('/', '%2F')],
  ['receipt%20determinism-', String(latest.receipt_determinism).split(' ')[0].replace('/', '%2F')],
  ['corrupt%20states%20held-', String(latest.corrupt_states_held).replace('/', '%2F')],
];
for (const [label, want] of badges) {
  const m = new RegExp(`badge/${label}([^-]+)-`).exec(readme);
  if (!m) problems.push(`README.md  badge ${label.replace(/%20/g, ' ')}is missing`);
  else if (m[1] !== want) problems.push(`README.md  badge ${label.replace(/%20/g, ' ')}says ${decodeURIComponent(m[1])}, artifact says ${decodeURIComponent(want)}`);
}

if (problems.length) {
  console.error(`counts out of date (${problems.length}):\n  ` + problems.join('\n  '));
  process.exit(1);
}
console.log(`counts ok — ${truth.tests} tests, ${truth.suites} suites, ${truth.resolvers} resolvers, ${badges.length} badges, across ${files.length} documents`);
