import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FilePlus2, GitBranch, History, Library, RotateCcw, Settings2 } from 'lucide-react';
import { RecordRow } from '../components/ui';
import { Controls } from '../components/Controls';
import { useStore } from '../lib/store';
import { cmt } from '../lib/engine';

type Tab = 'register' | 'audit' | 'settings';

export function RegisterPage() {
  const s = useStore();
  const [tab, setTab] = useState<Tab>('register');
  const [scope, setScope] = useState('ALL');
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const visible = s.records.filter(s.canSee);
  const hidden = s.records.length - visible.length;
  const scopes = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of visible) for (const sel of c.scope) m.set(sel, (m.get(sel) ?? 0) + 1);
    return [...m.entries()].sort();
  }, [visible]);
  const shown = visible.filter((c) => scope === 'ALL' || c.scope.includes(scope));
  const active = shown.filter((c) => c.status === 'active').sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));
  const drafts = shown.filter((c) => c.status === 'draft');
  const replaced = shown.filter((c) => c.status === 'superseded');

  const csv = () => {
    const rows = [['id', 'status', 'statement', 'owner', 'effective_from', 'scope'], ...visible.map((c) => [cmt(c.id), c.status, c.statement, c.owner, c.effective_from, c.scope.join(' ')])];
    const blob = new Blob([rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'standing-orders-register.csv'; a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">Register console · jira:globalPage</div>
          <h1 className="mt-2 text-[30px] font-semibold">The register</h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-muted">Every standing decision on the site you can see, the audit trail behind it, and the one switch that turns enforcement off.</p>
        </div>
        <Controls />
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ['Binding', visible.filter((c) => c.status === 'active').length, 'text-bind'],
          ['Replaced', visible.filter((c) => c.status === 'superseded').length, 'text-replaced'],
          ['Drafts', visible.filter((c) => c.status === 'draft').length, 'text-faint'],
        ].map(([l, n, c]) => (
          <div key={l as string} className="card p-4"><div className="text-[12.5px] font-medium text-muted">{l}</div><div className={`mt-1 font-display text-[28px] font-semibold ${c}`}>{n}</div></div>
        ))}
        <div className="card p-4">
          <div className="text-[12.5px] font-medium text-muted">Mode</div>
          <div className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12px] font-semibold ring-1 ${s.advisory ? 'bg-replaced-tint text-replaced-fg ring-replaced/25' : 'bg-bind-tint text-bind-fg ring-bind/25'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.advisory ? 'bg-replaced' : 'bg-bind'}`} />{s.advisory ? 'ADVISORY' : 'ENFORCING'}
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-edge" role="tablist">
        {([['register', 'Register', <Library size={15} />], ['audit', 'Audit log', <History size={15} />], ['settings', 'Settings', <Settings2 size={15} />]] as const).map(([id, l, i]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors ${tab === id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {i}{l}{id === 'audit' && <span className="rounded-full bg-bg px-1.5 font-mono text-[11px] text-muted ring-1 ring-edge">{s.audit.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'register' && (
        <div className="space-y-4">
          {hidden > 0 && <div className="rounded-xl bg-info-tint px-4 py-3 text-[13.5px] text-accent-deep ring-1 ring-accent/20"><b>{hidden} decisions outside your access.</b> The register shows only what your product permissions can already see — counts, never content.</div>}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-9 items-center gap-2 rounded-lg border border-edge bg-raised pl-3 text-[13px] font-medium">Scope
              <select className="h-full rounded-r-lg border-l border-edge bg-transparent px-2 text-[13px] focus:outline-none" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="ALL">All scopes</option>
                {scopes.map(([sel, n]) => <option key={sel} value={sel}>{sel} ({n})</option>)}
              </select>
            </label>
            <button className="btn-ghost btn-sm h-9" onClick={csv}><Download size={14} />Export CSV</button>
            <button className="btn-ink btn-sm ml-auto h-9" onClick={() => setNewOpen((v) => !v)}><FilePlus2 size={14} />New decision</button>
          </div>

          {newOpen && (
            <div className="card space-y-3 p-4">
              <label className="block text-[13px] font-medium text-muted">Statement — present tense, a rule rather than a summary</label>
              <textarea className="input min-h-[70px]" maxLength={280} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Feature flags are removed within 30 days of full rollout." />
              <div className="flex justify-end gap-2">
                <button className="btn-ghost btn-sm" onClick={() => setNewOpen(false)}>Cancel</button>
                <button className="btn-primary btn-sm" disabled={draft.trim().length < 8} onClick={() => { s.createDraft({ statement: draft, scope: ['project:SHIP'], evidence: '' }, 'you'); setDraft(''); setNewOpen(false); }}>Save as draft</button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {drafts.map((c) => (
              <RecordRow key={c.id} c={c} aside={
                <div className="flex gap-1.5">
                  <button className="btn-ink btn-sm" onClick={() => s.confirm(c.id, 'you')}><CheckCircle2 size={14} />Confirm</button>
                  <button className="btn-ghost btn-sm" onClick={() => s.discard(c.id, 'you')}>Discard</button>
                </div>} />
            ))}
            {active.map((c) => (
              <RecordRow key={c.id} c={c} advisory={s.advisory} aside={<button className="btn-quiet" onClick={() => { setEditing(editing === c.id ? null : c.id); setText(c.statement); }}><GitBranch size={14} />Supersede</button>}>
                {editing === c.id && (
                  <div className="mt-3 space-y-2 rounded-lg border border-edge bg-surface p-3">
                    <p className="text-[12.5px] text-muted">The replacement goes active first; only then is this record marked replaced. A failure in between leaves <b className="text-ink">more</b> bound, never less.</p>
                    <textarea className="input min-h-[60px]" value={text} onChange={(e) => setText(e.target.value)} />
                    <div className="flex justify-end gap-2">
                      <button className="btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                      <button className="btn-primary btn-sm" disabled={text.trim() === c.statement || text.trim().length < 8} onClick={() => { s.supersede(c.id, text, 'you'); setEditing(null); }}>Supersede on the record</button>
                    </div>
                  </div>
                )}
              </RecordRow>
            ))}
          </div>

          {replaced.length > 0 && (
            <div className="pt-2">
              <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-muted"><GitBranch size={14} />Replaced — nothing is edited away</div>
              <div className="space-y-2.5">{replaced.map((c) => <RecordRow key={c.id} c={c} />)}</div>
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-edge bg-surface font-mono text-[11px] uppercase tracking-[0.12em] text-faint">
              <tr><th className="px-4 py-3 font-medium">When (UTC)</th><th className="px-4 py-3 font-medium">Actor</th><th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Record</th><th className="px-4 py-3 font-medium">Detail</th></tr>
            </thead>
            <tbody className="divide-y divide-edge/70">
              {s.audit.map((a, i) => (
                <tr key={i} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-muted">{a.ts.replace('T', ' ').slice(0, 19)}</td>
                  <td className="px-4 py-3 font-medium">{a.actor}</td>
                  <td className="px-4 py-3">{a.action}</td>
                  <td className="px-4 py-3 font-mono text-[12px]">{a.id ? cmt(a.id) : '—'}</td>
                  <td className="px-4 py-3 text-muted">{a.detail ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-edge bg-surface px-4 py-2.5 text-[12px] text-faint">Every mutation lands here with an actor and a UTC timestamp. Try confirming a draft or recording an override, then come back.</p>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card space-y-3 p-5">
            <h3 className="text-[16px] font-semibold">Enforcement</h3>
            <p className="text-[13.5px] text-muted">Advisory mode is the one-action off switch. Verdicts still compute and agents still read them — but nothing is blocked, and the change itself is audited.</p>
            <Controls />
          </div>
          <div className="card space-y-3 p-5">
            <h3 className="text-[16px] font-semibold">Diagnostics</h3>
            <pre className="code overflow-auto rounded-lg border border-edge bg-surface p-3">{JSON.stringify({
              mode: s.advisory ? 'advisory' : 'enforcing', records: s.records.length, visibleToYou: visible.length,
              auditEntries: s.audit.length, matcher: 'src/core/matcher.ts', modelCallsInVerdict: 0,
            }, null, 2)}</pre>
            <button className="btn-ghost btn-sm" onClick={s.reset}><RotateCcw size={14} />Reset the example team</button>
          </div>
        </div>
      )}
    </div>
  );
}
