/**
 * What Rovo hands an action, and how the actions read it.
 *
 * Declared inputs arrive at the top of `payload`, keyed by name. When the
 * person is looking at a Jira issue, Rovo also sends `payload.context.jira`
 * with that issue's key. Inputs come from the model and can be wrong or
 * missing, so they are never used for authorisation — the caller's
 * accountId always comes from the second argument.
 *
 * Found live: with no inputs declared, the agent had nowhere to put the
 * issue key, the action answered "pass the issueKey", and Rovo re-asked.
 */
import type { Commitment } from '../core/types';
import { displayId } from '../core/types';

export interface RovoContext {
  cloudId?: string;
  jira?: { issueKey?: string; projectKey?: string };
}

/**
 * Forge's second argument to a function. The invoking user is at
 * `principal.accountId` (developer.atlassian.com/platform/forge/function-reference/arguments/).
 * Found live: the actions read `context.accountId`, which Forge does not
 * set, so every agent check came back "identity unverified" and every
 * proposal "could not be attributed". `accountId` at the top level is
 * still honoured for the tests and any caller that passes it that way.
 */
export interface ForgeFunctionContext {
  principal?: { accountId?: string };
  accountId?: string;
  [k: string]: unknown;
}

export function invokingAccountId(context: ForgeFunctionContext | undefined): string | undefined {
  return firstText(context?.principal?.accountId, context?.accountId);
}

/** The issue the person is viewing, when Rovo says so. */
export function viewedIssueKey(payload: unknown): string | undefined {
  const ctx = (payload as { context?: unknown } | undefined)?.context;
  if (!ctx || typeof ctx !== 'object') return undefined;
  const key = (ctx as RovoContext).jira?.issueKey;
  return typeof key === 'string' && key.trim() ? key.trim() : undefined;
}

/** First non-empty string among the candidates. */
export function firstText(...values: unknown[]): string | undefined {
  for (const v of values) if (typeof v === 'string' && v.trim()) return v.trim();
  return undefined;
}

const DISPLAY_ID = /^CMT-([0-9A-F]{4})$/i;

/**
 * A decision id as a person or a model would write it — the display id
 * (CMT-0007) or the full id — resolved against the register. A display id
 * that matches more than one record is refused rather than guessed.
 */
export function resolveDecisionId(
  input: string,
  register: Commitment[]
): { ok: true; id: string } | { ok: false; message: string } {
  const text = input.trim();
  const m = DISPLAY_ID.exec(text);
  if (!m) return { ok: true, id: text };
  const hits = register.filter((c) => displayId(c.id) === text.toUpperCase());
  if (hits.length === 1) return { ok: true, id: hits[0]!.id };
  if (hits.length === 0) return { ok: false, message: `no decision ${text.toUpperCase()} on this site` };
  return { ok: false, message: `${text.toUpperCase()} matches ${hits.length} decisions — pass the full id` };
}
