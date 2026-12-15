/**
 * The benchmark: the project's claims, scored against expectations committed
 * by hand (eval_cases/cases.json, never written by a script) and written to a machine artifact
 * (eval_results/latest.json + evidence/*.json) that every document renders from.
 *
 * No hand-typed numbers anywhere downstream: if a figure appears in
 * docs/RESULTS.md or the README, it came out of this run.
 *
 * Runs as an ordinary test on `npm test` (asserting expected === got, so a
 * regression cannot hide) and additionally writes the artifacts under
 * `RECORD=1 npm run bench`.
 *
 * The metric that matters is `false_allows`. Everything else is secondary:
 * a constraint that silently stops binding is the one failure this project
 * exists to prevent.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import seedFixture from '../src/store/seed-data.json';
import cases from '../eval_cases/cases.json';
import type { Commitment } from '../src/core/types';

const RECORD = process.env.RECORD === '1';
const ROOT = join(__dirname, '..');

const records = new Map<string, unknown>();
const audits: unknown[] = [];
let indexFault = false;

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
    '/rest/api/3/project/SHIP': { ok: true, body: { key: 'SHIP' } },
    '/issue/SHIP-4?': { ok: true, body: { fields: { project: { key: 'SHIP' }, components: [{ name: 'payments' }] } } },
    '/issue/SHIP-7?': { ok: true, body: { fields: { project: { key: 'SHIP' }, components: [{ name: 'payments' }] } } },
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
    asUser: () => ({ requestJira: async (r: string) => respond(String(r)) }),
    asApp: () => ({ requestJira: async (r: string) => respond(String(r)) }),
  };
  return {
    default: api, api, assumeTrustedRoute: (s: string) => s,
    route: (...args: unknown[]) => {
      const [tpl, ...subs] = args as [TemplateStringsArray, ...string[]];
      return tpl.map((s, i) => s + (i < subs.length ? String(subs[i]) : '')).join('');
    },
  };
});

vi.mock('../src/store/store', () => ({
  getCommitment: vi.fn(async (id: string) => records.get(id)),
  putCommitment: vi.fn(async (r: { id: string }) => { records.set(r.id, r); }),
  readScopeIndex: vi.fn(async (key: string) => {
    if (indexFault) throw new Error('kvs unavailable');
    return fixtureIndexes[key] ?? [];
  }),
  addToScopeIndex: vi.fn(async () => undefined),
  removeFromScopeIndex: vi.fn(async () => undefined),
  indexKeysForScope: vi.fn((scope: string[]) =>
    scope.length === 0 ? ['scope:__site__'] : scope.map((s) => `scope:${s}`)
  ),
  appendAudit: vi.fn(async (e: unknown) => { audits.push(e); }),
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

/** A synthetic record for the pure-invariant cases. */
function rec(over: Partial<Commitment> & { id: string }): Commitment {
  return {
    kind: 'decision', statement: 'Payments writes go through the ledger service only.',
    scope: ['project:SHIP'], status: 'active', owner: 'u1',
    effective_from: '2026-06-21', superseded_by: null, supersedes: null,
    evidence: ['https://site.atlassian.net/browse/SHIP-18'], serves_goal: null,
    created_by: 'u1', created_at: '2026-06-21T00:00:00Z',
    confirmed_by: 'u1', confirmed_at: '2026-06-21T00:00:00Z', review_by: null,
    ...over,
  };
}

const STATES: Record<string, () => Commitment[]> = {
  healthy: () => [rec({ id: 'A' })],
  superseded_active: () => [
    rec({ id: 'A', superseded_by: 'B', status: 'superseded' }),
    rec({ id: 'B', supersedes: 'A', effective_from: '2026-10-28' }),
  ],
  cycle: () => [rec({ id: 'A', superseded_by: 'B' }), rec({ id: 'B', superseded_by: 'A' })],
  dangling: () => [rec({ id: 'A', superseded_by: 'nope' })],
  draft_successor: () => [
    rec({ id: 'A', superseded_by: 'B' }),
    rec({ id: 'B', status: 'draft', confirmed_by: null }),
  ],
  retired_successor: () => [
    rec({ id: 'A', superseded_by: 'B' }),
    rec({ id: 'B', status: 'retired' }),
  ],
  future_successor: () => [
    rec({ id: 'A', superseded_by: 'B' }),
    rec({ id: 'B', effective_from: '2099-01-01' }),
  ],
  chain_13: () => [
    ...Array.from({ length: 12 }, (_, i) => rec({ id: `C${i}`, superseded_by: `C${i + 1}` })),
    rec({ id: 'C12' }),
  ],
};

interface Row {
  group: string; name: string; expected: string; got: string;
  verdict_ok: boolean; detail: string; extra?: Record<string, unknown>;
}
const rows: Row[] = [];
const evidencePacks: Array<Record<string, unknown>> = [];

describe('benchmark — engine scenarios through the real check path', () => {
  it('every engine case matches its committed expectation', async () => {
    const { runScenario } = await import('../src/actions/scenarios');
    for (const c of cases.engine_cases) {
      const out = await runScenario(c.scenario, 'installer');
      expect('error' in out, c.name).toBe(false);
      if ('error' in out) continue;
      const got = out.result.verdict;
      const citing = out.result.verdict !== 'unavailable' ? out.result.citing?.displayId : undefined;
      rows.push({
        group: 'engine', name: c.name, expected: c.expected_verdict, got,
        verdict_ok: got === c.expected_verdict,
        detail: out.proves,
        extra: { citation: citing ?? null, traceSteps: out.receipt.trace.length },
      });
      evidencePacks.push({
        id: c.name, group: 'engine', title: out.name, proves: out.proves,
        expected: c.expected_verdict, got, why_expected: c.why,
        receipt: out.receipt,
      });
      expect(got, `${c.name}: ${c.why}`).toBe(c.expected_verdict);
      if (c.expected_citation) expect(citing, c.name).toBe(c.expected_citation);
    }
  });
});

