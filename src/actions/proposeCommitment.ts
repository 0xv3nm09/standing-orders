/**
 * Rovo action: `propose-commitment` (CREATE) — capture. The agent reads the
 * thread (only what the invoking user can already see — asUser enforces it),
 * the model drafts, the app writes a *draft*. Nothing binds until a human
 * confirms (FR-08, FR-09). A prompt injection inside the thread can at most
 * influence the draft text; it cannot reach `active`, change a verdict, or
 * call a tool — the shape, not a filter.
 */
import api, { assumeTrustedRoute } from '@forge/api';
import { APP_ACTOR, type Commitment } from '../core/types';
import { displayId } from '../core/types';
import { AssistUnavailableError, draftFromDiscussion } from '../assist/assist';
import { createCommitment } from '../store/commitments';
import { getSiteBaseUrl } from './siteInfo';
import { firstText, invokingAccountId, viewedIssueKey, type ForgeFunctionContext } from './rovo-input';

export interface ProposeInput {
  issueKey?: string;
  /** Rovo's own context object — see rovo-input.ts. */
  context?: unknown;
}

export type ProposeResult =
  | {
      ok: true;
      draft: {
        id: string;
        displayId: string;
        statement: string;
        kind: string;
        scope: string[];
        evidence: string[];
        binding: false;
      };
      note: string;
      truncated?: boolean;
    }
  | { ok: false; error: 'issue_not_found' | 'no_comments' | 'model_unavailable' | 'no_decision' | 'no_actor'; message: string };

interface JiraComment {
  body?: { content?: Array<{ content?: Array<{ text?: string }> }> };
  author?: { displayName?: string };
  created?: string;
}

function commentText(comment: JiraComment): string {
  const paragraphs = comment.body?.content ?? [];
  return paragraphs
    .map((p) => (p.content ?? []).map((t) => t.text ?? '').join(''))
    .join('\n')
    .trim();
}

export async function proposeCommitment(
  payload: ProposeInput,
  // siteUrl is read below to build the evidence link. It is declared here
  // rather than cast in at the use site: the signature should say what the
  // function reads.
  context: ForgeFunctionContext & { siteUrl?: string }
): Promise<ProposeResult> {
  // The declared input first, then the issue the person is viewing.
  const issueKey = firstText(payload?.issueKey) ?? viewedIssueKey(payload);
  if (!issueKey) {
    return { ok: false, error: 'no_comments', message: 'pass the issueKey whose thread should be read, or ask from the issue itself' };
  }

  // Read through the invoking user's credentials: capture cannot see more
  // than the person who asked (UC-08's precondition).
  let comments: JiraComment[];
  let issueContext: { projectKey?: string; components: string[] } = { components: [] };
  try {
    const issueRes = await api
      .asUser()
      .requestJira(assumeTrustedRoute(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=project,components`));
    if (!issueRes.ok) {
      return { ok: false, error: 'issue_not_found', message: `issue ${issueKey} is not visible to the invoking user` };
    }
    const issue = (await issueRes.json()) as {
      fields?: { project?: { key?: string }; components?: Array<{ name?: string }> };
    };
    issueContext = {
      projectKey: issue.fields?.project?.key,
      components: (issue.fields?.components ?? []).map((c) => c.name).filter(Boolean) as string[],
    };
    const commentsRes = await api
      .asUser()
      .requestJira(assumeTrustedRoute(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment?maxResults=100`));
    if (!commentsRes.ok) {
      return { ok: false, error: 'no_comments', message: `could not read comments on ${issueKey}` };
    }
    comments = ((await commentsRes.json()) as { comments?: JiraComment[] }).comments ?? [];
  } catch (e) {
    return { ok: false, error: 'no_comments', message: `could not read the thread: ${String(e)}` };
  }

  const thread = comments.map(commentText).filter(Boolean).join('\n\n');
  if (!thread) {
    return { ok: false, error: 'no_comments', message: `${issueKey} has no comments to read` };
  }

  let draft;
  try {
    draft = await draftFromDiscussion(thread, {
      issueKey,
      projectKey: issueContext.projectKey,
      components: issueContext.components,
    });
  } catch (e) {
    if (e instanceof AssistUnavailableError) {
      // Model down: capture is disabled, everything else keeps working.
      return { ok: false, error: 'model_unavailable', message: `capture is unavailable right now: ${e.message}` };
    }
    return { ok: false, error: 'no_decision', message: String(e) };
  }

  const evidenceUrl = await getSiteBaseUrl(context.siteUrl).then((base) => (base ? `${base}/browse/${issueKey}` : `jira-issue:${issueKey}`));
  const evidence = [evidenceUrl];
  let record: Commitment;
  try {
    record = await createCommitment(
      {
        statement: draft.statement,
        kind: draft.kind,
        scope: draft.scope,
        owner: invokingAccountId(context) ?? '',
        evidence,
      },
      APP_ACTOR,
      'draft'
    );
  } catch (e) {
    return {
      ok: false,
      error: 'no_actor',
      message: `the draft could not be attributed to an invoking user: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  return {
    ok: true,
    draft: {
      id: record.id,
      displayId: displayId(record.id),
      statement: record.statement,
      kind: record.kind,
      scope: record.scope,
      evidence: record.evidence,
      binding: false,
    },
    note: 'Draft saved — it binds nothing until a human confirms it in the Standing Orders panel.',
    truncated: draft.truncated,
  };
}
