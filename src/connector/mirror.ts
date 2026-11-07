/**
 * FR-12 — the Teamwork Graph mirror, best effort by design. Each confirmed
 * commitment is pushed as an `atlassian:document` (the only shape a
 * connector can emit for this content) so Rovo Search can find it without
 * the app being open.
 *
 * Honest limitation, documented in the README: the mirror is a readable
 * document, not a typed object. Supersession reasoning lives in the app.
 * If the connector is not connected, or a sync fails, the app is fully
 * functional and the Settings tab says the mirror is stale — never hides it.
 */
import { graph } from '@forge/teamwork-graph';
import type { Commitment } from '../core/types';
import { displayId } from '../core/types';
import * as store from '../store/store';

interface DocumentObject {
  schemaVersion: '1.0';
  id: string;
  objectType: 'atlassian:document';
  displayName: string;
  url: string;
  'atlassian:document': {
    type: 'text/plain';
    content: string;
  };
}

export function toDocument(c: Commitment, baseUrl: string): DocumentObject {
  const label = displayId(c.id);
  const lines = [
    `${label} — ${c.statement}`,
    ``,
    `kind: ${c.kind}`,
    `status: ${c.status}${c.superseded_by ? ` (replaced by ${displayId(c.superseded_by)})` : ''}`,
    `scope: ${c.scope.length ? c.scope.join(', ') : 'site-wide'}`,
    `effective from: ${c.effective_from}`,
    `confirmed: ${c.confirmed_at ?? 'not confirmed'}`,
    `evidence: ${c.evidence.join(', ') || 'none recorded'}`,
  ];
  const url = c.evidence[0]?.startsWith('http')
    ? c.evidence[0]
    : `${baseUrl.replace(/\/$/, '')}/browse/${c.evidence[0] ?? ''}`;
  return {
    schemaVersion: '1.0',
    id: c.id,
    objectType: 'atlassian:document',
    displayName: `${label}: ${c.statement.slice(0, 80)}`,
    url,
    'atlassian:document': {
      type: 'text/plain',
      content: lines.join('\n'),
    },
  };
}

export interface MirrorRunResult {
  ok: boolean;
  pushed?: number;
  skipped?: string;
  error?: string;
}

export async function syncMirror(baseUrl = ''): Promise<MirrorRunResult> {
  const connection = await store.getGraphConnection().catch(() => undefined);
  if (!connection) {
    const result = { ok: true, skipped: 'no connection — the mirror is not set up' };
    await store.setMirrorStatus({ ok: true, ts: new Date().toISOString(), skipped: result.skipped });
    return result;
  }

  let commitments: Commitment[];
  try {
    // Mirror confirmed (active or superseded) commitments — history stays readable.
    commitments = (await store.listAllCommitments()).filter(
      (c) => c.status === 'active' || c.status === 'superseded'
    );
  } catch (e) {
    const error = `store read failed: ${String(e)}`;
    await store.setMirrorStatus({ ok: false, ts: new Date().toISOString(), error }).catch(() => undefined);
    return { ok: false, error };
  }

  try {
    const response = await graph.setObjects({
      connectionId: connection.connectionId,
      objects: commitments.map((c) => toDocument(c, baseUrl)) as never,
    });
    const pushed = commitments.length;
    await store.setMirrorStatus({ ok: true, ts: new Date().toISOString(), pushed });
    return { ok: true, pushed };
  } catch (e) {
    const error = String(e);
    await store.setMirrorStatus({ ok: false, ts: new Date().toISOString(), error }).catch(() => undefined);
    return { ok: false, error };
  }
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
