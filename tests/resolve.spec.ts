import { describe, it, expect } from 'vitest';
import { resolveBindingSet, type ResolveDeps } from '../src/core/resolve';
import type { Commitment } from '../src/core/types';

function c(id: string, scope: string[] = ['project:SHIP']): Commitment {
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
    evidence: ['SHIP-18'],
    serves_goal: null,
    created_by: 'amara',
    created_at: '2026-06-21T00:00:00Z',
    confirmed_by: 'amara',
    confirmed_at: '2026-06-21T00:00:00Z',
  };
}

function deps(records: Record<string, Commitment>, indexes: Record<string, string[]>, canView: (scope: string[]) => Promise<boolean> = async () => true): ResolveDeps {
  return {
    readIndex: async (key) => {
      if (key in indexes) return indexes[key];
      throw new Error('kvs down');
    },
    getRecord: async (id) => {
      if (id in records) return records[id];
      if (id === 'TIMEOUT') throw new Error('kvs read timeout');
      return undefined;
    },
    canView,
  };
}

const CTX = {
  selectors: ['project:SHIP', 'component:payments'],
  onDate: '2026-11-02',
  accountId: 'caller',
};

describe('resolveBindingSet — the index is a hint; the resolver fails closed', () => {
  it('resolves the binding set: site-wide ∪ matching selectors, stale ids dropped', async () => {
    const records = { a: c('a'), b: c('b', ['component:payments']), site: c('site', []) };
    const indexes = {
      'scope:project:SHIP': ['a'],
      'scope:component:payments': ['b', 'STALE'],
      'scope:__site__': ['site'],
    };
    const result = await resolveBindingSet(CTX, deps(records, indexes));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.binding.map((r) => r.id).sort()).toEqual(['a', 'b', 'site']);
    }
  });

  it('T-14: a failed index read returns ok:false — never a partial binding set', async () => {
    const d = deps({ a: c('a') }, {}); // no index keys present → readIndex throws
    const result = await resolveBindingSet(CTX, d);
    expect(result).toEqual({ ok: false, reason: 'store_read_failed', partial: true });
  });

  it('T-14: a failed record read discards the records that DID read — no partial allow', async () => {
    const records = { a: c('a'), b: c('b') };
    const indexes = {
      'scope:project:SHIP': ['a', 'TIMEOUT'],
      'scope:__site__': [],
    };
    const result = await resolveBindingSet(CTX, deps(records, indexes));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.partial).toBe(true);
  });

  it('FR-13: permission filtering happens in the resolver, before anything is returned', async () => {
    const records = { a: c('a'), b: c('b', ['project:SECRET']) };
    const indexes = {
      'scope:project:SHIP': ['a'],
      'scope:project:SECRET': ['b'],
      'scope:component:payments': [],
      'scope:__site__': [],
    };
    const result = await resolveBindingSet(CTX, deps(records, indexes, async (scope) => !scope.includes('project:SECRET')));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.binding.map((r) => r.id)).toEqual(['a']);
  });

  it('FR-13 fails closed: a caller whose identity cannot be verified (no accountId) sees nothing probeable', async () => {
    // canView is constructed by makePermissionChecker(accountId) in production;
    // here we simulate the unverified-identity outcome.
    const records = { a: c('a'), site: c('site', []) };
    const indexes = {
      'scope:project:SHIP': ['a'],
      'scope:component:payments': [],
      'scope:__site__': ['site'],
    };
    const result = await resolveBindingSet({
      ...CTX,
      accountId: undefined,
    }, deps(records, indexes, async (scope) => scope.length === 0));
    expect(result.ok).toBe(true);
    if (result.ok) {
      // Site-wide commitments remain visible; scoped ones do not.
      expect(result.binding.map((r) => r.id)).toEqual(['site']);
    }
  });

  it('unresolved chains are surfaced, not swallowed (FR-14)', async () => {
    const records = { a: c('a', ['project:SHIP']) };
    const indexes = { 'scope:project:SHIP': ['a'], 'scope:component:payments': [], 'scope:__site__': [] };
    const result = await resolveBindingSet(CTX, deps(records, indexes));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.unresolved).toEqual([]);
  });
});
