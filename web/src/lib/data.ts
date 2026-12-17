/**
 * Every figure the interface shows comes from here, and everything here comes
 * from a committed machine artifact. Nothing is typed into a component.
 */
import latest from '@repo/eval_results/latest.json';
import lifecycle from '@repo/eval_results/lifecycle.json';

export interface Row {
  group: string; name: string; expected: string; got: string; verdict_ok: boolean;
  detail: string; extra?: Record<string, unknown>;
}
export interface Bundle {
  generated_at: string; mode: string; all_ok: boolean;
  metrics: Record<string, string | number>; rows: Row[];
}
export interface Step { n: number; label: string; detail: string; status: string; data?: unknown }
export interface Pack {
  id: string; title?: string; outcome?: string; headline?: string; proves?: string;
  steps?: Step[]; auditSeqs?: number[]; group?: string; expected?: string; got?: string;
  why_expected?: string; ranAt?: string; state?: string; fault?: string; reason?: string | null;
}

export const MATCHER = latest as Bundle;
export const LIFECYCLE = lifecycle as Bundle;

const packModules = import.meta.glob('@repo/evidence/*.json', { eager: true, import: 'default' });
export const PACKS: Record<string, Pack> = Object.fromEntries(
  Object.entries(packModules).map(([path, mod]) => {
    const id = path.split('/').pop()!.replace(/\.json$/, '');
    return [id, mod as Pack];
  })
);

/** A receipt captured from the deployed app on a real Jira site (evidence/live/). */
export interface LiveReceipt {
  schema: string; checkedAt: string; verdict: string; advisory: boolean;
  citing?: { displayId: string; statement: string; effective_from: string; scope: string[]; evidence: string[] };
  binding: { displayId: string }[]; unresolved: unknown[];
  trace: { step: string; detail: string }[];
}
export interface ProofBundle {
  schema: 'standing-orders/proof-bundle@1';
  exportedAt: string; site: string | null; mode: 'advisory' | 'enforcing';
  register: {
    displayId: string; status: string; kind: string; statement: string; scope: string[];
    effective_from: string; evidence: string[]; supersedes: string | null; supersededBy: string | null; mirrored: boolean;
  }[];
  hiddenCount: number;
  auditTruncated?: boolean;
  mirror: { ok: boolean; ts: string; pushed?: number; deleted?: number; error?: string; skipped?: string; rejected?: string[]; index?: { checkedAt: string; records: { displayId: string; status: string }[] } } | null;
  audit: { ts: string; action: string; actor: 'app' | 'person'; decision: string | null; statement: string | null; detail: Record<string, unknown> | null; link: string | null }[];
}

/**
 * Everything exported from the deployed app and filed with `make live-import`
 * (or committed by hand) under evidence/live/. Split by schema, newest first,
 * so a new export shows up on the Live page with no code change.
 */
const liveModules = import.meta.glob('@repo/evidence/live/*.json', { eager: true, import: 'default' });
const liveDocs = Object.entries(liveModules).map(([path, mod]) => ({
  id: path.split('/').pop()!.replace(/\.json$/, ''),
  doc: mod as { schema?: string },
}));
export const LIVE: { id: string; receipt: LiveReceipt }[] = liveDocs
  .filter((d) => d.doc.schema === 'standing-orders/receipt@1')
  .map((d) => ({ id: d.id, receipt: d.doc as LiveReceipt }))
  .sort((a, b) => b.receipt.checkedAt.localeCompare(a.receipt.checkedAt));
export const BUNDLES: { id: string; bundle: ProofBundle }[] = liveDocs
  .filter((d) => d.doc.schema === 'standing-orders/proof-bundle@1')
  .map((d) => ({ id: d.id, bundle: d.doc as ProofBundle }))
  .sort((a, b) => b.bundle.exportedAt.localeCompare(a.bundle.exportedAt));

const bindingKey = (r: LiveReceipt) => r.binding.map((b) => b.displayId).sort().join(',');

/**
 * The recorded benchmark case a live receipt corresponds to, matched on the
 * set of decisions that bound it (a live check in the issue panel carries no
 * selectors of its own, so the binding set is what identifies the context).
 * Undefined when no recorded case has that set — e.g. after an override.
 */
export function recordedMatch(live: LiveReceipt): string | undefined {
  const key = bindingKey(live);
  return Object.entries(PACKS).find(([, p]) => {
    const r = (p as unknown as { receipt?: LiveReceipt }).receipt;
    return r && r.binding && bindingKey(r) === key;
  })?.[0];
}

/**
 * Does a live receipt agree with the recorded benchmark case for the same
 * context? Compared field by field — verdict, citation, the binding set, and
 * every trace step's name — so the page states only what the two files show.
 * Ids, dates, owners and site URLs are expected to differ and are not compared.
 */
export function compareLive(live: LiveReceipt, recordedPackId: string) {
  const rec = (PACKS[recordedPackId] as unknown as { receipt?: LiveReceipt } | undefined)?.receipt;
  if (!rec) return null;
  return [
    { what: 'Verdict', live: live.verdict, recorded: rec.verdict },
    { what: 'Citation', live: live.citing?.displayId ?? '—', recorded: rec.citing?.displayId ?? '—' },
    { what: 'Binding set', live: bindingKey(live), recorded: bindingKey(rec) },
    { what: 'Trace steps', live: live.trace.map((t) => t.step).join(' → '), recorded: rec.trace.map((t) => t.step).join(' → ') },
  ].map((r) => ({ ...r, same: r.live === r.recorded }));
}

export const FACTS = {
  falseAllows: Number(MATCHER.metrics.false_allows),
  expectations: String(MATCHER.metrics.verdict_match),
  corrupt: String(MATCHER.metrics.corrupt_states_held),
  failClosed: String(MATCHER.metrics.fail_closed),
  determinism: String(MATCHER.metrics.receipt_determinism).replace(' identical', ''),
  useCases: String(LIFECYCLE.metrics.use_cases),
  totalCases: MATCHER.rows.length + LIFECYCLE.rows.length,
  recordedAt: MATCHER.generated_at,
};

export const SURVEY_SOURCE = 'https://survey.stackoverflow.co/2026/';

/**
 * Rows the artifacts recorded but whose receipt pack is absent from evidence/.
 * The interface shows this loudly rather than rendering a dash, and the
 * screenshot script refuses to capture while it is non-empty — a build from a
 * partial evidence set once produced plausible pages with missing outcomes.
 */
export const MISSING_PACKS: string[] = [...MATCHER.rows, ...LIFECYCLE.rows]
  .filter((r) => r.group !== 'determinism' && !PACKS[r.name])
  .map((r) => r.name);
