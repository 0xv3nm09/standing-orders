/**
 * UI Kit resolver — runs server-side, bridging the panel and console frontends
 * to the same core the Rovo actions use. Every mutation records the actor
 * from `context.accountId` (platform-provided), never from the payload.
 */
import Resolver from '@forge/resolver';
import type { Commitment, Selector } from '../core/types';
import { toCitation } from '../core/types';
import { explainBlock } from '../assist/assist';
import { chainHealth } from '../core/matcher';
import {
  filterOverlaps,
  filterRegister,
  filterSelectors,
  makePermissionChecker,
} from '../core/permissions';
import { resolveBindingSet } from '../core/resolve';
import { runCheck, selectorsForIssue, toReceipt, toCsv } from '../actions/check-core';
import { proposeCommitment } from '../actions/proposeCommitment';
import {
  SupersessionIncompleteError,
  ValidationError,
  confirmDraft,
  createCommitment,
  discardDraft,
  overrideBlock,
  supersedeCommitment,
  audit,
  type CommitmentInput,
} from '../store/commitments';
import * as store from '../store/store';
import * as seed from '../store/seed';
import { checkMirrorIndex, syncMirror } from '../connector/mirror';
import { SCENARIOS, runScenario } from '../actions/scenarios';
import { findOverlaps } from '../store/commitments';
import { recordCall, failed as callFailed, listCalls } from '../store/calls';

const resolver = new Resolver();

// Count every resolver call in the call ledger (src/store/calls.ts) — the
// proof that each console and panel feature ran on the site. Wrapped once,
// here, so no resolver can be added without being counted.
{
  const define = resolver.define.bind(resolver);
  type Fn = Parameters<typeof define>[1];
  (resolver as unknown as { define: (name: string, fn: Fn) => void }).define = (name, fn) =>
    define(name, (async (req: Parameters<Fn>[0]) => {
      let ok = true;
      try {
        const result = await fn(req);
        ok = !callFailed(result);
        return result;
      } catch (e) {
        ok = false;
        throw e;
      } finally {
        await recordCall(`resolver:${name}`, ok);
      }
    }) as Fn);
}

interface RequestContext {
  accountId?: string;
  siteUrl?: string;
}

function actor(context: RequestContext): string {
  return context.accountId ?? '';
}

/**
 * Which records have a supersession chain that could not be fully resolved?
 * Surfaced on every card (FR-14 behaviour): corruption is shown, never
 * hidden — and since the matcher keeps such records binding, the badge says
 * exactly that.
 */
function unresolvedChainIds(records: Commitment[]): Set<string> {
  const byId = new Map(records.map((c) => [c.id, c] as const));
  const today = new Date().toISOString().slice(0, 10);
  return new Set(
    records
      .filter((c) => c.superseded_by || c.status === 'superseded')
      .filter((c) => chainHealth(c, byId, today) !== 'replaced')
      .map((c) => c.id)
  );
}

// ── Panel ──────────────────────────────────────────────────────────────────

resolver.define('getPanelData', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const issueKey = String(payload?.issueKey || '');
  if (!issueKey) return { unavailable: true, message: 'no issue context' };

  try {
    const selectors = (await selectorsForIssue(issueKey)) ?? [];
    const advisory = await store.isAdvisory();
    const resolved = await resolveBindingSet({
      selectors,
      onDate: new Date().toISOString().slice(0, 10),
      accountId: ctx.accountId,
    });
    if (!resolved.ok) {
      return { unavailable: true, message: 'Commitments are unavailable right now. Nothing was verified.' };
    }
    // recordJson: the stored KVS document, view-only — the technical
    // surface for auditors. Permission filtering covers every list below:
    // the binding set was filtered by the resolver, and the disclosure
    // lists (superseded/drafts) go through the same checker — a record
    // scoped project:SHIP + project:SECRET intersects this issue's context
    // but must still be invisible to a viewer without SECRET access.
    const canView = makePermissionChecker(ctx.accountId);
    const all = await store.listAllCommitments().catch(() => [] as Commitment[]);
    const checks = await Promise.all(all.map((c) => canView(c.scope)));
    const visibleAll = all.filter((_, i) => checks[i]);
    const bad = unresolvedChainIds([...resolved.binding, ...visibleAll]);
    const binding = resolved.binding.map((c) => ({
      ...toCitation(c),
      recordJson: JSON.stringify(c, null, 2),
      unresolvedChain: bad.has(c.id),
    }));

    // Superseded commitments for this context, for the disclosure row.
    const ctxSet = new Set<Selector>(selectors);
    const superseded = visibleAll
      .filter((c) => c.status === 'superseded' && scopeIntersects(c, ctxSet))
      .map((c) => ({
        ...toCitation(c),
        replacedById: c.superseded_by,
        replacedBy: c.superseded_by ? `CMT-${c.superseded_by.slice(-4).toUpperCase()}` : null,
        recordJson: JSON.stringify(c, null, 2),
        unresolvedChain: bad.has(c.id),
      }));
    const drafts = visibleAll
      .filter((c) => c.status === 'draft' && scopeIntersects(c, ctxSet))
      .map((c) => ({ ...toCitation(c), recordJson: JSON.stringify(c, null, 2) }));

    return {
      unavailable: false,
      advisory,
      selectors,
      binding,
      superseded,
      drafts,
      unresolved: resolved.unresolved,
    };
  } catch {
    return { unavailable: true, message: 'Commitments are unavailable right now. Nothing was verified.' };
  }
});

