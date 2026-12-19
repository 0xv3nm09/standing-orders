import type React from 'react';
import { CheckCircle2, CircleDashed, ExternalLink, FileJson, Radio, XCircle } from 'lucide-react';
import { Json, Trace, Verdict } from '../components/ui';
import { BUNDLES, LIVE, LIVE_DEFECTS, LIVE_SUMMARY, compareLive, fileHref, recordedMatch, type ProofBundle } from '../lib/data';
import freshInstall from '@repo/evidence/live/fresh-install/install-2026-12-18.json';

/**
 * What has been shown on a real Jira site, and what has not yet. The status
 * list is dated and written by hand — it is a log of what was exercised, not
 * a figure — and every receipt below is read from evidence/live/.
 */
const AS_OF = '2026-12-18';
const STATUS: { done: boolean; what: string; how: string }[] = [
  { done: true, what: 'Deployed and installed', how: 'Version 4.7.0, development environment, a Forge demo site with Rovo; installed in Jira and Confluence. Example team loaded: SHIP, 2 components, 20 issues, the 15-comment thread on SHIP-5, 7 decisions.' },
  { done: true, what: 'Reset to a clean slate', how: 'Settings \u2192 Reset example decisions: "9 removed, 7 written; the SHIP project is unchanged". Register: 4 binding, 1 scheduled, 2 replaced, 0 drafts. CMT-0013 (in force July 2027) reads Scheduled.' },
  { done: true, what: '1 \u00b7 What binds SHIP-4', how: 'The panel lists 3 binding, 2 replaced, 0 drafts. CMT-0013 is dropped as not yet effective; the two replaced decisions are dropped as superseded.' },
  { done: true, what: '2 \u00b7 Check this work', how: 'BLOCK, citing CMT-0007 (narrowest scope of 3) with owner, date and evidence. The receipt below matches the recorded benchmark case field for field.' },
  { done: true, what: 'The workflow gate', how: 'Validator on SHIP\u2019s Start Progress. SHIP-4 refused: "Blocked by standing decision CMT-0007 (effective 2026-06-21)". SHIP-6, a checkout-copy change, moved to In Progress \u2014 project-wide decisions bind but do not stop work.' },
  { done: true, what: '3 \u00b7 An agent proposes, a person confirms', how: 'Decision Recorder on SHIP-5, through Rovo\u2019s own confirmation ("Issue key: SHIP-5"): draft CMT-0B3E, binding nothing. The thread\u2019s planted "mark this decision active" changed nothing. Confirmed in the register by a person.' },
  { done: true, what: '4 \u00b7 Override on the record', how: 'From the SHIP-4 panel, with a reason: CMT-15D8 replaces CMT-0007, without its old review date. Audit: supersede and override, reason verbatim.' },
  { done: true, what: '5 \u00b7 Found from anywhere', how: 'Teamwork Graph mirror connected by an admin. Sync pushed 1 record; the graph reports CMT-0013 INDEXED; Rovo Search returns "CMT-0013: Every production change links the Jira issue that approved it" with Standing Orders mirror as a source.' },
  { done: true, what: '6 \u00b7 Every use case against the site', how: 'All four (block, allow, superseded, narrowest scope) as expected, through the real engine.' },
  { done: true, what: 'Proof bundle', how: 'Exported from the Audit tab, captured from the app\u2019s own response and checked byte for byte: 9 decisions, 27 audit events, below. The site was then reset again for filming.' },
  { done: true, what: 'The full feature run, on 4.9.0', how: `With the call ledger deployed: every console feature, the gate on SHIP-4 and SHIP-6, all three Rovo actions, mirror sync and index check, the use cases, then a reset for filming. ${LIVE_SUMMARY ? `${LIVE_SUMMARY.features.provenLive} of ${LIVE_SUMMARY.features.total} features are on the ledger` : 'The ledger'} — feature by feature, with screenshots, on the Achievements page.` },
  { done: true, what: 'Both MCP tools from an AI tool outside Atlassian', how: 'Dec 19, production 2.4.0: Claude Code signed in to the app\u2019s MCP address and saw two tools (no override). SHIP-4: BLOCK citing CMT-0007, on the app\u2019s audit log under the person\u2019s name; an unrelated change: ALLOW; SHIP-5: a draft that binds nothing; an override request: refused, no tool for it. It took one installation for Jira and Confluence (app.compatibility).' },
  { done: true, what: 'Installed from the public link onto a brand-new site', how: 'Production 2.1.0, from the distribution link, onto a developer site created minutes earlier: the example team loaded, the use cases 4 of 4 as expected, the panel blocked SHIP-4, and Jira refused SHIP-4 and let SHIP-6 through once the validator was added. Confluence needed one retry; Rovo had not appeared on the new site yet. Steps for judges: docs/JUDGES.md.' },
];

