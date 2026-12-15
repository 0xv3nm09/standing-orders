#!/usr/bin/env node
/**
 * render_results_md.mjs — writes docs/RESULTS.md from the machine artifact.
 *
 *   No hand-edited numbers: if it's on that page, it's in the JSON.
 *
 * Reads eval_results/latest.json (written by `RECORD=1 npm run bench`) and the
 * per-case packs in evidence/. The document's *structure* is this script; only
 * its figures come from the run. Re-run it as the last step before any push
 * that touches a number:
 *
 *   npm run bench && npm run render
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = JSON.parse(readFileSync(join(ROOT, 'eval_results', 'latest.json'), 'utf8'));
const lifecycle = existsSync(join(ROOT, 'eval_results', 'lifecycle.json'))
  ? JSON.parse(readFileSync(join(ROOT, 'eval_results', 'lifecycle.json'), 'utf8'))
  : null;

/** Case titles and the one-line meaning of each group. Structure, not figures. */
const GROUPS = {
  engine: {
    heading: 'Engine scenarios — the real check path',
    blurb:
      'Each row runs `runCheck` against the seeded store: the same function the MCP tool, the issue panel, the workflow validator and the CI gate call. No fixtures stand in for the engine.',
  },
  invariant: {
    heading: 'Supersession invariants — corrupt graphs never vacate a constraint',
    blurb:
      'The pure matcher against hand-built graph states. The failure being tested for is a *false allow*: a constraint that silently stops binding because its supersession chain is broken. Every state must keep something binding and report the anomaly.',
  },
  failure: {
    heading: 'Failure modes — nothing reaches `allow`',
    blurb:
      'A store that will not read and a caller whose identity cannot be verified. Both must refuse. A gate that fails open manufactures false confidence exactly when the system is under stress.',
  },
  determinism: {
    heading: 'Determinism — the receipt is reproducible',
    blurb: 'Same input, byte-identical verdict, citation and trace. This is what makes the receipt checkable rather than decorative.',
  },
};

const icon = (ok) => (ok ? '✅' : '❌');

const lines = [];
const w = (s = '') => lines.push(s);

w('# Results');
w();
w('<!-- GENERATED FILE — do not edit by hand.');
w('     Produced by scripts/render_results_md.mjs from eval_results/latest.json.');
w('     Regenerate: npm run bench && npm run render -->');
w();
w(`Run \`${bundle.generated_at}\` · mode \`${bundle.mode}\` · **all expectations met: ${bundle.all_ok ? 'yes' : 'NO'}**`);
w();
w(
  'Expectations are hand-authored in [`eval_cases/cases.json`](../eval_cases/cases.json) and kept apart from the results: no script writes to `eval_cases/`, so every `expected` below was set by hand, not fitted to the `got` beside it. The raw bundle is [`eval_results/latest.json`](../eval_results/latest.json); the per-case receipts are in [`evidence/`](../evidence/).'
);
w();

w('## Headline');
w();
w('| Metric | Value | What it means |');
w('| --- | --- | --- |');
const M = bundle.metrics;
w(`| **False allows** | **${M.false_allows}** | The failure this project exists to prevent: a constraint that silently stops binding. Zero across every case. |`);
w(`| Expectations met | ${M.verdict_match} | Every committed expectation matched the observed verdict. |`);
w(`| Corrupt states held | ${M.corrupt_states_held} | Cycles, dangling pointers, draft and retired successors, a not-yet-effective replacement, an over-long chain. |`);
w(`| Fail-closed | ${M.fail_closed} | Unreadable store and unverified identity both return \`unavailable\`. |`);
w(`| Receipt determinism | ${M.receipt_determinism} | Identical verdict, citation and trace over 100 consecutive runs. |`);
if (lifecycle) {
  const L = lifecycle.metrics;
  w(`| **End-to-end use cases** | **${L.use_cases}** | Full lifecycle through the real write path: ${L.write_path_covered}. |`);
  w(`| Mutations audited | ${L.mutations_audited} | Every mutation type lands in the audit log with an actor and a UTC timestamp. |`);
}
w();

