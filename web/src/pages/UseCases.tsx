import { useState } from 'react';
import { Play } from 'lucide-react';
import type { Page } from '../components/Shell';
import { Trace, Verdict } from '../components/ui';
import { ISSUE_CONTEXT, cmt, runCheck, type CheckOutcome } from '../lib/engine';
import { useStore } from '../lib/store';
import { LIFECYCLE, PACKS } from '../lib/data';

const SCENARIOS: { key: string; name: string; proves: string; ctx: string[]; down?: boolean }[] = [
  { key: 'blocked', name: 'An agent is blocked by a decision made in June', proves: 'Provenance — the refusal names a person and a date.', ctx: ISSUE_CONTEXT['SHIP-4'] },
  { key: 'allowed', name: 'An unconstrained change passes', proves: 'The gate is not a blanket refusal.', ctx: ['repo:unrelated-repo'] },
  { key: 'superseded', name: 'A replaced decision no longer binds', proves: 'Supersession respected — the old record dropped, still readable.', ctx: ISSUE_CONTEXT['SHIP-7'] },
  { key: 'narrowest', name: 'The narrowest scope is cited', proves: 'component:payments beats project:SHIP.', ctx: ['project:SHIP', 'component:payments'] },
  { key: 'residency', name: 'Data residency on a repo', proves: 'A repo-scoped decision binds work in that repo only.', ctx: ['repo:ship-api'] },
  { key: 'fault', name: 'The store cannot be read', proves: 'Nothing verified, nothing allowed — unavailable.', ctx: ISSUE_CONTEXT['SHIP-4'], down: true },
];

export function UseCasesPage({ go }: { go: (p: Page) => void }) {
  const s = useStore();
  const [res, setRes] = useState<Record<string, CheckOutcome>>({});
  const run = (k: string) => {
    const sc = SCENARIOS.find((x) => x.key === k)!;
    setRes((r) => ({ ...r, [k]: runCheck(sc.ctx, s.records, { advisory: s.advisory, canSee: s.canSee, storeDown: sc.down }) }));
  };
  return (
    <div className="space-y-12">
      <div className="max-w-3xl">
        <div className="kicker">Use cases</div>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">Run them. <span className="text-aurora">Through the real engine.</span></h1>
        <p className="mt-3 text-[15.5px] text-muted">Each button calls the shipped matcher against the current register — so if you've confirmed a draft or recorded an override elsewhere, the answers here change with it.</p>
        <div className="mt-4"><button className="btn-ghost btn-sm" onClick={() => SCENARIOS.forEach((x) => run(x.key))}><Play size={14} />Run all six</button></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {SCENARIOS.map((sc) => {
          const r = res[sc.key];
          return (
            <div key={sc.key} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="text-[16px] font-semibold">{sc.name}</h3><p className="mt-1 text-[13.5px] text-muted">{sc.proves}</p></div>
                {r ? <Verdict v={r.verdict} /> : <button className="btn-primary btn-sm" onClick={() => run(sc.key)}><Play size={13} />Run</button>}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">{sc.ctx.map((c) => <span key={c} className="chip">{c}</span>)}</div>
              {r && (
                <div className="mt-4 animate-fadeUp space-y-3">
                  {r.citing && <p className="text-[13.5px]"><b className="font-mono">{cmt(r.citing.id)}</b> — {r.citing.statement}</p>}
                  <Trace steps={r.trace} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-[19px] font-semibold">And the lifecycle, recorded</h2><p className="mt-1 text-[13.5px] text-muted">{LIFECYCLE.rows.length} end-to-end use cases through the real write path — record, confirm, supersede, crash, override, audit.</p></div>
          <button className="btn-ink btn-sm" onClick={() => go('evidence')}>Open the traces</button>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {LIFECYCLE.rows.map((row) => (
            <div key={row.name} className="flex items-center gap-3 rounded-lg border border-edge bg-surface px-3.5 py-2.5">
              <code className="font-mono text-[12px] text-faint">{row.name}</code>
              <span className="flex-1 truncate text-[13.5px] font-medium">{PACKS[row.name]?.title}</span>
              <Verdict v={row.got} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
