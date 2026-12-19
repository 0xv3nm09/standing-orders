/**
 * Action-layer tests, platform-free via module mocks. These cover the glue
 * the pure suites cannot reach: the capture flow's draft-only write (T-08,
 * FR-08/09), the workflow validator's fail-closed logic (FR-C1, T-17's
 * offline half), the MCP tool's input parsing, and the graph-mirror
 * document shape (FR-12).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── shared mock state ──────────────────────────────────────────────────────
const records = new Map<string, unknown>();
const audits: unknown[] = [];
let jiraRoutes: Record<string, { ok: boolean; status?: number; body: unknown }> = {};
const jiraCalls: Array<{ route: string; init?: { method?: string; headers?: Record<string, string>; body?: string } }> = [];

vi.mock('@forge/api', () => {
  const respond = (route: string) => {
    for (const key of Object.keys(jiraRoutes)) {
      if (route.includes(key)) {
        const hit = jiraRoutes[key]!;
        return {
          ok: hit.ok,
          status: hit.status ?? (hit.ok ? 200 : 404),
          json: async () => hit.body,
          text: async () => JSON.stringify(hit.body),
        };
      }
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const api = {
    asUser: () => ({ requestJira: async (route: string) => respond(String(route)) }),
    asApp: () => ({
      requestJira: async (route: string, init?: (typeof jiraCalls)[number]['init']) => {
        jiraCalls.push({ route: String(route), init });
        return respond(String(route));
      },
    }),
  };
  const route = (...args: unknown[]) => {
    const [tpl, ...subs] = args as [TemplateStringsArray, ...string[]];
    return tpl.map((s, i) => s + (i < subs.length ? String(subs[i]) : '')).join('');
  };
  return { default: api, api, assumeTrustedRoute: (s: string) => s, route };
});

vi.mock('../src/store/store', () => ({
  getCommitment: vi.fn(async (id: string) => records.get(id)),
  putCommitment: vi.fn(async (record: { id: string }) => {
    records.set(record.id, record);
  }),
  deleteCommitment: vi.fn(async (id: string) => {
    records.delete(id);
  }),
  readScopeIndex: vi.fn(async (key: string) => (key === 'scope:project:SHIP' && records.has('a') ? ['a'] : [])),
  addToScopeIndex: vi.fn(async () => undefined),
  removeFromScopeIndex: vi.fn(async () => undefined),
  setScopeIndex: vi.fn(async () => undefined),
  indexKeysForScope: vi.fn((scope: string[]) =>
    scope.length === 0 ? ['scope:__site__'] : scope.map((s) => `scope:${s}`)
  ),
  appendAudit: vi.fn(async (entry: unknown) => {
    audits.push(entry);
  }),
  listAllCommitments: vi.fn(async () => [...records.values()] as never[]),
  isAdvisory: vi.fn(async () => false),
  registerExists: vi.fn(async () => records.size > 0),
}));

vi.mock('../src/assist/assist', () => {
  class AssistUnavailableError extends Error {}
  return {
    AssistUnavailableError,
    draftFromDiscussion: vi.fn(async () => ({
      statement: 'Event payloads carry envelope metadata only.',
      kind: 'requirement',
      scope: ['project:SHIP'],
      truncated: false,
    })),
    explainBlock: vi.fn(async () => 'one sentence'),
  };
});

vi.mock('../src/actions/check-core', async (importActual) => {
  const actual = await importActual<typeof import('../src/actions/check-core')>();
  return {
    ...actual,
    selectorsForIssue: vi.fn(async () => ['project:SHIP', 'component:payments']),
    runCheck: vi.fn(),
  };
});

import { proposeCommitment } from '../src/actions/proposeCommitment';
import { validateTransition } from '../src/actions/validateTransition';
import { parseCheckContext } from '../src/actions/check-core';
import { toDocument } from '../src/connector/mirror';
import { APP_ACTOR, type Commitment } from '../src/core/types';

function c(id: string, over: Partial<Commitment> = {}): Commitment {
  return {
    id,
    kind: 'decision',
    statement: 'Payments writes go through the ledger service only.',
    scope: ['project:SHIP'],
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
    ...over,
  };
}

const ISSUE_BODY = {
  fields: { project: { key: 'SHIP' }, components: [{ name: 'payments' }] },
};
const COMMENTS_BODY = {
  comments: [
    { body: { content: [{ content: [{ text: 'we settled it: payloads carry metadata only' }] }] } },
  ],
};

beforeEach(() => {
  records.clear();
  audits.length = 0;
  jiraRoutes = {
    '/issue/SHIP-5?': { ok: true, body: ISSUE_BODY },
    '/comment': { ok: true, body: COMMENTS_BODY },
    '/serverInfo': { ok: true, body: { baseUrl: 'https://shipfast.atlassian.net' } },
    '/project/SHIP': { ok: true, body: { key: 'SHIP' } },
  };
  vi.clearAllMocks();
});

describe('T-08 — the capture flow writes drafts, nothing else (FR-08, FR-09)', () => {
  it('a proposal lands as a draft: confirmed_by null, created by the app, never active', async () => {
    const result = await proposeCommitment({ issueKey: 'SHIP-5' }, { accountId: 'priya' });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.draft.binding).toBe(false);
    const stored = records.get(result.draft.id) as Commitment;
    expect(stored.status).toBe('draft');
    expect(stored.confirmed_by).toBeNull();
    expect(stored.confirmed_at).toBeNull();
    expect(stored.created_by).toBe(APP_ACTOR);
    expect(stored.owner).toBe('priya');
    expect(stored.evidence[0]).toContain('/browse/SHIP-5');
    expect(stored.scope).toEqual(['project:SHIP']);
  });

  it('the model decides nothing: its output is only the draft text the human must confirm', async () => {
    const result = await proposeCommitment({ issueKey: 'SHIP-5' }, { accountId: 'priya' });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.note).toContain('binds nothing until a human confirms');
  });

  it('an issue the invoking user cannot see is refused — capture cannot escalate', async () => {
    jiraRoutes = { '/issue/SHIP-5?': { ok: false, status: 404, body: {} } };
    const result = await proposeCommitment({ issueKey: 'SHIP-5' }, { accountId: 'priya' });
    expect(result).toMatchObject({ ok: false, error: 'issue_not_found' });
    expect(records.size).toBe(0);
  });

  it('no comments → no decision invented', async () => {
    jiraRoutes = {
      '/issue/SHIP-5?': { ok: true, body: ISSUE_BODY },
      '/comment': { ok: true, body: { comments: [] } },
    };
    const result = await proposeCommitment({ issueKey: 'SHIP-5' }, { accountId: 'priya' });
    expect(result).toMatchObject({ ok: false, error: 'no_comments' });
    expect(records.size).toBe(0);
  });

  it('a model outage disables capture with a visible notice and writes nothing', async () => {
    const assist = await import('../src/assist/assist');
    vi.mocked(assist.draftFromDiscussion).mockRejectedValueOnce(
      new (assist as unknown as { AssistUnavailableError: new (m: string) => Error }).AssistUnavailableError('rate limited')
    );
    const result = await proposeCommitment({ issueKey: 'SHIP-5' }, { accountId: 'priya' });
    expect(result).toMatchObject({ ok: false, error: 'model_unavailable' });
    expect(records.size).toBe(0);
  });
});

describe('FR-C1 — the workflow validator fails closed (offline half of T-17)', () => {
  it('a binding commitment refuses the transition and names the decision', async () => {
    records.set('a', c('a', { scope: ['project:SHIP', 'component:payments'] }));
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(false);
    expect(response.errorMessage).toContain('CMT-A');
    expect(response.errorMessage).toContain('ledger service');
  });

  it('advisory mode passes the transition (the off switch wins)', async () => {
    records.set('a', c('a'));
    const store = await import('../src/store/store');
    vi.mocked(store.isAdvisory).mockResolvedValueOnce(true);
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(true);
  });

  it('an unreadable store refuses the transition — never waves it through', async () => {
    const store = await import('../src/store/store');
    vi.mocked(store.readScopeIndex).mockRejectedValueOnce(new Error('kvs down'));
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(false);
    expect(response.errorMessage).toContain('could not verify');
  });

  it('a corrupted supersession chain still binds, so the refusal stands', async () => {
    records.set('a', c('a', { scope: ['project:SHIP', 'component:payments'], superseded_by: 'ghost' }));
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(false);
    expect(response.errorMessage).toContain('CMT-A');
  });

  it('a project-wide decision binds but does not stop a transition (found live: every SHIP issue was refused)', async () => {
    records.set('a', c('a', { scope: ['project:SHIP'] }));
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(true);
  });

  it('the refusal cites the component-scoped decision even when a project-wide one also binds', async () => {
    records.set('a', c('a', { scope: ['project:SHIP'], statement: 'All new APIs are JSON first.' }));
    records.set('b', c('b', { scope: ['project:SHIP', 'component:payments'] }));
    const store = await import('../src/store/store');
    vi.mocked(store.readScopeIndex).mockImplementation(async (key: string) =>
      key === 'scope:project:SHIP' ? ['a', 'b'] : key === 'scope:component:payments' ? ['b'] : []
    );
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(false);
    expect(response.errorMessage).toContain('CMT-B');
    expect(response.errorMessage).not.toContain('JSON first');
  });

  it('nothing binding → the transition passes', async () => {
    const response = await validateTransition({ issue: { key: 'SHIP-4' }, user: { accountId: 'caller' } });
    expect(response.result).toBe(true);
    expect(response.errorMessage).toBeUndefined();
  });

  it('no issue context → refused', async () => {
    const response = await validateTransition({});
    expect(response.result).toBe(false);
  });
});

describe('the MCP tool input parser', () => {
  it('accepts a selector and normalizes a bare project key', async () => {
    expect(await parseCheckContext({ context: 'component:payments' })).toMatchObject({
      selectors: ['component:payments'],
    });
    expect(await parseCheckContext({ context: 'ship' })).toMatchObject({
      selectors: ['project:SHIP'],
    });
    expect(await parseCheckContext({ selectors: ['project:SHIP', 'repo:payments-api'] })).toMatchObject({
      selectors: ['project:SHIP', 'repo:payments-api'],
    });
  });

  it('refuses unusable input with bad_request semantics — never silently site-wide', async () => {
    const empty = await parseCheckContext({});
    expect(empty.error).toContain('issue key');
    expect(empty.selectors).toEqual([]);
    const garbage = await parseCheckContext({ context: 'not a selector!!' });
    expect(garbage.error).toContain('not an issue key');
  });
});

describe('identity gate — the check surface never runs unverified (FR-13)', () => {
  it('a check without a verified caller refuses: scoped decisions cannot silently vanish', async () => {
    const { runCheck: realRunCheck } = (await vi.importActual('../src/actions/check-core')) as typeof import('../src/actions/check-core');
    const store = await import('../src/store/store');
    const result = await realRunCheck(
      { selectors: ['project:SHIP'] },
      undefined, // no verified identity — the Rovo-action/MCP edge
      { surface: 'action' }
    );
    if (result.verdict !== 'unavailable') throw new Error('expected unavailable');
    expect(result.reason).toBe('bad_request');
    expect(result.message).toContain('Could not verify the invoking user');
    // The refusal is itself on the record (FR-S3).
    const checkFailed = audits.find((a) => (a as { action: string }).action === 'check-failed') as
      | { detail?: { reason?: string } }
      | undefined;
    expect(checkFailed?.detail?.reason).toBe('identity_unverified');
    expect(store.appendAudit).toHaveBeenCalled();
  });

  it('a verified caller proceeds past the gate and can block', async () => {
    const { runCheck: realRunCheck } = (await vi.importActual('../src/actions/check-core')) as typeof import('../src/actions/check-core');
    records.set('a', c('a'));
    const result = await realRunCheck(
      { selectors: ['project:SHIP'] },
      'caller',
      { surface: 'action' }
    );
    // records 'a' is project:SHIP-scoped and visible: block, not silent narrowing
    if (result.verdict !== 'block') throw new Error(`expected block, got ${result.verdict}`);
    expect(result.citing?.id).toBe('a');
  });
});

describe('register presence — an empty installation never reads as allow (MCP)', () => {
  it('an agent/MCP check where no register exists refuses instead of allowing', async () => {
    const { runCheck: realRunCheck } = (await vi.importActual('../src/actions/check-core')) as typeof import('../src/actions/check-core');
    // records is empty: the call ran in an installation with no decisions stored
    const result = await realRunCheck({ selectors: ['component:payments'] }, 'caller', { surface: 'action' });
    if (result.verdict !== 'unavailable') throw new Error(`expected unavailable, got ${result.verdict}`);
    expect(result.message).toContain('No decision register was found');
    const failed = audits.find((a) => (a as { action: string }).action === 'check-failed') as
      | { detail?: { reason?: string } }
      | undefined;
    expect(failed?.detail?.reason).toBe('register_not_found');
  });

  it('the panel path is unchanged: an empty register there still answers allow', async () => {
    const { runCheck: realRunCheck } = (await vi.importActual('../src/actions/check-core')) as typeof import('../src/actions/check-core');
    const result = await realRunCheck({ selectors: ['component:payments'] }, 'caller', { surface: 'panel' });
    expect(result.verdict).toBe('allow');
  });
});

describe('seed guards — the demo never mixes into a foreign project (FR-01)', () => {
  it('reuse of a foreign SHIP project is detected and reported', async () => {
    const seed = await import('../src/store/seed');
    jiraRoutes = { '/project/SHIP': { ok: true, body: { description: 'client work — do not touch' } } };
    const result = await seed.ensureProject('lead');
    expect(result.ok).toBe(true);
    expect(result.detail).toContain('foreign');
  });

  it('issue creation refuses when the SHIP project is not ours', async () => {
    const seed = await import('../src/store/seed');
    jiraRoutes = {
      '/issue/SHIP-1?': { ok: true, body: {} },
      '/issue/SHIP-2?': { ok: true, body: {} },
      '/issue/SHIP-3?': { ok: true, body: {} },
      '/issue/SHIP-': { ok: false, status: 404, body: {} },
      '/project/SHIP': { ok: true, body: { description: 'client work — do not touch' } },
    };
    const result = await seed.createIssues();
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('is not a Standing Orders seed');
    expect(result.detail).toContain('3 issues');
  });

  it('an empty foreign project is filled — zero existing issues is unambiguous', async () => {
    const seed = await import('../src/store/seed');
    jiraRoutes = {
      '/issue/SHIP-': { ok: false, status: 404, body: {} },
      '/project/SHIP': { ok: true, body: { description: 'empty project' } },
      '/issue': { ok: true, body: { id: '1', key: 'SHIP-1' } },
    };
    const result = await seed.createIssues();
    expect(result.ok).toBe(true);
    expect(result.detail).toContain('issues created');
  });

  // The first seed on a real site failed with 415: the bodies went out with
  // no JSON content type. Every write the seed makes must declare one.
  it('every seed request with a body declares Content-Type: application/json', async () => {
    const seed = await import('../src/store/seed');
    jiraCalls.length = 0;
    jiraRoutes = {
      '/project/SHIP/components': { ok: true, body: [] },
      '/project/SHIP': { ok: false, status: 404, body: {} },
      '/project': { ok: true, body: { key: 'SHIP' } },
      '/component': { ok: true, body: { id: '1' } },
    };
    await seed.ensureProject('lead');
    await seed.ensureComponents();
    const writes = jiraCalls.filter((c) => c.init?.body !== undefined);
    expect(writes.length).toBeGreaterThan(0);
    for (const w of writes) expect(w.init?.headers?.['Content-Type']).toBe('application/json');
  });

  it("a failed project create reports Jira's own reason, not just the status", async () => {
    const seed = await import('../src/store/seed');
    jiraRoutes = {
      '/project/SHIP': { ok: false, status: 404, body: {} },
      '/project': { ok: false, status: 400, body: { errors: { projectKey: 'A project with that key already exists.' } } },
    };
    const result = await seed.ensureProject('lead');
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('400: projectKey: A project with that key already exists.');
  });

  it('the seed never calls the retired /rest/api/3/search endpoint (it answers 410 Gone)', async () => {
    const seed = await import('../src/store/seed');
    jiraCalls.length = 0;
    jiraRoutes = { '/issue/SHIP-': { ok: false, status: 404, body: {} }, '/project/SHIP': { ok: true, body: {} }, '/issue': { ok: true, body: {} } };
    await seed.createIssues();
    expect(jiraCalls.some((c) => /\/rest\/api\/[23]\/search(\?|$)/.test(c.route))).toBe(false);
  });
});

describe('FR-12 — the mirror document shape (T-24: SDK contract)', () => {
  it('renders a valid DocumentObject: permissions, timestamps, nested content, provenance', () => {
    const doc = toDocument(
      c('00000000-0000-4000-8000-000000000007', { superseded_by: 'b', review_by: '2026-10-01' }),
      'https://shipfast.atlassian.net'
    );
    // T-24: the permissions block the connector API requires
    const perms = Array.isArray(doc.permissions) ? doc.permissions[0] : doc.permissions;
    expect(perms.accessControls[0].principals[0].type).toBe('ATLASSIAN_WORKSPACE');
    expect(doc.displayName).toContain('CMT-0007');
    expect(doc.url).toContain('/browse/SHIP-18');
    expect(doc.lastUpdatedAt).toBeTruthy();
    expect(doc.updateSequenceNumber).toBeGreaterThan(0);
    const content = doc['atlassian:document'].content.text ?? '';
    expect(content).toContain('(replaced by CMT-B)');
    expect(content).toContain('effective from: 2026-06-21');
    expect(content).toContain('scope: project:SHIP');
    expect(content).toContain('review by: 2026-10-01');
  });

  it('a non-url evidence entry degrades to the issue key path', () => {
    const doc = toDocument(c('b', { evidence: ['SHIP-99'] }), '');
    expect(doc.url).toContain('SHIP-99');
  });
});
