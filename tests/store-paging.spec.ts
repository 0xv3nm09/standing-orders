/**
 * Store paging — found live: Forge KVS answers at most 100 values per query
 * page (LIST_QUERY_LIMIT_EXCEEDED above it), and returns keys oldest first.
 * Reading one page hid every audit entry after the hundredth and every
 * decision after the hundredth; asking for 200 threw.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const kv = new Map<string, unknown>();
const limitsAsked: number[] = [];
vi.mock('@forge/kvs', () => {
  const query = () => {
    let prefix = '';
    let limit = 10;
    let after: string | undefined;
    const q = {
      where: (_f: string, cond: { prefix: string }) => ((prefix = cond.prefix), q),
      limit: (n: number) => {
        limitsAsked.push(n);
        if (n > 100) throw new Error('LIST_QUERY_LIMIT_EXCEEDED');
        limit = n;
        return q;
      },
      cursor: (c: string) => ((after = c), q),
      getMany: async () => {
        const keys = [...kv.keys()].filter((k) => k.startsWith(prefix)).sort();
        const start = after ? keys.indexOf(after) + 1 : 0;
        const slice = keys.slice(start, start + limit);
        const more = start + limit < keys.length;
        return { results: slice.map((key) => ({ key, value: kv.get(key) })), nextCursor: more ? slice[slice.length - 1] : undefined };
      },
    };
    return q;
  };
  return { kvs: { query, get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) }, WhereConditions: { beginsWith: (prefix: string) => ({ prefix }) } };
});

const store = await import('../src/store/store');
const ts = (i: number) => new Date(Date.UTC(2026, 11, 1) + i * 60_000).toISOString();

beforeEach(() => {
  kv.clear();
  limitsAsked.length = 0;
});

describe('listAudit', () => {
  it('returns the newest entries when the log is longer than one page', async () => {
    for (let i = 0; i < 250; i++) kv.set(`audit:${ts(i)}:x${i}`, { ts: ts(i), actor: 'app', action: 'seed' });
    const page = await store.listAudit(100);
    expect(page.entries).toHaveLength(100);
    expect(page.entries[0]!.ts).toBe(ts(249));
    expect(page.entries[99]!.ts).toBe(ts(150));
    expect(page.truncated).toBe(true);
    expect(Math.max(...limitsAsked)).toBeLessThanOrEqual(100);
  });

  it('is not truncated when everything fits', async () => {
    for (let i = 0; i < 5; i++) kv.set(`audit:${ts(i)}:x${i}`, { ts: ts(i), actor: 'app', action: 'seed' });
    const page = await store.listAudit(500);
    expect(page.entries).toHaveLength(5);
    expect(page.truncated).toBe(false);
  });
});

describe('listAllCommitments', () => {
  it('returns every decision past the first hundred', async () => {
    for (let i = 0; i < 230; i++) kv.set(`commitment:${String(i).padStart(4, '0')}`, { id: String(i) });
    expect(await store.listAllCommitments()).toHaveLength(230);
  });
});

describe('readAllPages', () => {
  it('stops at the page cap and says so', async () => {
    let calls = 0;
    const r = await store.readAllPages(async () => ((calls += 1), { results: [calls], nextCursor: 'more' }), 3);
    expect(r).toEqual({ items: [1, 2, 3], truncated: true });
  });
});

describe('no KVS query asks for more than one page', () => {
  it('every literal .limit(n) in src is at most 100', () => {
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    const offenders = walk('src')
      .filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\.limit\((\d+)\)/g)].filter((m) => Number(m[1]) > 100).map((m) => `${f}: ${m[0]}`));
    expect(offenders).toEqual([]);
  });
});

describe('the call ledger in storage', () => {
  it('counts runs and failures, keeps the first time, and lists past one page', async () => {
    await store.recordCall('resolver:getPanelData', true);
    await store.recordCall('resolver:getPanelData', false);
    for (let i = 0; i < 120; i++) await store.recordCall(`resolver:r${i}`, true);
    const calls = await store.listCalls();
    expect(calls['resolver:getPanelData']).toMatchObject({ count: 2, failures: 1 });
    expect(calls['resolver:getPanelData']!.first <= calls['resolver:getPanelData']!.last).toBe(true);
    expect(Object.keys(calls)).toHaveLength(121);
  });

  it('never throws, even when storage does', async () => {
    const { kvs } = await import('@forge/kvs');
    const orig = kvs.get;
    (kvs as { get: unknown }).get = async () => { throw new Error('down'); };
    await expect(store.recordCall('x', true)).resolves.toBeUndefined();
    (kvs as { get: unknown }).get = orig;
  });
});