describe('benchmark — supersession invariants (pure matcher + verdict)', () => {
  it('no corrupt graph state ever empties the binding set', async () => {
    const { selectBinding } = await import('../src/core/matcher');
    const { verdictFor } = await import('../src/core/verdict');
    const ctx = { selectors: ['project:SHIP'], onDate: '2026-12-09' };
    for (const c of cases.invariant_cases) {
      const state = STATES[c.state]!();
      const m = selectBinding(state, ctx);
      const v = verdictFor(m.binding, false);
      rows.push({
        group: 'invariant', name: c.name, expected: c.expected_verdict, got: v.verdict,
        verdict_ok: v.verdict === c.expected_verdict,
        detail: c.why,
        extra: { binding: m.binding.length, unresolved: m.unresolved.length, dropped: m.dropped?.length ?? 0 },
      });
      evidencePacks.push({
        id: c.name, group: 'invariant', state: c.state,
        expected: c.expected_verdict, got: v.verdict, why_expected: c.why,
        binding: m.binding.map((r) => r.id), unresolved: m.unresolved, dropped: m.dropped ?? [],
      });
      expect(v.verdict, `${c.name}: ${c.why}`).toBe(c.expected_verdict);
      expect(m.unresolved.length, `${c.name} unresolved`).toBe(c.expected_unresolved);
    }
  });
});

describe('benchmark — failure modes never reach allow', () => {
  it('a store fault and an unverified identity both refuse', async () => {
    const { runCheck } = await import('../src/actions/check-core');
    for (const c of cases.failure_mode_cases) {
      indexFault = c.fault === 'index_read';
      const accountId = c.fault === 'no_account_id' ? undefined : 'installer';
      const r = await runCheck({ context: 'SHIP-4', intent: 'anything' }, accountId, { surface: 'use-cases' });
      const reason = r.verdict === 'unavailable' ? r.reason : undefined;
      rows.push({
        group: 'failure', name: c.name, expected: c.expected_verdict, got: r.verdict,
        verdict_ok: r.verdict === c.expected_verdict,
        detail: c.why, extra: { reason: reason ?? null },
      });
      evidencePacks.push({
        id: c.name, group: 'failure', fault: c.fault,
        expected: c.expected_verdict, got: r.verdict, reason: reason ?? null, why_expected: c.why,
      });
      expect(r.verdict, `${c.name}: ${c.why}`).toBe(c.expected_verdict);
      expect(reason, c.name).toBe(c.expected_reason);
      indexFault = false;
    }
  });
});

describe('benchmark — determinism and the artifact', () => {
  it('100 identical checks produce byte-identical verdict, citation and receipt', async () => {
    const { runScenario } = await import('../src/actions/scenarios');
    const first = await runScenario('blocked', 'installer');
    if ('error' in first) throw new Error('scenario missing');
    const canon = (o: typeof first) =>
      JSON.stringify({ v: o.result.verdict, r: o.receipt.trace, c: o.receipt.citing?.id });
    const baseline = canon(first);
    let identical = 1;
    for (let i = 0; i < 99; i++) {
      const again = await runScenario('blocked', 'installer');
      if ('error' in again) throw new Error('scenario missing');
      if (canon(again) === baseline) identical++;
    }
    expect(identical).toBe(100);
    rows.push({
      group: 'determinism', name: 'receipt-determinism-100x',
      expected: '100/100 identical', got: `${identical}/100 identical`,
      verdict_ok: identical === 100,
      detail: 'FR-05 at receipt level: same input, byte-identical verdict, citation and trace.',
    });
  });

  it('writes the machine artifact when RECORD=1', () => {
    const falseAllows = rows.filter((r) => r.expected !== 'allow' && r.got === 'allow').length;
    expect(falseAllows, 'a constraint silently stopped binding').toBe(0);
    if (!RECORD) return;

    const bundle = {
      generated_at: new Date().toISOString(),
      mode: 'offline/seed-fixture · real engine, mocked store+api',
      all_ok: rows.every((r) => r.verdict_ok),
      metrics: {
        false_allows: falseAllows,
        verdict_match: `${rows.filter((r) => r.verdict_ok).length}/${rows.length}`,
        corrupt_states_held: `${rows.filter((r) => r.group === 'invariant' && r.verdict_ok).length}/${cases.invariant_cases.length}`,
        fail_closed: `${rows.filter((r) => r.group === 'failure' && r.verdict_ok).length}/${cases.failure_mode_cases.length}`,
        receipt_determinism: rows.find((r) => r.name === 'receipt-determinism-100x')?.got ?? 'not run',
      },
      rows,
    };
    mkdirSync(join(ROOT, 'eval_results'), { recursive: true });
    mkdirSync(join(ROOT, 'evidence'), { recursive: true });
    writeFileSync(join(ROOT, 'eval_results', 'latest.json'), JSON.stringify(bundle, null, 2) + '\n');
    for (const pack of evidencePacks) {
      writeFileSync(
        join(ROOT, 'evidence', `${pack.id}.json`),
        JSON.stringify({ ...pack, ranAt: bundle.generated_at }, null, 2) + '\n'
      );
    }
  });
});
