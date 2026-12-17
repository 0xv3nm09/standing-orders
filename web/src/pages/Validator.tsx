import { useState } from 'react';
import { ArrowRight, Ban, CheckCircle2, OctagonAlert } from 'lucide-react';
import { Avatar, personName } from '../components/ui';
import { Controls } from '../components/Controls';
import { ISSUE_CONTEXT, cmt, evKey, runCheck } from '../lib/engine';
import { isNarrowScope } from '@core/selectors';
import { pickCitation } from '@core/matcher';

/** The two issues the live gate was tested on, Dec 17. */
const ISSUES = [
  { key: 'SHIP-4', title: 'Add payout reconciliation job', note: 'The change publishes reconciliation events directly.' },
  { key: 'SHIP-6', title: 'Upgrade checkout page copy', note: 'A copy change on the checkout page.' },
] as const;
import { useStore } from '../lib/store';

export function ValidatorPage() {
  const s = useStore();
  const [tried, setTried] = useState(false);
  const [issue, setIssue] = useState<(typeof ISSUES)[number]>(ISSUES[0]);
  const ctx = ISSUE_CONTEXT[issue.key];
  const out = runCheck(ctx, s.records, { advisory: s.advisory, canSee: s.canSee });
  // The gate refuses only for decisions that name a component or a repo —
  // the same rule as src/actions/validateTransition.ts. Project-wide ones
  // still bind (the panel shows them) but do not stop a transition.
  const enforced = out.binding.filter((c) => isNarrowScope(c.scope));
  const gateCites = enforced.length ? pickCitation(enforced, ctx) : undefined;
  const advisoryOnly = out.binding.filter((c) => !isNarrowScope(c.scope));
  const blocked = Boolean(gateCites) && !out.advisory;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="kicker">Agent surface · jira:workflowValidator</div>
          <h1 className="mt-2 text-[30px] font-semibold">The workflow gate</h1>
          <p className="mt-1.5 text-[15px] text-muted">Enforced at the moment of transition, for decisions that name a component or a repository. Project-wide decisions still bind and show in the panel, but they don't stop work. Function form — the expression form can't read app storage.</p>
        </div>
        <Controls />
      </div>
      <div className="card mx-auto max-w-2xl overflow-hidden shadow-[0_24px_60px_-28px_rgba(13,30,70,.45)]">
        <div className="flex gap-1 border-b border-edge px-6 pt-3" role="tablist" aria-label="Issue">
          {ISSUES.map((i) => (
            <button key={i.key} role="tab" aria-selected={issue.key === i.key} onClick={() => { setIssue(i); setTried(false); }}
              className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium ${issue.key === i.key ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              {i.key}
            </button>
          ))}
        </div>
        <div className="border-b border-edge px-6 py-4">
          <div className="font-mono text-[12px] text-faint">{issue.key} · {issue.title}</div>
          <h2 className="mt-1 text-[19px] font-semibold">Transition issue</h2>
        </div>
        <div className="space-y-4 p-6">
          <div className="flex items-center gap-3 text-[14px]">
            <span className="rounded-md bg-surface px-2.5 py-1 font-semibold text-muted">To Do</span>
            <ArrowRight size={16} className="text-faint" />
            <span className={`rounded-md px-2.5 py-1 font-semibold ${tried && blocked ? 'bg-blocked-tint text-blocked-fg ring-1 ring-blocked/30' : 'bg-info-tint text-accent-deep'}`}>In Progress</span>
          </div>
          {!tried && <p className="text-[14px] text-muted">{issue.note} Start progress?</p>}
          {tried && blocked && gateCites && (
            <div className="animate-fadeUp space-y-3 rounded-xl border border-blocked/30 bg-blocked-tint p-4">
              <div className="flex items-center gap-2 font-semibold text-blocked-fg"><Ban size={17} />This transition is blocked by a standing decision</div>
              <p className="text-[15px] font-semibold text-ink">{gateCites.statement}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted"><b className="font-mono text-ink">{cmt(gateCites.id)}</b> · <Avatar who={gateCites.owner} size={16} /> {personName(gateCites.owner)} · effective {gateCites.effective_from} · evidence <span className="text-accent">{evKey(gateCites)}</span></p>
              <p className="text-[13px] text-muted">To proceed, record an override in the issue panel — with a reason and your name, on the record.</p>
            </div>
          )}
          {tried && !blocked && (
            <div className={`animate-fadeUp flex gap-2.5 rounded-xl border p-4 text-[14px] ${gateCites && out.advisory ? 'border-replaced/30 bg-replaced-tint text-replaced-fg' : 'border-bind/30 bg-bind-tint'}`}>
              {gateCites && out.advisory ? (
                <><OctagonAlert size={17} className="shrink-0" /><span><b>Allowed in advisory mode.</b> {cmt(gateCites.id)} still binds and is reported — enforcement is off site-wide, and that change is audited.</span></>
              ) : advisoryOnly.length ? (
                <><CheckCircle2 size={17} className="shrink-0 text-bind" /><span className="text-bind-fg">Allowed. {advisoryOnly.map((c) => cmt(c.id)).join(', ')} {advisoryOnly.length === 1 ? 'binds' : 'bind'} the whole project and {advisoryOnly.length === 1 ? 'shows' : 'show'} in the panel, but the gate stops work only for decisions that name a component or a repository.</span></>
              ) : (
                <><CheckCircle2 size={17} className="shrink-0 text-bind" /><span className="text-bind-fg">Nothing binds this transition for you.</span></>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-edge pt-4">
            <button className="btn-ghost btn-sm" onClick={() => setTried(false)}>Cancel</button>
            <button className="btn-primary btn-sm" onClick={() => setTried(true)}>Transition</button>
          </div>
        </div>
      </div>
    </div>
  );
}
