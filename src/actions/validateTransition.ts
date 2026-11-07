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
import { makePermissionChecker } from '../core/permissions';
import { pickCitation } from '../core/matcher';
import { selectorsForIssue } from './check-core';
import * as store from '../store/store';

export interface ValidatorPayload {
  issue?: { key?: string };
  configuration?: { selectors?: string };
  transition?: { to?: { id?: string; name?: string } };
  context?: { accountId?: string };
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

  // The validator's selectors derive from the issue the transitioning user
  // is already acting on, so when the platform gives us no accountId the
  // permission filter must not silently empty the binding set (that would
  // fail OPEN). With an accountId, filter strictly like every other caller.
  const accountId = payload?.context?.accountId;
  const deps: ResolveDeps = {
    readIndex: (key) => store.readScopeIndex(key),
    getRecord: (id) => store.getCommitment(id),
    canView: accountId ? makePermissionChecker(accountId) : async () => true,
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

  if (resolved.binding.length === 0) return { result: true };

  const citing = pickCitation(resolved.binding, enforceOn);
  if (!citing) return { result: true };
  return {
    result: false,
    errorMessage: `Blocked by standing ${citing.kind} ${displayId(citing.id)} (effective ${citing.effective_from}): "${citing.statement}". If this no longer applies, supersede it on the record — see the Standing Orders panel.`,
  };
}
