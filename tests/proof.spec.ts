/**
 * The proof bundle (getProofBundle) — what leaves the site when someone
 * exports the register and audit log for the web build's Live page.
 * FR-13: the bundle obeys the same permission filter as the console.
 * Privacy: people appear as "person", never by account id.
 * Links: issue links are built from the site URL the console passes in.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const defs: Record<string, (req: { payload?: unknown; context: unknown }) => Promise<unknown>> = {};
vi.mock('@forge/resolver', () => ({
  default: class {
    define(name: string, fn: (req: { payload?: unknown; context: unknown }) => Promise<unknown>) {
      defs[name] = fn;
    }
    getDefinitions() {
      return defs;
    }
  },
}));
vi.mock('@forge/api', () => ({ default: {}, route: () => '', assumeTrustedRoute: (s: string) => s }));
vi.mock('@forge/llm', () => ({ chat: vi.fn() }));
vi.mock('@forge/kvs', () => ({ kvs: {}, WhereConditions: {} }));

const rec = (n: number, over: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  kind: 'decision',
  statement: `Decision ${n}`,
  scope: ['project:SHIP'],
  status: 'active',
  effective_from: '2026-06-01',
  evidence: [`https://example.atlassian.net/browse/SHIP-${n}`],
  owner: 'acc-owner',
  supersedes: null,
  superseded_by: null,
  ...over,
});
let records: ReturnType<typeof rec>[] = [];
let audits: unknown[] = [];
let throwOnList = false;

vi.mock('../src/store/store', () => ({
  listAllCommitments: vi.fn(async () => {
    if (throwOnList) throw new Error('kvs down');
    return records;
  }),
  isAdvisory: vi.fn(async () => false),
  getMirrorStatus: vi.fn(async () => ({ ok: true, ts: '2026-12-17T09:00:00.000Z', pushed: 1, deleted: 0 })),
  listAudit: vi.fn(async () => ({ entries: audits })),
  getCommitment: vi.fn(async (id: string) => records.find((r) => r.id === id)),
  recordCall: vi.fn(async (name: string, ok: boolean) => void callLog.push([name, ok])),
  listCalls: vi.fn(async () => ({ 'resolver:getPanelData': { count: 4, failures: 0, first: 'a', last: 'b' } })),
  setAdvisory: vi.fn(async () => undefined),
  appendAudit: vi.fn(async (e: { action: string }) => void appended.push(e.action)),
}));
const callLog: [string, boolean][] = [];
const appended: string[] = [];
vi.mock('../src/core/permissions', () => ({
  makePermissionChecker: () => async (scope: string[]) => !scope.includes('project:SECRET'),
  filterRegister: async (all: ReturnType<typeof rec>[], canView: (s: string[]) => Promise<boolean>) => {
    const visible = [];
    for (const r of all) if (await canView(r.scope)) visible.push(r);
    return { visible, hiddenCount: all.length - visible.length };
  },
  filterSelectors: async (s: string[]) => s,
  filterOverlaps: async (o: unknown[]) => o,
}));

await import('../src/frontend/resolver');
const ctx = { accountId: 'acc-viewer' };

beforeEach(() => {
  throwOnList = false;
  records = [
    rec(7, { status: 'superseded', superseded_by: '00000000-0000-4000-8000-00000000000c' }),
    rec(9),
    rec(8, { scope: ['project:SECRET'], statement: 'Hidden decision' }),
  ];
  audits = [
    {
      ts: '2026-12-17T08:57:53.726Z',
      actor: 'acc-person-1',
      action: 'block',
      commitmentId: records[0]!.id,
      detail: { issueKey: 'SHIP-4', citing: 'CMT-0007', binding: ['CMT-0007', 'CMT-0009'] },
    },
    {
      ts: '2026-12-17T09:01:00.000Z',
      actor: 'acc-person-2',
      action: 'override',
      commitmentId: records[0]!.id,
      detail: { supersededBy: '00000000-0000-4000-8000-00000000000c', reason: 'Hotfix approved by the ledger owner' },
    },
    { ts: '2026-12-17T09:02:00.000Z', actor: 'app', action: 'seed', detail: { project: 'SHIP' } },
    {
      ts: '2026-12-17T09:03:00.000Z',
      actor: 'acc-person-3',
      action: 'create',
      commitmentId: records[2]!.id,
      detail: { statement: 'Hidden decision' },
    },
  ];
});

describe('getProofBundle', () => {
  it('exports the visible register and the audit log under a versioned schema', async () => {
    const res = (await defs.getProofBundle!({ payload: { siteUrl: 'https://example.atlassian.net/' }, context: ctx })) as {
      ok: boolean;
      bundle: { schema: string; site: string; register: { displayId: string }[]; hiddenCount: number; audit: unknown[] };
    };
    expect(res.ok).toBe(true);
    expect(res.bundle.schema).toBe('standing-orders/proof-bundle@1');
    expect(res.bundle.site).toBe('https://example.atlassian.net');
    expect(res.bundle.register.map((r) => r.displayId)).toEqual(['CMT-0007', 'CMT-0009']);
    expect(res.bundle.hiddenCount).toBe(1);
    expect(res.bundle.audit).toHaveLength(4);
  });

  it('FR-13: never carries a statement the exporter cannot see', async () => {
    const res = (await defs.getProofBundle!({ payload: {}, context: ctx })) as { bundle: unknown };
    expect(JSON.stringify(res.bundle)).not.toContain('Hidden decision');
  });

  it('never carries an account id — people are "person"', async () => {
    const res = (await defs.getProofBundle!({ payload: {}, context: ctx })) as {
      bundle: { audit: { actor: string }[] };
    };
    const text = JSON.stringify(res.bundle);
    expect(text).not.toMatch(/acc-person|acc-owner|acc-viewer/);
    expect(res.bundle.audit.map((a) => a.actor)).toEqual(['person', 'person', 'app', 'person']);
  });

  it('links a block to its issue on the site, and names successors by display id', async () => {
    const res = (await defs.getProofBundle!({ payload: { siteUrl: 'https://example.atlassian.net' }, context: ctx })) as {
      bundle: { audit: { action: string; link: string | null; detail: Record<string, unknown> | null }[] };
    };
    const block = res.bundle.audit.find((a) => a.action === 'block')!;
    expect(block.link).toBe('https://example.atlassian.net/browse/SHIP-4');
    expect(block.detail?.binding).toEqual(['CMT-0007', 'CMT-0009']);
    const override = res.bundle.audit.find((a) => a.action === 'override')!;
    expect(override.detail?.supersededBy).toBe('CMT-000C');
    expect(override.detail?.reason).toBe('Hotfix approved by the ledger owner');
  });

  it('without a site URL, builds no links rather than relative ones', async () => {
    const res = (await defs.getProofBundle!({ payload: {}, context: ctx })) as { bundle: { audit: { link: string | null }[] } };
    expect(res.bundle.audit.every((a) => a.link === null)).toBe(true);
  });

  it('fails closed: an unreadable store gives an error, never an empty bundle', async () => {
    throwOnList = true;
    const res = (await defs.getProofBundle!({ payload: {}, context: ctx })) as { ok: boolean; bundle?: unknown };
    expect(res.ok).toBe(false);
    expect(res.bundle).toBeUndefined();
  });
});

describe('the block audit entry', () => {
  it('records what was cited and what bound, so the log alone reads as the verdict', () => {
    const src = readFileSync('src/actions/check-core.ts', 'utf8');
    const block = src.slice(src.indexOf("audit('block'"), src.indexOf("audit('block'") + 500);
    expect(block).toContain('citing: citing?.displayId');
    expect(block).toContain('binding: resolved.binding');
  });
});

describe('make live-import', () => {
  it('files a bundle by its own timestamp, refuses unknown schemas, and is idempotent', async () => {
    const { mkdtempSync, writeFileSync, readdirSync } = await import('node:fs');
    const { join, resolve } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { spawnSync } = await import('node:child_process');
    const script = resolve('scripts/import_live.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'so-import-'));
    const run = (file: string) => spawnSync('node', [script, file], { cwd: dir, encoding: 'utf8' });

    const good = join(dir, 'export.json');
    writeFileSync(good, JSON.stringify({ schema: 'standing-orders/proof-bundle@1', exportedAt: '2026-12-17T09:00:00.000Z', register: [], audit: [] }));
    expect(run(good).status).toBe(0);
    expect(readdirSync(join(dir, 'evidence/live'))).toEqual(['bundle-2026-12-17T09-00-00-000Z.json']);
    const again = run(good);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('already imported');

    const bad = join(dir, 'other.json');
    writeFileSync(bad, JSON.stringify({ schema: 'something-else', exportedAt: 'x' }));
    expect(run(bad).status).toBe(1);
    const partial = join(dir, 'partial.json');
    writeFileSync(partial, JSON.stringify({ schema: 'standing-orders/receipt@1', checkedAt: '2026-12-17T09:00:00Z' }));
    expect(run(partial).status).toBe(1);
    expect(readdirSync(join(dir, 'evidence/live'))).toHaveLength(1);
  });
});

describe('the call ledger', () => {
  it('every resolver call is counted, by name, with whether it failed', async () => {
    callLog.length = 0;
    await defs.getProofBundle!({ payload: {}, context: ctx });
    throwOnList = true;
    await defs.getProofBundle!({ payload: {}, context: ctx });
    expect(callLog).toEqual([
      ['resolver:getProofBundle', true],
      ['resolver:getProofBundle', false],
    ]);
  });

  it('the bundle carries the ledger — counts and times only', async () => {
    const res = (await defs.getProofBundle!({ payload: {}, context: ctx })) as { bundle: { calls: Record<string, { count: number }> } };
    expect(res.bundle.calls['resolver:getPanelData']!.count).toBe(4);
  });

  it('every resolver defined in resolver.ts goes through the counting wrapper', () => {
    const src = readFileSync('src/frontend/resolver.ts', 'utf8');
    const wrap = src.indexOf('recordCall(`resolver:${name}`');
    const firstDefine = src.indexOf("resolver.define('");
    expect(wrap).toBeGreaterThan(-1);
    expect(wrap).toBeLessThan(firstDefine);
  });

  it('every non-resolver entry point in index.ts is counted', () => {
    const src = readFileSync('src/index.ts', 'utf8');
    for (const name of ['checkCommitment', 'proposeCommitment', 'recordOverride', 'validateTransition', 'mirrorSync', 'onConnectionChange']) {
      expect(src, name).toMatch(new RegExp(`export const ${name} = counted\\(`));
    }
  });
});

describe('counted()', () => {
  it('counts a thrown error and an { ok: false } answer as failures, and never changes the answer', async () => {
    const { counted } = await import('../src/store/calls');
    callLog.length = 0;
    const okFn = counted('t:ok', async () => ({ ok: true, v: 1 }));
    const noFn = counted('t:no', async () => ({ ok: false }));
    const boom = counted('t:boom', async () => {
      throw new Error('x');
    });
    expect(await okFn()).toEqual({ ok: true, v: 1 });
    expect(await noFn()).toEqual({ ok: false });
    await expect(boom()).rejects.toThrow('x');
    expect(callLog).toEqual([['t:ok', true], ['t:no', false], ['t:boom', false]]);
  });
});

describe('the advisory switch', () => {
  // D17, found on the live site: the audit log recorded the opposite action.
  it('logs advisory-on when advisory mode is turned on, and advisory-off when it is turned off', async () => {
    appended.length = 0;
    await defs.setAdvisory!({ payload: { value: true }, context: ctx });
    await defs.setAdvisory!({ payload: { value: false }, context: ctx });
    expect(appended).toEqual(['advisory-on', 'advisory-off']);
  });
});
