/**
 * The call ledger — how many times each entry point ran on this site, when
 * first and last, and how many of those runs failed. It is what lets the
 * proof bundle say "this feature ran here, N times", for every resolver,
 * every Rovo action, the workflow gate and the mirror — including the calls
 * that leave no decision or audit entry behind (opening the panel, reading
 * the register, checking the index).
 *
 * Counts, names and timestamps only: no payloads, no account ids. Storage is
 * in store.ts (the only module that touches KVS).
 */
import { recordCall } from './store';

export { recordCall, listCalls, type CallStats } from './store';

/** Did this answer fail? Thrown errors and `{ ok: false }` count; a fail-closed verdict does not. */
export function failed(result: unknown): boolean {
  return Boolean(result && typeof result === 'object' && (result as { ok?: unknown }).ok === false);
}

/** Wrap a Forge function so every run is counted. */
export function counted<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    let ok = true;
    try {
      const result = await fn(...args);
      ok = !failed(result);
      return result;
    } catch (e) {
      ok = false;
      throw e;
    } finally {
      await recordCall(name, ok);
    }
  };
}
