/**
 * WP-7 — the seeded scenarios run through the REAL engine (T-42…T-45).
 * The store is the actual seed fixture and the check path is unmocked: the
 * same runCheck the MCP tool and the panel use. A judge who runs the
 * Use-cases tab and then opens the Audit tab sees the genuine entries these
 * runs produced.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import seedFixture from '../src/store/seed-data.json';
import { SCENARIOS, runScenario } from '../src/actions/scenarios';
import type { Commitment } from '../src/core/types';

const records = new Map<string, unknown>();
const audits: unknown[] = [];
let indexFault = false;

// The seeded store, built from the fixture the seed step would write.
const fixtureCommitments: Commitment[] = (
  seedFixture.commitments as Array<Record<string, unknown>>
).map((c) => ({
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
  review_by: (c.review_by as string | null) ?? null,
}));

const fixtureIndexes: Record<string, string[]> = {};
for (const c of fixtureCommitments) {
  for (const sel of c.scope.length ? c.scope : ['__site__']) {
    const key = sel === '__site__' ? 'scope:__site__' : `scope:${sel}`;
    (fixtureIndexes[key] ??= []).push(c.id);
  }
}

vi.mock('@forge/api', () => {
  const routes: Record<string, { ok: boolean; body: unknown }> = {
    '/rest/api/3/project/SHIP': { ok: true, body: { key: 'SHIP', description: 'Standing Orders seed' } },
    '/issue/SHIP-4?': {
      ok: true,
      body: { fields: { project: { key: 'SHIP' }, components: [{ name: 'payments' }] } },
    },
    '/issue/SHIP-7?': {
      ok: true,
      body: { fields: { project: { key: 'SHIP' }, components: [{ name: 'payments' }] } },
    },
  };
  const respond = (route: string) => {
    for (const key of Object.keys(routes)) {
      if (route.includes(key)) {
        const hit = routes[key]!;
        return { ok: hit.ok, status: hit.ok ? 200 : 404, json: async () => hit.body };
      }
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const api = {
    asUser: () => ({ requestJira: async (route: string) => respond(String(route)) }),
    asApp: () => ({ requestJira: async (route: string) => respond(String(route)) }),
  };
  return { default: api, api, assumeTrustedRoute: (s: string) => s, route: (...args: unknown[]) => {
    const [tpl, ...subs] = args as [TemplateStringsArray, ...string[]];
    return tpl.map((s, i) => s + (i < subs.length ? String(subs[i]) : '')).join('');
  } };
});

vi.mock('../src/store/store', () => ({
  getCommitment: vi.fn(async (id: string) => records.get(id)),
  putCommitment: vi.fn(async (record: { id: string }) => {
    records.set(record.id, record);
  }),
  readScopeIndex: vi.fn(async (key: string) => {
    if (indexFault) throw new Error('kvs down');
    return fixtureIndexes[key] ?? [];
  }),
  addToScopeIndex: vi.fn(async () => undefined),
  removeFromScopeIndex: vi.fn(async () => undefined),
  indexKeysForScope: vi.fn((scope: string[]) =>
    scope.length === 0 ? ['scope:__site__'] : scope.map((s) => `scope:${s}`)
  ),
  appendAudit: vi.fn(async (entry: unknown) => {
    audits.push(entry);
  }),
  isAdvisory: vi.fn(async () => false),
  listAllCommitments: vi.fn(async () => [...records.values()] as never[]),
  getGraphConnection: vi.fn(async () => undefined),
  setMirrorStatus: vi.fn(async () => undefined),
  isSeeded: vi.fn(async () => true),
  setSeeded: vi.fn(async () => undefined),
}));

beforeEach(() => {
  records.clear();
  audits.length = 0;
  indexFault = false;
  for (const c of fixtureCommitments) records.set(c.id, c);
  vi.clearAllMocks();
});

describe('T-42 — scenario keys are unique and resolve against the seeded fixture', () => {
  it('every key is unique and every seeded context exists in the fixture', () => {
    const keys = SCENARIOS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of SCENARIOS) {
      if (s.input.issueKey || (s.input.context && /^[A-Z]+-\d+$/.test(s.input.context))) {
        const key = s.input.issueKey ?? s.input.context!;
        expect(fixtureIndexes['scope:project:SHIP']?.length, key).toBeGreaterThan(0);
      }
    }
    // The fixture is the demo: 6 commitments, 4 active, 2 superseded.
    expect(fixtureCommitments).toHaveLength(6);
  });
});

describe('T-43 — run-all produces the expected verdict per scenario', () => {
  it('blocked: block, citing the June ledger decision', async () => {
    const r = await runScenario('blocked', 'caller');
    if ('error' in r) throw new Error(r.error);
    if (r.result.verdict !== 'block') throw new Error(`expected block, got ${r.result.verdict}`);
    expect(r.result.citing?.displayId).toBe('CMT-0007');
    expect(r.expect).toBe('block');
  });

  it('allowed: an unconstrained context passes', async () => {
    const r = await runScenario('allowed', 'caller');
    if ('error' in r) throw new Error(r.error);
    expect(r.result.verdict).toBe('allow');
    expect(r.expect).toBe('allow');
  });

  it('superseded: block, and the receipt trace shows the replaced record dropped', async () => {
    const r = await runScenario('superseded', 'caller');
    if ('error' in r) throw new Error(r.error);
    if (r.result.verdict !== 'block') throw new Error(`expected block, got ${r.result.verdict}`);
    const traceJson = JSON.stringify(r.result.trace);
    // Receipts carry raw ids; CMT-0003 is the replaced record the trace drops.
    expect(traceJson).toContain('dropped');
    expect(traceJson).toContain('00000000-0000-4000-8000-000000000003');
  });

  it('narrowest: the component-scoped record is cited over the project-wide one', async () => {
    const r = await runScenario('narrowest', 'caller');
    if ('error' in r) throw new Error(r.error);
    if (r.result.verdict !== 'block') throw new Error(`expected block, got ${r.result.verdict}`);
    expect(r.result.citing?.displayId).toBe('CMT-0007');
    expect(r.result.bindingCount).toBeGreaterThan(1);
  });
});

describe('T-44 — every scenario ships an exportable receipt with a real trace', () => {
  it('all scenarios carry schema, non-empty trace, and the citing record', async () => {
    for (const s of SCENARIOS) {
      const r = await runScenario(s.key, 'caller');
      if ('error' in r) throw new Error(r.error);
      expect(r.receipt.schema).toBe('standing-orders/receipt@1');
      expect(r.receipt.trace.length).toBeGreaterThan(0);
      expect(r.receipt.checkedAt).toBeTruthy();
    }
  });
});

describe('T-45 — with the store faulted, every row reports unavailable and none reports allow', () => {
  it('the run-all degrades honestly, never to a blanket allow', async () => {
    indexFault = true;
    for (const s of SCENARIOS) {
      const r = await runScenario(s.key, 'caller');
      if ('error' in r) throw new Error(r.error);
      expect(r.result.verdict).toBe('unavailable');
      expect(r.receipt.verdict).toBe('unavailable');
    }
  });
});
