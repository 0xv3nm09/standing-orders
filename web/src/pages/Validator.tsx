import { useState } from 'react';
import { ArrowRight, Ban, CheckCircle2, OctagonAlert } from 'lucide-react';
import { Avatar, personName } from '../components/ui';
import { Controls } from '../components/Controls';
import { ISSUE_CONTEXT, cmt, evKey, runCheck } from '../lib/engine';
import { useStore } from '../lib/store';

export function ValidatorPage() {
  const s = useStore();
  const [tried, setTried] = useState(false);
  const out = runCheck(ISSUE_CONTEXT['SHIP-4'], s.records, { advisory: s.advisory, canSee: s.canSee });
  const blocked = out.verdict === 'block' && !out.advisory;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="kicker">Agent surface · jira:workflowValidator</div>
          <h1 className="mt-2 text-[30px] font-semibold">The workflow gate</h1>
          <p className="mt-1.5 text-[15px] text-muted">The same verdict, enforced at the moment of transition. Function form — the expression form can't read app storage.</p>
        </div>
        <Controls />
      </div>
      <div className="card mx-auto max-w-2xl overflow-hidden shadow-[0_24px_60px_-28px_rgba(13,30,70,.45)]">
        <div className="border-b border-edge px-6 py-4">
          <div className="font-mono text-[12px] text-faint">SHIP-4 · Add payout reconciliation job</div>
          <h2 className="mt-1 text-[19px] font-semibold">Transition issue</h2>
        </div>
        <div className="space-y-4 p-6">
          <div className="flex items-center gap-3 text-[14px]">
            <span className="rounded-md bg-info-tint px-2.5 py-1 font-semibold text-accent-deep">In Progress</span>
            <ArrowRight size={16} className="text-faint" />
            <span className={`rounded-md px-2.5 py-1 font-semibold ${tried && blocked ? 'bg-blocked-tint text-blocked-fg ring-1 ring-blocked/30' : 'bg-bind-tint text-bind-fg'}`}>Done</span>
          </div>
          {!tried && <p className="text-[14px] text-muted">The change publishes reconciliation events directly. Move it to Done?</p>}
          {tried && blocked && out.citing && (
            <div className="animate-fadeUp space-y-3 rounded-xl border border-blocked/30 bg-blocked-tint p-4">
              <div className="flex items-center gap-2 font-semibold text-blocked-fg"><Ban size={17} />This transition is blocked by a standing decision</div>
              <p className="text-[15px] font-semibold text-ink">{out.citing.statement}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted"><b className="font-mono text-ink">{cmt(out.citing.id)}</b> · <Avatar who={out.citing.owner} size={16} /> {personName(out.citing.owner)} · effective {out.citing.effective_from} · evidence <span className="text-accent">{evKey(out.citing)}</span></p>
              <p className="text-[13px] text-muted">To proceed, record an override in the issue panel — with a reason and your name, on the record.</p>
            </div>
          )}
          {tried && !blocked && (
            <div className="animate-fadeUp flex gap-2.5 rounded-xl border border-replaced/30 bg-replaced-tint p-4 text-[14px] text-replaced-fg">
              {out.verdict === 'block' ? <><OctagonAlert size={17} className="shrink-0" /><span><b>Allowed in advisory mode.</b> {out.citing ? cmt(out.citing.id) : ''} still binds and is reported — enforcement is off site-wide, and that change is audited.</span></> : <><CheckCircle2 size={17} className="shrink-0 text-bind" /><span className="text-bind-fg">Nothing binds this transition for you.</span></>}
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
