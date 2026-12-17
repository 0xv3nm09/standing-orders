/**
 * The matcher. Pure: no I/O, no model, no platform calls — which is why FR-05
 * (determinism) is provable by exhaustive test.
 *
 * What the matcher does, precisely (Data model section of the spec):
 *   1. Keep records whose scope matches the context selectors (or site-wide).
 *   2. Discard any not `active` — except superseded records, which stay
 *      candidates so a corrupted supersession (dangling pointer, cycle,
 *      replacement still a draft) keeps the old constraint BINDING. The
 *      read path verifies the replacement instead of trusting the writer.
 *   3. Discard any whose `effective_from` is after the date.
 *   4. Follow superseded_by forward (≤ MAX_CHAIN_HOPS, cycle-safe): a
 *      record binds unless its chain terminates at an active, effective head.
 *   5. Return the remainder, newest `effective_from` first, with every
 *      anomaly surfaced in `unresolved` — never truncated silently.
 *
 * No step consults a model and no step depends on wording. The check resolves
 * scope, not meaning — the caller (agent or human) reads the binding set.
 */
import type { BindingContext, Commitment } from './types';
import { matchSpecificity, normalizeContext, normalizeSelector } from './selectors';

export const MAX_CHAIN_HOPS = 10;

export type DropReason = 'not_effective' | 'superseded';

export interface DroppedRecord {
  id: string;
  reason: DropReason;
}

export interface MatchResult {
  binding: Commitment[];
  /** Ids whose supersession chain exceeded MAX_CHAIN_HOPS — surfaced, never truncated silently. */
  unresolved: string[];
  /** Candidates evaluated and excluded, with the deterministic reason (visible records only). */
  dropped: DroppedRecord[];
}

/** ISO date comparison without Date parsing (ISO dates compare lexically). */
function onOrBefore(date: string, onDate: string): boolean {
  return date <= onDate;
}

/**
 * A decision binds where ALL of its selectors match: [project:SHIP,
 * component:payments] means payments work in SHIP, not anything in SHIP.
 * Found live: with any-of matching, "payments writes go through the ledger"
 * bound a checkout-copy change (SHIP-6) and the workflow gate refused it.
 * An empty scope is site-wide.
 */
export function scopeMatches(record: Commitment, ctxSelectors: Set<string>): boolean {
  if (record.scope.length === 0) return true;
  // Record-side selectors are normalized too — records may predate the
  // current normalization rules, and the matcher must not depend on how the
  // value was typed when it was written.
  return record.scope.every((s) => {
    const n = normalizeSelector(s);
    return n !== null && ctxSelectors.has(n);
  });
}

