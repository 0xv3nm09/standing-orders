/**
 * The check pipeline shared by the MCP tool, the issue panel and the
 * workflow validator — three callers, one resolver, one verdict logic
 * (FR-05's traceability row). This module contains no model call: the
 * explanation returned here is the deterministic template built from the
 * record the code selected. The model explanation is rendered by the panel,
 * after the verdict exists, from the same record.
 */
import api, { assumeTrustedRoute } from '@forge/api';
import type { CheckResult, Citation, Selector, TraceStep } from '../core/types';
import { toCitation } from '../core/types';
import { pickCitation } from '../core/matcher';
import { resolveBindingSet } from '../core/resolve';
import { verdictFor, templateExplanation } from '../core/verdict';
import * as store from '../store/store';
import { audit } from '../store/commitments';

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9]*-\d+$/;

export interface Receipt {
  schema: 'standing-orders/receipt@1';
  checkedAt: string;
  verdict: CheckResult['verdict'];
  advisory: boolean;
  selectors: Selector[];
  citing?: Citation;
  binding: Citation[];
  unresolved: string[];
  trace: TraceStep[];
}

/** Pure. A receipt is a projection of a CheckResult — no I/O, no clock. */
export function toReceipt(result: CheckResult, selectors: Selector[]): Receipt {
  if (result.verdict === 'unavailable') {
    return {
      schema: 'standing-orders/receipt@1',
      checkedAt: result.checkedAt,
      verdict: 'unavailable',
      advisory: false,
      selectors,
      binding: [],
      unresolved: [],
      trace: [{ step: 'unavailable', detail: result.message }],
    };
  }
  const { checkedAt, verdict, advisory, citing, binding, unresolved, trace } = result;
  return {
    schema: 'standing-orders/receipt@1',
    checkedAt,
    verdict,
    advisory,
    selectors,
    citing,
    binding,
    unresolved,
    trace,
  };
}

/** Pure. The register as CSV — statements are quoted and escaped. */
export function toCsv(rows: Citation[]): string {
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const head = ['id', 'kind', 'statement', 'owner', 'effective_from', 'scope', 'evidence', 'review_by'];
  return [
    head.join(','),
    ...rows.map((r) =>
      [
        r.displayId,
        r.kind,
        r.statement,
        r.owner,
        r.effective_from,
        r.scope.join(' '),
        r.evidence.join(' '),
        r.review_by ?? '',
      ]
        .map(esc)
        .join(',')
    ),
  ].join('\n');
}

export interface CheckInput {
  /** An issue key ("SHIP-4"), a selector ("project:SHIP"), or explicit selectors. */
  context?: string;
  selectors?: Selector[];
  issueKey?: string;
  /** What the caller is about to do. Deliberately unread anywhere: the check
   *  resolves scope, not meaning, and nothing derived from it may reach a
   *  response. Accepted so callers can pass it; logged only as opaque. */
  intent?: string;
}

export interface ParsedCheckContext {
  selectors: Selector[];
  issueKey?: string;
  error?: string;
}

export async function parseCheckContext(input: CheckInput): Promise<ParsedCheckContext> {
  if (input.selectors?.length) return { selectors: input.selectors };
  const raw = input.issueKey || input.context?.trim();
  if (!raw) {
    return {
      selectors: [],
      error:
        'pass a Jira issue key (e.g. "SHIP-4"), a selector (e.g. "project:SHIP" or "component:payments"), or a selectors array',
    };
  }
  if (ISSUE_KEY_RE.test(raw)) {
    const selectors = await selectorsForIssue(raw);
    if (!selectors) return { selectors: [], error: `issue ${raw} was not found or is not visible to you` };
    return { selectors, issueKey: raw };
  }
  const badContext = `"${raw}" is not an issue key or a selector — pass project:KEY, space:KEY, component:name, repo:name, or a project key`;
  let single: Selector[];
  if (raw.includes(':')) {
    if (!/^(project|space|component|repo):.+$/.test(raw)) return { selectors: [], error: badContext };
    single = [raw];
  } else if (/^[a-zA-Z][a-zA-Z0-9]{1,9}$/.test(raw)) {
    // Bare word: only a plausible Jira project key shape becomes a selector.
    single = [`project:${raw.toUpperCase()}`];
  } else {
    return { selectors: [], error: badContext };
  }
  return { selectors: single };
}

