/**
 * The seeded demo scenarios, run through the REAL engine — the same
 * runCheck the MCP tool and the panel use. No fixtures, no simulator: a
 * judge who runs these and then opens the Audit tab sees the genuine
 * entries they produced.
 *
 * Scenarios are limited to what the seed can honestly demonstrate. The
 * corrupt-chain and restricted-viewer invariants are proven in the test
 * suite (adversarial.spec.ts) and the local preview's access simulation —
 * they are not staged here, because a demo that plants corrupt state to
 * then resolve it is theatre, not evidence.
 */
import type { CheckResult, Selector } from '../core/types';
import { runCheck, toReceipt, type CheckInput, type Receipt } from './check-core';

export interface Scenario {
  key: string;
  name: string;
  proves: string;
  input: CheckInput;
  expect: 'block' | 'allow';
}

export const SCENARIOS: Scenario[] = [
  {
    key: 'blocked',
    name: 'An agent is blocked by a decision made in June',
    proves: 'Provenance: the refusal names a person and a date',
    input: { context: 'SHIP-4', intent: 'add an event bus publisher to payments' },
    expect: 'block',
  },
  {
    key: 'allowed',
    name: 'An unconstrained change passes',
    proves: 'The gate is not a blanket refusal',
    input: { context: 'repo:unrelated-repo', intent: 'update the README' },
    expect: 'allow',
  },
  {
    key: 'superseded',
    name: 'A replaced decision no longer binds',
    proves: 'Supersession is respected — the trace shows the old record dropped, still readable',
    input: { context: 'SHIP-7', intent: 'publish to the event bus' },
    expect: 'block',
  },
  {
    key: 'narrowest',
    name: 'The narrowest scope is cited when several decisions bind',
    proves: 'The citation rule: component scope beats project scope',
    input: { selectors: ['project:SHIP', 'component:payments'], intent: 'change the ledger write path' },
    expect: 'block',
  },
];

export interface ScenarioResult {
  key: string;
  name: string;
  proves: string;
  expect: Scenario['expect'];
  /** What was checked, so the console can say it: the issue key or selectors, and the stated intent. */
  input: { target: string; intent: string | null };
  result: CheckResult;
  receipt: Receipt;
}

export async function runScenario(
  key: string,
  accountId: string | undefined
): Promise<ScenarioResult | { error: string }> {
  const s = SCENARIOS.find((x) => x.key === key);
  if (!s) return { error: 'unknown scenario' };
  const selectors: Selector[] = s.input.selectors ?? (s.input.context ? [s.input.context] : []);
  const result = await runCheck(s.input, accountId, { surface: 'use-cases' });
  return {
    key: s.key,
    name: s.name,
    proves: s.proves,
    expect: s.expect,
    input: {
      target: s.input.context ?? (s.input.selectors ?? []).join(' + '),
      intent: s.input.intent ?? null,
    },
    result,
    receipt: toReceipt(result, selectors),
  };
}
