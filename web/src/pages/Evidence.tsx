import { useState } from 'react';
import { ChevronDown, FileJson } from 'lucide-react';
import { Verdict, Json } from '../components/ui';
import { FACTS, LIFECYCLE, MATCHER, PACKS, type Row } from '../lib/data';

const GROUPS: [string, string, string][] = [
  ['engine', 'Engine scenarios', 'Through the real check path against the seeded store — the same runCheck the MCP tool and the panel call.'],
  ['invariant', 'Supersession invariants', 'Corrupt graphs. The failure tested for is a false allow — a constraint that silently stops binding.'],
  ['failure', 'Failure modes', 'An unreadable store and an unverified caller. Both must refuse.'],
  ['determinism', 'Determinism', 'Same input, byte-identical verdict, citation and trace.'],
];

export function EvidencePage() {
  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <div className="kicker">Recorded evidence</div>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">Every figure on this page <span className="text-aurora">came out of a run.</span></h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-muted">
          Expectations are hand-authored in <code className="chip">eval_cases/cases.json</code> and kept apart from the results — no script writes to them — so each
          <i> expected</i> was set by hand, not fitted to the <i>got</i> beside it. This page reads the machine artifacts directly — the same ones
          <code className="chip ml-1">docs/RESULTS.md</code> is generated from and CI fails on.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [FACTS.useCases, 'End-to-end use cases', 'full lifecycle, real write path'],
          [String(FACTS.falseAllows), 'False allows', 'the failure this project prevents'],
          [FACTS.expectations, 'Expectations met', 'hand-authored, set apart from results'],
          [FACTS.corrupt, 'Corrupt states held', 'none vacated a constraint'],
          [FACTS.failClosed, 'Fail closed', 'never allow when unverifiable'],
          [FACTS.determinism, 'Receipt determinism', 'consecutive identical runs'],
        ].map(([v, l, n]) => (
          <div key={l} className="card p-5">
            <div className="text-[12.5px] font-medium text-muted">{l}</div>
            <div className="mt-1 font-display text-[32px] font-semibold tracking-tight text-bind">{v}</div>
            <div className="text-[12.5px] text-faint">{n}</div>
          </div>
        ))}
      </div>
      <p className="font-mono text-[12px] text-faint">recorded {MATCHER.generated_at} · mode {MATCHER.mode} · all expectations met: <b className="text-bind">{MATCHER.all_ok ? 'yes' : 'NO'}</b></p>

      <Group title="End-to-end use cases" blurb="The product, not the matcher: recorded, confirmed, binding real work, replaced, overridden — every mutation checked in the audit log." rows={LIFECYCLE.rows} />
      {GROUPS.map(([g, t, b]) => <Group key={g} title={t} blurb={b} rows={MATCHER.rows.filter((r) => r.group === g)} />)}
    </div>
  );
}

function Group({ title, blurb, rows }: { title: string; blurb: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-edge bg-surface px-5 py-4">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        <p className="mt-1 text-[13.5px] text-muted">{blurb}</p>
      </div>
      <div className="divide-y divide-edge/70">{rows.map((r) => <Item key={r.name} r={r} />)}</div>
    </section>
  );
}

function Item({ r }: { r: Row }) {
  const [open, setOpen] = useState(false);
  const pack = PACKS[r.name];
  const v = r.got.includes('identical') ? 'verified' : r.got;
  return (
    <div>
      <button onClick={() => pack && setOpen((o) => !o)} className="grid w-full grid-cols-[22px_1fr_auto] items-start gap-3 px-5 py-3.5 text-left hover:bg-surface">
        <span className={`mt-0.5 font-bold ${r.verdict_ok ? 'text-bind' : 'text-blocked'}`}>{r.verdict_ok ? '✓' : '✗'}</span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-[13px] font-semibold">{r.name}</code>
            <span className="text-[12px] text-faint">expected {r.expected}</span>
          </div>
          <p className="mt-1 text-[13.5px] text-muted">{pack?.headline ?? r.detail}</p>
          {r.extra && <p className="mt-1 font-mono text-[11.5px] text-faint">{Object.entries(r.extra).filter(([, x]) => x !== null).map(([k, x]) => `${k}=${x}`).join(' · ')}</p>}
        </div>
        <span className="flex items-center gap-2"><Verdict v={v} />{pack && <ChevronDown size={15} className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`} />}</span>
      </button>
      {open && pack && (
        <div className="animate-fadeUp space-y-3 bg-surface px-5 pb-5 pl-[52px]">
          {pack.steps && (
            <ol className="space-y-2">
              {pack.steps.map((st) => (
                <li key={st.n} className="flex gap-3 rounded-lg border border-edge bg-raised px-3.5 py-2.5">
                  <span className="font-mono text-[12px] text-faint">{String(st.n).padStart(2, '0')}</span>
                  <div className="min-w-0"><div className="text-[13.5px] font-semibold">{st.label} <span className="ml-1 font-mono text-[11px] font-normal text-faint">{st.status}</span></div><div className="mt-0.5 break-words text-[13px] text-muted">{st.detail}</div></div>
                </li>
              ))}
            </ol>
          )}
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><FileJson size={13} />evidence/{r.name}.json</div>
          <Json value={pack} />
        </div>
      )}
    </div>
  );
}
