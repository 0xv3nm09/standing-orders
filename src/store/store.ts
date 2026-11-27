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
}

/**
 * Audit listing — the one legitimate kvs.query use: `beginsWith('audit:')`,
 * eventual consistency harmless here. Keys sort chronologically; newest first.
 */
export async function listAudit(limit = 100): Promise<AuditPage> {
  try {
    const page = await kvs
      .query()
      .where('key', WhereConditions.beginsWith('audit:'))
      .limit(limit)
      .getMany();
    const entries = (page.results ?? []).map((r) => r.value as AuditEntry);
    entries.sort((a, b) => (a.ts < b.ts ? 1 : -1));
    return { entries };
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
    const page = await kvs
      .query()
      .where('key', WhereConditions.beginsWith('commitment:'))
      .limit(100)
      .getMany();
    return (page.results ?? []).map((r) => r.value as Commitment);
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
    const page = await kvs
      .query()
      .where('key', WhereConditions.beginsWith('scope:'))
      .limit(100)
      .getMany();
    return (page.results ?? [])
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
