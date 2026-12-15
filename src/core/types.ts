/**
 * Core types. One record type; everything else is an index over it or an
 * audit entry about it. Mirrors the Data model section of the spec exactly.
 */

export type Kind = 'decision' | 'requirement';

export type Status = 'draft' | 'active' | 'superseded' | 'retired';

/** `project:<KEY>` | `space:<KEY>` | `component:<name>` | `repo:<name>` */
export type Selector = string;

export interface Commitment {
  /** uuid v4. Stable for the record's life; survives supersession. */
  id: string;
  kind: Kind;
  /** ≤ 280 chars, present-tense constraint. */
  statement: string;
  /** Empty array means site-wide. */
  scope: Selector[];
  /** Only `active` enters a binding set. */
  status: Status;
  /** Atlassian account id — the person accountable, not the author. */
  owner: string;
  /** ISO date from which the commitment binds. */
  effective_from: string;
  /** Set on the OLD record at supersession time; excludes it from binding. */
  superseded_by: string | null;
  /** Reverse pointer, written on the new record. */
  supersedes: string | null;
  /** Jira issues, Confluence pages, pull requests. Required for `active`. */
  evidence: string[];
  /** ARI of an existing AtlassianGoal, or null. A pointer, never a copy. */
  serves_goal: string | null;
  created_by: string;
  created_at: string;
  /** Must be a human account id for `active`. FR-09 depends on this. */
  confirmed_by: string | null;
  confirmed_at: string | null;
  /** Optional ISO date the owner set for revisiting this. A fact, never a
   *  score: matcher/verdict/resolve must never read it (guarded by test). */
  review_by?: string | null;
}

export const APP_ACTOR = 'app';

export const MAX_STATEMENT_LENGTH = 280;

/** Deterministic, human-readable label derived from the stable uuid. */
export function displayId(id: string): string {
  return `CMT-${id.slice(-4).toUpperCase()}`;
}

/**
 * Whether the Teamwork Graph mirror pushes this record (FR-12): confirmed and
 * site-wide only, because the connector cannot express a project-scoped
 * permission. Superseded site-wide records stay readable there as history.
 */
export const isMirrorable = (c: Pick<Commitment, 'status' | 'scope'>): boolean =>
  (c.status === 'active' || c.status === 'superseded') && c.scope.length === 0;

export type AuditAction =
  | 'create'
  | 'confirm'
  | 'discard'
  | 'supersede'
  | 'supersede-failed'
  | 'block'
  | 'override'
  | 'retire'
  | 'seed'
  | 'unseed'
  | 'mirror-sync'
  | 'advisory-on'
  | 'advisory-off'
  | 'check-failed';

export interface AuditEntry {
  /** ISO 8601, UTC, always. */
  ts: string;
  /** Account id, or `app` when the app itself acted. */
  actor: string;
  action: AuditAction;
  commitmentId?: string;
  detail?: Record<string, unknown>;
}

export interface BindingContext {
  /** Selectors describing where the action happens. */
  selectors: Selector[];
  /** ISO date the action is dated as. */
  onDate: string;
}

export type Verdict = 'allow' | 'block' | 'unavailable';

export interface Citation {
  id: string;
  displayId: string;
  kind: Kind;
  statement: string;
  owner: string;
  effective_from: string;
  evidence: string[];
  scope: Selector[];
  review_by?: string | null;
}

export function toCitation(c: Commitment): Citation {
  return {
    id: c.id,
    displayId: displayId(c.id),
    kind: c.kind,
    statement: c.statement,
    owner: c.owner,
    effective_from: c.effective_from,
    evidence: c.evidence,
    scope: c.scope,
    review_by: c.review_by ?? null,
  };
}

export type CheckResult =
  | {
      verdict: 'allow' | 'block';
      advisory: boolean;
      bindingCount: number;
      binding: Citation[];
      citing?: Citation;
      explanation: string;
      unresolved: string[];
      /** Receipt-grade provenance: the deterministic resolution steps, replayable. */
      trace: TraceStep[];
      checkedAt: string;
    }
  | {
      verdict: 'unavailable';
      /** store_read_failed: a dependency failed — nothing was verified.
       *  bad_request: the caller's input was unusable — nothing was checked. */
      reason: 'store_read_failed' | 'bad_request';
      partial: boolean;
      message: string;
      checkedAt: string;
    };

/**
 * One step of the resolution receipt. Only information the caller may see:
 * id lists appear solely for records that survived the permission filter;
 * earlier stages are aggregate counts (FR-13 holds in the trace too).
 */
export interface TraceStep {
  step: string;
  detail: string;
}
