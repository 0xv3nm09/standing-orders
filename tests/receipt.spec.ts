/**
 * WP-4 — receipts and the register export (T-29…T-32). A receipt is a pure
 * projection of a CheckResult: no I/O, no clock, byte-identical across runs.
 */
import { describe, it, expect } from 'vitest';
import { toReceipt, toCsv } from '../src/actions/check-core';
import { resolveBindingSet } from '../src/core/resolve';
import type { CheckResult, Citation, Commitment, TraceStep } from '../src/core/types';
import { toCitation } from '../src/core/types';

const SELECTORS = ['project:SHIP', 'component:payments'];

const CITING: Citation = {
  id: '00000000-0000-4000-8000-000000000007',
  displayId: 'CMT-0007',
  kind: 'decision',
  statement: 'Payments writes go through the ledger service only.',
  owner: 'amara',
  effective_from: '2026-06-21',
  evidence: ['https://x.atlassian.net/browse/SHIP-18'],
  scope: ['project:SHIP', 'component:payments'],
  review_by: null,
};

const TRACE: TraceStep[] = [
  { step: 'context', detail: 'project:SHIP, component:payments @ 2026-11-10' },
  { step: 'binding', detail: 'CMT-0007' },
];

const BLOCK_RESULT: CheckResult = {
  verdict: 'block',
  advisory: false,
  bindingCount: 1,
  binding: [CITING],
  citing: CITING,
  explanation: '',
  unresolved: [],
  trace: TRACE,
  checkedAt: '2026-11-10T09:00:00.000Z',
};

describe('T-29 (FR-15) — receipts are pure and byte-identical across 100 runs', () => {
  it('same CheckResult, same selectors → byte-identical JSON, every time', () => {
    const first = JSON.stringify(toReceipt(BLOCK_RESULT, SELECTORS));
    for (let i = 0; i < 100; i++) {
      expect(JSON.stringify(toReceipt(BLOCK_RESULT, SELECTORS))).toBe(first);
    }
    const receipt = JSON.parse(first) as { schema: string; verdict: string };
    expect(receipt.schema).toBe('standing-orders/receipt@1');
    expect(receipt.verdict).toBe('block');
  });
});

describe('T-30 — an unavailable result produces a receipt that states it', () => {
  it('no binding records leak into an unavailable receipt', () => {
    const unavailable: CheckResult = {
      verdict: 'unavailable',
      reason: 'store_read_failed',
      partial: true,
      message: 'Could not check standing decisions — nothing was verified.',
      checkedAt: '2026-11-10T09:00:00.000Z',
    };
    const receipt = toReceipt(unavailable, SELECTORS);
    expect(receipt.verdict).toBe('unavailable');
    expect(receipt.binding).toEqual([]);
    expect(receipt.citing).toBeUndefined();
    expect(JSON.stringify(receipt)).toContain('nothing was verified');
    expect(JSON.stringify(receipt)).not.toContain('CMT-0007');
  });
});

describe('T-31 — FR-13 holds in the receipt (extends T-13)', () => {
  it('a receipt for a hidden-record case contains no statement the caller may not see', async () => {
    const records: Record<string, Commitment> = {
      a: {
        id: 'a',
        kind: 'decision' as const,
        statement: 'Visible rule.',
        scope: ['project:SHIP'],
        status: 'active' as const,
        owner: 'amara',
        effective_from: '2026-06-21',
        superseded_by: null,
        supersedes: null,
        evidence: ['SHIP-1'],
        serves_goal: null,
        created_by: 'amara',
        created_at: '2026-06-21T00:00:00Z',
        confirmed_by: 'amara',
        confirmed_at: '2026-06-21T00:00:00Z',
      },
      b: {
        id: 'b',
        kind: 'decision' as const,
        statement: 'SECRET: the acquisition target isACME.',
        scope: ['project:SHIP', 'project:SECRET'],
        status: 'active' as const,
        owner: 'amara',
        effective_from: '2026-06-21',
        superseded_by: null,
        supersedes: null,
        evidence: ['SHIP-2'],
        serves_goal: null,
        created_by: 'amara',
        created_at: '2026-06-21T00:00:00Z',
        confirmed_by: 'amara',
        confirmed_at: '2026-06-21T00:00:00Z',
      },
    };
    const indexes: Record<string, string[]> = {
      'scope:project:SHIP': ['a', 'b'],
      'scope:component:payments': [],
      'scope:__site__': [],
    };
    const resolved = await resolveBindingSet(
      { selectors: SELECTORS, onDate: '2026-11-10', accountId: 'caller' },
      {
        readIndex: async (key) => indexes[key] ?? [],
        getRecord: async (id) => records[id],
        canView: async (scope) => !scope.includes('project:SECRET'),
      }
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    const citing: Citation | undefined = resolved.binding[0] ? toCitation(resolved.binding[0]) : undefined;
    const synthesized = {
      ...resolved,
      verdict: 'block',
      advisory: false,
      bindingCount: resolved.binding.length,
      binding: resolved.binding.map(toCitation),
      citing,
      explanation: '',
      checkedAt: '2026-11-10T09:00:00.000Z',
    } as unknown as CheckResult;
    const receipt = toReceipt(synthesized, SELECTORS);
    const receiptJson = JSON.stringify(receipt);
    expect(receiptJson).toContain('Visible rule.');
    expect(receiptJson).not.toContain('SECRET');
    expect(receiptJson).not.toContain('"b"');
  });
});

describe('T-32 — the register CSV escapes hostile statements', () => {
  it('a statement containing a comma and a double quote round-trips safely', () => {
    const rows: Citation[] = [
      {
        ...CITING,
        displayId: 'CMT-0042',
        statement: 'Say "no, always", then ship.',
        review_by: '2027-01-15',
      },
    ];
    const csv = toCsv(rows);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('id,kind,statement,owner,effective_from,scope,evidence,review_by');
    // The statement field is one quoted cell: the escaped quotes keep it whole.
    expect(lines[1]).toContain('"Say ""no, always"", then ship."');
    expect(lines[1].split(',').length).toBeLessThanOrEqual(10);
  });

  it('an empty register yields just the header', () => {
    expect(toCsv([]).split('\n')).toHaveLength(1);
  });
});