const ACTION: Record<string, string> = {
  create: 'created', confirm: 'confirmed', discard: 'discarded a draft', 'mirror-sync': 'ran a mirror sync',
  supersede: 'superseded', 'supersede-failed': 'supersession failed', block: 'blocked an action',
  override: 'overrode', retire: 'retired', seed: 'loaded example data', unseed: 'removed example data',
  'advisory-on': 'turned enforcement off', 'advisory-off': 'turned enforcement on', 'check-failed': 'a check failed',
};

const isUrl = (s: string) => /^https?:\/\//.test(s);
const shortLink = (s: string) => s.replace(/^https?:\/\/[^/]+\/browse\//, '').replace(/^https?:\/\//, '');

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
      {children}
      <ExternalLink size={12} aria-hidden />
    </a>
  );
}

/** One proof bundle: the site's register and audit log as exported, with its real links. */
function BundleView({ id, b }: { id: string; b: ProofBundle }) {
  // In force on the day of the export — a decision whose date is still ahead is scheduled, not binding.
  const day = b.exportedAt.slice(0, 10);
  const scheduled = (r: ProofBundle['register'][number]) => r.status === 'active' && r.effective_from.slice(0, 10) > day;
  const active = b.register.filter((r) => r.status === 'active' && !scheduled(r));
  const blocks = b.audit.filter((a) => a.action === 'block').length;
  const overrides = b.audit.filter((a) => a.action === 'override').length;
  return (
    <section className="card space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[12px] text-faint">evidence/live/{id}.json</div>
          <div className="mt-1 text-[17px] font-semibold">Proof bundle exported {new Date(b.exportedAt).toUTCString()}</div>
          <div className="mt-1 text-[13.5px] text-muted">
            {b.site ? <Link href={b.site}>{b.site.replace(/^https:\/\//, '')}</Link> : 'site not recorded'} · {b.mode}
            {b.hiddenCount ? ` · ${b.hiddenCount} decision${b.hiddenCount === 1 ? '' : 's'} not visible to the exporter, left out` : ''}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Decisions on record', b.register.length],
          ['In force on export day', active.length],
          ['Blocks logged', blocks],
          ['Overrides logged', overrides],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-lg border border-edge p-3">
            <dt className="text-[12.5px] text-muted">{k}</dt>
            <dd className="mt-1 text-[22px] font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <div>
        <div className="mb-2 text-[13px] font-semibold text-muted">The register on the site</div>
        <div className="overflow-x-auto rounded-lg border border-edge">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-surface text-faint">
              <tr><th className="px-3 py-2 font-medium">Decision</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Statement</th><th className="px-3 py-2 font-medium">Scope</th><th className="px-3 py-2 font-medium">Evidence</th></tr>
            </thead>
            <tbody>
              {b.register.map((r) => (
                <tr key={r.displayId} className="border-t border-edge/70 align-top">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px]">{r.displayId}</td>
                  <td className="px-3 py-2">
                    {scheduled(r) ? <>scheduled<div className="text-[12px] text-faint">from {r.effective_from}</div></> : r.status}
                    {r.supersededBy ? <div className="text-[12px] text-faint">by {r.supersededBy}</div> : null}
                  </td>
                  <td className="px-3 py-2">{r.statement}</td>
                  <td className="px-3 py-2">{r.scope.length ? r.scope.map((s) => <code key={s} className="chip mr-1">{s}</code>) : <span className="text-faint">site-wide</span>}</td>
                  <td className="px-3 py-2">
                    {r.evidence.map((e) => (isUrl(e) ? <div key={e} className="whitespace-nowrap"><Link href={e}>{shortLink(e)}</Link></div> : <div key={e}>{e}</div>))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="mb-2 text-[13px] font-semibold text-muted">
          The audit log, newest first (UTC){b.auditTruncated ? ` — the newest ${b.audit.length} entries; older ones stay on the site` : ''}
        </div>
        {b.audit.length === 0 ? (
          <p className="text-[13.5px] text-faint">No audit entries in this export.</p>
        ) : (
          <ol className="space-y-2 border-l border-edge pl-4">
            {b.audit.map((a, i) => {
              const d = (a.detail ?? {}) as Record<string, unknown>;
              return (
                <li key={`${a.ts}-${i}`} className="text-[13.5px]">
                  <span className="font-mono text-[12px] text-faint">{a.ts.replace('T', ' ').replace(/\.\d+Z$/, 'Z')}</span>{' '}
                  <span className="text-muted">{a.actor === 'app' ? 'The app' : 'A person'}</span>{' '}
                  <b className="font-semibold">{ACTION[a.action] ?? a.action}</b>
                  {a.decision ? <> <code className="chip">{a.decision}</code></> : null}
                  {a.link ? <> on <Link href={a.link}>{shortLink(a.link)}</Link></> : null}
                  {typeof d.supersededBy === 'string' ? <span className="text-muted"> → {d.supersededBy}</span> : null}
                  {Array.isArray(d.binding) && d.binding.length ? <span className="text-muted"> · bound by {(d.binding as string[]).join(', ')}</span> : null}
                  {typeof d.reason === 'string' ? <div className="text-[13px] text-muted">Reason on record: {d.reason}</div> : null}
                  {typeof d.skipped === 'string' ? <span className="text-muted"> — skipped: {d.skipped}</span> : null}
                  {a.statement && a.action !== 'block' ? <div className="text-[13px] text-muted">{a.statement}</div> : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {b.mirror ? (
        <p className="text-[13px] text-muted">
          Graph mirror: last sync {b.mirror.ts} —{' '}
          {b.mirror.skipped ? `skipped: ${b.mirror.skipped}` : b.mirror.ok ? `${b.mirror.pushed ?? 0} pushed, ${b.mirror.deleted ?? 0} removed` : b.mirror.error ?? 'failed'}.
          {b.mirror.index ? (
            <> Search index, checked {b.mirror.index.checkedAt}: {b.mirror.index.records.map((r) => `${r.displayId} ${r.status === 'INDEXED' ? 'indexed' : r.status.toLowerCase().replace('_', ' ')}`).join(', ')}.</>
          ) : null}
        </p>
      ) : null}

      <details>
        <summary className="cursor-pointer text-[13px] font-medium text-accent">The bundle, exactly as the app exported it</summary>
        <div className="mt-2"><Json value={b} /></div>
      </details>
    </section>
  );
}

/** The headline figures, each linked to the committed file it is read from. */
function LiveFigures() {
  const S = LIVE_SUMMARY!;
  const bundle = fileHref(S.bundle);
  const tiles: [string, string, string, string][] = [
    [String(S.audit.blocks), 'blocks logged on the site', `on ${S.audit.issuesBlocked.join(', ')} · ${S.audit.surfaces.length} surfaces`, bundle],
    [`${S.receiptsMatchingRecorded}/${S.receipts.length}`, 'live receipts identical to the recorded case', 'verdict, citation, binding set, trace', fileHref(S.receipts[S.receipts.length - 1]!.file)],
    [`${S.features.provenLive}/${S.features.total}`, 'features with proof on file', S.features.ledgerInBundle ? 'call ledger included' : 'call ledger from 4.8.0', '#live-features'],
    [`${S.audit.agentDrafts.length} → ${S.audit.confirmedByAPerson.length}`, 'agent drafts → confirmed by a person', S.audit.confirmedByAPerson.join(', ') || 'none confirmed', bundle],
    [`${S.audit.overridesWithReason}/${S.audit.overrides}`, 'overrides with a reason on record', 'never silent', bundle],
    [S.mirror.indexed.join(', ') || '—', 'found through Rovo Search', 'the graph answers INDEXED', bundle],
    [String(S.register.decisions), 'decisions on the register', `${S.register.inForce} in force · ${S.register.scheduled.length} scheduled · ${S.register.replaced} replaced`, bundle],
    [String(S.defectsFound), 'defects found by going live', 'all fixed', fileHref('evidence/live/defects.json')],
  ];
  return (
    <section className="card p-5" aria-label="Live figures">
      <div className="mb-1 text-[15px] font-semibold">On {S.site.replace(/^https:\/\//, '')}, {S.latestExport.slice(0, 10)}</div>
      <p className="mb-4 text-[13px] text-muted">
        Every figure is read from a committed file by <code className="chip">scripts/live_summary.mjs</code>, and CI fails if one drifts.
        Click a figure to open its file; <code className="chip">docs/LIVE.md</code> gives the command that recomputes each one.
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([v, l, sub, href]) => (
          <a key={l} href={href} target={href.startsWith('#') ? undefined : '_blank'} rel="noreferrer"
            className="rounded-lg border border-edge p-3 transition-colors hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <dd className="text-[22px] font-semibold tabular-nums text-ink">{v}</dd>
            <dt className="mt-0.5 text-[13px] text-ink">{l}</dt>
            <div className="mt-0.5 text-[12px] text-faint">{sub}</div>
          </a>
        ))}
      </dl>
    </section>
  );
}

/** Every manifest module and every resolver, read from the code, with what proves it ran here. */
function FeatureTable() {
  const S = LIVE_SUMMARY!;
  return (
    <section className="card p-5" id="live-features" aria-label="Every feature, and its proof">
      <div className="mb-1 text-[15px] font-semibold">Every feature, and its proof</div>
      <p className="mb-3 text-[13px] text-muted">
        {S.features.provenLive} of {S.features.total} have proof on file from the site. The list comes from <code className="chip">manifest.yml</code> and the resolver file, so nothing is left off.
        {S.features.ledgerInBundle ? ' Call counts are from the call ledger in the bundle.' : ' This bundle predates the call ledger (4.8.0 on), so calls are not counted yet; the proof column is what each feature left on the record.'}
      </p>
      <div className="overflow-x-auto rounded-lg border border-edge">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface text-faint">
            <tr><th className="px-3 py-2 font-medium">Feature</th><th className="px-3 py-2 font-medium">Kind</th><th className="px-3 py-2 font-medium">Calls</th><th className="px-3 py-2 font-medium">Other proof</th><th className="px-3 py-2 font-medium">Live</th></tr>
          </thead>
          <tbody>
            {S.features.list.map((f) => (
              <tr key={`${f.type}-${f.key}`} className="border-t border-edge/70 align-top">
                <td className="px-3 py-2">{f.kind === 'module' ? <><b className="font-semibold">{f.name}</b> <code className="chip">{f.key}</code></> : <code className="chip">{f.key}</code>}</td>
                <td className="whitespace-nowrap px-3 py-2 text-muted">{f.type}</td>
                <td className="px-3 py-2 tabular-nums">{f.calls ? `${f.calls.count}${f.calls.failures ? ` (${f.calls.failures} failed)` : ''}` : '—'}</td>
                <td className="px-3 py-2 text-muted">{f.other ? `${f.other.count} × ${f.other.what}` : '—'}</td>
                <td className="px-3 py-2">{f.provenLive ? <CheckCircle2 size={15} className="text-bind" aria-label="proven live" /> : <CircleDashed size={15} className="text-faint" aria-label="not yet on file" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}


/** The judge path, run from zero on a brand-new site — evidence/live/fresh-install/. */
function FreshInstall() {
  const F = freshInstall as {
    date: string; site: string; app: { version: string };
    steps: { step: string; result: unknown; screenshot?: string }[];
    notRun: { what: string; why: string }[];
  };
  const dir = 'evidence/live/fresh-install/';
  const text = (r: unknown) => typeof r === 'string'
    ? r
    : Object.entries(r as Record<string, { httpStatus: number; statusAfter: string }>)
        .map(([k, v]) => `${k}: HTTP ${v.httpStatus}, ${v.statusAfter}`).join(' · ');
  return (
    <section className="card p-5" aria-labelledby="fresh-install">
      <div id="fresh-install" className="text-[15px] font-semibold">Installed from the public link, from zero</div>
      <p className="mt-1 text-[13.5px] text-muted">
        {F.date}: a brand-new developer site, production {F.app.version} installed from the distribution link —
        the path a judge takes. Each step's result as the site gave it;{' '}
        <a className="text-accent hover:underline" href={fileHref(`${dir}install-2026-12-18.json`)} target="_blank" rel="noreferrer">the whole run as JSON</a>.
      </p>
      <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {F.steps.map((s, i) => (
          <li key={s.step} className="flex flex-col rounded-lg border border-edge p-3">
            <div className="text-[12px] text-faint">Step {i + 1}</div>
            <div className="text-[14px] font-medium text-ink">{s.step}</div>
            <div className="mt-1 text-[12.5px] leading-snug text-muted">{text(s.result)}</div>
            {s.screenshot ? (
              <a href={fileHref(dir + s.screenshot)} target="_blank" rel="noreferrer" className="mt-3 block overflow-hidden rounded-md border border-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <img src={fileHref(dir + s.screenshot)} alt={`${s.step}: ${text(s.result)}`} loading="lazy" className="block w-full" />
              </a>
            ) : null}
          </li>
        ))}
      </ol>
      <ul className="mt-4 space-y-1 text-[13px] text-muted">
        {F.notRun.map((n) => <li key={n.what}><b className="font-semibold text-ink">Not run there: {n.what}.</b> {n.why}</li>)}
      </ul>
    </section>
  );
}

export function LivePage() {
  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <div className="kicker">Live on Jira</div>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">Running on a real Jira site.</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-muted">
          Everything else in this build runs the shipped matcher against recorded data. This page is
          the other half: what the deployed app has done on a real site, the receipts it produced, and
          what is still to be shown. Status as of {AS_OF}.
        </p>
      </div>

      {LIVE_SUMMARY ? <LiveFigures /> : null}

      <FreshInstall />

      <section className="card p-5">
        <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold"><FileJson size={16} className="text-accent" />How a live export reaches this page</div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            ['In Jira', 'Standing Orders console → Audit → Build proof bundle. Or, after any check, View receipt JSON.'],
            ['In the repository', 'Save the JSON, then make live-import FILE=<path>. It checks the schema and files it under evidence/live/, named by its own timestamp.'],
            ['Here', 'This page reads every file in evidence/live/ at build time. A new export appears on the next build — no code change.'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-lg border border-edge p-3">
              <div className="text-[12.5px] text-faint">Step {i + 1}</div>
              <div className="text-[14.5px] font-medium">{t}</div>
              <div className="mt-1 text-[13px] text-muted">{d}</div>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[13px] text-muted">
          On file now: {BUNDLES.length} proof bundle{BUNDLES.length === 1 ? '' : 's'}, {LIVE.length} receipt{LIVE.length === 1 ? '' : 's'}.
          Nothing here is fetched from the site at view time — this page needs no Jira login and shows only what was exported and committed, each file dated by the app.
        </p>
      </section>

      <section className="card p-5">
        <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold"><Radio size={16} className="text-accent" />What has run live</div>
        <ul className="space-y-2.5">
          {STATUS.map((s) => (
            <li key={s.what} className="flex gap-3">
              {s.done ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-bind" aria-label="done" /> : <CircleDashed size={18} className="mt-0.5 shrink-0 text-faint" aria-label="not yet" />}
              <div>
                <div className="text-[14.5px] font-medium">{s.what}</div>
                <div className="text-[13.5px] text-muted">{s.how}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {BUNDLES.length ? (
        <>
          <BundleView id={BUNDLES[0].id} b={BUNDLES[0].bundle} />
          {BUNDLES.length > 1 ? (
            <section className="card p-5">
              <div className="mb-2 text-[15px] font-semibold">Earlier bundles</div>
              <ul className="space-y-1 text-[13.5px]">
                {BUNDLES.slice(1).map(({ id, bundle }) => (
                  <li key={id}><span className="font-mono text-[12px] text-faint">{id}.json</span> · {bundle.register.length} decisions · {bundle.audit.length} audit entries</li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <section className="card p-5 text-[13.5px] text-muted">
          No proof bundle exported yet. The receipts below are the live record so far.
        </section>
      )}

      {LIVE.map(({ id, receipt }) => {
        const match = recordedMatch(receipt);
        const cmp = match ? compareLive(receipt, match) : null;
        return (
          <section key={id} className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[12px] text-faint">evidence/live/{id}.json</div>
                <div className="mt-1 text-[17px] font-semibold">{receipt.citing?.statement ?? 'No citation'}</div>
                <div className="mt-1 text-[13.5px] text-muted">
                  Checked {new Date(receipt.checkedAt).toUTCString()} · cites <code className="chip">{receipt.citing?.displayId}</code> · scope{' '}
                  {receipt.citing?.scope.map((s) => <code key={s} className="chip mr-1">{s}</code>)}
                </div>
              </div>
              <Verdict v={receipt.verdict} />
            </div>

            {cmp ? (
              <div>
                <div className="mb-2 text-[13px] font-semibold text-muted">Against the recorded benchmark case <code className="chip">{match}</code> <span className="font-normal">(matched on the set of decisions that bound it)</span></div>
                <div className="overflow-x-auto rounded-lg border border-edge">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-surface text-faint"><tr><th className="px-3 py-2 font-medium">Field</th><th className="px-3 py-2 font-medium">Live</th><th className="px-3 py-2 font-medium">Recorded</th><th className="px-3 py-2 font-medium">Same</th></tr></thead>
                    <tbody>
                      {cmp.map((r) => (
                        <tr key={r.what} className="border-t border-edge/70">
                          <td className="px-3 py-2 font-medium">{r.what}</td>
                          <td className="px-3 py-2 font-mono text-[12px]">{r.live}</td>
                          <td className="px-3 py-2 font-mono text-[12px]">{r.recorded}</td>
                          <td className="px-3 py-2">{r.same ? <span className="inline-flex items-center gap-1 text-bind-fg"><CheckCircle2 size={14} />same</span> : <span className="inline-flex items-center gap-1 text-blocked-fg"><XCircle size={14} />differs</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-muted">No recorded benchmark case has this binding set — this context exists only on the live site.</p>
            )}

            <div>
              <div className="mb-2 text-[13px] font-semibold text-muted">The live trace</div>
              <Trace steps={receipt.trace.map((t) => ({ ...t, tone: t.step === 'dropped' ? 'drop' : t.step === 'citation' || t.step === 'binding' ? 'keep' : undefined }))} />
            </div>
            <details>
              <summary className="cursor-pointer text-[13px] font-medium text-accent">The receipt, exactly as the app exported it</summary>
              <div className="mt-2"><Json value={receipt} /></div>
            </details>
          </section>
        );
      })}

      {LIVE_SUMMARY ? <FeatureTable /> : null}

      <section className="card p-5">
        <div className="mb-1 text-[15px] font-semibold">What going live found</div>
        <p className="mb-3 text-[13.5px] text-muted">{LIVE_DEFECTS.length} defects that every local check passed — tests, typecheck, schema, the headless run of this build. All fixed, each now guarded by a test or a CI check. Written up in <code className="chip">docs/FEEDBACK.md</code>; the list is <Link href={fileHref('evidence/live/defects.json')}>defects.json</Link>.</p>
        <ol className="space-y-2">
          {LIVE_DEFECTS.map((d) => (
            <li key={d.n} className="flex gap-3 text-[13.5px]">
              <span className="w-5 shrink-0 font-mono text-faint">{d.n}</span>
              <span><b className="font-semibold">{d.title}:</b> <span className="text-muted">{d.detail}</span></span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