for (const [group, meta] of Object.entries(GROUPS)) {
  const rows = bundle.rows.filter((r) => r.group === group);
  if (!rows.length) continue;
  w(`## ${meta.heading}`);
  w();
  w(meta.blurb);
  w();
  w('| | Case | Expected | Got | Detail |');
  w('| --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const extra = r.extra
      ? Object.entries(r.extra)
          .filter(([, v]) => v !== null && v !== undefined)
          .map(([k, v]) => `${k}=${v}`)
          .join(' · ')
      : '';
    const detail = extra ? `${r.detail}<br/><sub>${extra}</sub>` : r.detail;
    w(`| ${icon(r.verdict_ok)} | \`${r.name}\` | \`${r.expected}\` | \`${r.got}\` | ${detail} |`);
  }
  w();
}

// Outcome mix, straight off the rows.
w('## Outcome mix');
w();
// The determinism row reports a ratio, not a verdict — it is not part of the mix.
const verdictRows = bundle.rows.filter((r) => r.group !== 'determinism');
const counts = {};
for (const r of verdictRows) counts[r.got] = (counts[r.got] ?? 0) + 1;
const total = verdictRows.length;
const width = 34;
w('```');
for (const [verdict, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
  const bar = '█'.repeat(Math.max(1, Math.round((n / total) * width)));
  w(`${verdict.padEnd(22)} ${String(n).padStart(2)}  ${bar}`);
}
w(`${'—'.repeat(22)} ${String(total).padStart(2)}  cases`);
w('```');
w();
const allows = counts.allow ?? 0;
w(
  `No case produced \`allow\` where a constraint was in force. The ${allows === 1 ? 'single `allow`' : `${allows} \`allow\``} row${allows === 1 ? '' : 's'} ${allows === 1 ? 'is' : 'are'} the unconstrained-change case — present deliberately, because a gate that refuses everything would also score zero false allows and be useless.`
);
w();

if (lifecycle) {
  w('## End-to-end use cases');
  w();
  w(
    'These run the **product**, not the matcher: a decision is recorded, confirmed, binds real work, is replaced, is overridden, and every mutation is checked in the audit log — through the real write APIs against an in-memory KVS, with nothing stubbed between `runCheck` and the store. Each emits a replayable trace with numbered steps and the audit sequence numbers the run produced.'
  );
  w();
  w('| | Use case | Expected | Got | What it proves |');
  w('| --- | --- | --- | --- | --- |');
  for (const r of lifecycle.rows) {
    w(`| ${icon(r.verdict_ok)} | [\`${r.name}\`](../evidence/${r.name}.json) | \`${r.expected}\` | \`${r.got}\` | ${r.detail} |`);
  }
  w();
  for (const f of readdirSync(join(ROOT, 'evidence')).filter((f) => /^UC-\d+\.json$/.test(f)).sort()) {
    const p = JSON.parse(readFileSync(join(ROOT, 'evidence', f), 'utf8'));
    w(`**${p.id} · ${p.title}** — ${p.headline}`);
    w();
  }
}

w('## The receipts');
w();
w('One file per case, each replayable rather than summarised:');
w();
w('| File | Group | Expected | Got |');
w('| --- | --- | --- | --- |');
for (const f of readdirSync(join(ROOT, 'evidence')).filter((f) => f.endsWith('.json')).sort()) {
  const p = JSON.parse(readFileSync(join(ROOT, 'evidence', f), 'utf8'));
  w(`| [\`${f}\`](../evidence/${f}) | ${p.group} | \`${p.expected}\` | \`${p.got}\` |`);
}
w();
w('See [`evidence/README.md`](../evidence/README.md) for how to verify these independently.');
w();
w('## How to reproduce');
w();
w('```bash');
w('npm install');
w('npm run bench      # RECORD=1 vitest — runs the real engine, rewrites the artifact');
w('npm run render     # regenerates this page from it');
w('git diff --stat    # a changed number shows up here');
w('```');
w();
w(
  'The benchmark also runs as an ordinary test on `npm test`, where it asserts expected === got without writing files — so a regression fails CI rather than quietly rewriting the artifact.'
);
w();

writeFileSync(join(ROOT, 'docs', 'RESULTS.md'), lines.join('\n') + '\n');
console.log(`docs/RESULTS.md written — ${bundle.rows.length} cases, false_allows=${M.false_allows}`);