function compareNewestFirst(a: Commitment, b: Commitment): number {
  if (a.effective_from !== b.effective_from) return a.effective_from < b.effective_from ? 1 : -1;
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function selectBinding(records: Commitment[], ctx: BindingContext): MatchResult {
  const byId = new Map(records.map((r) => [r.id, r] as const));
  const ctxSelectors = new Set(normalizeContext(ctx.selectors));
  const binding: Commitment[] = [];
  const unresolved: string[] = [];
  const dropped: DroppedRecord[] = [];

  // Superseded-status records remain candidates: if a record's replacement
  // turns out to be missing or unhealthy (corrupted graph), the record keeps
  // binding — the read path never trusts the writer absolutely. Drafts and
  // retired records are never candidates (FR-09; retirement is deliberate).
  const candidates = records.filter(
    (r) => (r.status === 'active' || r.status === 'superseded') && scopeMatches(r, ctxSelectors)
  );

  for (const record of candidates) {
    if (!onOrBefore(record.effective_from, ctx.onDate)) {
      dropped.push({ id: record.id, reason: 'not_effective' });
      continue;
    }
    if (!record.superseded_by) {
      if (record.status === 'superseded') {
        // Marked as replaced but the pointer is gone — the writer invariant
        // is broken and the replacement cannot be verified. Keep the
        // constraint binding and surface it.
        unresolved.push(record.id);
      }
      binding.push(record);
      continue;
    }
    const health = chainHealth(record, byId, ctx.onDate);
    if (health === 'replaced') {
      dropped.push({ id: record.id, reason: 'superseded' });
      continue;
    }
    unresolved.push(record.id); // surfaced in every result, never swallowed (FR-14)
    if (health === 'corrupt') {
      // Dangling pointer, cycle, or a replacement that is not in force:
      // the old constraint stays binding. An empty binding set means
      // "nothing constrains this" — corruption must never produce it.
      binding.push(record);
    }
    // 'toolong': a healthy-so-far chain beyond MAX_CHAIN_HOPS. The head
    // binds via its own candidacy; the anomaly is surfaced above. Ancestors
    // are not resurrected — every record seen on the walk was marked and
    // healthy, so dropping them here is not corruption.
  }
  binding.sort(compareNewestFirst);
  dropped.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { binding, unresolved, dropped };
}

export type ChainHealth = 'replaced' | 'corrupt' | 'toolong';

/**
 * Follow superseded_by forward from a record: the record is validly replaced
 * only when the chain terminates at a head that exists, is active, and is
 * already effective. Anything else is corruption — detected with a visited
 * set (cycles) and a missing-record check (dangling pointers) — and the
 * caller keeps the old constraint binding.
 */
export function chainHealth(
  record: Commitment,
  byId: Map<string, Commitment>,
  onDate: string
): ChainHealth {
  const seen = new Set<string>([record.id]);
  let current = record;
  let hops = 0;
  while (current.superseded_by) {
    const nextId = current.superseded_by;
    if (seen.has(nextId)) return 'corrupt'; // cycle
    const next = byId.get(nextId);
    if (!next) return 'corrupt'; // dangling pointer
    seen.add(nextId);
    current = next;
    hops += 1;
    if (hops > MAX_CHAIN_HOPS) return 'toolong';
  }
  // Head reached: the replacement is only in force once it is active and
  // effective — otherwise the old record keeps binding (no gap window).
  if (current.status === 'active' && current.effective_from <= onDate) return 'replaced';
  return 'corrupt';
}

/**
 * Narrowest scope wins for the citation; ties break on the later
 * `effective_from`, then the later `created_at`, then id for stability.
 * The rule is part of the matcher spec and covered by dedicated tests.
 */
export function pickCitation(binding: Commitment[], ctxSelectors: string[]): Commitment | undefined {
  if (binding.length === 0) return undefined;
  const normalized = normalizeContext(ctxSelectors);
  let best: Commitment | undefined;
  let bestScore = -1;
  for (const c of binding) {
    const score = matchSpecificity(c, normalized);
    if (score > bestScore || (score === bestScore && best && compareNewestFirst(c, best) < 0)) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

export interface ChainResult {
  chain: Commitment[];
  /** The current head — the record nothing has superseded. */
  head: Commitment | null;
  /** True when the chain exceeded MAX_CHAIN_HOPS; callers must surface it. */
  unresolved: boolean;
}

/**
 * Resolve a supersession chain by following `superseded_by` forward, at most
 * MAX_CHAIN_HOPS hops. Beyond that the chain is returned as unresolved
 * (FR-14 behaviour, not a silent truncation). `records` is looked up by id.
 */
export function resolveChain(records: Commitment[], startId: string): ChainResult {
  const byId = new Map(records.map((r) => [r.id, r] as const));
  const chain: Commitment[] = [];
  const seen = new Set<string>();
  let current: Commitment | undefined = byId.get(startId);
  let hops = 0;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    const nextId = current.superseded_by;
    if (!nextId) break;
    hops += 1;
    if (hops > MAX_CHAIN_HOPS) return { chain, head: null, unresolved: true };
    current = byId.get(nextId);
  }
  return { chain, head: chain.length > 0 ? chain[chain.length - 1] : null, unresolved: false };
}

/**
 * Follow a chain forward from its start record to the current head, given
 * only a map of id → superseded_by (lighter than loading whole records).
 * Used by the supersede guard: "superseding an already-superseded record is
 * refused with a pointer to the current one."
 */
export function chainHeadFromPointers(
  pointees: Map<string, string | null>,
  startId: string
): { headId: string; hops: number; unresolved: boolean } {
  let current = startId;
  let hops = 0;
  while (pointees.has(current) && pointees.get(current) !== null && pointees.get(current) !== undefined) {
    const next = pointees.get(current)!;
    hops += 1;
    if (hops > MAX_CHAIN_HOPS) return { headId: current, hops, unresolved: true };
    current = next;
  }
  return { headId: current, hops, unresolved: hops > MAX_CHAIN_HOPS };
}
