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
