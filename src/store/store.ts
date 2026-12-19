/**
 * Storage. The ONLY module in the app that imports `@forge/kvs` — enforced by
 * the architecture test. Keys:
 *
 *   commitment:<uuid>      the full record
 *   scope:<selector>       ids whose scope contains that selector
 *   scope:__site__         ids with empty scope (site-wide)
 *   audit:<iso-ts>:<uuid>  one audit entry (actor, action, commitment id)
 *   config:advisory        boolean — the FR-S2 off switch
 *   config:seeded          boolean — FR-01 seed marker
 *   config:mirror-status   last graph-mirror sync result (surfaced, never hidden)
 *   graph:connection       connector connection handle
 *
 * Write path for a confirmation: write the record, then append its id to each
 * index. Writes are not transactional across keys; readers treat the index as
 * a hint and re-read every record.
 */
import { kvs, WhereConditions } from '@forge/kvs';
import type { AuditEntry, Commitment, Selector } from '../core/types';
import { SITE_INDEX_KEY, scopeIndexKey } from '../core/selectors';

export class StoreUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`store unavailable: ${String(cause)}`);
  }
}

export const commitmentKey = (id: string) => `commitment:${id}`;

export async function getCommitment(id: string): Promise<Commitment | undefined> {
  try {
    return (await kvs.get<Commitment>(commitmentKey(id))) ?? undefined;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function putCommitment(record: Commitment): Promise<void> {
  try {
    await kvs.set(commitmentKey(record.id), record);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function deleteCommitment(id: string): Promise<void> {
  try {
    await kvs.delete(commitmentKey(id));
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

/** Strictly-consistent index read — this is the binding path's only reader. */
export async function readScopeIndex(indexKey: string): Promise<string[]> {
  try {
    return (await kvs.get<string[]>(indexKey)) ?? [];
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function addToScopeIndex(indexKey: string, id: string): Promise<void> {
  try {
    const ids = (await kvs.get<string[]>(indexKey)) ?? [];
    if (!ids.includes(id)) {
      ids.push(id);
      await kvs.set(indexKey, ids);
    }
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function removeFromScopeIndex(indexKey: string, id: string): Promise<void> {
  try {
    const ids = (await kvs.get<string[]>(indexKey)) ?? [];
    const next = ids.filter((x) => x !== id);
    if (next.length !== ids.length) {
      await kvs.set(indexKey, next);
    }
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

/** Rebuild an index wholesale (used by seed removal, where many ids go at once). */
export async function setScopeIndex(indexKey: string, ids: string[]): Promise<void> {
  try {
    await kvs.set(indexKey, ids);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

/** Which index keys does this commitment live under? */
export function indexKeysForScope(scope: Selector[]): string[] {
  return scope.length === 0 ? [SITE_INDEX_KEY] : scope.map(scopeIndexKey);
}

export async function appendAudit(entry: AuditEntry): Promise<void> {
  try {
    const key = `audit:${entry.ts}:${crypto.randomUUID()}`;
    await kvs.set(key, entry);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export interface AuditPage {
  entries: AuditEntry[];
  /** True when the log is longer than the read cap — the oldest entries were not read. */
  truncated?: boolean;
}

/** Forge KVS answers at most 100 values per query page (LIST_QUERY_LIMIT_EXCEEDED above it). */
export const KVS_PAGE_MAX = 100;
/** Most audit pages one call will read — 2,000 entries — so a long log cannot exhaust an invocation. */
export const AUDIT_MAX_PAGES = 20;

/**
 * Pure paging loop, exported for tests: follow cursors until the store has no
 * more or the page cap is hit. Returns everything read and whether it stopped early.
 */
export async function readAllPages<T>(
  fetchPage: (cursor?: string) => Promise<{ results: T[]; nextCursor?: string }>,
  maxPages: number
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await fetchPage(cursor);
    items.push(...(page.results ?? []));
    if (!page.nextCursor) return { items, truncated: false };
    cursor = page.nextCursor;
  }
  return { items, truncated: true };
}

/** Most register pages one call will read — 5,000 decisions. */
export const REGISTER_MAX_PAGES = 50;

/** One page of keys under a prefix, at the KVS page maximum. */
async function prefixPage(prefix: string, cursor?: string) {
  let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(KVS_PAGE_MAX);
  if (cursor) q = q.cursor(cursor);
  const page = await q.getMany();
  return { results: page.results ?? [], nextCursor: page.nextCursor };
}

/**
 * Audit listing — a legitimate kvs.query use: `beginsWith('audit:')`,
 * eventual consistency harmless here. KVS returns keys in ascending order
 * (oldest first) and at most 100 per page, so this pages through the log and
 * keeps the newest `limit`. Reading only the first page would hide every
 * entry after the hundredth.
 */
export async function listAudit(limit = 100): Promise<AuditPage> {
  try {
    const { items, truncated } = await readAllPages((cursor) => prefixPage('audit:', cursor), AUDIT_MAX_PAGES);
    const entries = items.map((r) => r.value as AuditEntry);
    entries.sort((a, b) => (a.ts < b.ts ? 1 : -1));
    return { entries: entries.slice(0, limit), truncated: truncated || entries.length > limit };
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

/**
 * Register listing for the console — query-based (eventually consistent) on
 * purpose: the verdict path never reads through here.
 */
export async function listAllCommitments(): Promise<Commitment[]> {
  try {
    // Every page, not just the first 100 — a register past 100 decisions
    // must not silently lose its tail in the console, the export or the mirror.
    const { items } = await readAllPages((cursor) => prefixPage('commitment:', cursor), REGISTER_MAX_PAGES);
    return items.map((r) => r.value as Commitment);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export interface ScopeCount {
  selector: Selector;
  count: number;
}

/** Selector counts for the console dropdown — the counts are the feature. */
export async function listScopeCounts(): Promise<ScopeCount[]> {
  try {
    const { items } = await readAllPages((cursor) => prefixPage('scope:', cursor), REGISTER_MAX_PAGES);
    return items
      .filter((r) => r.key !== SITE_INDEX_KEY)
      .map((r) => ({
        selector: (r.key as string).slice('scope:'.length),
        count: Array.isArray(r.value) ? (r.value as string[]).length : 0,
      }))
      .sort((a, b) => a.selector.localeCompare(b.selector));
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

// ── Config keys ────────────────────────────────────────────────────────────

export async function isAdvisory(): Promise<boolean> {
  try {
    return (await kvs.get<boolean>('config:advisory')) ?? false;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function setAdvisory(value: boolean): Promise<void> {
  try {
    await kvs.set('config:advisory', value);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

/**
 * Does this installation hold a decision register at all — any commitment
 * ever written, or the example team? Used only on the agent/MCP path: an
 * external MCP call can run in a different product's installation (e.g.
 * Confluence) whose storage is empty, and an empty register there must not
 * read as "nothing binds". Strictly a presence check: one key is enough.
 */
export async function registerExists(): Promise<boolean> {
  try {
    if ((await kvs.get<boolean>('config:seeded')) === true) return true;
    const page = await kvs.query().where('key', WhereConditions.beginsWith('commitment:')).limit(1).getMany();
    return (page.results?.length ?? 0) > 0;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function isSeeded(): Promise<boolean> {
  try {
    return (await kvs.get<boolean>('config:seeded')) ?? false;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function setSeeded(value: boolean): Promise<void> {
  try {
    await kvs.set('config:seeded', value);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export interface MirrorStatus {
  ok: boolean;
  ts: string;
  pushed?: number;
  deleted?: number;
  error?: string;
  skipped?: string;
  /** Objects the graph refused, with its own validation messages. */
  rejected?: string[];
  /** The last search-index check, per mirrored record — the graph's own answer. */
  index?: { checkedAt: string; records: MirrorIndexRecord[] };
}

export interface MirrorIndexRecord {
  displayId: string;
  status: string;
  lastIndexed?: string;
  message?: string;
}

export async function getMirrorStatus(): Promise<MirrorStatus | undefined> {
  try {
    return (await kvs.get<MirrorStatus>('config:mirror-status')) ?? undefined;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function setMirrorStatus(status: MirrorStatus): Promise<void> {
  try {
    await kvs.set('config:mirror-status', status);
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export interface GraphConnection {
  connectionId: string;
  name?: string;
  savedAt: string;
}

export async function getGraphConnection(): Promise<GraphConnection | undefined> {
  try {
    return (await kvs.get<GraphConnection>('graph:connection')) ?? undefined;
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

export async function setGraphConnection(conn: GraphConnection | undefined): Promise<void> {
  try {
    if (conn) {
      await kvs.set('graph:connection', conn);
    } else {
      await kvs.delete('graph:connection');
    }
  } catch (e) {
    throw new StoreUnavailableError(e);
  }
}

// ── Call ledger (read by src/store/calls.ts) ────────────────────────────────

export interface CallStats {
  count: number;
  failures: number;
  first: string;
  last: string;
}

const CALL_PREFIX = 'calls:';

/**
 * Count one run of an entry point. A read-modify-write, so two calls in the
 * same instant can count once: the ledger is a lower bound, never inflated.
 * Never throws — the ledger must not change what a call returns.
 */
export async function recordCall(name: string, ok: boolean): Promise<void> {
  try {
    const key = `${CALL_PREFIX}${name}`;
    const now = new Date().toISOString();
    const prev = (await kvs.get(key)) as CallStats | undefined;
    await kvs.set(key, {
      count: (prev?.count ?? 0) + 1,
      failures: (prev?.failures ?? 0) + (ok ? 0 : 1),
      first: prev?.first ?? now,
      last: now,
    } satisfies CallStats);
  } catch {
    /* the ledger never decides an answer */
  }
}

/** Every entry in the call ledger, by name. */
export async function listCalls(): Promise<Record<string, CallStats>> {
  const { items } = await readAllPages((cursor) => prefixPage(CALL_PREFIX, cursor), 10);
  const out: Record<string, CallStats> = {};
  for (const r of items) out[(r as { key: string }).key.slice(CALL_PREFIX.length)] = (r as { value: CallStats }).value;
  return out;
}
