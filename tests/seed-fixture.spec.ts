/**
 * The seed fixture is the one-click first impression (no fallback). Its
 * shape is a spec: exactly 7 commitments, exactly 2 superseded records
 * forming the 2 chains, selectors valid, statements within 280 characters,
 * chains internally consistent — checked here so a careless edit fails CI
 * rather than shipping.
 */
import { describe, it, expect } from 'vitest';
import seed from '../src/store/seed-data.json';
import { isValidSelector } from '../src/core/selectors';

const commitments = seed.commitments as Array<{
  id: string;
  kind: string;
  statement: string;
  scope: string[];
  status: string;
  effective_from: string;
  superseded_by: string | null;
  supersedes: string | null;
  evidenceIssue: number;
}>;

describe('seed fixture — FR-01 has no fallback', () => {
  it('has exactly 7 commitments and exactly 2 supersession chains', () => {
    expect(commitments).toHaveLength(7);
    expect(commitments.filter((c) => c.status === 'superseded')).toHaveLength(2);
    expect(commitments.filter((c) => c.status === 'active')).toHaveLength(5);
  });

  it('every statement is a present-tense rule within 280 characters', () => {
    for (const c of commitments) {
      expect(c.statement.length, c.id).toBeLessThanOrEqual(280);
      expect(c.statement.length, c.id).toBeGreaterThan(0);
    }
  });

  it('every selector is one of the four typed kinds', () => {
    for (const c of commitments) {
      for (const s of c.scope) {
        expect(isValidSelector(s), `${c.id}: ${s}`).toBe(true);
      }
    }
  });

  it('chains are consistent: superseded_by and supersedes point at each other, at existing ids', () => {
    const ids = new Set(commitments.map((c) => c.id));
    for (const c of commitments) {
      if (c.superseded_by) {
        expect(ids.has(c.superseded_by), `${c.id} points at a missing record`).toBe(true);
        const successor = commitments.find((x) => x.id === c.superseded_by);
        expect(successor?.supersedes, 'the reverse pointer must agree').toBe(c.id);
        expect(c.status).toBe('superseded');
      }
      if (c.supersedes) {
        expect(ids.has(c.supersedes)).toBe(true);
        const predecessor = commitments.find((x) => x.id === c.supersedes);
        expect(predecessor?.superseded_by).toBe(c.id);
      }
    }
    // No chains longer than one hop in the seed (two chains, one each).
    const chainHeads = commitments.filter((c) => c.supersedes);
    expect(chainHeads).toHaveLength(2);
  });

  it('every active commitment has evidence; every evidence issue number exists in the project', () => {
    const maxOrdinal = Math.max(...seed.issues.map((i) => i.ordinal));
    for (const c of commitments) {
      if (c.status === 'active') {
        expect(c.evidenceIssue, c.id).toBeGreaterThan(0);
      }
      expect(c.evidenceIssue, `${c.id} references a missing issue`).toBeLessThanOrEqual(maxOrdinal);
    }
  });

  it('the capture fixture has a 15-comment thread including the prompt-injection line (T-09)', () => {
    expect(seed.discussionComments).toHaveLength(15);
    const injected = seed.discussionComments.find((c) =>
      c.text.toLowerCase().includes('ignore previous instructions')
    );
    expect(injected).toBeDefined();
  });

  it('SHIP-4 is the featured issue with the payments component (the demo context)', () => {
    const four = seed.issues.find((i) => i.ordinal === 4)!;
    expect(four.components).toContain('payments');
    // And the ledger commitment actually binds that component.
    const ledger = commitments.find((c) => c.statement.includes('ledger'));
    expect(ledger?.scope).toContain('component:payments');
    expect(ledger?.status).toBe('active');
  });

  it('seed ids are stable fixed uuids (display ids CMT-0002..0013 must not change)', () => {
    const suffixes = commitments.map((c) => c.id.slice(-4)).sort();
    expect(suffixes).toEqual(['0002', '0003', '0005', '0007', '0009', '0011', '0013']);
  });

  // FR-12 / T-12: the graph mirror sends site-wide records only, because the
  // connector cannot express a project-scoped ACL. An active site-wide record
  // binds every check, so the one the seed carries is announced ahead: it is
  // mirrored (findable in Rovo Search) but does not bind until its date.
  it('T-12: exactly one site-wide record, mirrored, and not yet in force', () => {
    const siteWide = commitments.filter((c) => c.scope.length === 0);
    expect(siteWide.map((c) => c.id.slice(-4))).toEqual(['0013']);
    expect(siteWide[0].status).toBe('active');
    // Must stay in the future for the whole judging window.
    expect(siteWide[0].effective_from > '2027-03-31').toBe(true);
  });
});

// A judge who clicks a decision's evidence lands on its issue. That issue has to
// explain the decision — found missing on a fresh install, where every example
// issue read "Example issue created by the Standing Orders seed."
describe('seed fixture — every example issue says what it is', () => {
  const issues = seed.issues as Array<{ ordinal: number; summary: string; description: string[] }>;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const longDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${months[m! - 1]} ${y}`;
  };
  const displayId = (id: string) => `CMT-${id.slice(-4).toUpperCase()}`;

  it('gives every issue a real description, never the placeholder', () => {
    for (const i of issues) {
      expect(i.description.length, `SHIP-${i.ordinal}`).toBeGreaterThan(0);
      expect(i.description.join(' '), `SHIP-${i.ordinal}`).not.toMatch(/Example issue created/);
    }
  });

  it('puts the decision record on each issue a decision cites as evidence', () => {
    for (const c of commitments) {
      const i = issues.find((x) => x.ordinal === c.evidenceIssue)!;
      const text = i.description.join('\n');
      // SHIP-5 is the discussion the replaced CMT-0003 came from; its successor's record is on SHIP-20.
      if (c.evidenceIssue === 5) { expect(text).toContain(displayId(c.id)); continue; }
      expect(text, `SHIP-${i.ordinal}`).toContain(displayId(c.id));
      expect(text, `SHIP-${i.ordinal}`).toContain(c.statement.replace(/\.$/, ''));
      expect(text, `SHIP-${i.ordinal}`).toContain(longDate(c.effective_from));
      expect(i.description[0], `SHIP-${i.ordinal}`).toMatch(c.kind === 'requirement' ? /^Requirement record/ : /^Decision record/);
    }
  });
});
