/**
 * Rovo action: `check-commitment` (GET) — the MCP tool. Invocable from Rovo
 * Studio agents and external MCP clients. Returns the same deterministic
 * result for the same input every call; contains no model call (T-05).
 */
import type { CheckResult } from '../core/types';
import { runCheck, type CheckInput } from './check-core';

export async function checkCommitment(
  payload: CheckInput & { intent?: string },
  context: { accountId?: string }
): Promise<CheckResult> {
  // `intent` is deliberately unread: the check resolves scope, not meaning,
  // and nothing derived from the intent may reach the response.
  void payload.intent;
  return runCheck(payload, context.accountId, { surface: 'action' });
}