function scopeIntersects(c: Commitment, ctx: Set<Selector>): boolean {
  if (c.scope.length === 0) return true;
  return c.scope.some((s) => ctx.has(s));
}

resolver.define('runCheck', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const result = await runCheck(
    { issueKey: payload?.issueKey ? String(payload.issueKey) : undefined, selectors: payload?.selectors },
    ctx.accountId,
    { surface: 'panel' }
  );
  if (result.verdict === 'block' && result.citing) {
    // The model's bounded job: explain a block code already decided, from the
    // record. The verdict and all provenance fields are already fixed.
    const record = await store.getCommitment(result.citing.id).catch(() => undefined);
    if (record) {
      result.explanation = await explainBlock(record);
    }
  }
  // WP-4: every panel check ships its exportable receipt.
  return { ...result, receipt: toReceipt(result, []) };
});

// ── Create / confirm / supersede / override ────────────────────────────────

function inputFrom(payload: Record<string, unknown>): CommitmentInput {
  return {
    statement: String(payload?.statement ?? ''),
    kind: payload?.kind === 'requirement' ? 'requirement' : 'decision',
    scope: Array.isArray(payload?.scope)
      ? (payload.scope as string[]).map((s) => String(s).trim()).filter(Boolean)
      : [],
    owner: String(payload?.owner ?? ''),
    effective_from: payload?.effectiveFrom ? String(payload.effectiveFrom) : undefined,
    evidence: Array.isArray(payload?.evidence)
      ? (payload.evidence as string[]).map((s) => String(s).trim()).filter(Boolean)
      : [],
    serves_goal: payload?.servesGoal ? String(payload.servesGoal) : null,
  };
}

resolver.define('createCommitment', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const asDraft = payload?.status === 'draft';
  try {
    const record = await createCommitment(
      { ...inputFrom(payload), owner: String(payload?.owner || ctx.accountId || '') },
      actor(ctx),
      asDraft ? 'draft' : 'active'
    );
    return { ok: true, commitment: toCitation(record) };
  } catch (e) {
    return { ok: false, error: e instanceof ValidationError ? e.message : String(e) };
  }
});

resolver.define('confirmDraft', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  try {
    const record = await confirmDraft(String(payload?.id), actor(ctx));
    return { ok: true, commitment: toCitation(record) };
  } catch (e) {
    return { ok: false, error: e instanceof ValidationError ? e.message : String(e) };
  }
});

resolver.define('discardDraft', async ({ payload, context }) => {
  const id = String(payload?.id);
  const discarded = await discardDraft(id);
  if (discarded) {
    await audit('discard', actor(context as unknown as RequestContext), id);
  }
  return { ok: discarded };
});

resolver.define('supersedeCommitment', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  try {
    const outcome = await supersedeCommitment(
      String(payload?.id),
      { ...inputFrom(payload), owner: String(payload?.owner || ctx.accountId || '') },
      actor(ctx)
    );
    return { ok: true, newCommitment: toCitation(outcome.newRecord), resumed: outcome.resumed };
  } catch (e) {
    if (e instanceof SupersessionIncompleteError) return { ok: false, error: e.resumeHint, incomplete: true };
    return { ok: false, error: e instanceof ValidationError ? e.message : String(e) };
  }
});

