/**
 * FR-C1 — `jira:workflowValidator`, function form (the expression form
 * cannot read app storage). Added to a transition by a Jira admin in
 * advanced workflow configuration.
 *
 * The validator is deliberately structural, not semantic: it refuses a
 * transition when a standing commitment still binds the issue's context.
 * If `configuration.selectors` is set (comma-separated), only commitments
 * matching those selectors are enforced. Fails closed: an unreadable store
 * or an inconclusive permission probe refuses the transition rather than
 * waving it through.
 */
import type { Selector } from '../core/types';
import { displayId } from '../core/types';
import { resolveBindingSet, type ResolveDeps } from '../core/resolve';
import { pickCitation } from '../core/matcher';
import { selectorsForIssue } from './check-core';
import * as store from '../store/store';
import { isNarrowScope } from '../core/selectors';
import { audit } from '../store/commitments';

export interface ValidatorPayload {
  issue?: { key?: string };
  configuration?: { selectors?: string };
  transition?: { to?: { id?: string; name?: string } };
  /** Forge puts the transitioning user here (jira:workflowValidator docs). */
  user?: { accountId?: string };
  /** Only `cloudId` — no user. Read as a fallback for older payloads. */
  context?: { cloudId?: string; accountId?: string };
}

export interface ValidatorResponse {
  result: boolean;
  errorMessage?: string;
}

export async function validateTransition(payload: ValidatorPayload): Promise<ValidatorResponse> {
  const issueKey = payload?.issue?.key;
  if (!issueKey) {
    return { result: false, errorMessage: 'Standing Orders: no issue context on this transition.' };
  }

  let advisory = false;
  try {
    advisory = await store.isAdvisory();
  } catch {
    // Off-switch unreadable: enforce (fail closed; the switch is opt-in).
  }
  if (advisory) return { result: true };

  const issueSelectors = (await selectorsForIssue(issueKey)) ?? [];
  const configured = (payload?.configuration?.selectors ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean) as Selector[];
  const enforceOn = configured.length > 0 ? configured : issueSelectors;

  // Every decision binding the issue counts here, unfiltered. The selectors
  // derive from the issue the transitioning user is already acting on, and a
  // permission filter can only remove decisions — on a gate that is failing
  // OPEN. An earlier version said it filtered "strictly" when given an
  // accountId, but read it from payload.context, where Forge never puts it
  // (it is payload.user.accountId), so that branch never ran. Found while
  // fixing the same mistake in the Rovo actions (FEEDBACK D13).
  const accountId = payload?.user?.accountId ?? payload?.context?.accountId;
  const deps: ResolveDeps = {
    readIndex: (key) => store.readScopeIndex(key),
    getRecord: (id) => store.getCommitment(id),
    canView: async () => true,
  };

  const resolved = await resolveBindingSet(
    { selectors: enforceOn, onDate: new Date().toISOString().slice(0, 10), accountId },
    deps
  );

  if (!resolved.ok) {
    return {
      result: false,
      errorMessage:
        'Standing Orders could not verify this work against the commitment register, so the transition is refused. Retry, or check the Standing Orders panel.',
    };
  }

  // The gate refuses only for decisions that name a component or a repo.
  // Project-wide and site-wide decisions still bind — the panel and an
  // agent's check report them — but they do not stop a transition.
  const enforced = resolved.binding.filter((c) => isNarrowScope(c.scope));
  if (enforced.length === 0) return { result: true };

  const citing = pickCitation(enforced, enforceOn);
  if (!citing) return { result: true };
  // On the record like every other block, so a refused transition shows in
  // the audit log and the proof bundle. Best effort: a failed write must
  // never turn a refusal into an allow.
  await audit('block', accountId ?? 'app', citing.id, {
    surface: 'workflow',
    issueKey,
    citing: displayId(citing.id),
    binding: enforced.map((c) => displayId(c.id)),
  }).catch(() => undefined);
  return {
    result: false,
    errorMessage: `Blocked by standing ${citing.kind} ${displayId(citing.id)} (effective ${citing.effective_from}): "${citing.statement.replace(/[.!?]+\s*$/, '')}". If this no longer applies, replace it on the record — see the Standing Orders panel.`,
  };
}
