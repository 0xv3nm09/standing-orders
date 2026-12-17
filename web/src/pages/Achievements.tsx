import { CheckCircle2, ChevronDown, CircleDashed, ExternalLink } from 'lucide-react';
import { LIVE_DEFECTS, LIVE_SUMMARY, fileHref, type LiveFeature } from '../lib/data';

/**
 * Every feature, in plain words, with its proof from the live site. The words
 * come from docs/features.yaml; every count, date and "ran on the site" mark
 * comes from evidence/live/summary.json, which scripts/live_summary.mjs derives
 * from the app's own exported proof bundle. Nothing on this page is typed in.
 */
const HOW: Record<string, string> = {
  ui: 'Clicked in Jira',
  rovo: 'Asked in Rovo chat',
  rest: "Jira's own workflow API",
  call: "The console's own request, sent from the signed-in Jira page",
  auto: 'Runs by itself on a schedule',
  none: 'Not run',
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9.5rem_1fr] sm:gap-3">
      <dt className="text-[12.5px] font-medium text-faint">{label}</dt>
      <dd className="text-[13.5px] leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

function FeatureRow({ f, bundle }: { f: LiveFeature; bundle: string }) {
  const p = f.plain;
  const calls = f.calls?.count ?? 0;
  return (
    <details className="group rounded-lg border border-edge bg-raised open:shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        {f.provenLive
          ? <CheckCircle2 size={17} className="shrink-0 text-bind" aria-label="ran on the live site" />
          : <CircleDashed size={17} className="shrink-0 text-faint" aria-label="not shown on the live site yet" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold text-ink">{p.name}</span>
          <span className="block truncate text-[12.5px] text-muted">{p.everyday}</span>
        </span>
        <span className="hidden shrink-0 text-right text-[12px] tabular-nums text-muted sm:block">
          {f.provenLive ? (calls ? `ran ${calls}×` : 'ran') : 'not yet'}
          {p.screens.length ? <span className="block text-faint">{p.screens.length} screenshot{p.screens.length === 1 ? '' : 's'}</span> : null}
        </span>
        <ChevronDown size={16} className="shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <div className="border-t border-edge/70 px-4 pb-4 pt-3">
        <dl className="space-y-2.5">
          <Fact label="What it is">{p.everyday}</Fact>
          <Fact label="Why it matters">{p.judges}</Fact>
          <Fact label="In the code">
            <code className="chip">{f.key}</code> <span className="text-muted">{f.type}</span>
            {f.entry && f.entry !== 'resolver:*' ? <> · ledger <code className="chip">{f.entry}</code></> : null}
          </Fact>
          <Fact label="How it ran here">
            {p.how.map((h) => HOW[h] ?? h).join(' · ')}
            {p.whyNot ? <span className="text-muted"> — {p.whyNot}</span> : null}
          </Fact>
          <Fact label="Proof">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {f.calls?.count ? (
                <a className="inline-flex items-center gap-1 text-accent hover:underline" href={fileHref(bundle)} target="_blank" rel="noreferrer">
                  {f.calls.count} call{f.calls.count === 1 ? '' : 's'} in the ledger{f.calls.failures ? ` (${f.calls.failures} refused)` : ''}
                  <ExternalLink size={12} aria-hidden />
                </a>
              ) : f.calls ? <span className="text-muted">no runs in the ledger yet</span> : null}
              {f.other ? <span>{f.other.count} × {f.other.what}</span> : null}
              {p.proof ? (
                <a className="inline-flex items-center gap-1 text-accent hover:underline" href={fileHref(p.proof)} target="_blank" rel="noreferrer">
                  {p.proof.split('/').pop()}
                  <ExternalLink size={12} aria-hidden />
                </a>
              ) : null}
              {!f.calls?.count && !f.other && !p.proof ? <span className="text-muted">none on file yet</span> : null}
            </span>
          </Fact>
          {p.note ? <Fact label="Note">{p.note}</Fact> : null}
        </dl>

        {p.screens.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {p.screens.map((sc) => (
              <figure key={sc.file} className="m-0">
                <a href={fileHref(sc.file)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <img src={fileHref(sc.file)} alt={sc.caption} loading="lazy" className="block w-full" />
                </a>
                <figcaption className="mt-1.5 text-[12px] leading-snug text-muted">{sc.caption}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </div>
    </details>
  );
}

export function AchievementsPage() {
  const S = LIVE_SUMMARY;
  if (!S) return <p className="text-muted">No live summary in evidence/live/ yet.</p>;
  const byKey = new Map(S.features.list.map((f) => [f.key, f]));
  const totalCalls = S.features.list.reduce((n, f) => n + (f.calls?.count ?? 0), 0);
  const notYet = S.features.list.filter((f) => !f.provenLive);
  const tiles: [string, string][] = [
    [`${S.features.provenLive} of ${S.features.total}`, 'features ran on the live site'],
    [String(totalCalls), 'calls counted by the app itself'],
    [String(S.features.screenshots), 'screenshots taken on the site'],
    [String(LIVE_DEFECTS.length), 'defects found by going live, all fixed'],
  ];
  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <div className="kicker">Achievements</div>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">Every feature, run on a real Jira site.</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-muted">
          Open a feature to read what it does in one sentence, why it matters, its name in the code, how many
          times it ran on <b className="font-semibold text-ink">{S.site.replace(/^https:\/\//, '')}</b>, and screenshots taken there.
          The counts are the app's own call ledger, exported {S.latestExport.slice(0, 16).replace('T', ' ')} UTC.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([v, l]) => (
          <div key={l} className="card p-4">
            <dd className="text-[24px] font-semibold tabular-nums text-ink">{v}</dd>
            <dt className="mt-0.5 text-[13px] text-muted">{l}</dt>
          </div>
        ))}
      </dl>

      {S.features.groups.map((g) => (
        <section key={g.title} aria-labelledby={`g-${g.title}`}>
          <h2 id={`g-${g.title}`} className="text-[19px] font-semibold text-ink">{g.title}</h2>
          <p className="mb-3 mt-1 text-[13.5px] text-muted">{g.lead}</p>
          <div className="space-y-2">
            {g.keys.map((k) => {
              const f = byKey.get(k);
              return f ? <FeatureRow key={k} f={f} bundle={S.bundle} /> : null;
            })}
          </div>
        </section>
      ))}

      <section className="card-flat p-5">
        <div className="text-[15px] font-semibold">Not shown on the site yet</div>
        <ul className="mt-2 space-y-1.5 text-[13.5px] text-muted">
          {notYet.map((f) => (
            <li key={f.key}><b className="font-semibold text-ink">{f.plain.name}</b> — {f.plain.whyNot ?? 'it has not run since the call ledger was added'}.</li>
          ))}
        </ul>
        <p className="mt-3 text-[12.5px] text-faint">
          Words: <code className="chip">docs/features.yaml</code>. Numbers: <code className="chip">evidence/live/summary.json</code>, rebuilt by{' '}
          <code className="chip">scripts/live_summary.mjs</code>; CI fails if a feature in the code has no entry, or a screenshot is missing.
        </p>
      </section>
    </div>
  );
}