resolver.define('overrideBlock', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  try {
    const outcome = await overrideBlock(
      String(payload?.id),
      String(payload?.reason ?? ''),
      actor(ctx)
    );
    return { ok: true, newCommitment: toCitation(outcome.newRecord) };
  } catch (e) {
    if (e instanceof SupersessionIncompleteError) return { ok: false, error: e.resumeHint, incomplete: true };
    return { ok: false, error: e instanceof ValidationError ? e.message : String(e) };
  }
});

resolver.define('proposeFromThread', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext & { siteUrl?: string };
  return proposeCommitment({ issueKey: String(payload?.issueKey || '') }, {
    accountId: ctx.accountId,
    siteUrl: ctx.siteUrl,
  });
});

// ── Console ────────────────────────────────────────────────────────────────

resolver.define('getConsoleData', async ({ context }) => {
  const ctx = context as unknown as RequestContext;
  try {
    // FR-13 on the register: the console shows statements and full record
    // JSON, so it filters through the same permission checker as the check
    // path. An inconclusive probe throws and lands in the catch below — the
    // console must degrade to unavailable, never to an empty register that
    // would read as "no commitments".
    const canView = makePermissionChecker(ctx.accountId);
    const [seeded, advisory, all, rawScopeCounts, mirrorStatus] = await Promise.all([
      store.isSeeded(),
      store.isAdvisory(),
      store.listAllCommitments(),
      store.listScopeCounts(),
      store.getMirrorStatus().catch(() => undefined),
    ]);
    const { visible, hiddenCount } = await filterRegister(all, canView);
    const selectors = rawScopeCounts.map((s) => s.selector);
    const visibleSelectors = new Set(await filterSelectors(selectors, canView));
    const scopeCounts = rawScopeCounts.filter((s) => visibleSelectors.has(s.selector));
    const bad = unresolvedChainIds(visible);
    const citations = visible.map((c) => ({
      ...toCitation(c),
      status: c.status,
      supersededById: c.superseded_by,
      supersedesId: c.supersedes,
      confirmedBy: c.confirmed_by,
      confirmedAt: c.confirmed_at,
      createdBy: c.created_by,
      createdAt: c.created_at,
      recordJson: JSON.stringify(c, null, 2),
      unresolvedChain: bad.has(c.id),
    }));
    return {
      unavailable: false,
      seeded,
      advisory,
      commitments: citations,
      hiddenCount,
      scopeCounts,
      mirrorStatus,
    };
  } catch {
    return {
      unavailable: true,
      message: 'The commitment register is unavailable right now. Nothing was verified.',
    };
  }
});

/**
 * The audit log as the caller may see it (FR-S3 keeps every entry; FR-13
 * governs what leaves the boundary). Shared by the Audit tab and the proof
 * bundle so the two can never filter differently.
 */
async function auditView(ctx: RequestContext, limit = 100) {
    const page = await store.listAudit(limit);
    // FR-S3 keeps every entry; FR-13 governs what leaves the boundary.
    // Statement detail is stripped for commitments the caller cannot see —
    // actor, action, timestamp and id remain (the id is opaque).
    const canView = makePermissionChecker(ctx.accountId);
    const distinctIds = [...new Set(page.entries.map((e) => e.commitmentId).filter(Boolean) as string[])];
    const lookups = await Promise.all(
      distinctIds.map(async (id) => {
        const record = await store.getCommitment(id).catch(() => undefined);
        const hidden = !record || !(await canView(record.scope));
        return [id, hidden] as const;
      })
    );
    const hiddenIds = new Set(lookups.filter(([, hidden]) => hidden).map(([id]) => id));
    const entries = page.entries.map((e) => {
      const hidden = e.commitmentId ? hiddenIds.has(e.commitmentId) : false;
      const detail = hidden && e.detail?.statement ? { ...e.detail, statement: undefined } : e.detail;
      return {
        ...e,
        detail,
        commitmentDisplayId: e.commitmentId ? `CMT-${e.commitmentId.slice(-4).toUpperCase()}` : null,
      };
    });
    return { entries, truncated: Boolean(page.truncated) };
}

resolver.define('getAudit', async ({ context }) => {
  const ctx = context as unknown as RequestContext;
  try {
    const { entries, truncated } = await auditView(ctx);
    return { unavailable: false, entries, truncated };
  } catch {
    return { unavailable: true, message: 'The audit log is unavailable right now.' };
  }
});

