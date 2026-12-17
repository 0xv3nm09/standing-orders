/**
 * FR-12 — the Teamwork Graph mirror, best effort by design. Site-wide
 * commitments are pushed as `atlassian:document` objects (the only shape a
 * connector can emit for this content) so Rovo Search can find them without
 * the app being open.
 *
 * Honest limitation, documented in the README: the mirror is a readable
 * document, not a typed object — supersession reasoning lives in the app.
 * And it mirrors **site-wide commitments only**: the connector API cannot
 * reproduce per-scope ACLs, so a scoped commitment stays in the app, where
 * the permission filter already governs who sees it. Scoped records that a
 * previous sync pushed are deleted on the next sync — the graph is brought
 * in line, not abandoned.
 *
 * If the connector is not connected, or a sync fails, the app is fully
 * functional and the Settings tab says the mirror is stale — never hides it.
 */
import { graph, types } from '@forge/teamwork-graph';
import type { Commitment } from '../core/types';
import { displayId, isMirrorable } from '../core/types';
import * as store from '../store/store';

type GraphDocument = types.DocumentObject;

/** Only site-wide commitments reach the graph — see the module comment. The
 *  predicate lives in core so the web interface shows the same push set. */
export { isMirrorable };

export function toDocument(c: Commitment, baseUrl: string): GraphDocument {
  const label = displayId(c.id);
  const lines = [
    `${label} — ${c.statement}`,
    ``,
    `kind: ${c.kind}`,
    `status: ${c.status}${c.superseded_by ? ` (replaced by ${displayId(c.superseded_by)})` : ''}`,
    `scope: ${c.scope.length ? c.scope.join(', ') : 'site-wide'}`,
    `effective from: ${c.effective_from}`,
    c.review_by ? `review by: ${c.review_by}` : ``,
    `confirmed: ${c.confirmed_at ?? 'not confirmed'}`,
    `evidence: ${c.evidence.join(', ') || 'none recorded'}`,
  ].filter(Boolean);
  const url = c.evidence[0]?.startsWith('http')
    ? c.evidence[0]
    : `${baseUrl.replace(/\/$/, '')}/browse/${c.evidence[0] ?? ''}`;
  // Site-wide commitments carry no source ACL, so the object is visible to
  // the whole workspace — which is exactly why only site-wide records are
  // mirrored. See the module comment.
  return {
    schemaVersion: '1.0',
    id: c.id,
    updateSequenceNumber: Date.parse(c.confirmed_at ?? c.created_at) || 0,
    displayName: `${label}: ${c.statement.slice(0, 80)}`,
    description: c.statement,
    url,
    createdAt: c.created_at,
    lastUpdatedAt: c.confirmed_at ?? c.created_at,
    permissions: {
      accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }],
    },
    'atlassian:document': {
      // `category` is optional in the SDK's types but required by the graph:
      // without it every push failed with "AtlassianDocumentType ... category
      // ... missing" (found live — see FEEDBACK D12).
      type: { category: 'DOCUMENT', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: lines.join('\n') },
    },
  };
}

export interface MirrorRunResult {
  ok: boolean;
  pushed?: number;
  deleted?: number;
  skipped?: string;
  error?: string;
  rejected?: string[];
}

/** The graph's validation messages for one refused object, as one line. */
function describeRejection(r: { key?: { entityId?: Record<string, string> }; errors?: { message?: string; key?: string }[] }) {
  const id = Object.values(r.key?.entityId ?? {}).join('/') || 'unknown object';
  const why = (r.errors ?? []).map((e) => [e.key, e.message].filter(Boolean).join(': ')).join('; ') || 'no reason given';
  return `${id}: ${why}`;
}

