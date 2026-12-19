/**
 * Resetting the example team — found live. Removal deleted only the seven
 * seeded ids, so after a reload the override CMT-0CAD stayed active beside
 * the CMT-0007 it had replaced, and the agent's draft CMT-D403 outlived the
 * project it came from. Reload skipped existing records, so it never reset.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import seedData from '../src/store/seed-data.json';
import type { Commitment } from '../src/core/types';

const kv = new Map<string, Commitment>();
const indexes = new Map<string, string[]>();
const audits: unknown[] = [];

vi.mock('@forge/api', () => ({ default: { asApp: () => ({ requestJira: async () => ({ ok: true, status: 204, json: async () => ({}), text: async () => '' }) }) }, assumeTrustedRoute: (s: string) => s, route: () => '' }));
vi.mock('../src/actions/siteInfo', () => ({ getSiteBaseUrl: async () => 'https://one-atlas-vipr.atlassian.net' }));
vi.mock('../src/store/commitments', () => ({ audit: vi.fn(async (...a: unknown[]) => void audits.push(a)) }));
vi.mock('../src/store/store', () => ({
  listAllCommitments: vi.fn(async () => [...kv.values()]),
  getCommitment: vi.fn(async (id: string) => kv.get(id)),
  putCommitment: vi.fn(async (c: Commitment) => void kv.set(c.id, c)),
  deleteCommitment: vi.fn(async (id: string) => void kv.delete(id)),
  addToScopeIndex: vi.fn(async (k: string, id: string) => void indexes.set(k, [...(indexes.get(k) ?? []), id])),
  setScopeIndex: vi.fn(async (k: string, ids: string[]) => void indexes.set(k, ids)),
  indexKeysForScope: (scope: string[]) => (scope.length === 0 ? ['scope:__site__'] : scope.map((s) => `scope:${s}`)),
  setSeeded: vi.fn(async () => undefined),
}));

const { exampleRecordIds, resetExampleDecisions } = await import('../src/store/seed');

const OVERRIDE = '00000000-0000-4000-8000-000000000cad';
const DRAFT = 'ffffffff-0000-4000-8000-00000000d403';
const OTHER = 'eeeeeeee-0000-4000-8000-000000000001';
const SEVEN = '00000000-0000-4000-8000-000000000007';

const rec = (id: string, over: Partial<Commitment> = {}): Commitment => ({
  id, kind: 'decision', statement: id, scope: ['project:SHIP'], status: 'active', owner: 'o',
  effective_from: '2026-01-01', superseded_by: null, supersedes: null, evidence: [], serves_goal: null,
  created_by: 'o', created_at: '2026-01-01T00:00:00Z', confirmed_by: 'o', confirmed_at: '2026-01-01T00:00:00Z', ...over,
});

/** The live site as found on Dec 17: CMT-0007 overridden, a draft from SHIP-5, and one unrelated decision. */
async function liveState() {
  kv.clear(); indexes.clear(); audits.length = 0;
  await resetExampleDecisions('acc', 'acc', 'https://one-atlas-vipr.atlassian.net');
  kv.set(SEVEN, { ...kv.get(SEVEN)!, status: 'superseded', superseded_by: OVERRIDE });
  kv.set(OVERRIDE, rec(OVERRIDE, { statement: 'Override: ledger down', supersedes: SEVEN, scope: ['project:SHIP', 'component:payments'], evidence: ['https://one-atlas-vipr.atlassian.net/browse/SHIP-18'] }));
  kv.set(DRAFT, rec(DRAFT, { status: 'draft', confirmed_by: null, confirmed_at: null, evidence: ['https://one-atlas-vipr.atlassian.net/browse/SHIP-5'] }));
  kv.set(OTHER, rec(OTHER, { scope: ['project:OPS'], evidence: ['https://one-atlas-vipr.atlassian.net/browse/OPS-1'] }));
}

beforeEach(liveState);

describe('exampleRecordIds', () => {
  it('takes the seeded decisions, what supersedes them, and drafts evidenced by a SHIP issue — not other projects', () => {
    const ids = exampleRecordIds([...kv.values()]);
    expect(ids).toEqual(expect.arrayContaining([SEVEN, OVERRIDE, DRAFT]));
    expect(ids).not.toContain(OTHER);
    expect(ids).toHaveLength(seedData.commitments.length + 2);
  });

  it('does not match an issue key that merely starts with SHIP (SHIPPING-1)', () => {
    const x = rec('x', { evidence: ['https://s.atlassian.net/browse/SHIPPING-1'], scope: ['project:SHIPPING'] });
    expect(exampleRecordIds([x])).not.toContain('x');
  });
});

describe('resetExampleDecisions', () => {
  it('puts CMT-0007 back as active and binding, with no override beside it', async () => {
    const r = await resetExampleDecisions('acc', 'acc', 'https://one-atlas-vipr.atlassian.net');
    expect(r.ok).toBe(true);
    expect(kv.get(SEVEN)!.status).toBe('active');
    expect(kv.get(SEVEN)!.superseded_by).toBeNull();
    expect(kv.has(OVERRIDE)).toBe(false);
    expect(kv.has(DRAFT)).toBe(false);
    expect(kv.has(OTHER)).toBe(true);
    expect(kv.size).toBe(seedData.commitments.length + 1);
  });

  it('rebuilds the indexes: no index still points at a removed record', async () => {
    await resetExampleDecisions('acc', 'acc');
    for (const [key, ids] of indexes) for (const id of ids) expect(kv.has(id), `${key} → ${id}`).toBe(true);
    expect(indexes.get('scope:component:payments')).toContain(SEVEN);
  });

  it('is on the record', async () => {
    audits.length = 0;
    await resetExampleDecisions('acc', 'acc');
    expect(JSON.stringify(audits)).toContain('"reset":true');
  });
});

describe('issue descriptions', () => {
  it('render lines as paragraphs, "- " lines as one bullet list, and the record line in bold', async () => {
    const { adfDescription } = await import('../src/store/seed');
    const doc = adfDescription(['Decision record — CMT-0007.', 'Why: because.', '- one', '- two', 'After.']);
    expect(doc.content.map((n) => n.type)).toEqual(['paragraph', 'paragraph', 'bulletList', 'paragraph']);
    expect((doc.content[2]!.content as unknown[]).length).toBe(2);
    const first = (doc.content[0]!.content as Array<{ marks?: Array<{ type: string }> }>)[0]!;
    expect(first.marks?.[0]?.type).toBe('strong');
    expect((doc.content[1]!.content as Array<{ marks?: unknown }>)[0]!.marks).toBeUndefined();
  });
});