/**
 * The proof bundle: what this site's register and audit log say right now,
 * as one JSON document the web build can read from evidence/live/. Same
 * permission filter as the console — a bundle never carries a statement the
 * person exporting it could not already see. Evidence and issue links are the
 * site's real URLs, so every claim in the bundle can be clicked through.
 */
resolver.define('getProofBundle', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const siteUrl = String((payload as { siteUrl?: string } | undefined)?.siteUrl ?? '').replace(/\/$/, '');
  try {
    const canView = makePermissionChecker(ctx.accountId);
    const [all, advisory, mirrorStatus, auditRead, calls] = await Promise.all([
      store.listAllCommitments(),
      store.isAdvisory(),
      store.getMirrorStatus().catch(() => undefined),
      auditView(ctx, 500),
      listCalls().catch(() => ({})),
    ]);
    const { visible, hiddenCount } = await filterRegister(all, canView);
    const byId = new Map(visible.map((c) => [c.id, c]));
    const did = (id: string | null) => (id ? `CMT-${id.slice(-4).toUpperCase()}` : null);
    return {
      ok: true,
      bundle: {
        schema: 'standing-orders/proof-bundle@1',
        exportedAt: new Date().toISOString(),
        site: siteUrl || null,
        mode: advisory ? 'advisory' : 'enforcing',
        register: visible
          .map((c) => ({
            displayId: did(c.id),
            status: c.status,
            kind: c.kind,
            statement: c.statement,
            scope: c.scope,
            effective_from: c.effective_from,
            evidence: c.evidence,
            supersedes: did(c.supersedes),
            supersededBy: did(c.superseded_by),
            mirrored: (c.status === 'active' || c.status === 'superseded') && c.scope.length === 0,
          }))
          .sort((a, b) => String(a.displayId).localeCompare(String(b.displayId))),
        hiddenCount,
        // True when the site's log is longer than this export: the oldest entries are not in it.
        auditTruncated: auditRead.truncated,
        mirror: mirrorStatus ?? null,
        // How many times each entry point ran on this site (src/store/calls.ts).
        calls,
        audit: auditRead.entries.map((e) => ({
          ts: e.ts,
          action: e.action,
          actor: e.actor === 'app' ? 'app' : 'person',
          decision: e.commitmentDisplayId,
          statement: e.commitmentId ? byId.get(e.commitmentId)?.statement ?? null : null,
          // Successor ids become display ids, the same handle the register uses.
          detail: e.detail
            ? Object.fromEntries(
                Object.entries(e.detail).map(([k, v]) =>
                  (k === 'supersededBy' || k === 'successor') && typeof v === 'string' ? [k, did(v)] : [k, v]
                )
              )
            : null,
          link:
            siteUrl && e.detail && typeof (e.detail as { issueKey?: unknown }).issueKey === 'string'
              ? `${siteUrl}/browse/${(e.detail as { issueKey: string }).issueKey}`
              : null,
        })),
      },
    };
  } catch {
    return { ok: false, message: 'The proof bundle could not be built — the register or audit log is unavailable.' };
  }
});

resolver.define('getDiagnostics', async ({ context }) => {
  // View-only technical surface for the Settings tab: the effective app
  // configuration as data. Mirrors the caller's filtered register view —
  // counts include a hiddenCount aggregate, never hidden ids or statements.
  const ctx = context as unknown as RequestContext;
  try {
    const canView = makePermissionChecker(ctx.accountId);
    const [seeded, advisory, all, rawScopeCounts, mirrorStatus] = await Promise.all([
      store.isSeeded(),
      store.isAdvisory(),
      store.listAllCommitments().catch(() => [] as Commitment[]),
      store.listScopeCounts().catch(() => [] as store.ScopeCount[]),
      store.getMirrorStatus().catch(() => undefined),
    ]);
    const { visible, hiddenCount } = await filterRegister(all, canView);
    const visibleSelectors = new Set(
      await filterSelectors(rawScopeCounts.map((s) => s.selector), canView)
    );
    return {
      ok: true,
      diagnostics: {
        generatedAt: new Date().toISOString(),
        seeded,
        enforcement: advisory ? 'advisory' : 'enforcing',
        commitments: {
          total: visible.length,
          hiddenCount,
          byStatus: visible.reduce<Record<string, number>>((acc, c) => {
            acc[c.status] = (acc[c.status] ?? 0) + 1;
            return acc;
          }, {}),
        },
        scopeCounts: rawScopeCounts.filter((s) => visibleSelectors.has(s.selector)),
        mirror: mirrorStatus ?? null,
        storage: 'ok',
      },
    };
  } catch (e) {
    // Even the diagnostics view fails closed: it says so, it never guesses.
    return { ok: false, diagnostics: { storage: 'unavailable', error: String(e) } };
  }
});

