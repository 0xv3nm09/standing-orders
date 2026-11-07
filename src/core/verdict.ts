/**
 * The verdict. `allow` or `block`, produced by code alone (FR-05, FR-S1).
 * This file contains no model call and no I/O — enforceable by the
 * architecture test. `unavailable` appears in the union because it is the
 * third value a check may return, but it is only ever produced by the
 * resolver's failure path — never derived from a binding set.
 */
import type { Commitment, Verdict } from './types';
import { pickCitation } from './matcher';

export interface VerdictResult {
  verdict: Exclude<Verdict, 'unavailable'>;
  /** True when enforcement is off (FR-S2): verdicts are computed, nothing is blocked. */
  advisory: boolean;
  citing?: Commitment;
}

/**
 * `block` means: there are binding commitments for this context, and the
 * caller must read them (with provenance) before acting. The check resolves
 * scope, not meaning — it never claims the action *violates* a commitment.
 */
export function verdictFor(binding: Commitment[], advisory: boolean): VerdictResult {
  if (binding.length === 0) {
    return { verdict: 'allow', advisory };
  }
  // citing is chosen here, deterministically, before any explanation exists
  return { verdict: 'block', advisory, citing: pickCitation(binding, scopeUnion(binding)) };
}

function scopeUnion(binding: Commitment[]): string[] {
  const s = new Set<string>();
  for (const c of binding) for (const sel of c.scope) s.add(sel);
  return [...s];
}

/**
 * Deterministic fallback explanation, built only from the record's own
 * fields. Used when the model is unavailable — checking and blocking never
 * depend on a model (FR-14), and the intent string is never a template
 * variable (the model may not see it, and neither does this).
 */
export function templateExplanation(c: Commitment): string {
  const when = c.effective_from;
  return `Blocked by a standing ${c.kind} effective ${when}. The commitment is binding; read its statement, owner and evidence before proceeding.`;
}
