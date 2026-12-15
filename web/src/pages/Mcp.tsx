import { useState } from 'react';
import { Play, TerminalSquare } from 'lucide-react';
import { Json, Verdict } from '../components/ui';
import { ISSUE_CONTEXT, cmt, evKey, runCheck } from '../lib/engine';
import { useStore } from '../lib/store';

const CONTEXTS: [string, string[]][] = [
  ['SHIP-4', ISSUE_CONTEXT['SHIP-4']],
  ['repo:ship-api', ['repo:ship-api']],
  ['component:payments', ['component:payments']],
  ['project:SHIP', ['project:SHIP']],
  ['repo:unrelated-repo', ['repo:unrelated-repo']],
];

export function McpPage() {
  const s = useStore();
  const [ctx, setCtx] = useState('SHIP-4');
  const [intent, setIntent] = useState('add an event bus publisher to payments');
  const [down, setDown] = useState(false);
  const [ran, setRan] = useState(0);
  const sel = CONTEXTS.find(([k]) => k === ctx)![1];
  const out = runCheck(sel, s.records, { advisory: s.advisory, canSee: s.canSee, storeDown: down });
  const response = {
    verdict: out.verdict, advisory: out.advisory, bindingCount: out.binding.length,
    ...(out.citing ? { citing: { displayId: cmt(out.citing.id), statement: out.citing.statement, owner: out.citing.owner, effective_from: out.citing.effective_from, evidence: [evKey(out.citing)] } } : {}),
    ...(out.verdict === 'unavailable' ? { reason: 'store_read_failed' } : {}),
    trace: out.trace.map(({ step, detail }) => ({ step, detail })),
  };

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <div className="kicker">Agent surface · rovo:mcp</div>
        <h1 className="mt-2 text-[30px] font-semibold">check_commitment</h1>
        <p className="mt-1.5 text-[15px] text-muted">What a coding agent, a CI gate or Rovo Studio gets back. The <code className="chip">intent</code> is accepted for the audit trail and <b className="text-ink">never read by the decision</b> — a test asserts it.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[400px_1fr] [&>*]:min-w-0">
        <div className="card space-y-4 p-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><TerminalSquare size={16} className="text-accent" />Request</div>
          <label className="block">
            <span className="text-[12.5px] font-medium text-muted">context</span>
            <select className="input mt-1.5" value={ctx} onChange={(e) => setCtx(e.target.value)}>
              {CONTEXTS.map(([k]) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[12.5px] font-medium text-muted">intent <span className="text-faint">— unread by the decision</span></span>
            <input className="input mt-1.5" value={intent} onChange={(e) => setIntent(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-muted"><input type="checkbox" checked={down} onChange={(e) => setDown(e.target.checked)} />Simulate an unreadable store</label>
          <button className="btn-primary w-full" onClick={() => setRan((n) => n + 1)}><Play size={15} />Call check_commitment</button>
          <Json value={{ tool: 'check_commitment', arguments: { context: ctx, intent } }} />
          <p className="text-[12px] text-faint">Change the intent to anything. The verdict does not move, because the decision never reads it.</p>
        </div>
        <div key={ran} className="card animate-fadeUp space-y-4 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold">Response</span>
            <Verdict v={out.verdict === 'block' && out.advisory ? 'advisory' : out.verdict} />
          </div>
          <Json value={response} />
          <div className="rounded-lg bg-surface p-3.5 text-[13px] leading-relaxed text-muted ring-1 ring-edge">
            A gate reads <b className="text-ink">block</b> as <i>consult the record first</i>. <b className="text-ink">unavailable</b> means nothing was verified — a gate
            that can't verify should stop, not proceed. <code className="chip">record-override</code> is deliberately not on this surface: a remote caller cannot grant itself a bypass.
          </div>
        </div>
      </div>
    </div>
  );
}
