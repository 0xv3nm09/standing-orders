/**
 * Rovo action: `record-override` (UPDATE). An override is a record, never a
 * flag: it requires a reason and creates a new commitment superseding the
 * blocker (FR-11). The re-check that follows an override genuinely recomputes
 * — the same call returns allow because the state changed, not because the
 * gate was waved through.
 */
import { displayId } from '../core/types';
import { SupersessionIncompleteError, ValidationError, overrideBlock } from '../store/commitments';
import { runCheck } from './check-core';

export interface OverrideInput {
  commitmentId: string;
  reason: string;
  /** Optional context so the re-check covers the same selectors. */
  checkContext?: string;
  selectors?: string[];
  issueKey?: string;
}

export type OverrideResult =
  | {
      ok: true;
      newCommitment: { id: string; displayId: string; statement: string };
      superseded: string;
      recheck: unknown;
      note: string;
    }
  | { ok: false; error: string; message: string };

export async function recordOverride(
  payload: OverrideInput,
  context: { accountId?: string }
): Promise<OverrideResult> {
  if (!context.accountId) {
    return { ok: false, error: 'no_actor', message: 'an override must be attributed to a person' };
  }
  try {
    const outcome = await overrideBlock(payload.commitmentId, payload.reason, context.accountId);
    const recheck = await runCheck(
      {
        context: payload.checkContext,
        selectors: payload.selectors,
        issueKey: payload.issueKey,
      },
      context.accountId,
      { surface: 'action' }
    );
    return {
      ok: true,
      newCommitment: {
        id: outcome.newRecord.id,
        displayId: displayId(outcome.newRecord.id),
        statement: outcome.newRecord.statement,
      },
      superseded: payload.commitmentId,
      recheck,
      note: 'Override recorded: the old decision is replaced on the record, with your name and reason on the new one.',
    };
  } catch (e) {
    if (e instanceof ValidationError) {
      return { ok: false, error: 'validation', message: e.message };
    }
    if (e instanceof SupersessionIncompleteError) {
      return { ok: false, error: 'incomplete', message: e.resumeHint };
    }
    return { ok: false, error: 'store', message: String(e) };
  }
}