export async function selectorsForIssue(issueKey: string): Promise<Selector[] | null> {
  try {
    const res = await api
      .asUser()
      .requestJira(assumeTrustedRoute(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=project,components`));
    if (!res.ok) return null;
    const body = (await res.json()) as {
      fields?: { project?: { key?: string }; components?: Array<{ name?: string }> };
    };
    const selectors: Selector[] = [];
    if (body.fields?.project?.key) selectors.push(`project:${body.fields.project.key}`);
    for (const c of body.fields?.components ?? []) {
      if (c.name) selectors.push(`component:${c.name}`);
    }
    return selectors;
  } catch {
    return null;
  }
}

export interface CheckOptions {
  /** 'action' for Rovo/MCP callers, 'panel' for the issue panel,
   *  'use-cases' for the console's scenario runner, 'validator' for the
   *  workflow validator's own path. */
  surface: 'action' | 'panel' | 'use-cases' | 'validator';
}

export async function runCheck(
  input: CheckInput,
  accountId: string | undefined,
  options: CheckOptions
): Promise<CheckResult> {
  const checkedAt = new Date().toISOString();
  const parsed = await parseCheckContext(input);
  if (parsed.error) {
    // A usage error is not a store failure; say which it was.
    return {
      verdict: 'unavailable',
      reason: 'bad_request',
      partial: false,
      message: parsed.error,
      checkedAt,
    };
  }

  let advisory = false;
  try {
    advisory = await store.isAdvisory();
  } catch {
    // Advisory flag unreadable: enforce (fail closed), the off switch is opt-in.
  }

  // Identity gate (FR-13, fail closed): without a verified caller, the
  // permission filter would hide every project/component-scoped record and
  // silently narrow the binding set to site-wide — a scoped block becoming
  // an allow. The MCP and agent surfaces must never check unverified. (The
  // workflow validator is the documented exception: its selectors derive
  // from the issue the transitioning user is already acting on, and it
  // refuses rather than allowing on store/probe failures.)
  if (!accountId) {
    try {
      await audit('check-failed', 'app', undefined, {
        surface: options.surface,
        selectors: parsed.selectors,
        reason: 'identity_unverified',
      });
    } catch {
      // Audit failure must not mask the refusal.
    }
    return {
      verdict: 'unavailable',
      reason: 'bad_request',
      partial: false,
      message:
        'Could not verify the invoking user — nothing was checked. A scoped standing-decision check requires a verified caller.',
      checkedAt,
    };
  }

  // Register presence (agent/MCP path only, fail closed): an external MCP
  // call may run in another product's installation of this app, whose
  // storage is empty. An empty register there is not "nothing binds".
  if (options.surface === 'action') {
    let present = false;
    try {
      present = await store.registerExists();
    } catch {
      present = false;
    }
    if (!present) {
      try {
        await audit('check-failed', accountId, undefined, {
          surface: options.surface,
          selectors: parsed.selectors,
          reason: 'register_not_found',
        });
      } catch {
        // Audit failure must not mask the refusal.
      }
      return {
        verdict: 'unavailable',
        reason: 'store_read_failed',
        partial: false,
        message:
          'No decision register was found where this call ran — nothing was verified. If your team records decisions in Jira, check from the Jira issue panel, or ask again by issue key.',
        checkedAt,
      };
    }
  }

  const resolved = await resolveBindingSet({
    selectors: parsed.selectors,
    onDate: checkedAt.slice(0, 10),
    accountId,
  });

  if (!resolved.ok) {
    // No path from a failed read to allow. Ever.
    try {
      await audit('check-failed', accountId ?? 'app', undefined, {
        surface: options.surface,
        selectors: parsed.selectors,
      });
    } catch {
      // Audit failure must not mask the unavailable verdict.
    }
    return {
      verdict: 'unavailable',
      reason: 'store_read_failed',
      partial: resolved.partial,
      message: 'Could not check standing decisions — nothing was verified. Proceed only if a human accepts that.',
      checkedAt,
    };
  }

  const { verdict, advisory: isAdvisory } = verdictFor(resolved.binding, advisory);
  const citingRecord = resolved.binding.length
    ? pickCitation(resolved.binding, parsed.selectors)
    : undefined;
  const citing: Citation | undefined = citingRecord ? toCitation(citingRecord) : undefined;

  if (verdict === 'block') {
    try {
      await audit('block', accountId ?? 'app', citing?.id, {
        surface: options.surface,
        issueKey: parsed.issueKey,
        selectors: parsed.selectors,
        // Enough to read the verdict back from the log alone: what was cited,
        // and what else bound the context.
        citing: citing?.displayId,
        binding: resolved.binding.map((c) => toCitation(c).displayId),
      });
    } catch {
      // The verdict stands even if the audit write failed; surfaced via logs.
    }
  }

  // Receipt: the resolver's steps plus the citation decision, appended last.
  const trace = [
    ...resolved.trace,
    {
      step: 'citation',
      detail: citing ? `${citing.displayId} (narrowest scope of ${resolved.binding.length})` : 'none',
    },
  ];

  return {
    verdict,
    advisory: isAdvisory,
    bindingCount: resolved.binding.length,
    binding: resolved.binding.map(toCitation),
    citing,
    // Deterministic, record-derived only. The panel adds the model sentence.
    explanation: citingRecord ? templateExplanation(citingRecord) : '',
    unresolved: resolved.unresolved,
    trace,
    checkedAt,
  };
}
