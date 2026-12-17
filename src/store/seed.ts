/**
 * The seed: one button on the console runs
 * these steps in order, each reported individually so a slow site reads as
 * work rather than a hang. Failure is itemised, never shown as a complete
 * register.
 *
 * Seeding uses the app's own credentials (asApp): it only ever runs against
 * a site whose admin pressed the button.
 */
import api, { assumeTrustedRoute } from '@forge/api';
import seedData from './seed-data.json';
import { APP_ACTOR, type Commitment } from '../core/types';
import * as store from './store';
import { audit } from './commitments';
import { getSiteBaseUrl } from '../actions/siteInfo';

export const SEED_PROJECT_KEY = seedData.project.key;

export interface SeedStepResult {
  step: string;
  ok: boolean;
  detail?: string;
}

interface ADF {
  type: 'doc';
  version: 1;
  content: Array<Record<string, unknown>>;
}

function adf(text: string): ADF {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

async function requestJira(path: string, method: string, body?: unknown) {
  // Jira answers a body without a JSON content type with 415 Unsupported Media
  // Type — which is exactly how the first seed on a real site failed.
  const headers: Record<string, string> = { Accept: 'application/json' };
  const init: { method: string; headers: Record<string, string>; body?: string } = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return api.asApp().requestJira(assumeTrustedRoute(path), init);
}

/** Jira's own reason for a failed call, short enough for a seed step's detail line. */
async function why(res: { status: number; text?: () => Promise<string> }): Promise<string> {
  let reason = '';
  try {
    const raw = res.text ? await res.text() : '';
    try {
      const parsed = JSON.parse(raw) as { errorMessages?: string[]; errors?: Record<string, string> };
      reason = [...(parsed.errorMessages ?? []), ...Object.entries(parsed.errors ?? {}).map(([k, v]) => `${k}: ${v}`)].join('; ');
    } catch {
      reason = raw;
    }
  } catch {
    /* the status alone will have to do */
  }
  reason = reason.replace(/\s+/g, ' ').trim().slice(0, 160);
  return reason ? `${res.status}: ${reason}` : String(res.status);
}

const SEED_DESCRIPTION_MARKER = 'Standing Orders seed';

export async function ensureProject(leadAccountId: string): Promise<SeedStepResult> {
  const exists = await requestJira(`/rest/api/3/project/${SEED_PROJECT_KEY}`, 'GET');
  if (exists.ok) {
    // A SHIP project that already belongs to someone else must never be
    // mixed with demo data — the description marker is the ownership check.
    const body = (await exists.json()) as { description?: string };
    const ours = (body.description ?? '').includes(SEED_DESCRIPTION_MARKER);
    return {
      step: 'project',
      ok: true,
      detail: ours ? 'reused existing SHIP project' : 'reused existing SHIP project (foreign — demo issues will not be created)',
    };
  }
  const created = await requestJira('/rest/api/3/project', 'POST', {
    key: SEED_PROJECT_KEY,
    name: seedData.project.name,
    projectTypeKey: 'software',
    leadAccountId,
    assigneeType: 'PROJECT_LEAD',
    // The v3 project API takes a plain string here — ADF is only for
    // issue descriptions.
    description: seedData.project.description,
  });
  if (!created.ok) {
    return { step: 'project', ok: false, detail: `project create failed (${await why(created)})` };
  }
  return { step: 'project', ok: true, detail: 'created SHIP project' };
}

export async function ensureComponents(): Promise<SeedStepResult> {
  for (const name of seedData.project.componentNames) {
    // The project's own component list: the site-wide component search would
    // also match a same-named component in someone else's project.
    const search = await requestJira(`/rest/api/3/project/${SEED_PROJECT_KEY}/components`, 'GET');
    let found = false;
    if (search.ok) {
      const body = (await search.json()) as unknown;
      found = Array.isArray(body) && body.some((c: { name?: string }) => c.name === name);
    }
    if (!found) {
      const res = await requestJira('/rest/api/3/component', 'POST', {
        name,
        project: SEED_PROJECT_KEY,
        description: `Seed component for ${name}`,
      });
      if (!res.ok) {
        return { step: 'components', ok: false, detail: `component "${name}" failed (${await why(res)})` };
      }
    }
  }
  return { step: 'components', ok: true, detail: `${seedData.project.componentNames.length} components ready` };
}

/**
 * Issues are created in order into the seed project, so the Nth is SHIP-N.
 * Read by key, not by search: JQL search is eventually consistent (an issue
 * created a moment ago may not be found yet), and the old /rest/api/3/search
 * endpoint now answers 410 Gone. An issue GET is read-after-write.
 */
async function issueExists(ordinal: number): Promise<boolean | null> {
  const res = await requestJira(`/rest/api/3/issue/${SEED_PROJECT_KEY}-${ordinal}?fields=summary`, 'GET');
  if (res.ok) return true;
  if (res.status === 404) return false;
  return null;
}

async function findIssueByOrdinal(ordinal: number): Promise<string | null> {
  return (await issueExists(ordinal)) ? `${SEED_PROJECT_KEY}-${ordinal}` : null;
}

/** How many of SHIP-1, SHIP-2, … exist, in a row; -1 if Jira would not say. */
async function countProjectIssues(): Promise<number> {
  let n = 0;
  for (let i = 1; i <= seedData.issues.length; i++) {
    const exists = await issueExists(i);
    if (exists === null) return -1;
    if (!exists) break;
    n = i;
  }
  return n;
}

/**
 * Issue creation is idempotent by count: if a previous attempt timed out
 * part-way, only the missing issues are created, so the SHIP-N ordinals the
 * demo depends on (SHIP-4's component, SHIP-5's thread, evidence links)
 * stay stable across retries.
 */
export async function createIssues(): Promise<SeedStepResult> {
  const existing = await countProjectIssues();
  if (existing >= seedData.issues.length) {
    return { step: 'issues', ok: true, detail: `${existing} issues already present` };
  }
  if (existing < 0) {
    return { step: 'issues', ok: false, detail: 'could not count existing issues' };
  }
  // A SHIP project that is not ours (or ours without its own issues yet)
  // must not receive demo issues on top of someone's work.
  if (existing > 0) {
    const probe = await requestJira(`/rest/api/3/project/${SEED_PROJECT_KEY}`, 'GET');
    let foreign = true;
    if (probe.ok) {
      const body = (await probe.json()) as { description?: string };
      foreign = !(body.description ?? '').includes(SEED_DESCRIPTION_MARKER);
    }
    if (foreign) {
      return {
        step: 'issues',
        ok: false,
        detail: `a project keyed ${SEED_PROJECT_KEY} already exists with ${existing} issue${existing === 1 ? '' : 's'} and is not a Standing Orders seed — remove or rename it to seed the example team`,
      };
    }
  }
  let created = 0;
  let firstFailure = '';
  const remaining = seedData.issues.slice(existing);
  for (const issue of remaining) {
    const res = await requestJira('/rest/api/3/issue', 'POST', {
      fields: {
        project: { key: SEED_PROJECT_KEY },
        summary: issue.summary,
        issuetype: { name: 'Task' },
        description: adf(
          issue.discussion
            ? 'Architecture discussion thread. Propose a decision from this thread with the Decision Recorder.'
            : 'Example issue created by the Standing Orders seed.'
        ),
        ...(issue.components.length > 0
          ? { components: issue.components.map((name) => ({ name })) }
          : {}),
      },
    });
    if (res.ok) created += 1;
    else {
      // Stop at the first failure: issues must keep their SHIP-N order.
      firstFailure = await why(res);
      break;
    }
  }
  if (created < remaining.length) {
    return {
      step: 'issues',
      ok: false,
      detail: `${existing + created}/${seedData.issues.length} issues present${firstFailure ? ` (issue create failed, ${firstFailure})` : ''} — retry resumes from where it stopped`,
    };
  }
  return { step: 'issues', ok: true, detail: `${created} issues created` };
}

export async function addDiscussion(): Promise<SeedStepResult> {
  const key = await findIssueByOrdinal(5);
  if (!key) return { step: 'discussion', ok: false, detail: 'SHIP-5 not found' };
  // Idempotency: skip if the thread already has seed comments.
  const list = await requestJira(`/rest/api/3/issue/${key}/comment`, 'GET');
  if (list.ok) {
    const body = (await list.json()) as { total?: number };
    if ((body.total ?? 0) > 0) return { step: 'discussion', ok: true, detail: 'thread already present' };
  }
  for (const comment of seedData.discussionComments) {
    const res = await requestJira(`/rest/api/3/issue/${key}/comment`, 'POST', { body: adf(comment.text) });
    if (!res.ok) {
      return { step: 'discussion', ok: false, detail: `comment failed (${await why(res)})` };
    }
  }
  return { step: 'discussion', ok: true, detail: `${seedData.discussionComments.length} comments on ${key}` };
}

export async function writeCommitments(
  ownerAccountId: string,
  siteBaseUrl?: string
): Promise<SeedStepResult> {
  const base = await getSiteBaseUrl(siteBaseUrl);
  const now = new Date().toISOString();
  for (const c of seedData.commitments) {
    const existing = await store.getCommitment(c.id);
    if (existing) continue;
    const record: Commitment = {
      id: c.id,
      kind: c.kind as Commitment['kind'],
      statement: c.statement,
      scope: c.scope,
      status: c.status as Commitment['status'],
      owner: ownerAccountId,
      effective_from: c.effective_from,
      superseded_by: c.superseded_by,
      supersedes: c.supersedes,
      review_by: (c as { review_by?: string }).review_by ?? null,
      evidence: [`${base}/browse/${SEED_PROJECT_KEY}-${c.evidenceIssue}`],
      serves_goal: null,
      created_by: APP_ACTOR,
      created_at: now,
      // Seeded records render as human-confirmed: two are already replaced,
      // but every record that ever bound has a human confirmer on it.
      confirmed_by: ownerAccountId,
      confirmed_at: now,
    };
    await store.putCommitment(record);
    for (const indexKey of store.indexKeysForScope(record.scope)) {
      await store.addToScopeIndex(indexKey, record.id);
    }
  }
  await audit('seed', APP_ACTOR, undefined, {
    project: SEED_PROJECT_KEY,
    commitments: seedData.commitments.length,
  });
  return { step: 'commitments', ok: true, detail: `${seedData.commitments.length} commitments written` };
}

export async function removeSeedData(actor: string = APP_ACTOR): Promise<SeedStepResult> {
  // Commitments and indexes first — the register must never half-render.
  const ids = seedData.commitments.map((c) => c.id);
  for (const id of ids) {
    await store.deleteCommitment(id).catch(() => undefined);
  }
  const selectors = new Set<string>();
  for (const c of seedData.commitments) for (const s of c.scope) selectors.add(s);
  const remaining = await store.listAllCommitments().catch(() => [] as Commitment[]);
  for (const selector of selectors) {
    const keep = remaining.filter((r) => r.scope.includes(selector)).map((r) => r.id);
    await store.setScopeIndex(`scope:${selector}`, keep).catch(() => undefined);
  }
  await store.setSeeded(false);
  await audit('unseed', actor || APP_ACTOR, undefined, { project: SEED_PROJECT_KEY });

  // Jira project removal is best-effort; the app data is already gone.
  const del = await requestJira(`/rest/api/3/project/${SEED_PROJECT_KEY}`, 'DELETE').catch(
    () => null
  );
  return {
    step: 'remove',
    ok: true,
    detail:
      del && del.ok
        ? 'app data and the SHIP project removed'
        : 'app data removed; SHIP project could not be deleted (delete it in Jira if unwanted)',
  };
}
