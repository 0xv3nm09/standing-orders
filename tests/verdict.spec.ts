import { describe, it, expect } from 'vitest';
import { verdictFor, templateExplanation } from '../src/core/verdict';
import type { Commitment } from '../src/core/types';

function c(partial: Partial<Commitment> & { id: string }): Commitment {
  return {
    kind: 'decision',
    statement: 'Payments writes go through the ledger service only.',
    scope: ['component:payments'],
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
    ...partial,
  };
}

describe('verdictFor — FR-05, FR-S1, T-15', () => {
  it('empty binding set → allow', () => {
    expect(verdictFor([], false)).toEqual({ verdict: 'allow', advisory: false });
  });

  it('non-empty binding set → block, with the narrowest cited', () => {
    const result = verdictFor([c({ id: 'a' })], false);
    expect(result.verdict).toBe('block');
    expect(result.citing?.id).toBe('a');
    expect(result.advisory).toBe(false);
  });

  it('advisory mode (FR-S2, T-15): the verdict is still computed, only the flag changes', () => {
    const binding = [c({ id: 'a' })];
    const enforced = verdictFor(binding, false);
    const advisory = verdictFor(binding, true);
    expect(advisory.verdict).toBe('block');
    expect(advisory.advisory).toBe(true);
    expect(advisory.citing?.id).toBe(enforced.citing?.id);
  });

  it('the verdict union has exactly three values and this function never returns unavailable', () => {
    const result = verdictFor([c({ id: 'a' })], false);
    expect(['allow', 'block']).toContain(result.verdict);
    expect(result.verdict).not.toBe('unavailable');
  });
});

describe('T-06 — provenance in every answer (FR-06)', () => {
  it('the citation carries id, statement, owner, effective date and evidence', () => {
    const record = c({ id: '00000000-0000-4000-8000-000000000007' });
    const result = verdictFor([record], false);
    expect(result.verdict).toBe('block');
    const citing = result.citing!;
    expect(citing.id).toBe(record.id);
    expect(citing.statement).toBe(record.statement);
    expect(citing.owner).toBe(record.owner);
    expect(citing.effective_from).toBe(record.effective_from);
    expect(citing.evidence).toEqual(record.evidence);
    expect(citing.scope).toEqual(record.scope);
  });
});

describe('templateExplanation — the model is never load-bearing (FR-14)', () => {
  it('derives only from the record — never from the caller intent', () => {
    const record = c({ id: '00000000-0000-4000-8000-000000000007' });
    const text = templateExplanation(record);
    expect(text).toContain(record.effective_from);
    expect(text).toContain('decision');
    // Contains no content that could have come from a user intent string.
    expect(text).not.toMatch(/event bus|intent/i);
  });

  it('is deterministic — same record, same sentence', () => {
    const record = c({ id: 'x' });
    expect(templateExplanation(record)).toBe(templateExplanation(record));
  });

  it('distinguishes requirement from decision', () => {
    expect(templateExplanation(c({ id: 'x', kind: 'requirement' }))).toContain('requirement');
  });
});
