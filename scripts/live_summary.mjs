#!/usr/bin/env node
/**
 * Every number the repo claims about the live site, derived from the files
 * in evidence/live/ — never typed by hand.
 *
 *   node scripts/live_summary.mjs          # write the generated files
 *   node scripts/live_summary.mjs --check  # fail if any of them is stale (CI)
 *
 * Writes:
 *   evidence/live/summary.json   — the figures, each with the file it came from
 *   docs/LIVE.md                 — the live run record, every claim linked to its proof
 *   README.md                    — the block between <!-- live:start --> and <!-- live:end -->
 *   docs/ACHIEVEMENTS.md         — every feature in plain words, with its calls and screenshots
 *
 * The figures come from the newest proof bundle (what the site's register
 * and audit log said when exported), the receipts (each compared with the
 * recorded benchmark case for the same binding set), and defects.json.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const CHECK = process.argv.includes('--check');
const LIVE = 'evidence/live';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

// ── load ──────────────────────────────────────────────────────────────────
const liveFiles = readdirSync(LIVE).filter((f) => f.endsWith('.json') && f !== 'summary.json').sort();
const docs = liveFiles.map((f) => ({ file: join(LIVE, f), doc: read(join(LIVE, f)) }));
const receipts = docs.filter((d) => d.doc.schema === 'standing-orders/receipt@1')
  .sort((a, b) => a.doc.checkedAt.localeCompare(b.doc.checkedAt));
const bundles = docs.filter((d) => d.doc.schema === 'standing-orders/proof-bundle@1')
  .sort((a, b) => a.doc.exportedAt.localeCompare(b.doc.exportedAt));
const defects = docs.find((d) => d.doc.schema === 'standing-orders/live-defects@1');
if (!bundles.length || !receipts.length || !defects) {
  console.error('live_summary: need at least one proof bundle, one receipt and defects.json in evidence/live/');
  process.exit(1);
}
const packs = readdirSync('evidence').filter((f) => f.endsWith('.json'))
  .map((f) => ({ id: f.replace(/\.json$/, ''), file: join('evidence', f), doc: read(join('evidence', f)) }))
  .filter((p) => p.doc.receipt?.binding);

// ── receipts against the recorded cases ───────────────────────────────────
const bindingKey = (r) => r.binding.map((b) => b.displayId).sort().join(',');
const steps = (r) => r.trace.map((t) => t.step).join(' → ');
const receiptRows = receipts.map(({ file, doc }) => {
  const match = packs.find((p) => bindingKey(p.doc.receipt) === bindingKey(doc));
  const rec = match?.doc.receipt;
  const fields = rec
    ? [
        ['verdict', doc.verdict === rec.verdict],
        ['citation', doc.citing?.displayId === rec.citing?.displayId],
        ['binding set', bindingKey(doc) === bindingKey(rec)],
        ['trace steps', steps(doc) === steps(rec)],
      ]
    : [];
  return {
    file,
    checkedAt: doc.checkedAt,
    verdict: doc.verdict,
    citing: doc.citing?.displayId ?? null,
    binding: doc.binding.map((b) => b.displayId),
    recordedCase: match ? match.file : null,
    fieldsMatching: fields.filter(([, ok]) => ok).length,
    fieldsCompared: fields.length,
  };
});

// ── the newest bundle ─────────────────────────────────────────────────────
const { file: bundleFile, doc: B } = bundles[bundles.length - 1];
const day = B.exportedAt.slice(0, 10);
const scheduled = B.register.filter((r) => r.status === 'active' && r.effective_from.slice(0, 10) > day);
const inForce = B.register.filter((r) => r.status === 'active' && r.effective_from.slice(0, 10) <= day);
const byAction = (a) => B.audit.filter((e) => e.action === a);
const blocks = byAction('block');
const issuesBlocked = [...new Set(blocks.map((e) => e.detail?.issueKey).filter(Boolean))].sort();
const SURFACE = { panel: 'issue panel', 'use-cases': 'console use cases', action: 'Rovo agent / MCP action', workflow: 'workflow gate' };
const surfaces = [...new Set(blocks.map((e) => e.detail?.surface).filter(Boolean))].sort();
const overrides = byAction('override');
const syncs = byAction('mirror-sync');
const pushed = syncs.filter((e) => e.detail?.ok && e.detail?.pushed);
const failed = syncs.filter((e) => e.detail?.ok === false);
const skipped = syncs.filter((e) => e.detail?.skipped);
const agentDrafts = byAction('create').filter((e) => e.actor === 'app' && e.detail?.status === 'draft');
const confirms = byAction('confirm');
const resets = byAction('unseed').filter((e) => e.detail?.reset);
const indexed = (B.mirror?.index?.records ?? []).filter((r) => r.status === 'INDEXED');
const firstEvent = B.audit[B.audit.length - 1]?.ts ?? null;

const summary = {
  schema: 'standing-orders/live-summary@1',
  generatedFrom: [bundleFile, ...receipts.map((r) => r.file), defects.file],
  site: B.site,
  firstEvent,
  latestExport: B.exportedAt,
  bundle: bundleFile,
  register: {
    decisions: B.register.length,
    inForce: inForce.length,
    scheduled: scheduled.map((r) => r.displayId),
    replaced: B.register.filter((r) => r.status === 'superseded').length,
    hiddenFromExporter: B.hiddenCount,
  },
  audit: {
    events: B.audit.length,
    truncated: Boolean(B.auditTruncated),
    blocks: blocks.length,
    issuesBlocked,
    surfaces: surfaces.map((s) => SURFACE[s] ?? s),
    overrides: overrides.length,
    overridesWithReason: overrides.filter((e) => typeof e.detail?.reason === 'string' && e.detail.reason.trim()).length,
    agentDrafts: agentDrafts.map((e) => e.decision),
    confirmedByAPerson: confirms.map((e) => e.decision),
    resets: resets.length,
  },
  mirror: {
    syncs: syncs.length,
    pushed: pushed.length,
    refusedByGraph: failed.length,
    skippedNoConnection: skipped.length,
    indexed: indexed.map((r) => r.displayId),
    indexCheckedAt: B.mirror?.index?.checkedAt ?? null,
  },
  receipts: receiptRows,
  receiptsMatchingRecorded: receiptRows.filter((r) => r.fieldsCompared && r.fieldsMatching === r.fieldsCompared).length,
  defectsFound: defects.doc.defects.length,
  defectsFile: defects.file,
};

// ── every feature, and its proof ─────────────────────────────────────────
// The list is read from the code, so a feature cannot be left off: every
// manifest module and every resolver the frontend can call.
const manifest = parseYaml(readFileSync('manifest.yml', 'utf8')).modules;
const resolverNames = [...readFileSync('src/frontend/resolver.ts', 'utf8').matchAll(/resolver\.define\('([^']+)'/g)].map((m) => m[1]);
const calls = B.calls ?? null; // the call ledger, present from 4.8.0 on
const ledger = (name) => (calls ? calls[name] ?? { count: 0, failures: 0 } : null);
const ev = {
  blocksVia: (surface) => blocks.filter((e) => e.detail?.surface === surface).length,
  action: (a) => byAction(a).length,
};
// What each entry point leaves behind besides its call count — counted from the bundle.
const OTHER = {
  'resolver:runCheck': () => [ev.blocksVia('panel'), 'block from the issue panel'],
  'resolver:runScenario': () => [ev.blocksVia('use-cases'), 'block from the console use cases'],
  'resolver:overrideBlock': () => [ev.action('override'), 'override, with its reason'],
  'resolver:confirmDraft': () => [ev.action('confirm'), 'draft confirmed by a person'],
  'resolver:discardDraft': () => [ev.action('discard'), 'draft discarded'],
  'resolver:supersedeCommitment': () => [ev.action('supersede') - ev.action('override'), 'plain supersession'],
  'resolver:createCommitment': () => [byAction('create').filter((e) => e.actor !== 'app').length, 'decision a person wrote'],
  'resolver:seedStep': () => [ev.action('seed'), 'example-team seed'],
  'resolver:resetExampleDecisions': () => [resets.length, 'reset to the seeded state'],
  'resolver:syncMirrorNow': () => [syncs.length, 'mirror sync on record'],
  'resolver:checkMirrorIndex': () => [B.mirror?.index ? B.mirror.index.records.length : 0, 'index answer from the graph'],
  'resolver:getProofBundle': () => [bundles.length, 'proof bundle committed'],
  'resolver:setAdvisory': () => [ev.action('advisory-on') + ev.action('advisory-off'), 'enforcement switch'],
  'action:check-commitment': () => [ev.blocksVia('action'), 'block from the Rovo agent / MCP action'],
  'action:propose-commitment': () => [agentDrafts.length, 'draft the agent proposed'],
  'workflow:validator': () => [ev.blocksVia('workflow'), 'transition refused, on the record'],
  'trigger:mirror-sync': () => [null, ''],
};
const MODULE_ENTRY = {
  action: (it) => `action:${it.key}`,
  'jira:workflowValidator': () => 'workflow:validator',
  scheduledTrigger: () => 'trigger:mirror-sync',
  'graph:connector': () => 'graph:connection-change',
};
const features = [];
for (const [type, items] of Object.entries(manifest)) {
  if (type === 'function' || type === 'llm') continue;
  for (const it of items) {
    const entry = MODULE_ENTRY[type]?.(it) ?? (it.resolver ? 'resolver:*' : null);
    features.push({ kind: 'module', type, key: it.key, name: String(it.title ?? it.name ?? it.key), entry });
  }
}
for (const r of resolverNames) features.push({ kind: 'resolver', type: 'resolver', key: r, name: r, entry: `resolver:${r}` });
for (const f of features) {
  f.calls = f.entry && f.entry !== 'resolver:*' ? ledger(f.entry) : null;
  const other = OTHER[f.entry]?.();
  f.other = other && other[0] ? { count: other[0], what: other[1] } : null;
  f.provenLive = Boolean((f.calls && f.calls.count > 0) || (f.other && f.other.count > 0));
}
// Calls from an MCP client outside Atlassian, recorded by hand from the client's own output.
const MCP_FILE = 'evidence/live/mcp-2026-12-19.json';
const mcpCalls = existsSync(MCP_FILE) ? read(MCP_FILE).calls ?? [] : [];
// Surfaces with no entry of their own are proven by their resolver calls and their own outputs.
const surfaceProof = {
  'so-issue-panel': blocks.some((e) => e.detail?.surface === 'panel'),
  'so-console': B.audit.some((e) => ['seed', 'unseed', 'confirm', 'mirror-sync'].includes(e.action)),
  'so-capture-agent': agentDrafts.length > 0,
  'so-graph-mirror': indexed.length > 0,
  'so-mcp': mcpCalls.length > 0,
};
for (const f of features) if (f.key in surfaceProof && surfaceProof[f.key]) f.provenLive = true;
// …and what that proof is, in the same "N × what" form as the other entries.
const surfaceOther = {
  'so-issue-panel': [ev.blocksVia('panel'), 'block from the issue panel'],
  'so-console': [B.audit.filter((e) => ['seed', 'unseed', 'confirm', 'discard', 'mirror-sync', 'advisory-on', 'advisory-off'].includes(e.action)).length, 'console action on the record'],
  'so-capture-agent': [agentDrafts.length + ev.blocksVia('action'), 'agent check or draft on the record'],
  'so-graph-mirror': [indexed.length, 'record the graph reports INDEXED'],
  'so-mcp': [mcpCalls.length, 'request from Claude Code over MCP'],
};
for (const f of features) {
  const o = surfaceOther[f.key];
  if (!f.other && o && o[0]) f.other = { count: o[0], what: o[1] };
}
// ── plain words for every feature (docs/features.yaml) ───────────────────
// Words only: the counts above come from the bundle. A feature with no entry,
// an entry for a feature the code does not have, or a missing screenshot
// fails the run — so the Achievements page cannot drift from the code.
const SCREENS = 'evidence/live/screens';
const catalog = parseYaml(readFileSync('docs/features.yaml', 'utf8'));
const plain = new Map();
for (const g of catalog.groups) for (const it of g.features) plain.set(it.key, { ...it, group: g.title });
const problems = [];
for (const f of features) if (!plain.has(f.key)) problems.push(`docs/features.yaml has no entry for ${f.key}`);
for (const k of plain.keys()) if (!features.some((f) => f.key === k)) problems.push(`docs/features.yaml names ${k}, which is not in manifest.yml or the resolver file`);
for (const it of plain.values()) {
  for (const sc of it.screens ?? []) {
    if (!existsSync(join(SCREENS, sc))) problems.push(`${it.key}: screenshot ${sc} is not in ${SCREENS}/`);
    if (!catalog.captions?.[sc]) problems.push(`${it.key}: screenshot ${sc} has no caption`);
  }
  if (it.proof && !existsSync(it.proof)) problems.push(`${it.key}: proof file ${it.proof} does not exist`);
  if ((it.how ?? []).includes('none') && !it.why_not) problems.push(`${it.key}: not run, but no why_not`);
}
if (problems.length) {
  console.error(problems.map((p) => `live_summary: ${p}`).join('\n'));
  process.exit(1);
}
for (const f of features) {
  const it = plain.get(f.key);
  f.plain = {
    group: it.group,
    name: it.name,
    everyday: it.everyday,
    judges: it.judges,
    how: it.how ?? [],
    whyNot: it.why_not ?? null,
    proof: it.proof ?? null,
    note: it.note ?? null,
    screens: (it.screens ?? []).map((sc) => ({ file: `${SCREENS}/${sc}`, caption: catalog.captions[sc] })),
  };
}
summary.features = {
  ledgerInBundle: Boolean(calls),
  total: features.length,
  provenLive: features.filter((f) => f.provenLive).length,
  screenshots: new Set(features.flatMap((f) => f.plain.screens.map((x) => x.file))).size,
  groups: catalog.groups.map((g) => ({ title: g.title, lead: g.lead, keys: g.features.map((it) => it.key) })),
  list: features.map(({ kind, type, key, name, entry, calls: c, other, provenLive, plain: p }) => ({ kind, type, key, name, entry, calls: c, other, provenLive, plain: p })),
};

// ── docs/LIVE.md ──────────────────────────────────────────────────────────
const L = (p, from = 'docs') => `[${p.split('/').pop()}](${from === 'docs' ? '../' : ''}${p})`;
// Pipes are escaped: GitHub reads a bare | inside a table cell as a column break, even in code.
const jq = (expr, p) => `\`jq '${expr.replace(/\|/g, '\\|')}' ${p}\``;
const S = summary;
const liveMd = `# Live run record

<!-- Generated by scripts/live_summary.mjs from evidence/live/ — do not edit by hand. -->

What the app did on a real Atlassian site, **${S.site}**, in the development environment, between
${S.firstEvent} and ${S.latestExport} (UTC). Every figure below is read from a file in
[\`evidence/live/\`](../evidence/live/), exported by the app itself and committed unedited; the
last column is the command that recomputes it. How the files got here:
[\`evidence/live/README.md\`](../evidence/live/README.md).

## The figures

| Claim | Value | Proof | Recompute |
| --- | --- | --- | --- |
| Decisions on the site's register at export | ${S.register.decisions} | ${L(bundleFile)} | ${jq('.register | length', bundleFile)} |
| In force on export day | ${S.register.inForce} | ${L(bundleFile)} | ${jq(`[.register[] | select(.status=="active" and .effective_from <= "${day}")] | length`, bundleFile)} |
| Scheduled, not yet binding | ${S.register.scheduled.join(', ') || 'none'} | ${L(bundleFile)} | ${jq(`[.register[] | select(.status=="active" and .effective_from > "${day}") | .displayId]`, bundleFile)} |
| Replaced, kept on the record | ${S.register.replaced} | ${L(bundleFile)} | ${jq('[.register[] | select(.status=="superseded")] | length', bundleFile)} |
| Audit events | ${S.audit.events}${S.audit.truncated ? ' (newest only)' : ''} | ${L(bundleFile)} | ${jq('.audit | length', bundleFile)} |
| Blocks logged | ${S.audit.blocks} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="block")] | length', bundleFile)} |
| Issues those blocks were on | ${S.audit.issuesBlocked.join(', ')} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="block") | .detail.issueKey // empty] | unique', bundleFile)} |
| Surfaces that blocked | ${S.audit.surfaces.join(', ')} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="block") | .detail.surface] | unique', bundleFile)} |
| Overrides, each with a reason on the record | ${S.audit.overridesWithReason} of ${S.audit.overrides} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="override") | .detail.reason]', bundleFile)} |
| Drafts the Rovo agent proposed | ${S.audit.agentDrafts.join(', ')} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="create" and .actor=="app") | .decision]', bundleFile)} |
| Drafts a person confirmed | ${S.audit.confirmedByAPerson.join(', ') || 'none'} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="confirm") | .decision]', bundleFile)} |
| Mirror syncs: pushed · refused by the graph · skipped | ${S.mirror.pushed} · ${S.mirror.refusedByGraph} · ${S.mirror.skippedNoConnection} | ${L(bundleFile)} | ${jq('[.audit[] | select(.action=="mirror-sync") | .detail]', bundleFile)} |
| Indexed for Rovo Search (the graph's own answer) | ${S.mirror.indexed.join(', ') || 'none'} | ${L(bundleFile)} | ${jq('.mirror.index', bundleFile)} |
| Live receipts identical to the recorded case | ${S.receiptsMatchingRecorded} of ${S.receipts.length} | the receipts below | \`node scripts/live_summary.mjs --check\` |
| Features with proof on file from the site | **${S.features.provenLive} of ${S.features.total}** | the table below | \`node scripts/live_summary.mjs --check\` |
| Defects found by going live, all fixed | ${S.defectsFound} | ${L(defects.file)} | ${jq('.defects | length', defects.file)} |

## Receipts against the recorded benchmark

Matched on the set of decisions that bound the check; compared on verdict, citation, binding set
and every trace step's name. Ids, dates, owners and the site URL differ by design.

| Receipt | Checked (UTC) | Verdict | Citing | Recorded case | Fields identical |
| --- | --- | --- | --- | --- | --- |
${S.receipts.map((r) => `| ${L(r.file)} | ${r.checkedAt} | ${r.verdict} | ${r.citing ?? '—'} | ${r.recordedCase ? L(r.recordedCase) : 'none'} | ${r.fieldsMatching}/${r.fieldsCompared} |`).join('\n')}

## Every feature, and its proof

Read from \`manifest.yml\` and \`src/frontend/resolver.ts\`, so nothing is left off.
**${S.features.provenLive} of ${S.features.total}** have proof on file from the live site.
${S.features.ledgerInBundle ? 'Call counts come from the call ledger in the bundle (every entry point counts its own runs).' : 'This bundle predates the call ledger (version 4.8.0 on), so the calls column is empty; the proof column counts what each feature left on the record.'}

| Feature | Kind | Calls on the site | Other proof in the bundle | Proven live |
| --- | --- | --- | --- | --- |
${S.features.list.map((f) => `| ${f.kind === 'module' ? `**${f.name}** \`${f.key}\`` : `\`${f.key}\``} | ${f.type} | ${f.calls ? `${f.calls.count}${f.calls.failures ? ` (${f.calls.failures} failed)` : ''}` : '—'} | ${f.other ? `${f.other.count} × ${f.other.what}` : '—'} | ${f.provenLive ? '✅' : '⏳ not yet on file'} |`).join('\n')}

## The audit log, newest first

From ${L(bundleFile)}. People appear as \`person\`; the export carries no account ids.

| When (UTC) | Who | What | Decision | Detail |
| --- | --- | --- | --- | --- |
${B.audit.map((e) => {
  const d = e.detail ?? {};
  const bits = [
    d.issueKey ? `on ${e.link ? `[${d.issueKey}](${e.link})` : d.issueKey}` : '',
    d.surface ? `via ${SURFACE[d.surface] ?? d.surface}` : '',
    d.reason ? `reason: “${d.reason}”` : '',
    d.supersededBy ? `→ ${d.supersededBy}` : '',
    d.pushed ? `${d.pushed} pushed` : '',
    d.skipped ? `skipped: ${d.skipped}` : '',
    d.ok === false ? 'refused by the graph' : '',
    d.reset ? `reset, ${d.removed} removed` : '',
  ].filter(Boolean).join(' · ');
  return `| ${e.ts} | ${e.actor} | ${e.action} | ${e.decision ?? '—'} | ${bits || '—'} |`;
}).join('\n')}

## Defects found by going live

Every one passed the local checks first. Write-ups: [FEEDBACK.md](FEEDBACK.md).

${defects.doc.defects.map((d) => `${d.n}. **${d.title}** — ${d.detail}`).join('\n')}
`;

// ── docs/ACHIEVEMENTS.md ──────────────────────────────────────────────────
const HOW = {
  ui: 'clicked in Jira',
  rovo: 'asked in Rovo chat',
  rest: "Jira's own workflow API",
  call: "the console's own request, sent from the signed-in Jira page",
  mcp: 'asked from Claude Code, outside Atlassian, over MCP',
  auto: 'runs by itself on a schedule',
  none: 'not run',
};
const byFeatureKey = new Map(S.features.list.map((f) => [f.key, f]));
const ranLine = (f) => f.provenLive
  ? `✅ ran on the site${f.calls?.count ? ` — ${f.calls.count} call${f.calls.count === 1 ? '' : 's'}` : ''}`
  : '⏳ not shown on the site yet';
const notRun = S.features.list.filter((f) => !f.provenLive);
const achievementsMd = `# Achievements

<!-- Generated by scripts/live_summary.mjs from docs/features.yaml and evidence/live/ — do not edit by hand. -->

Every feature of Standing Orders, in plain words, with its proof from a real Jira site —
**${S.site}**, exported ${S.latestExport} (UTC). Open a feature to see what it does, why it
matters, its name in the code, how many times it ran on the site, and screenshots taken there.

**${S.features.provenLive} of ${S.features.total} features ran on the live site**, with ${S.features.screenshots} screenshots.
${notRun.length ? `Not shown yet: ${notRun.map((f) => `${f.plain.name} (${f.plain.whyNot ?? 'it has not run since the call ledger was added'})`).join('; ')}.` : ''}

Call counts are the app's own call ledger, in ${L(bundleFile)} — recompute one with
${jq('.calls', bundleFile)}. The words come from [features.yaml](features.yaml); the numbers never do.

How a feature was run: ${Object.entries(HOW).map(([k, v]) => `**${k}** — ${v}`).join(' · ')}.

${S.features.groups.map((g) => `## ${g.title}

${g.lead}

${g.keys.map((k) => {
  const f = byFeatureKey.get(k);
  const p = f.plain;
  const proofBits = [
    f.calls?.count ? `${f.calls.count} call${f.calls.count === 1 ? '' : 's'}${f.calls.failures ? ` (${f.calls.failures} refused)` : ''} in the ledger — ${jq(`.calls["${f.entry}"]`, bundleFile)}` : f.calls ? 'no runs in the ledger yet' : '',
    f.other ? `${f.other.count} × ${f.other.what} in the audit log` : '',
    p.proof ? `${L(p.proof)}` : '',
  ].filter(Boolean);
  return `<details>
<summary><b>${p.name}</b> — ${ranLine(f)}</summary>

- **What it is:** ${p.everyday}
- **Why it matters:** ${p.judges}
- **In the code:** \`${f.key}\` (${f.type})${f.entry && f.entry !== 'resolver:*' ? ` · ledger name \`${f.entry}\`` : ''}
- **How it ran here:** ${p.how.map((h) => HOW[h] ?? h).join('; ')}${p.whyNot ? ` — ${p.whyNot}` : ''}
- **Proof:** ${proofBits.length ? proofBits.join(' · ') : 'none on file yet'}
${p.note ? `- **Note:** ${p.note}\n` : ''}${p.screens.map((sc) => `
<a href="../${sc.file}"><img src="../${sc.file}" width="360" alt="${sc.caption.replace(/"/g, '&quot;')}"></a><br><sub>${sc.caption}</sub>
`).join('')}
</details>
`;
}).join('\n')}`).join('\n')}`;

// ── README block ──────────────────────────────────────────────────────────
const badge = (label, value) => `![${label}](https://img.shields.io/badge/${encodeURIComponent(label).replace(/-/g, '--')}-${encodeURIComponent(value).replace(/-/g, '--')}-1f845a)`;
const readmeBlock = `<!-- live:start — generated by scripts/live_summary.mjs; do not edit by hand -->
${badge('live on Jira', `${S.audit.blocks} blocks`)} ${badge('live receipts identical', `${S.receiptsMatchingRecorded}/${S.receipts.length}`)} ${badge('features proven live', `${S.features.provenLive}/${S.features.total}`)}

**Live on a real Jira site** (${S.site.replace(/^https:\/\//, '')}, development, ${S.latestExport.slice(0, 10)}) — the
app's own exports, committed unedited in [\`evidence/live/\`](evidence/live/), every figure
recomputable in [docs/LIVE.md](docs/LIVE.md):

| On the site | |
| --- | --- |
| Blocks logged | **${S.audit.blocks}**, on ${S.audit.issuesBlocked.join(', ')}, from ${S.audit.surfaces.length} surfaces (${S.audit.surfaces.join(', ')}) |
| Live receipts identical to the recorded case | **${S.receiptsMatchingRecorded} of ${S.receipts.length}** — verdict, citation, binding set, every trace step |
| Rovo agent drafts → confirmed by a person | ${S.audit.agentDrafts.length} → ${S.audit.confirmedByAPerson.length} (${S.audit.confirmedByAPerson.join(', ') || 'none'}) |
| Overrides, each with its reason on the record | **${S.audit.overridesWithReason} of ${S.audit.overrides}** |
| Found through Rovo Search (graph says \`INDEXED\`) | ${S.mirror.indexed.join(', ') || 'none'} |
| Register at export | ${S.register.decisions} decisions — ${S.register.inForce} in force, ${S.register.scheduled.length} scheduled, ${S.register.replaced} replaced |
| Features with proof on file from the site | **${S.features.provenLive} of ${S.features.total}** — [feature by feature, with screenshots](docs/ACHIEVEMENTS.md) |
| Defects found by going live, all fixed | **${S.defectsFound}** — [list](docs/LIVE.md#defects-found-by-going-live) |
<!-- live:end -->`;

const readme = readFileSync('README.md', 'utf8');
const re = /<!-- live:start[\s\S]*?<!-- live:end -->/;
if (!re.test(readme)) {
  console.error('live_summary: README.md has no <!-- live:start --> … <!-- live:end --> block');
  process.exit(1);
}
const outputs = [
  ['evidence/live/summary.json', JSON.stringify(summary, null, 2) + '\n'],
  ['docs/LIVE.md', liveMd],
  ['README.md', readme.replace(re, readmeBlock)],
  ['docs/ACHIEVEMENTS.md', achievementsMd],
];

let stale = 0;
for (const [path, text] of outputs) {
  let current = null;
  try { current = readFileSync(path, 'utf8'); } catch { /* new file */ }
  if (current === text) continue;
  if (CHECK) { console.error(`stale: ${path} — run node scripts/live_summary.mjs`); stale++; }
  else writeFileSync(path, text);
}
if (CHECK && stale) process.exit(1);
console.log(`live ok — ${S.audit.blocks} blocks, ${S.receiptsMatchingRecorded}/${S.receipts.length} receipts identical, ${S.defectsFound} defects, from ${S.generatedFrom.length} files`);