resolver.define('getRegisterCsv', async ({ context }) => {
  // FR-13 applies to an export exactly as it does to a view.
  const ctx = context as unknown as RequestContext;
  try {
    const canView = makePermissionChecker(ctx.accountId);
    const all = await store.listAllCommitments();
    const { visible } = await filterRegister(all, canView);
    return { ok: true, csv: toCsv(visible.map(toCitation)) };
  } catch {
    return { ok: false, message: 'The register could not be exported right now.' };
  }
});

resolver.define('checkOverlap', async ({ payload, context }) => {
  // Advisory (UC-15): never blocks a write — two commitments can legitimately
  // coexist, and this lookup failing must not block either.
  const ctx = context as unknown as RequestContext;
  try {
    const canView = makePermissionChecker(ctx.accountId);
    const raw = await findOverlaps(
      Array.isArray(payload?.scope) ? (payload.scope as Selector[]).map(String) : []
    );
    const filtered = await filterOverlaps(raw, canView);
    return {
      ok: true,
      overlaps: filtered.map((w) => ({
        selector: w.selector,
        existing: w.existing.map(toCitation),
      })),
    };
  } catch {
    return { ok: false, overlaps: [] };
  }
});

resolver.define('listScenarios', async () => ({
  scenarios: SCENARIOS.map(({ input, ...rest }) => rest),
}));

resolver.define('runScenario', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  return runScenario(String(payload?.key ?? ''), ctx.accountId);
});

resolver.define('setAdvisory', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const value = Boolean(payload?.value);
  await store.setAdvisory(value);
  // advisory-on = enforcement switched off (checks still answer, nothing blocks).
  // Found live: this was inverted, so the log said the opposite of what happened.
  await audit(value ? 'advisory-on' : 'advisory-off', actor(ctx));
  return { ok: true, advisory: value };
});

// ── Seeding (FR-01) — one step per invoke so progress is real ─────────────

// Reset the example decisions to their seeded state; the Jira project stays.
resolver.define('resetExampleDecisions', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const siteUrl = String(payload?.siteUrl ?? ctx.siteUrl ?? '');
  try {
    return await seed.resetExampleDecisions(actor(ctx), actor(ctx), siteUrl);
  } catch (e) {
    return { step: 'reset', ok: false, detail: String(e) };
  }
});

resolver.define('seedStep', async ({ payload, context }) => {
  const ctx = context as unknown as RequestContext;
  const step = String(payload?.step ?? '');
  const siteUrl = String(payload?.siteUrl ?? ctx.siteUrl ?? '');
  try {
    switch (step) {
      case 'project':
        return await seed.ensureProject(actor(ctx));
      case 'components':
        return await seed.ensureComponents();
      case 'issues':
        return await seed.createIssues();
      case 'discussion':
        return await seed.addDiscussion();
      case 'commitments':
        return await seed.writeCommitments(actor(ctx), siteUrl);
      case 'finalize':
        await store.setSeeded(true);
        return { step: 'finalize', ok: true, detail: 'example team ready — open SHIP-4' };
      default:
        return { step, ok: false, detail: 'unknown step' };
    }
  } catch (e) {
    return { step, ok: false, detail: String(e) };
  }
});

resolver.define('removeSeedData', async ({ context }) => {
  try {
    const result = await seed.removeSeedData(actor(context as unknown as RequestContext));
    return result;
  } catch (e) {
    return { step: 'remove', ok: false, detail: String(e) };
  }
});

resolver.define('syncMirrorNow', async ({ payload, context }) => {
  const result = await syncMirror(String(payload?.siteUrl ?? ''));
  // Best-effort surface, but the attempt is on the record (FR-S3).
  await audit('mirror-sync', actor(context as unknown as RequestContext), undefined, {
    ok: result.ok,
    pushed: result.pushed,
    skipped: result.skipped,
    error: result.error,
    rejected: result.rejected,
  }).catch(() => undefined);
  return result;
});

// Read-only: asks the graph whether each mirrored record is indexed for search.
resolver.define('checkMirrorIndex', async () => checkMirrorIndex());

export default resolver.getDefinitions();
