/**
 * WP-1 — the mirror against the connector SDK's real contract (T-24…T-28).
 * The graph SDK is mocked; the store is an in-memory map.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const records = new Map<string, unknown>();
const statuses: unknown[] = [];
let storeFault = false;
let failDelete = false;

vi.mock('@forge/teamwork-graph', () => ({
  graph: {
    setObjects: vi.fn(async (req: { objects: unknown[] }) => ({ success: true, acceptedObjects: req.objects.length })),
    deleteObjectsByExternalId: vi.fn(async () => {
      if (failDelete) return { success: false, error: 'graph rejected the delete' };
      return { success: true };
    }),
  },
  types: {},
}));

vi.mock('../src/store/store', () => ({
  getGraphConnection: vi.fn(async () => ({ connectionId: 'conn-1', savedAt: '2026-11-01T00:00:00Z' })),
  setMirrorStatus: vi.fn(async (s: unknown) => {
    statuses.push(s);
  }),
  listAllCommitments: vi.fn(async () => {
    if (storeFault) throw new Error('kvs down');
    return [...records.values()];
  }),
}));

import { isMirrorable, syncMirror, toDocument } from '../src/connector/mirror';
import { graph } from '@forge/teamwork-graph';
import type { Commitment } from '../src/core/types';
import seedFixture from '../src/store/seed-data.json';
import { selectBinding } from '../src/core/matcher';

function c(id: string, scope: string[] = [], over: Partial<Commitment> = {}): Commitment {
  return {
    id,
    kind: 'decision',
    statement: `Statement of ${id}`,
    scope,
    status: 'active',
    owner: 'amara',
    effective_from: '2026-06-21',
    superseded_by: null,
    supersedes: null,
    evidence: ['https://x.atlassian.net/browse/SHIP-18'],
    serves_goal: null,
    created_by: 'amara',
    created_at: '2026-06-21T00:00:00Z',
    confirmed_by: 'amara',
    confirmed_at: '2026-06-21T00:00:00Z',
    ...over,
  };
}

beforeEach(() => {
  records.clear();
  statuses.length = 0;
  storeFault = false;
  failDelete = false;
  vi.clearAllMocks();
});

describe('T-24 — the document carries the connector API contract', () => {
  it('permissions, timestamps, updateSequenceNumber and nested content are present', () => {
    const doc = toDocument(c('a'), 'https://shipfast.atlassian.net');
    const perms = Array.isArray(doc.permissions) ? doc.permissions[0] : doc.permissions;
    expect(perms.accessControls[0].principals[0].type).toBe('ATLASSIAN_WORKSPACE');
    expect(doc.lastUpdatedAt).toBe('2026-06-21T00:00:00Z');
    expect(doc.createdAt).toBe('2026-06-21T00:00:00Z');
    expect(doc.updateSequenceNumber).toBeGreaterThan(0);
    expect(doc['atlassian:document'].content.mimeType).toBe('text/plain');
    expect(doc['atlassian:document'].content.text).toContain('Statement of a');
    expect(doc['atlassian:document'].type.mimeType).toBe('text/plain');
  });
});

describe('T-25/T-26 — only site-wide commitments are mirrored', () => {
  it('a scoped commitment is excluded from the push set', () => {
    expect(isMirrorable(c('scoped', ['project:SHIP']))).toBe(false);
    expect(isMirrorable(c('comp', ['component:payments']))).toBe(false);
  });

  it('a site-wide commitment is included; superseded site-wide stays readable', () => {
    expect(isMirrorable(c('site', []))).toBe(true);
    expect(isMirrorable(c('old', [], { status: 'superseded', superseded_by: 'x' }))).toBe(true);
    expect(isMirrorable(c('draft', [], { status: 'draft', confirmed_by: null }))).toBe(false);
  });

  it('syncMirror pushes site-wide objects and deletes previously-mirrored scoped ones (T-27)', async () => {
    records.set('site', c('site', []));
    records.set('scoped', c('scoped', ['project:SHIP']));
    const result = await syncMirror('https://shipfast.atlassian.net');
    expect(result.ok).toBe(true);
    expect(result.pushed).toBe(1);
    expect(result.deleted).toBe(1);
    expect(graph.setObjects).toHaveBeenCalledTimes(1);
    const pushed = vi.mocked(graph.setObjects).mock.calls[0][0].objects as unknown as Commitment[];
    expect(pushed.map((o) => o.id)).toEqual(['site']);
    expect(graph.deleteObjectsByExternalId).toHaveBeenCalledWith({
      connectionId: 'conn-1',
      objectType: 'atlassian:document',
      externalIds: ['scoped'],
    });
  });

  it('nothing to push and nothing to delete skips both calls (T-28 adjacent)', async () => {
    const result = await syncMirror('');
    expect(result.ok).toBe(true);
    expect(result.pushed).toBeUndefined();
    expect(result.deleted).toBeUndefined();
    expect(graph.setObjects).not.toHaveBeenCalled();
  });
});

describe('T-28 — a fault never escapes into the trigger', () => {
  it('a store failure mid-sync reports status ok:false and resolves without throwing', async () => {
    storeFault = true;
    await expect(syncMirror('')).resolves.toMatchObject({ ok: false });
    const last = statuses[statuses.length - 1] as { ok: boolean; error?: string };
    expect(last.ok).toBe(false);
    expect(last.error).toContain('kvs down');
  });

  it('a failed graph delete reports status ok:false instead of publishing half the truth', async () => {
    records.set('scoped', c('scoped', ['project:SHIP']));
    failDelete = true;
    const result = await syncMirror('');
    expect(result.ok).toBe(false);
    const last = statuses[statuses.length - 1] as { ok: boolean; error?: string };
    expect(last.ok).toBe(false);
    expect(graph.setObjects).not.toHaveBeenCalled();
  });
});

describe('T-12 — the seeded scenario gives the mirror something to push (FR-12)', () => {
  const seeded = (seedFixture.commitments as Array<{ id: string; scope: string[]; status: string; effective_from: string; superseded_by: string | null }>)
    .map((r) => c(r.id, r.scope, { status: r.status as Commitment['status'], effective_from: r.effective_from, superseded_by: r.superseded_by }));

  it('exactly one seeded record is mirrorable: the site-wide one', () => {
    expect(seeded.filter(isMirrorable).map((r) => r.id.slice(-4))).toEqual(['0013']);
  });

  it('a sync after seeding pushes it', async () => {
    for (const r of seeded) records.set(r.id, r);
    await syncMirror('https://x.atlassian.net');
    expect(graph.setObjects).toHaveBeenCalledTimes(1);
    const pushed = vi.mocked(graph.setObjects).mock.calls[0][0].objects as Array<{ externalId?: string; displayName?: string }>;
    expect(pushed).toHaveLength(1);
  });

  it('it binds nothing today: dropped as not_effective, so the unconstrained check still allows', () => {
    const r = selectBinding(seeded, { selectors: ['repo:unrelated-repo'], onDate: '2026-12-15' });
    expect(r.binding).toHaveLength(0);
    expect(r.dropped.map((d) => [d.id.slice(-4), d.reason])).toEqual([['0013', 'not_effective']]);
  });
});

