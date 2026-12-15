import { ArrowDown, ArrowRight, Check } from 'lucide-react';
import { SectionHead } from '../components/ui';
import { PACKS } from '../lib/data';

const ZONES = [
  { n: 'Zone 0', t: 'Callers', s: 'untrusted input', items: ['Issue panel', 'Register console', 'MCP client', 'Rovo agent', 'Workflow validator'], tone: 'border-edge' },
  { n: 'Zone 1', t: 'Resolver seam', s: 'our code', items: ['src/frontend/resolver.ts', 'src/actions/check-core.ts', 'actor from Forge context'], tone: 'border-edge' },
  { n: 'Zone 2', t: 'Deterministic core', s: 'pure · no I/O', items: ['matcher.ts — selectBinding', 'verdict.ts — verdictFor', 'MAX_CHAIN_HOPS = 10'], tone: 'border-bind ring-2 ring-bind/15' },
  { n: 'Zone 3', t: 'Model', s: 'advisory only', items: ['assist.ts — the only @forge/llm import', 'drafts · one sentence after a block'], tone: 'border-dashed border-faint' },
];
const CHAIN = [
  ['healthy-active', 'A single active record', 'binds'],
  ['proper-supersession', 'Healthy successor, effective, acyclic', 'successor binds — the only path that drops A'],
  ['corrupt-dangling', 'Pointer to a record that does not exist', 'A keeps binding · reported'],
  ['corrupt-draft-successor', 'Successor never confirmed', 'A keeps binding · reported'],
  ['corrupt-retired-successor', 'Successor retired', 'A keeps binding · reported'],
  ['future-replacement-no-gap', 'Successor not yet effective', 'A keeps binding — no gap window'],
  ['corrupt-cycle', 'A → B → A', 'both keep binding · both reported'],
  ['overlong-chain', 'More than 10 hops', 'head binds · surfaced, never truncated'],
];

export function HowPage() {
  return (
    <div className="space-y-16">
      <SectionHead kicker="How it works" page title="The model proposes and explains." accent="Code decides.">
        Four zones, and the model sits outside the decision. Zone 2 has no I/O at all; the only edges into the model are after a verdict
        already exists. A test inspects the import graph and fails the build if that changes.
      </SectionHead>

      <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
        {ZONES.map((z, i) => (
          <div key={z.n} className="contents">
            <div className={`card border-2 ${z.tone} p-4`}>
              <div className="font-mono text-[11px] tracking-[0.14em] text-accent">{z.n.toUpperCase()}</div>
              <div className="mt-1 text-[16px] font-semibold">{z.t}</div>
              <div className="text-[12px] text-faint">{z.s}</div>
              <ul className="mt-3 space-y-1.5 text-[12.5px] text-muted">{z.items.map((x) => <li key={x} className="font-mono">{x}</li>)}</ul>
            </div>
            {i < ZONES.length - 1 && <div className="flex items-center justify-center text-faint"><ArrowRight className="hidden lg:block" size={18} /><ArrowDown className="lg:hidden" size={18} /></div>}
          </div>
        ))}
      </div>

      <section>
        <SectionHead kicker="The check, step by step" title="Four places to refuse." accent="None to guess.">
          The receipt is this sequence, serialised — {(PACKS['blocked-by-june-decision'] as { receipt?: { trace?: unknown[] } } | undefined)?.receipt?.trace?.length ?? '—'} steps for the recorded SHIP-4 check.
        </SectionHead>
        <ol className="mt-8 grid gap-3 md:grid-cols-2">
          {[
            ['Identity', 'No verified caller → unavailable. The permission filter cannot run, so nothing can be proven visible.'],
            ['Index', 'Scope index read with kvs.get, strictly consistent. kvs.query is eventually consistent — a stale list here would be a silent false allow.'],
            ['Re-read', 'Every candidate read again individually, never trusted from the index.'],
            ['Permissions', 'Per-candidate probe as the asking user. An inconclusive probe (5xx) throws → unavailable, never a leak.'],
            ['Match', 'Pure selectBinding over status, effective date, supersession health and scope.'],
            ['Cite', 'verdictFor picks the narrowest-scoped binding record. Only then may the model write one sentence.'],
          ].map(([t, d], i) => (
            <li key={t} className="card flex gap-4 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink font-mono text-[12px] font-semibold text-white">{i + 1}</span>
              <div><div className="font-semibold">{t}</div><p className="mt-1 text-[13.5px] text-muted">{d}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <SectionHead kicker="Supersession under corruption" title="Exactly one path drops a record." accent="Every other path keeps it binding.">
          The dangerous bug isn't a crash — it's a constraint that quietly stops binding, because an empty binding set returns allow.
        </SectionHead>
        <div className="card mt-8 overflow-hidden">
          {CHAIN.map(([id, state, out]) => {
            const p = PACKS[id];
            return (
              <div key={id} className="grid grid-cols-[1fr_1.2fr_auto] items-center gap-4 border-b border-edge/70 px-5 py-3.5 text-[13.5px] last:border-b-0">
                <span className="font-medium">{state}</span>
                <span className="text-muted">{out}</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-bind"><Check size={13} strokeWidth={3} />{p?.got ?? '—'} · recorded</span>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <SectionHead kicker="The write path" title="Supersession can't half-commit" accent="into revocation." />
        <div className="mt-8 grid gap-3 md:grid-cols-4">
          {[
            ['1', 'New record goes active', 'The replacement binds first.'],
            ['2', 'Index the new scope', 'Findable before anything is retired.'],
            ['3', 'Mark the old record', 'superseded_by is written on the OLD record, last.'],
            ['4', 'On failure, demote', 'The new record drops to draft. The old one never stopped binding.'],
          ].map(([n, t, d]) => (
            <div key={n} className="card p-4"><span className="font-mono text-[12px] text-accent">STEP {n}</span><div className="mt-1 font-semibold">{t}</div><p className="mt-1 text-[13px] text-muted">{d}</p></div>
          ))}
        </div>
      </section>
    </div>
  );
}
