/**
 * Orchestration for the binding set. Still no model call — the architectural
 * claim is that nothing between "an action is proposed" and "allow or block"
 * ever consults a model (FR-S1), and that no code path from a failed store
 * read reaches `allow` (FR-14, T-14).
 *
 * The index is read with strictly-consistent kvs.get per selector (never
 * kvs.query — eventually consistent, which would silently drop a commitment
 * confirmed seconds earlier). kvs.query is used only by the Audit tab and the
 * console register, where eventual consistency is harmless.
 */
import type { Commitment, Selector, TraceStep } from './types';
import { normalizeContext, SITE_INDEX_KEY, scopeIndexKey } from './selectors';
import { selectBinding } from './matcher';
import * as store from '../store/store';
import { makePermissionChecker, type PermissionChecker } from './permissions';

export interface ResolveContext {
  selectors: Selector[];
  onDate: string;
  /** Invoking user's account id; absent means identity could not be verified. */
  accountId?: string;
}

export type ResolveResult =
  | { ok: true; binding: Commitment[]; unresolved: string[]; trace: TraceStep[] }
  | { ok: false; reason: 'store_read_failed'; partial: boolean };

export interface ResolveDeps {
  readIndex: (key: string) => Promise<string[]>;
  getRecord: (id: string) => Promise<Commitment | undefined>;
  canView: PermissionChecker;
}

export function defaultDeps(ctx: ResolveContext): ResolveDeps {
  return {
    readIndex: (key) => store.readScopeIndex(key),
    getRecord: (id) => store.getCommitment(id),
    canView: makePermissionChecker(ctx.accountId),
  };
}

export async function resolveBindingSet(
  ctx: ResolveContext,
  deps: ResolveDeps = defaultDeps(ctx)
): Promise<ResolveResult> {
  const selectors = normalizeContext(ctx.selectors);
  const indexKeys = new Set([SITE_INDEX_KEY, ...selectors.map(scopeIndexKey)]);

  // Step 1 — read every relevant index. A throw here fails the whole check:
  // a partial binding set is indistinguishable from a complete one.
  let ids: string[];
  try {
    const lists = await Promise.all([...indexKeys].map((k) => deps.readIndex(k)));
    ids = [...new Set(lists.flat())];
  } catch {
    return { ok: false, reason: 'store_read_failed', partial: true };
  }

  // Step 2 — re-read each candidate record (the index is a hint, not truth).
  let records: Commitment[];
  try {
    const loaded = await Promise.all(ids.map((id) => deps.getRecord(id)));
    records = loaded.filter((r): r is Commitment => r !== undefined);
  } catch {
    // Never return a partial binding set: it is indistinguishable from a
    // complete one, so the records that did read are discarded.
    return { ok: false, reason: 'store_read_failed', partial: true };
  }

  // Step 3 — permission filter, in the resolver, before anything is returned.
  let visible: Commitment[];
  try {
    const checks = await Promise.all(records.map((r) => deps.canView(r.scope)));
    visible = records.filter((_, i) => checks[i]);
  } catch {
    return { ok: false, reason: 'store_read_failed', partial: true };
  }

  // Step 4 — the pure matcher owns status, date, supersession and scope.
  const { binding, unresolved, dropped } = selectBinding(visible, {
    selectors,
    onDate: ctx.onDate,
  });

  // Receipt: the deterministic resolution steps. Only information the caller
  // may see — id lists exist solely for records that survived the permission
  // filter; earlier stages stay aggregate (FR-13 holds in the trace too).
  const trace: TraceStep[] = [
    { step: 'context', detail: `${selectors.length ? selectors.join(', ') : 'site-wide'} @ ${ctx.onDate}` },
    { step: 'index', detail: `${indexKeys.size} keys → ${ids.length} candidate ids` },
    {
      step: 'records',
      detail: `${records.length} loaded${ids.length - records.length > 0 ? ` (${ids.length - records.length} stale index entries)` : ''}`,
    },
    {
      step: 'permissions',
      detail: `${visible.length}/${records.length} visible${ctx.accountId ? '' : ' (identity unverified)'}`,
    },
  ];
  const ignored = visible.filter((r) => r.status === 'draft' || r.status === 'retired');
  trace.push({ step: 'ignored', detail: `${ignored.length} draft/retired` });
  for (const reason of ['not_effective', 'superseded'] as const) {
    const idsFor = dropped.filter((d) => d.reason === reason).map((d) => d.id);
    if (idsFor.length) trace.push({ step: 'dropped', detail: `${reason}: ${idsFor.join(', ')}` });
  }
  if (unresolved.length) {
    trace.push({ step: 'corrupt', detail: `kept binding: ${unresolved.join(', ')}` });
  }
  trace.push({
    step: 'binding',
    detail: binding.length ? `${binding.map((r) => r.id).join(', ')}` : 'none',
  });

  return { ok: true, binding, unresolved, trace };
}
