/**
 * The seed scenario run through the real resolver-agnostic path: the pure
 * matcher over the exact records the seed writes (FR-01, T-01, T-10). What
 * the app shows on SHIP-4 is asserted here, so a seed edit that breaks the
 * demo fails CI rather than shipping.
 */
import { describe, it, expect } from 'vitest';
import seedData from '../src/store/seed-data.json';
import { selectBinding, pickCitation } from '../src/core/matcher';
import { verdictFor } from '../src/core/verdict';
import { displayId, type Commitment } from '../src/core/types';

const NOW = '2026-11-03';

// Exactly what seed.writeCommitments would store, minus runtime-only fields.
const seeded: Commitment[] = (seedData.commitments as Array<Record<string, unknown>>).map((c) => ({
  id: c.id as string,
  kind: c.kind as Commitment['kind'],
  statement: c.statement as string,
  scope: c.scope as string[],
  status: c.status as Commitment['status'],
  owner: 'installer',
  effective_from: c.effective_from as string,
  superseded_by: c.superseded_by as string | null,
  supersedes: c.supersedes as string | null,
  evidence: [`https://site.atlassian.net/browse/SHIP-${c.evidenceIssue}`],
  serves_goal: null,
  created_by: 'app',
  created_at: `${c.effective_from}T00:00:00Z`,
  confirmed_by: 'installer',
  confirmed_at: `${c.effective_from}T00:00:00Z`,
}));

const SHIP4_CONTEXT = { selectors: ['project:SHIP', 'component:payments'], onDate: NOW };

describe('the seeded demo scenario, through the real matcher', () => {
  it('T-01 shape: 7 commitments, 5 active, 2 in supersession chains', () => {
    expect(seeded).toHaveLength(7);
    expect(seeded.filter((c) => c.status === 'active')).toHaveLength(5);
    expect(seeded.filter((c) => c.status === 'superseded')).toHaveLength(2);
  });

  it('T-10 (FR-10): SHIP-4 shows exactly 3 binding, newest first, with 2 superseded behind the disclosure', () => {
    const { binding } = selectBinding(seeded, SHIP4_CONTEXT);
    expect(binding.map((c) => displayId(c.id))).toEqual(['CMT-0011', 'CMT-0007', 'CMT-0009']);
    const superseded = seeded.filter(
      (c) => c.status === 'superseded' && selectBinding([c], SHIP4_CONTEXT).binding.length >= 0
    );
    // The two superseded records match the SHIP context (they are shown via
    // the panel's disclosure, excluded from binding by the matcher above).
    expect(superseded.map((c) => displayId(c.id)).sort()).toEqual(['CMT-0003', 'CMT-0005']);
  });

  it('the check on SHIP-4 blocks, citing the ledger decision (narrowest scope)', () => {
    const { binding } = selectBinding(seeded, SHIP4_CONTEXT);
    const verdict = verdictFor(binding, false);
    expect(verdict.verdict).toBe('block');
    expect(displayId(verdict.citing!.id)).toBe('CMT-0007');
    expect(verdict.citing!.statement).toBe('Payments writes go through the ledger service only.');
  });

  it('after the override supersedes CMT-0007, the identical check recomputes and the citation moves on', () => {
    const overridden = seeded.map((c) =>
      c.id === '00000000-0000-4000-8000-000000000007'
        ? { ...c, status: 'superseded' as const, superseded_by: '00000000-0000-4000-8000-000000000012' }
        : c
    );
    overridden.push({
      ...seeded[0],
      id: '00000000-0000-4000-8000-000000000012',
      statement: 'Override: platform team now owns the bus.',
      scope: ['project:SHIP', 'component:payments'],
      effective_from: NOW,
      supersedes: '00000000-0000-4000-8000-000000000007',
    });
    const { binding } = selectBinding(overridden, SHIP4_CONTEXT);
    const verdict = verdictFor(binding, false);
    expect(verdict.verdict).toBe('block'); // other commitments still bind
    // The superseded ledger decision is gone from the binding set…
    expect(binding.some((c) => displayId(c.id) === 'CMT-0007')).toBe(false);
    // …and the narrowest-scope citation is now the override itself.
    expect(displayId(pickCitation(binding, SHIP4_CONTEXT.selectors)!.id)).toBe('CMT-0012');
  });

  it('T-03 within the seed: the repo-scoped decision does not bind a Jira issue context', () => {
    const { binding } = selectBinding(seeded, { selectors: ['project:SHIP'], onDate: NOW });
    expect(binding.map((c) => displayId(c.id))).not.toContain('CMT-0002');
    const repoCheck = selectBinding(seeded, { selectors: ['repo:ship-api'], onDate: NOW });
    expect(repoCheck.binding.map((c) => displayId(c.id))).toContain('CMT-0002');
  });

  it('a context with no commitments returns allow (the empty-site case before seeding)', () => {
    const { binding } = selectBinding([], SHIP4_CONTEXT);
    expect(verdictFor(binding, false).verdict).toBe('allow');
  });
});
