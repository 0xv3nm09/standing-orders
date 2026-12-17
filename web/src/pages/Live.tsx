import { CheckCircle2, CircleDashed, Radio, XCircle } from 'lucide-react';
import { Json, Trace, Verdict } from '../components/ui';
import { LIVE, compareLive } from '../lib/data';

/**
 * What has been shown on a real Jira site, and what has not yet. The status
 * list is dated and written by hand — it is a log of what was exercised, not
 * a figure — and every receipt below is read from evidence/live/.
 */
const AS_OF = '2026-12-17';
const STATUS: { done: boolean; what: string; how: string }[] = [
  { done: true, what: 'Registered, deployed and installed', how: 'Development environment, Forge demo site with Rovo; installed in Jira and Confluence.' },
  { done: true, what: 'Example team loaded from the console', how: 'SHIP project, 2 components, 20 issues, the 15-comment thread on SHIP-5, 7 decisions.' },
  { done: true, what: 'Issue panel check on SHIP-4', how: 'BLOCK, citing CMT-0007 with owner, date and evidence. Receipt below.' },
  { done: true, what: 'Override on the record', how: 'An empty reason is refused; with a reason, a new decision replaced CMT-0007 and the next check cites it.' },
  { done: false, what: 'Register console after seeding', how: 'Fix for a render crash deployed; re-test pending.' },
  { done: false, what: 'Rovo agent, MCP tool, workflow gate, graph mirror', how: 'Not yet exercised on the live site.' },
];

const FOUND = [
  ['Bundling', 'the build config told TypeScript to emit nothing, so the first deploy could not package the app.'],
  ['Every screen crashed on load', 'UI Kit compiles JSX to React.createElement and no file imported React.'],
  ['The seed failed at step one', 'Jira returned 415: the requests carried JSON without saying so.'],
  ['A retired Jira endpoint', '/rest/api/3/search now answers 410 Gone; the permission check and the seed used it.'],
  ['Two missing scopes', 'creating components needs manage:jira-project; the Confluence space probe needs read:space:confluence.'],
  ['The console went blank after seeding', 'a hook declared below an early return (React error #310).'],
  ['Overrides read as fresh refusals', 'and inherited the overridden decision\u2019s review date.'],
];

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

      {LIVE.map(({ id, receipt }) => {
        const cmp = compareLive(receipt, 'blocked-by-june-decision');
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
                <div className="mb-2 text-[13px] font-semibold text-muted">Against the recorded benchmark case <code className="chip">blocked-by-june-decision</code></div>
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
            ) : null}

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

      <section className="card p-5">
        <div className="mb-1 text-[15px] font-semibold">What going live found</div>
        <p className="mb-3 text-[13.5px] text-muted">Seven defects that every local check passed — tests, typecheck, schema, the headless run of this build. All fixed, each now guarded by a test or a CI check. Written up in <code className="chip">docs/FEEDBACK.md</code>.</p>
        <ol className="space-y-2">
          {FOUND.map(([t, d], i) => (
            <li key={t} className="flex gap-3 text-[13.5px]">
              <span className="w-5 shrink-0 font-mono text-faint">{i + 1}</span>
              <span><b className="font-semibold">{t}:</b> <span className="text-muted">{d}</span></span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
