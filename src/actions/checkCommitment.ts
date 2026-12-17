/**
 * Rovo action: `check-commitment` (GET) — the MCP tool. Invocable from Rovo
 * Studio agents and external MCP clients. Returns the same deterministic
 * result for the same input every call; contains no model call (T-05).
 */
import type { CheckResult } from '../core/types';
import { runCheck, type CheckInput } from './check-core';
import { firstText, invokingAccountId, viewedIssueKey, type ForgeFunctionContext } from './rovo-input';

/**
 * Rovo's `payload.context` is its own object (the issue being viewed), so
 * the declared input is `target`. The MCP tool and older callers may still
 * pass `context` as a string; that is honoured too.
 */
export async function checkCommitment(
  payload: Omit<CheckInput, 'context'> & { intent?: string; target?: string; context?: unknown },
  context: ForgeFunctionContext
): Promise<CheckResult> {
  // `intent` is deliberately unread: the check resolves scope, not meaning,
  // and nothing derived from the intent may reach the response.
  void payload.intent;
  const target = firstText(payload.target, typeof payload.context === 'string' ? payload.context : undefined);
  const input: CheckInput = {
    selectors: payload.selectors,
    issueKey: firstText(payload.issueKey) ?? (target || payload.selectors?.length ? undefined : viewedIssueKey(payload)),
    context: target,
  };
  return runCheck(input, invokingAccountId(context), { surface: 'action' });
}