export async function syncMirror(baseUrl = ''): Promise<MirrorRunResult> {
  const connection = await store.getGraphConnection().catch(() => undefined);
  if (!connection) {
    const result = { ok: true, skipped: 'no connection — the mirror is not set up' };
    await store.setMirrorStatus({ ok: true, ts: new Date().toISOString(), skipped: result.skipped });
    return result;
  }

  let all: Commitment[];
  try {
    all = await store.listAllCommitments();
  } catch (e) {
    const error = `store read failed: ${String(e)}`;
    await store.setMirrorStatus({ ok: false, ts: new Date().toISOString(), error }).catch(() => undefined);
    return { ok: false, error };
  }

  const keep = all.filter(isMirrorable);
  const drop = all.filter((c) => !isMirrorable(c)).map((c) => c.id);

  try {
    // Deletion first: a scoped record a previous sync pushed must leave the
    // graph regardless of whether the site-wide push lands.
    let deleted: number | undefined;
    if (drop.length > 0) {
      const response = await graph.deleteObjectsByExternalId({
        connectionId: connection.connectionId,
        objectType: 'atlassian:document',
        externalIds: drop,
      });
      deleted = drop.length;
      if (response && response.success === false) {
        throw new Error(response.error ?? 'deleteObjectsByExternalId reported failure');
      }
    }
    let pushed: number | undefined;
    let rejected: string[] = [];
    if (keep.length > 0) {
      // The SDK does not throw when the graph refuses: it answers
      // success:false, or lists objects under results.rejected. Both are
      // read here — counting what was sent as "pushed" hid a refusal before.
      const response = await graph.setObjects({
        connectionId: connection.connectionId,
        objects: keep.map((c) => toDocument(c, baseUrl)),
      });
      if (!response || response.success === false) {
        throw new Error(response?.error ?? 'setObjects reported failure');
      }
      rejected = (response.results?.rejected ?? []).map(describeRejection);
      const accepted = response.results?.accepted;
      pushed = accepted ? accepted.length : keep.length - rejected.length;
    }
    const ok = rejected.length === 0;
    await store.setMirrorStatus({
      ok,
      ts: new Date().toISOString(),
      pushed,
      deleted,
      rejected: rejected.length ? rejected : undefined,
      error: ok ? undefined : `the graph refused ${rejected.length} of ${keep.length}: ${rejected.join(' | ')}`,
      skipped: keep.length === 0 ? 'no site-wide commitments to mirror' : undefined,
    });
    return ok ? { ok, pushed, deleted } : { ok, pushed, deleted, rejected, error: `the graph refused ${rejected.length} of ${keep.length}` };
  } catch (e) {
    const error = String(e);
    await store.setMirrorStatus({ ok: false, ts: new Date().toISOString(), error }).catch(() => undefined);
    return { ok: false, error };
  }
}

/** Most records one index check asks about — each is one call to the graph. */
export const INDEX_CHECK_MAX = 10;

/**
 * Ask the graph, per mirrored record, whether it is indexed for search
 * (INDEXED / NOT_INDEXED / UNKNOWN). Indexing runs after a push, on
 * Atlassian's schedule, so "pushed" and "findable in Rovo Search" are
 * different facts; this reports the second from the graph's own answer
 * and keeps it on the mirror status, so it travels in the proof bundle.
 */
export async function checkMirrorIndex(): Promise<{ ok: boolean; checkedAt: string; records: store.MirrorIndexRecord[]; error?: string }> {
  const checkedAt = new Date().toISOString();
  const connection = await store.getGraphConnection().catch(() => undefined);
  if (!connection) return { ok: false, checkedAt, records: [], error: 'no connection — the mirror is not set up' };
  let all: Commitment[];
  try {
    all = await store.listAllCommitments();
  } catch (e) {
    return { ok: false, checkedAt, records: [], error: `store read failed: ${String(e)}` };
  }
  const records: store.MirrorIndexRecord[] = [];
  for (const c of all.filter(isMirrorable).slice(0, INDEX_CHECK_MAX)) {
    try {
      // Is it in the graph at all? The index-status call answers NOT_INDEXED
      // even for an object the graph never accepted (seen live), so the
      // object is read back first and "not in the graph" is said plainly.
      const found = (await graph.getObjectByExternalId({
        connectionId: connection.connectionId,
        objectType: 'atlassian:document',
        externalId: c.id,
      })) as { success?: boolean; object?: unknown; error?: string };
      if (!found || found.success === false || !found.object) {
        records.push({ displayId: displayId(c.id), status: 'NOT_IN_GRAPH', message: found?.error ?? 'the graph has no such object' });
        continue;
      }
      const r = (await graph.getObjectIndexStatusByExternalId({
        connectionId: connection.connectionId,
        objectType: 'atlassian:document',
        externalId: c.id,
      })) as { success?: boolean; status?: string; lastIndexedModifiedDate?: string; message?: string; error?: string };
      records.push(
        r && r.success !== false
          ? { displayId: displayId(c.id), status: r.status ?? 'UNKNOWN', lastIndexed: r.lastIndexedModifiedDate, message: r.message }
          : { displayId: displayId(c.id), status: 'ERROR', message: r?.error ?? 'no answer' }
      );
    } catch (e) {
      records.push({ displayId: displayId(c.id), status: 'ERROR', message: String(e) });
    }
  }
  const prev = await store.getMirrorStatus().catch(() => undefined);
  if (prev) await store.setMirrorStatus({ ...prev, index: { checkedAt, records } }).catch(() => undefined);
  return { ok: true, checkedAt, records };
}

/** graph:connector lifecycle — remember the connection, forget it on delete. */
export async function onConnectionChange(
  request: { action?: string; connectionId?: string; name?: string } & Record<string, unknown>
): Promise<{ result: string }> {
  const action = request?.action ?? '';
  if (action === 'DELETED') {
    await store.setGraphConnection(undefined);
    return { result: 'disconnected' };
  }
  if (action === 'CREATED' || action === 'UPDATED') {
    if (!request.connectionId) return { result: 'missing connectionId' };
    await store.setGraphConnection({
      connectionId: request.connectionId,
      name: request.name,
      savedAt: new Date().toISOString(),
    });
    return { result: 'connected' };
  }
  return { result: `ignored action ${action}` };
}
