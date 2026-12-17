import { describe, it, expect } from 'vitest';
import { selectBinding, pickCitation, resolveChain, chainHeadFromPointers, MAX_CHAIN_HOPS } from '../src/core/matcher';
import { verdictFor } from '../src/core/verdict';
import type { Commitment } from '../src/core/types';

function c(partial: Partial<Commitment> & { id: string }): Commitment {
  return {
    kind: 'decision',
    statement: 'Payments writes go through the ledger service only.',
    scope: [],
    status: 'active',
    owner: 'amara',
    effective_from: '2026-06-21',
    superseded_by: null,
    supersedes: null,
    evidence: ['SHIP-18'],
    serves_goal: null,
    created_by: 'amara',
    created_at: '2026-06-21T00:00:00Z',
    confirmed_by: 'amara',
    confirmed_at: '2026-06-21T00:00:00Z',
    ...partial,
  };
}

const CTX = { selectors: ['project:SHIP', 'component:payments'], onDate: '2026-11-02' };

describe('selectBinding — scope, status, date, supersession (the matcher spec)', () => {
  it('T-03 (FR-03): a commitment scoped component:payments does not match a context without it', () => {
    const records = [c({ id: 'a', scope: ['component:payments'] })];
    const { binding } = selectBinding(records, { selectors: ['project:SHIP'], onDate: '2026-11-02' });
    expect(binding).toHaveLength(0);
  });

  it('T-03 inverse: the same commitment matches when the context includes the component', () => {
    const records = [c({ id: 'a', scope: ['component:payments'] })];
    const { binding } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['a']);
  });

  it('site-wide (empty scope) commitments bind every context', () => {
    const records = [c({ id: 'site', scope: [] })];
    const { binding } = selectBinding(records, { selectors: ['project:OTHER'], onDate: '2026-11-02' });
    expect(binding.map((r) => r.id)).toEqual(['site']);
  });

  it('scope matching is case- and order-insensitive (normalized)', () => {
    const records = [c({ id: 'a', scope: ['PROJECT:ship'] })];
    const { binding } = selectBinding(records, { selectors: ['project:SHIP'], onDate: '2026-11-02' });
    expect(binding).toHaveLength(1);
  });

  it('drafts never bind, retired never binds (FR-09; retirement is deliberate)', () => {
    const records = [c({ id: 'd1', status: 'draft' }), c({ id: 'd2', status: 'retired' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding).toHaveLength(0);
    expect(unresolved).toEqual([]);
  });

  it('a superseded-status record with no pointer is corruption: it keeps binding and is surfaced', () => {
    // Marked as replaced, pointer lost — the replacement cannot be verified,
    // so the constraint survives (fail closed) and the anomaly is reported.
    const records = [c({ id: 'd3', status: 'superseded' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['d3']);
    expect(unresolved).toEqual(['d3']);
  });

  it('a check dated before effective_from is excluded (allow)', () => {
    const records = [c({ id: 'a', effective_from: '2026-06-21' })];
    const { binding } = selectBinding(records, { selectors: [], onDate: '2026-06-20' });
    expect(binding).toHaveLength(0);
    expect(verdictFor(binding, false).verdict).toBe('allow');
  });

  it('a check dated on effective_from is included (the boundary binds)', () => {
    const records = [c({ id: 'a', effective_from: '2026-06-21' })];
    const { binding } = selectBinding(records, { selectors: [], onDate: '2026-06-21' });
    expect(binding).toHaveLength(1);
  });

  it('T-04: the pointer lives on the old record — superseded_by non-null excludes it', () => {
    const records = [
      c({ id: 'old', effective_from: '2026-01-12', superseded_by: 'new' }),
      c({ id: 'new', effective_from: '2026-09-15', supersedes: 'old' }),
    ];
    const { binding } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['new']);
  });

  it('corrupt supersession fails closed: a marked record whose successor is a draft KEEPS binding', () => {
    // The review's case: dropping the marked record here would return an
    // empty binding set = allow — corruption silently removing a constraint.
    const records = [c({ id: 'old', superseded_by: 'new' }), c({ id: 'new', status: 'draft' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['old']); // the constraint survives
    expect(unresolved).toEqual(['old']); // and the anomaly is surfaced
  });

  it('corrupt: a dangling superseded_by keeps the old record binding', () => {
    const records = [c({ id: 'old', superseded_by: 'ghost' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['old']);
    expect(unresolved).toEqual(['old']);
  });

  it('corrupt: a superseded-status record with a dangling pointer rebinds (writer invariant broken)', () => {
    const records = [c({ id: 'old', status: 'superseded', superseded_by: 'ghost' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['old']);
    expect(unresolved).toEqual(['old']);
  });

  it('corrupt: a supersession cycle keeps every active member binding', () => {
    const records = [c({ id: 'a', superseded_by: 'b' }), c({ id: 'b', superseded_by: 'a' })];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(unresolved.sort()).toEqual(['a', 'b']);
  });

  it('no gap window: a replacement that is not yet effective does not release the old record', () => {
    const records = [
      c({ id: 'old', effective_from: '2026-01-01', superseded_by: 'new' }),
      c({ id: 'new', status: 'active', effective_from: '2027-01-01' }),
    ];
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['old']);
    expect(unresolved).toEqual(['old']);
  });

  it('T-18 on the binding path: a healthy chain of 12 drops the ancestors, binds the head, and is surfaced', () => {
    const records = chain(12);
    const { binding, unresolved } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['11']);
    // Only the root's walk exceeds the hop cap; ancestors 1..10 are validly
    // replaced within it, so they are dropped, not resurrected.
    expect(unresolved).toEqual(['0']);
  });

  it('T-10: newest effective_from first', () => {
    const records = [
      c({ id: 'a', effective_from: '2026-03-14' }),
      c({ id: 'b', effective_from: '2026-09-15' }),
      c({ id: 'c', effective_from: '2026-06-21' }),
    ];
    const { binding } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('sort ties break on created_at then id — the order is total, never random', () => {
    const records = [
      c({ id: 'b', effective_from: '2026-06-21', created_at: '2026-06-21T10:00:00Z' }),
      c({ id: 'a', effective_from: '2026-06-21', created_at: '2026-06-21T10:00:00Z' }),
      c({ id: 'c', effective_from: '2026-06-21', created_at: '2026-06-21T11:00:00Z' }),
    ];
    const { binding } = selectBinding(records, CTX);
    expect(binding.map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('pickCitation — narrowest scope wins, ties break on later effective_from', () => {
  it('component beats project beats site-wide', () => {
    const binding = [
      c({ id: 'site', scope: [], effective_from: '2026-09-01' }),
      c({ id: 'proj', scope: ['project:SHIP'], effective_from: '2026-09-02' }),
      c({ id: 'comp', scope: ['component:payments'], effective_from: '2026-06-21' }),
    ];
    expect(pickCitation(binding, ['project:SHIP', 'component:payments'])?.id).toBe('comp');
  });

  it('equal specificity: the later effective_from wins', () => {
    const binding = [
      c({ id: 'old', scope: ['component:payments'], effective_from: '2026-06-21' }),
      c({ id: 'new', scope: ['component:payments'], effective_from: '2026-10-01' }),
    ];
    expect(pickCitation(binding, ['component:payments'])?.id).toBe('new');
  });

  it('site-wide only: the site-wide record is cited', () => {
    const binding = [c({ id: 'site', scope: [] })];
    expect(pickCitation(binding, ['project:SHIP'])?.id).toBe('site');
  });

  it('project beats site-wide even when site-wide is newer', () => {
    const binding = [
      c({ id: 'site', scope: [], effective_from: '2026-10-01' }),
      c({ id: 'proj', scope: ['project:SHIP'], effective_from: '2026-06-21' }),
    ];
    expect(pickCitation(binding, ['project:SHIP'])?.id).toBe('proj');
  });
});

describe('determinism — T-05', () => {
  const records = [
    c({ id: 'a', scope: ['project:SHIP'] }),
    c({ id: 'b', scope: ['component:payments'], superseded_by: 'x' }),
    c({ id: 'x', scope: ['component:payments'], effective_from: '2026-06-20' }),
    c({ id: 'c', scope: ['component:payments'], effective_from: '2026-06-21' }),
    c({ id: 'd', scope: ['project:SHIP'], status: 'draft' }),
  ];

  it('100 identical calls return identical verdicts (zero variance)', () => {
    const first = JSON.stringify(verdictFor(selectBinding(records, CTX).binding, false));
    for (let i = 0; i < 100; i++) {
      expect(JSON.stringify(verdictFor(selectBinding(records, CTX).binding, false))).toBe(first);
    }
  });

  it('the verdict and citation are pure functions of the input (no clock, no random)', () => {
    const a = verdictFor(selectBinding(records, CTX).binding, false);
    const b = verdictFor(selectBinding(records, CTX).binding, false);
    expect(a.verdict).toBe(b.verdict);
    expect(a.citing?.id).toBe(b.citing?.id);
    expect(a.verdict).toBe('block');
    expect(a.citing?.id).toBe('c');
  });
});

function chain(n: number): Commitment[] {
  const records: Commitment[] = [];
  for (let i = 0; i < n; i++) {
    records.push(
      c({
        id: String(i),
        effective_from: `2026-01-0${(i % 9) + 1}`,
        superseded_by: i < n - 1 ? String(i + 1) : null,
        supersedes: i > 0 ? String(i - 1) : null,
      })
    );
  }
  return records;
}

describe('WP-6 — review_by is a fact, never a verdict input (T-38, T-40)', () => {
  it('T-40: an overdue review_by never weakens or changes a binding', () => {
    const overdue = c({ id: 'overdue', review_by: '2020-01-01' });
    const none = c({ id: 'none', review_by: null });
    const a = selectBinding([overdue], CTX);
    const b = selectBinding([none], CTX);
    expect(a.binding).toHaveLength(1);
    expect(b.binding).toHaveLength(1);
    const va = verdictFor(a.binding, false);
    const vb = verdictFor(b.binding, false);
    // Identical treatment: same verdict, same citation selection logic. The
    // citation carries review_by only as the fact it is — it changed nothing.
    expect(va.verdict).toBe(vb.verdict);
    expect(va.verdict).toBe('block');
    expect(va.citing?.review_by).toBe('2020-01-01');
  });

  it('T-38: a record without review_by is a normal candidate (back-compat)', () => {
    const { binding, unresolved } = selectBinding([c({ id: 'plain' })], CTX);
    expect(binding.map((r) => r.id)).toEqual(['plain']);
    expect(unresolved).toEqual([]);
  });
});

describe('supersession chains — T-18, FR-14', () => {

  it('a chain of 3 resolves to the head', () => {
    const result = resolveChain(chain(3), '0');
    expect(result.unresolved).toBe(false);
    expect(result.head?.id).toBe('2');
    expect(result.chain.map((r) => r.id)).toEqual(['0', '1', '2']);
  });

  it('a chain of 12 stops at 10 hops and is surfaced as unresolved, not silently truncated', () => {
    const result = resolveChain(chain(12), '0');
    expect(result.unresolved).toBe(true);
    expect(result.head).toBeNull();
    expect(result.chain.length).toBe(MAX_CHAIN_HOPS + 1); // 10 hops traverse 11 records
  });

  it('a chain of exactly 11 records (10 hops) resolves', () => {
    const result = resolveChain(chain(11), '0');
    expect(result.unresolved).toBe(false);
    expect(result.head?.id).toBe('10');
  });

  it('chainHeadFromPointers follows the same rule over the light map', () => {
    const pointees = new Map([
      ['a', 'b'],
      ['b', 'c'],
      ['c', null],
    ]);
    expect(chainHeadFromPointers(pointees, 'a')).toEqual({ headId: 'c', hops: 2, unresolved: false });
  });

  it('chainHeadFromPointers surfaces a >10-hop chain as unresolved', () => {
    const pointees = new Map<string, string | null>();
    for (let i = 0; i < 30; i++) pointees.set(String(i), String(i + 1));
    const result = chainHeadFromPointers(pointees, '0');
    expect(result.unresolved).toBe(true);
  });
});

describe('scope binds where ALL its selectors match (found live)', () => {
  const rec = (scope: string[]) =>
    ({
      id: 'r', kind: 'decision', statement: 's', scope, status: 'active', owner: 'o',
      effective_from: '2026-01-01', superseded_by: null, supersedes: null, evidence: [], serves_goal: null,
      created_by: 'o', created_at: '2026-01-01T00:00:00Z', confirmed_by: 'o', confirmed_at: '2026-01-01T00:00:00Z',
    }) as Commitment;
  const on = '2026-12-17';

  it('a payments-scoped decision binds payments work in SHIP', () => {
    const r = selectBinding([rec(['project:SHIP', 'component:payments'])], { selectors: ['project:SHIP', 'component:payments'], onDate: on });
    expect(r.binding).toHaveLength(1);
  });

  it('…and does not bind a SHIP issue outside payments (a checkout-copy change)', () => {
    const r = selectBinding([rec(['project:SHIP', 'component:payments'])], { selectors: ['project:SHIP'], onDate: on });
    expect(r.binding).toHaveLength(0);
  });

  it('a project-wide decision still binds every issue in the project; site-wide binds everywhere', () => {
    expect(selectBinding([rec(['project:SHIP'])], { selectors: ['project:SHIP'], onDate: on }).binding).toHaveLength(1);
    expect(selectBinding([rec([])], { selectors: ['project:OPS'], onDate: on }).binding).toHaveLength(1);
  });
});

describe('isNarrowScope — what the workflow gate enforces', () => {
  it('component and repo scopes are narrow; project, space and site-wide are not', async () => {
    const { isNarrowScope } = await import('../src/core/selectors');
    expect(isNarrowScope(['project:SHIP', 'component:payments'])).toBe(true);
    expect(isNarrowScope(['repo:ship-api'])).toBe(true);
    expect(isNarrowScope(['project:SHIP'])).toBe(false);
    expect(isNarrowScope(['space:ENG'])).toBe(false);
    expect(isNarrowScope([])).toBe(false);
  });
});
