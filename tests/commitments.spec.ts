/**
 * Domain write-path tests over a mocked store (kvs itself only runs inside
 * Forge). These cover the spec's ordering rules — the things that must be
 * true regardless of platform: the human confirmation gate (FR-09, T-09),
 * the fail-closed supersession sequence (UC-06, T-19), override-as-record
 * (UC-07, T-11) and write validation (FR-02).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const records = new Map<string, unknown>();
const audits: unknown[] = [];
const indexMap: Record<string, string[]> = {};
let failPutFor: ((record: { id: string; status?: string }) => boolean) | null = null;

vi.mock('../src/store/store', () => ({
  getCommitment: vi.fn(async (id: string) => records.get(id)),
  putCommitment: vi.fn(async (record: { id: string }) => {
    if (failPutFor && failPutFor(record as never)) {
      throw new Error('kvs write failed (simulated)');
    }
    records.set(record.id, record);
  }),
  deleteCommitment: vi.fn(async (id: string) => {
    records.delete(id);
  }),
  readScopeIndex: vi.fn(async (key: string) => indexMap[key] ?? []),
  addToScopeIndex: vi.fn(async () => undefined),
  removeFromScopeIndex: vi.fn(async () => undefined),
  setScopeIndex: vi.fn(async () => undefined),
  indexKeysForScope: vi.fn((scope: string[]) =>
    scope.length === 0 ? ['scope:__site__'] : scope.map((s) => `scope:${s}`)
  ),
  appendAudit: vi.fn(async (entry: unknown) => {
    audits.push(entry);
  }),
  listAllCommitments: vi.fn(async () => [...records.values()] as never[]),
}));

import {
  ValidationError,
  SupersessionIncompleteError,
  createCommitment,
  confirmDraft,
  supersedeCommitment,
  overrideBlock,
} from '../src/store/commitments';
import { APP_ACTOR, MAX_STATEMENT_LENGTH, type Commitment } from '../src/core/types';

const ACTOR = 'account-1';
const ACTOR2 = 'account-2';

function baseInput(over: Record<string, unknown> = {}) {
  return {
    statement: 'Payments writes go through the ledger service only.',
    kind: 'decision' as const,
    scope: ['component:payments'],
    owner: ACTOR,
    evidence: ['https://x.atlassian.net/browse/SHIP-18'],
    ...over,
  };
}

function activeRecord(over: Partial<Commitment> & { id: string }): Commitment {
  return {
    kind: 'decision',
    statement: 'Old decision.',
    scope: ['component:payments'],
    status: 'active',
    owner: ACTOR,
    effective_from: '2026-01-12',
    superseded_by: null,
    supersedes: null,
    evidence: ['https://x.atlassian.net/browse/SHIP-5'],
    serves_goal: null,
    created_by: ACTOR,
    created_at: '2026-01-12T00:00:00Z',
    confirmed_by: ACTOR,
    confirmed_at: '2026-01-12T00:00:00Z',
    ...over,
  };
}

beforeEach(() => {
  records.clear();
  audits.length = 0;
  for (const k of Object.keys(indexMap)) delete indexMap[k];
  failPutFor = null;
  vi.clearAllMocks();
});

describe('WP-5 — the advisory overlap probe (UC-15, T-33…T-36)', () => {
  it('T-33: a new commitment scoped to a selector surfaces the binding record on it', async () => {
    indexMap['scope:component:payments'] = ['a'];
    records.set('a', {
      id: 'a', kind: 'decision', statement: 'Existing rule.', scope: ['component:payments'],
      status: 'active', owner: ACTOR, effective_from: '2026-06-21', superseded_by: null,
      supersedes: null, evidence: ['SHIP-1'], serves_goal: null, created_by: ACTOR,
      created_at: '2026-06-21T00:00:00Z', confirmed_by: ACTOR, confirmed_at: '2026-06-21T00:00:00Z',
    });
    const { findOverlaps } = await import('../src/store/commitments');
    const overlaps = await findOverlaps(['component:payments']);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].selector).toBe('component:payments');
    expect(overlaps[0].existing.map((r) => r.id)).toEqual(['a']);
  });

  it('T-34: a non-overlapping scope returns []', async () => {
    const { findOverlaps } = await import('../src/store/commitments');
    expect(await findOverlaps(['repo:unrelated'])).toEqual([]);
  });

  it('T-35: superseded and draft records never appear as overlaps', async () => {
    indexMap['scope:project:SHIP'] = ['s', 'd'];
    records.set('s', {
      id: 's', kind: 'decision', statement: 'Old.', scope: ['project:SHIP'],
      status: 'superseded', owner: ACTOR, effective_from: '2026-01-01', superseded_by: 'a',
      supersedes: null, evidence: ['SHIP-1'], serves_goal: null, created_by: ACTOR,
      created_at: '2026-01-01T00:00:00Z', confirmed_by: ACTOR, confirmed_at: '2026-01-01T00:00:00Z',
    });
    records.set('d', {
      id: 'd', kind: 'decision', statement: 'Draft.', scope: ['project:SHIP'],
      status: 'draft', owner: ACTOR, effective_from: '2026-01-01', superseded_by: null,
      supersedes: null, evidence: [], serves_goal: null, created_by: 'app',
      created_at: '2026-01-01T00:00:00Z', confirmed_by: null, confirmed_at: null,
    });
    const { findOverlaps } = await import('../src/store/commitments');
    expect(await findOverlaps(['project:SHIP'])).toEqual([]);
  });

  it('T-36: creating alongside an overlap still succeeds and is audited', async () => {
    indexMap['scope:component:payments'] = ['a'];
    records.set('a', {
      id: 'a', kind: 'decision', statement: 'Existing rule.', scope: ['component:payments'],
      status: 'active', owner: ACTOR, effective_from: '2026-06-21', superseded_by: null,
      supersedes: null, evidence: ['SHIP-1'], serves_goal: null, created_by: ACTOR,
      created_at: '2026-06-21T00:00:00Z', confirmed_by: ACTOR, confirmed_at: '2026-06-21T00:00:00Z',
    });
    const created = await createCommitment(baseInput(), ACTOR, 'active');
    expect(created.status).toBe('active');
    expect(audits.some((a) => (a as { action: string }).action === 'create')).toBe(true);
  });

  it('T-39: an invalid review_by is rejected at write time', async () => {
    await expect(createCommitment(baseInput({ review_by: 'soon' }), ACTOR, 'active')).rejects.toThrow(
      /review_by must be an ISO date/
    );
  });
});

describe('T-02 createCommitment — FR-02 validation, FR-09 status rules', () => {
  it('rejects statements over 280 characters with the count', async () => {
    await expect(
      createCommitment(baseInput({ statement: 'x'.repeat(MAX_STATEMENT_LENGTH + 1) }), ACTOR, 'active')
    ).rejects.toThrow(ValidationError);
  });

  it('rejects invalid scope selectors', async () => {
    await expect(
      createCommitment(baseInput({ scope: ['galaxy:AND'] }), ACTOR, 'active')
    ).rejects.toThrow(/invalid scope selector/i);
  });

  it('an active record requires evidence', async () => {
    await expect(createCommitment(baseInput({ evidence: [] }), ACTOR, 'active')).rejects.toThrow(
      /evidence/i
    );
  });

  it('a draft may omit evidence; confirmed_by stays null (FR-09)', async () => {
    const draft = await createCommitment(baseInput({ evidence: [] }), ACTOR, 'draft');
    expect(draft.status).toBe('draft');
    expect(draft.confirmed_by).toBeNull();
    expect(draft.confirmed_at).toBeNull();
  });

  it('an active record carries the human confirmer', async () => {
    const record = await createCommitment(baseInput(), ACTOR, 'active');
    expect(record.status).toBe('active');
    expect(record.confirmed_by).toBe(ACTOR);
    expect(record.confirmed_at).not.toBeNull();
  });
});

describe('confirmDraft — the human confirmation gate (FR-09, T-09)', () => {
  it('the app cannot confirm its own draft', async () => {
    const draft = await createCommitment(baseInput(), APP_ACTOR, 'draft');
    await expect(confirmDraft(draft.id, APP_ACTOR)).rejects.toThrow(/human/i);
  });

  it('a human confirmation activates the draft and audits it', async () => {
    const draft = await createCommitment(baseInput(), APP_ACTOR, 'draft');
    const confirmed = await confirmDraft(draft.id, ACTOR);
    expect(confirmed.status).toBe('active');
    expect(confirmed.confirmed_by).toBe(ACTOR);
    expect(audits.some((a) => (a as { action: string }).action === 'confirm')).toBe(true);
  });

  it('a draft without evidence cannot be confirmed', async () => {
    const draft = await createCommitment(baseInput({ evidence: [] }), APP_ACTOR, 'draft');
    await expect(confirmDraft(draft.id, ACTOR)).rejects.toThrow(/evidence/i);
  });

  it('only drafts can be confirmed — an active record refuses', async () => {
    const record = await createCommitment(baseInput(), ACTOR, 'active');
    await expect(confirmDraft(record.id, ACTOR2)).rejects.toThrow(/draft/);
  });
});

describe('supersedeCommitment — the fail-closed order (UC-06, FR-04, T-19)', () => {
  it('happy path: new active with supersedes, old marked superseded_by, both audited', async () => {
    const old = activeRecord({ id: 'old-1' });
    records.set(old.id, old);
    const outcome = await supersedeCommitment(
      old.id,
      baseInput({ statement: 'New decision.' }),
      ACTOR2
    );
    expect(outcome.newRecord.status).toBe('active');
    expect(outcome.newRecord.supersedes).toBe(old.id);
    expect(outcome.oldRecord.status).toBe('superseded');
    expect(outcome.oldRecord.superseded_by).toBe(outcome.newRecord.id);
    const actions = audits.map((a) => (a as { action: string }).action);
    expect(actions).toContain('supersede');
  });

  it('T-19: when marking the old record fails, the new one is demoted to draft and the old one still binds', async () => {
    const old = activeRecord({ id: 'old-2' });
    records.set(old.id, old);
    failPutFor = (record) => record.id === old.id; // second write fails

    await expect(
      supersedeCommitment(old.id, baseInput({ statement: 'New decision.' }), ACTOR2)
    ).rejects.toBeInstanceOf(SupersessionIncompleteError);

    // The one outcome that must never occur is both inactive.
    const oldNow = records.get(old.id) as Commitment;
    expect(oldNow.status).toBe('active'); // still binds
    expect(oldNow.superseded_by).toBeNull();
    const drafts = [...records.values()].filter((r) => (r as Commitment).status === 'draft');
    expect(drafts).toHaveLength(1); // the successor was demoted
    expect(audits.some((a) => (a as { action: string }).action === 'supersede-failed')).toBe(true);
  });

  it('a draft cannot be superseded', async () => {
    const draft = await createCommitment(baseInput(), APP_ACTOR, 'draft');
    await expect(
      supersedeCommitment(draft.id, baseInput({ statement: 'X.' }), ACTOR)
    ).rejects.toThrow(/draft/);
  });

  it('an already-superseded record refuses, pointing at its successor', async () => {
    const old = activeRecord({ id: 'old-3', superseded_by: 'new-3', status: 'superseded' });
    records.set(old.id, old);
    await expect(
      supersedeCommitment(old.id, baseInput({ statement: 'X.' }), ACTOR)
    ).rejects.toThrow(/already replaced/i);
  });

  it('a failed supersession resumes: the retry activates the successor and marks the old record', async () => {
    const old = activeRecord({ id: 'old-4' });
    records.set(old.id, old);
    failPutFor = (record) => record.id === old.id;
    await expect(
      supersedeCommitment(old.id, baseInput({ statement: 'First try.' }), ACTOR2)
    ).rejects.toBeInstanceOf(SupersessionIncompleteError);
    failPutFor = null;

    const outcome = await supersedeCommitment(
      old.id,
      baseInput({ statement: 'Resumed try.' }),
      ACTOR2
    );
    expect(outcome.resumed).toBe(true);
    expect(outcome.newRecord.statement).toBe('Resumed try.'); // the user's edit wins
    expect(outcome.oldRecord.superseded_by).toBe(outcome.newRecord.id);
    expect([...records.values()].filter((r) => (r as Commitment).status === 'draft')).toHaveLength(0);
  });
});

describe('T-16 — the audit chain (FR-S3, writer actions)', () => {
  it('create, confirm, supersede and override each leave actor, UTC timestamp and commitment id', async () => {
    const first = await createCommitment(baseInput(), ACTOR, 'active');
    const second = await createCommitment(baseInput({ statement: 'Second rule.', scope: ['project:SHIP'] }), ACTOR, 'active');
    // confirm step: a draft created by the app, confirmed by a human
    const draft = await createCommitment(baseInput({ statement: 'Draft rule.', scope: ['project:SHIP'] }), APP_ACTOR, 'draft');
    await confirmDraft(draft.id, ACTOR2);
    await supersedeCommitment(second.id, baseInput({ statement: 'Replacement.', scope: ['project:SHIP'] }), ACTOR);
    await overrideBlock(first.id, 'No longer applies.', ACTOR);

    const actions = audits.map((a) => (a as { action: string }).action);
    expect(actions).toContain('create');
    expect(actions).toContain('confirm');
    expect(actions).toContain('supersede');
    expect(actions).toContain('override');
    for (const entry of audits as Array<{ ts: string; actor: string; commitmentId?: string; action: string }>) {
      expect(entry.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/); // UTC ISO timestamp
      expect(entry.actor).toBeTruthy();
      if (['create', 'confirm', 'supersede', 'override'].includes(entry.action)) {
        expect(entry.commitmentId).toBeTruthy();
      }
    }
  });
});

describe('overrideBlock — override is a record (UC-07, FR-11, T-11)', () => {
  it('requires a reason — there is no silent path', async () => {
    const old = activeRecord({ id: 'old-5' });
    records.set(old.id, old);
    await expect(overrideBlock(old.id, '   ', ACTOR)).rejects.toThrow(/reason/i);
  });

  it('creates a superseding decision carrying the reason and audits the override', async () => {
    const old = activeRecord({ id: 'old-6' });
    records.set(old.id, old);
    const outcome = await overrideBlock(old.id, 'Platform team now owns the bus.', ACTOR2);
    expect(outcome.newRecord.statement).toContain('Platform team now owns the bus.');
    expect(outcome.newRecord.supersedes).toBe(old.id);
    expect(outcome.oldRecord.superseded_by).toBe(outcome.newRecord.id);
    const overrideAudit = audits.find((a) => (a as { action: string }).action === 'override') as {
      detail?: { reason?: string };
    };
    expect(overrideAudit?.detail?.reason).toBe('Platform team now owns the bus.');
  });

  // Found on the first live run: the override copied the old record's review
  // date (2026-10-01), so a decision made today was shown as overdue.
  it('does not inherit the overridden record\'s review date', async () => {
    const old = activeRecord({ id: 'old-7', review_by: '2026-10-01' });
    records.set(old.id, old);
    const outcome = await overrideBlock(old.id, 'Ledger is down for the migration.', ACTOR2);
    expect(outcome.newRecord.review_by).toBeNull();
  });

  it('a plain supersede still carries the review date forward unless told otherwise', async () => {
    const old = activeRecord({ id: 'old-8', review_by: '2027-02-01' });
    records.set(old.id, old);
    const outcome = await supersedeCommitment(old.id, baseInput({ statement: 'A narrower rule.' }), ACTOR);
    expect(outcome.newRecord.review_by).toBe('2027-02-01');
  });
});
