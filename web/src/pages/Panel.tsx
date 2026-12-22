import { useState } from 'react';
import { CheckCircle2, ChevronDown, FilePlus2, Sparkles, ShieldAlert, OctagonAlert, Receipt, Undo2 } from 'lucide-react';
import { templateExplanation } from '@core/verdict';
import { Avatar, RecordRow, Trace, Verdict, personName } from '../components/ui';
import { Controls } from '../components/Controls';
import { ISSUE_CONTEXT, cmt, runCheck, type CheckOutcome } from '../lib/engine';
import { useStore } from '../lib/store';

const CTX = ISSUE_CONTEXT['SHIP-4'];
const CAPTURED = 'Reconciliation jobs write their outcome to the ledger before emitting any downstream signal.';

export function PanelPage() {
  const s = useStore();
  const [result, setResult] = useState<CheckOutcome | null>(null);
  const [showReplaced, setShowReplaced] = useState(false);
  const [form, setForm] = useState(false);
  const [statement, setStatement] = useState('');
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState('');

  const inScope = s.records.filter((c) => c.scope.some((x) => CTX.includes(x)) && s.canSee(c));
  const live = runCheck(CTX, s.records, { advisory: s.advisory, canSee: s.canSee });
  const binding = live.binding;
  const drafts = inScope.filter((c) => c.status === 'draft');
  const replaced = inScope.filter((c) => c.status === 'superseded');

  const check = () => { setOverride(false); setResult(runCheck(CTX, s.records, { advisory: s.advisory, canSee: s.canSee })); };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">Jira issue panel · jira:issuePanel</div>
          <h1 className="mt-2 text-[30px] font-semibold">What binds this issue</h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-muted">What a developer sees on SHIP-4, in the web build: the same resolver flow and the shipped matcher, against the example register, as you. In Jira this panel renders in Atlassian's UI Kit — same data, same verdicts, native styling.</p>
        </div>
        <Controls />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_440px]">
        {/* The Jira issue */}
        <section className="card p-7" aria-label="Issue SHIP-4">
          <div className="flex items-center gap-2 font-mono text-[12.5px] text-faint">SHIP-4 <span className="rounded bg-info-tint px-1.5 py-0.5 text-[11px] font-semibold text-accent-deep">IN PROGRESS</span></div>
          <h2 className="mt-3 text-[24px] font-semibold leading-tight">Add payout reconciliation job to the payments service</h2>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
            <span className="flex items-center gap-2">Assignee <Avatar who="you" size={20} /><b className="text-ink">You</b></span>
            <span className="flex items-center gap-2">Components <span className="chip">payments</span></span>
          </div>
          <hr className="my-6 border-edge" />
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-faint">Description</h3>
          <p className="mt-2 text-[15px] leading-relaxed">Nightly job to reconcile settled payouts against the provider statement and raise a discrepancy ticket when the two disagree by more than one cent.</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] text-ink/90">
            <li>Pull the settlement file at 02:00 UTC and match on provider reference.</li>
            <li>Write reconciliation outcomes so finance can audit a single payout end to end.</li>
            <li>Emit a signal downstream services can subscribe to.</li>
          </ul>
          <hr className="my-6 border-edge" />
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-faint">3 comments</h3>
          <div className="mt-3 space-y-3">
            <Comment who="priya" when="2 days ago">Simplest version publishes straight to the event bus when a payout reconciles — one topic, downstream picks it up. Any objection?</Comment>
            <Comment who="amara" when="2 days ago">Not from payments, it doesn't. That went through review in June and the panel on the right still has it.</Comment>
            <Comment who="diego" when="yesterday">Agreed — and let's write this one down so the next person doesn't re-litigate it: <b>{CAPTURED.charAt(0).toLowerCase() + CAPTURED.slice(1, -1)}.</b></Comment>
          </div>
          <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-info-tint px-3.5 py-3 text-[13px] text-accent-deep ring-1 ring-accent/15">
            <Sparkles size={15} className="mt-0.5 shrink-0" />
            <span>Diego's comment is a standing decision nobody recorded. <b>Propose from this thread</b> drafts it — and a person still has to confirm before it binds.</span>
          </div>
        </section>

        {/* The Standing Orders panel */}
        <aside className="card sticky top-[76px] space-y-4 p-5" aria-label="Standing Orders panel">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="kicker-quiet">Standing decisions</div>
              <div className="mt-1 text-[19px] font-semibold">SHIP-4</div>
            </div>
            <div className="flex gap-1.5">
              <button className="btn-ink btn-sm" onClick={() => setForm((f) => !f)}><FilePlus2 size={14} />Record</button>
              <button className="btn-ghost btn-sm" onClick={() => s.createDraft({ statement: CAPTURED, scope: CTX, evidence: 'SHIP-4' }, 'app')}><Sparkles size={14} />Propose</button>
            </div>
          </div>

          {s.advisory && <div className="flex gap-2.5 rounded-lg bg-replaced-tint px-3.5 py-2.5 text-[13px] text-replaced-fg ring-1 ring-replaced/25"><OctagonAlert size={15} className="mt-0.5 shrink-0" /><span><b>Advisory mode.</b> Verdicts still compute; nothing is blocked.</span></div>}
          {live.hidden > 0 && <div className="rounded-lg bg-info-tint px-3.5 py-2.5 text-[13px] text-accent-deep ring-1 ring-accent/20"><b>{live.hidden} decision{live.hidden > 1 ? 's' : ''} outside your access.</b> Shown as a count only — the same filter your agents' checks run under.</div>}

          <div className="grid grid-cols-3 divide-x divide-edge rounded-xl border border-edge bg-surface text-center">
            {[[binding.length, 'binding', 'text-bind'], [replaced.length, 'replaced', 'text-replaced'], [drafts.length, 'drafts', 'text-faint']].map(([n, l, c]) => (
              <div key={l as string} className="py-3"><div className={`font-display text-[24px] font-semibold ${c}`}>{n}</div><div className="text-[11.5px] text-muted">{l}</div></div>
            ))}
          </div>

          {form && (
            <div className="space-y-2.5 rounded-xl border border-edge bg-surface p-3.5">
              <label className="block text-[12.5px] font-medium text-muted">Statement — write it as a rule, not a summary</label>
              <textarea className="input min-h-[72px]" maxLength={280} value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="A rule that holds today, e.g. Payments writes go through the ledger service only." />
              <div className="flex items-center justify-between text-[12px] text-faint"><span>Scope: <span className="chip">project:SHIP</span> <span className="chip">component:payments</span></span><span>{statement.length}/280</span></div>
              <div className="flex justify-end gap-2">
                <button className="btn-ghost btn-sm" onClick={() => setForm(false)}>Cancel</button>
                <button className="btn-primary btn-sm" disabled={statement.trim().length < 8} onClick={() => { s.createDraft({ statement, scope: CTX, evidence: 'SHIP-4' }, 'you'); setStatement(''); setForm(false); }}>Save as draft</button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {drafts.map((c) => (
              <RecordRow key={c.id} c={c} compact>
                <div className="mt-3 flex gap-2">
                  <button className="btn-ink btn-sm" onClick={() => s.confirm(c.id, 'you')}><CheckCircle2 size={14} />Confirm — make binding</button>
                  <button className="btn-ghost btn-sm" onClick={() => s.discard(c.id, 'you')}>Discard</button>
                </div>
              </RecordRow>
            ))}
            {binding.map((c) => <RecordRow key={c.id} c={c} compact advisory={s.advisory} />)}
            {binding.length === 0 && drafts.length === 0 && <p className="rounded-lg border border-dashed border-edge p-4 text-center text-[13px] text-muted">Nothing you can see binds this issue.</p>}
          </div>

          {replaced.length > 0 && (
            <div>
              <button className="btn-quiet -ml-2" onClick={() => setShowReplaced((v) => !v)}>
                <ChevronDown size={14} className={`transition-transform ${showReplaced ? 'rotate-180' : ''}`} />{replaced.length} replaced decision{replaced.length > 1 ? 's' : ''} — still readable
              </button>
              {showReplaced && <div className="mt-2 space-y-2.5">{replaced.map((c) => <RecordRow key={c.id} c={c} compact />)}</div>}
            </div>
          )}

          <div className="border-t border-edge pt-4">
            <button className="btn-primary w-full" onClick={check}><ShieldAlert size={16} />Check this work</button>
            <p className="mt-2 text-center text-[11.5px] text-faint">The same check your agents run — one resolver, every caller</p>
          </div>

          {result && (
            <div className="animate-fadeUp space-y-3 rounded-xl border border-edge bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">Verdict</span>
                <Verdict v={result.verdict === 'block' && result.advisory ? 'advisory' : result.verdict} />
              </div>
              {result.citing ? (
                <div className="rounded-lg border-l-[3px] border-blocked bg-raised p-3 ring-1 ring-edge">
                  <p className="text-[14px] font-semibold">{result.citing.statement}</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                    <b className="font-mono text-ink">{cmt(result.citing.id)}</b> · <Avatar who={result.citing.owner} size={16} /> {personName(result.citing.owner)} · effective {result.citing.effective_from}
                  </p>
                  <p className="mt-2 text-[12.5px] italic text-muted">{templateExplanation(result.citing)}</p>
                </div>
              ) : (
                <p className="text-[13px] text-muted">Nothing binds this issue for you. The gate is not a blanket refusal.</p>
              )}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted"><Receipt size={13} />Resolution receipt · deterministic</div>
                <Trace steps={result.trace} />
              </div>
              {result.verdict === 'block' && !result.advisory && result.citing && (
                !override ? (
                  <button className="btn-ghost btn-sm w-full" onClick={() => setOverride(true)}><Undo2 size={14} />Override — on the record</button>
                ) : (
                  <div className="space-y-2 rounded-lg bg-replaced-tint p-3 ring-1 ring-replaced/25">
                    <label className="block text-[12.5px] font-semibold text-replaced-fg">An override needs a reason. There is no silent path.</label>
                    <textarea className="input min-h-[60px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Ledger is down; INC-42 authorises a direct write." />
                    <div className="flex justify-end gap-2">
                      <button className="btn-ghost btn-sm" onClick={() => setOverride(false)}>Cancel</button>
                      <button className="btn-danger btn-sm h-8" disabled={reason.trim().length < 4} onClick={() => {
                        s.supersede(result.citing!.id, `${result.citing!.statement.replace(/\.$/, '')} — except where overridden: ${reason.trim()}`, 'you', reason.trim());
                        setReason(''); setOverride(false); setResult(null);
                      }}>Record override</button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Comment({ who, when, children }: { who: string; when: string; children: React.ReactNode }) {
  const names: Record<string, string> = { priya: 'Priya Nair', amara: 'Amara Okafor', diego: 'Diego Santos' };
  return (
    <div className="rounded-xl border border-edge bg-surface p-4">
      <div className="flex items-center gap-2 text-[13px]"><Avatar who={who} size={22} /><b>{names[who]}</b><span className="text-faint">· {when}</span></div>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink/90">{children}</p>
    </div>
  );
}
