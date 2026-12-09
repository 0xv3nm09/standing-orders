import { useState } from 'react';
import { Bot, CheckCircle2, Sparkles, User, Wrench } from 'lucide-react';
import type { Page } from '../components/Shell';
import { RecordRow } from '../components/ui';
import { ISSUE_CONTEXT } from '../lib/engine';
import { useStore } from '../lib/store';

const CAPTURED = 'Reconciliation jobs write their outcome to the ledger before emitting any downstream signal.';

export function RovoPage({ go }: { go: (p: Page) => void }) {
  const s = useStore();
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [id, setId] = useState<string | null>(null);
  const rec = id ? s.records.find((c) => c.id === id) : undefined;

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <div className="kicker">Agent surface · rovo:agent</div>
        <h1 className="mt-2 text-[30px] font-semibold">Decision Recorder</h1>
        <p className="mt-1.5 text-[15px] text-muted">A Rovo agent that reads a thread and proposes a record. It can draft; it <b className="text-ink">cannot</b> make anything bind. The writer refuses the app's own actor as a confirmer.</p>
      </div>
      <div className="card mx-auto max-w-3xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-edge bg-surface px-5 py-3 text-[13px] text-muted"><span className="h-2.5 w-2.5 rounded-full bg-edge" /><span className="h-2.5 w-2.5 rounded-full bg-edge" /><span className="h-2.5 w-2.5 rounded-full bg-edge" /><span className="ml-2 font-medium">Rovo Chat · Decision Recorder</span></div>
        <div className="space-y-5 p-6">
          <Msg who="you">Record the decision from the SHIP-4 thread.</Msg>
          {stage === 0 && (
            <div className="pl-11"><button className="btn-primary btn-sm" onClick={() => { const d = s.createDraft({ statement: CAPTURED, scope: ISSUE_CONTEXT['SHIP-4'], evidence: 'SHIP-4' }, 'app'); setId(d.id); setStage(1); }}><Sparkles size={14} />Send to the agent</button></div>
          )}
          {stage >= 1 && (
            <>
              <Msg who="agent">
                <div className="overflow-hidden rounded-lg border border-edge font-mono text-[12px]">
                  <div className="flex items-center gap-2 bg-bg px-3 py-1.5 text-muted"><Wrench size={12} />propose-commitment · issueKey: SHIP-4</div>
                  <pre className="whitespace-pre-wrap px-3 py-2.5 text-ink">{`3 comments read · 1 decision found (Diego Santos, yesterday)\n→ draft written · status: draft · binding: false`}</pre>
                </div>
                <p className="mt-3">I found one standing decision in the thread and drafted it. <b>Drafts never bind</b> — a person has to confirm it before any check will cite it.</p>
              </Msg>
              {rec && (
                <div className="pl-11">
                  <RecordRow c={rec} compact>
                    {rec.status === 'draft' && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button className="btn-ink btn-sm" onClick={() => { s.confirm(rec.id, 'you'); setStage(2); }}><CheckCircle2 size={14} />Confirm as you</button>
                        <button className="btn-ghost btn-sm" onClick={() => { s.discard(rec.id, 'you'); setStage(0); setId(null); }}>Discard</button>
                      </div>
                    )}
                  </RecordRow>
                </div>
              )}
            </>
          )}
          {stage === 2 && (
            <Msg who="agent">
              Confirmed by you, so it binds from today. SHIP-4 now has one more decision on it, and every agent that checks this work will be cited it — with your name on it.
              <div className="mt-3 flex gap-2"><button className="btn-ghost btn-sm" onClick={() => go('panel')}>Open the issue panel</button><button className="btn-ghost btn-sm" onClick={() => go('register')}>See it in the audit log</button></div>
            </Msg>
          )}
        </div>
      </div>
    </div>
  );
}

function Msg({ who, children }: { who: 'you' | 'agent'; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${who === 'agent' ? 'bg-ink text-white' : 'bg-bg text-muted ring-1 ring-edge'}`}>{who === 'agent' ? <Bot size={16} /> : <User size={16} />}</span>
      <div className="min-w-0 flex-1 text-[14.5px] leading-relaxed">
        <div className="mb-1 text-[12.5px] font-semibold text-muted">{who === 'agent' ? 'Decision Recorder' : 'You'}</div>
        {children}
      </div>
    </div>
  );
}
