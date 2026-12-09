/**
 * The demo's engine is the app's engine.
 *
 * selectBinding and verdictFor are imported from src/core — the same pure
 * functions the issue panel, the MCP tool, the Rovo agent and the workflow
 * validator call in production. Nothing here re-implements a decision. What
 * this file adds is only what a browser demo needs: a seeded in-memory store,
 * a permission simulation, and the receipt's trace vocabulary.
 */
import { selectBinding } from '@core/matcher';
import { verdictFor } from '@core/verdict';
import type { Commitment, Verdict } from '@core/types';

export type Person = { name: string; color: string };
export const PEOPLE: Record<string, Person> = {
  amara: { name: 'Amara Okafor', color: '#0f8a56' },
  diego: { name: 'Diego Santos', color: '#c2410c' },
  priya: { name: 'Priya Nair', color: '#1557ff' },
  you: { name: 'You', color: '#5d6575' },
  app: { name: 'Standing Orders', color: '#0d1220' },
};

export const TODAY = '2026-12-09';
export const ISSUE_CONTEXT: Record<string, string[]> = {
  'SHIP-4': ['project:SHIP', 'component:payments'],
  'SHIP-7': ['project:SHIP', 'component:payments'],
  'SHIP-12': ['project:SHIP'],
};

const iso = (d: string) => `${d}T09:00:00.000Z`;
function rec(p: {
  n: string; statement: string; scope: string[]; owner: string; eff: string; ev: string;
  status?: Commitment['status']; by?: string | null; sup?: string | null; kind?: Commitment['kind'];
}): Commitment {
  const id = `00000000-0000-4000-8000-0000000000${p.n}`;
  return {
    id, kind: p.kind ?? 'decision', statement: p.statement, scope: p.scope,
    status: p.status ?? 'active', owner: p.owner, effective_from: p.eff,
    superseded_by: p.by ? `00000000-0000-4000-8000-0000000000${p.by}` : null,
    supersedes: p.sup ? `00000000-0000-4000-8000-0000000000${p.sup}` : null,
    evidence: [`https://your-site.atlassian.net/browse/${p.ev}`],
    serves_goal: null, created_by: p.owner, created_at: iso(p.eff),
    confirmed_by: p.owner, confirmed_at: iso(p.eff), review_by: null,
  };
}

/** Mirrors src/store/seed-data.json: six decisions, two supersession chains. */
export const SEED: Commitment[] = [
  rec({ n: '11', statement: 'Event bus publishing is allowed only for services the platform team owns.', scope: ['project:SHIP'], owner: 'diego', eff: '2026-09-15', ev: 'SHIP-20', sup: '03' }),
  rec({ n: '07', statement: 'Payments writes go through the ledger service only.', scope: ['project:SHIP', 'component:payments'], owner: 'amara', eff: '2026-06-21', ev: 'SHIP-18' }),
  rec({ n: '09', statement: 'All new APIs are JSON first; XML endpoints stay read-only.', scope: ['project:SHIP'], owner: 'priya', eff: '2026-05-30', ev: 'SHIP-14', sup: '05' }),
  rec({ n: '02', statement: 'EU customer data stays in the Frankfurt region.', scope: ['repo:ship-api'], owner: 'priya', eff: '2026-03-14', ev: 'SHIP-2' }),
  rec({ n: '03', statement: 'Services do not publish to an event bus.', scope: ['project:SHIP'], owner: 'diego', eff: '2026-01-12', ev: 'SHIP-5', status: 'superseded', by: '11' }),
  rec({ n: '05', kind: 'requirement', statement: 'All public APIs return XML only.', scope: ['project:SHIP'], owner: 'priya', eff: '2026-02-02', ev: 'SHIP-9', status: 'superseded', by: '09' }),
];

export const short = (id: string) => id.slice(-4).toUpperCase();
export const cmt = (id: string) => `CMT-${short(id)}`;
export const evKey = (c: Commitment) => c.evidence[0]?.split('/').pop() ?? '';

export interface TraceStep { step: string; detail: string; tone?: 'keep' | 'drop' | 'warn' }
export interface CheckOutcome {
  verdict: Verdict;
  advisory: boolean;
  citing?: Commitment;
  binding: Commitment[];
  dropped: { id: string; reason: string }[];
  hidden: number;
  trace: TraceStep[];
}

/**
 * One check, the production way: candidates by scope, permission filter on the
 * asking user, then the pure matcher and verdict. The trace uses the receipt's
 * own step names (src/actions/check-core.ts toReceipt).
 */
export function runCheck(
  selectors: string[],
  records: Commitment[],
  opts: { advisory: boolean; canSee: (c: Commitment) => boolean; storeDown?: boolean }
): CheckOutcome {
  const trace: TraceStep[] = [{ step: 'context', detail: `${selectors.join(', ')} @ ${TODAY}` }];
  if (opts.storeDown) {
    trace.push({ step: 'index', detail: 'scope index read failed', tone: 'drop' });
    trace.push({ step: 'verdict', detail: 'unavailable — nothing verified, so nothing allowed', tone: 'warn' });
    return { verdict: 'unavailable', advisory: opts.advisory, binding: [], dropped: [], hidden: 0, trace };
  }
  const keys = ['__site__', ...selectors];
  const candidates = records.filter(
    (c) => c.status !== 'draft' && (c.scope.length === 0 || c.scope.some((s) => keys.includes(s)))
  );
  trace.push({ step: 'index', detail: `${keys.length} keys → ${candidates.length} candidate ids` });
  const visible = candidates.filter(opts.canSee);
  const hidden = candidates.length - visible.length;
  trace.push({ step: 'permissions', detail: `${visible.length}/${candidates.length} visible to you` });

  const m = selectBinding(visible, { selectors, onDate: TODAY });
  for (const d of m.dropped) {
    trace.push({ step: 'drop', detail: `${cmt(d.id)} — ${d.reason}`, tone: 'drop' });
  }
  for (const u of m.unresolved) trace.push({ step: 'unresolved', detail: `${cmt(u)} — chain could not be resolved; kept binding`, tone: 'warn' });
  trace.push({ step: 'binding', detail: m.binding.length ? m.binding.map((b) => cmt(b.id)).join(', ') : 'none', tone: m.binding.length ? 'keep' : undefined });

  const v = verdictFor(m.binding, opts.advisory);
  const citing = v.verdict === 'block' ? (m.binding.find((b) => b.id === v.citing?.id) ?? v.citing) : undefined;
  if (citing) trace.push({ step: 'citation', detail: `${cmt(citing.id)} (narrowest scope of ${m.binding.length})`, tone: 'keep' });
  trace.push({ step: 'verdict', detail: v.advisory && v.verdict === 'block' ? 'block — advisory, reported not enforced' : v.verdict });

  return {
    verdict: v.verdict, advisory: v.advisory, citing: citing as Commitment | undefined,
    binding: m.binding, dropped: m.dropped.map((d) => ({ id: d.id, reason: d.reason })), hidden, trace,
  };
}
