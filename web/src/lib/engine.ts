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

/** The check date is the visitor's today, as it is for a check in Jira. */
export const TODAY = new Date().toISOString().slice(0, 10);
export const ISSUE_CONTEXT: Record<string, string[]> = {
  'SHIP-4': ['project:SHIP', 'component:payments'],
  'SHIP-7': ['project:SHIP', 'component:payments'],
  'SHIP-12': ['project:SHIP'],
  'SHIP-6': ['project:SHIP'],
};

import seedFixture from '@repo/src/store/seed-data.json';

const iso = (d: string) => `${d}T09:00:00.000Z`;

/**
 * Who owns each seeded record in the demo. In Jira the installing user owns
 * the example team; the demo names three people so the citations read as they
 * would on a real team.
 */
const SEED_OWNERS: Record<string, string> = {
  '02': 'priya', '03': 'diego', '05': 'priya', '07': 'amara', '09': 'priya', '11': 'diego', '13': 'amara',
};

/**
 * The demo's register is src/store/seed-data.json — the same fixture the app
 * seeds into Jira — read at build time, so the two can never drift apart.
 * Newest effective date first, as the panel lists them.
 */
export const SEED: Commitment[] = (seedFixture.commitments as Array<{
  id: string; kind: Commitment['kind']; statement: string; scope: string[]; status: Commitment['status'];
  effective_from: string; superseded_by: string | null; supersedes: string | null; evidenceIssue: number;
}>)
  .map((r) => {
    const owner = SEED_OWNERS[r.id.slice(-2)] ?? 'you';
    return {
      id: r.id, kind: r.kind, statement: r.statement, scope: r.scope, status: r.status,
      owner, effective_from: r.effective_from, superseded_by: r.superseded_by, supersedes: r.supersedes,
      evidence: [`https://your-site.atlassian.net/browse/SHIP-${r.evidenceIssue}`],
      serves_goal: null, created_by: owner, created_at: iso(r.effective_from),
      confirmed_by: owner, confirmed_at: iso(r.effective_from), review_by: null,
    } satisfies Commitment;
  })
  .sort((a, b) => (a.status === b.status ? b.effective_from.localeCompare(a.effective_from) : a.status === 'active' ? -1 : 1));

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
