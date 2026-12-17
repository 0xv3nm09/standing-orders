/**
 * Domain write paths over the store. No kvs import here — only store.ts
 * touches storage. These functions encode the spec's ordering rules:
 *
 * Confirmation: write the record, then append to each scope index. A partial
 * write is harmless because readers treat the index as a hint.
 *
 * Supersession (UC-06 / T-19): activate the new record first, then mark the
 * old one. If marking the old record fails, the new one is demoted to draft —
 * the old commitment still binds, the new one is a draft, and the one outcome
 * that must never occur (both inactive) is unreachable. The operation is
 * resumable: a later call completes the marking step idempotently.
 */
import {
  APP_ACTOR,
  MAX_STATEMENT_LENGTH,
  type AuditEntry,
  type AuditAction,
  type Commitment,
  type Kind,
  type Selector,
} from '../core/types';
import { normalizeScope, isValidSelector } from '../core/selectors';
import * as store from './store';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export class SupersessionIncompleteError extends Error {
  constructor(
    public readonly oldId: string,
    public readonly newId: string,
    public readonly resumeHint: string
  ) {
    super('supersession incomplete: the old commitment still binds and the new record is a draft');
  }
}

export interface CommitmentInput {
  statement: string;
  kind: Kind;
  scope: Selector[];
  owner: string;
  effective_from?: string;
  evidence: string[];
  serves_goal?: string | null;
  supersedes?: string | null;
  /** Optional owner-set review date. A fact for the register; never a verdict input. */
  review_by?: string | null;
}

export function validateInput(input: CommitmentInput, requireEvidence: boolean): void {
  const statement = input.statement?.trim() ?? '';
  if (!statement) throw new ValidationError('statement is required');
  if (statement.length > MAX_STATEMENT_LENGTH) {
    throw new ValidationError(
      `statement is ${statement.length} characters; the maximum is ${MAX_STATEMENT_LENGTH}`
    );
  }
  if (input.kind !== 'decision' && input.kind !== 'requirement') {
    throw new ValidationError('kind must be "decision" or "requirement"');
  }
  for (const s of input.scope ?? []) {
    if (!isValidSelector(s)) {
      throw new ValidationError(`invalid scope selector "${s}" — expected project:KEY, space:KEY, component:name or repo:name`);
    }
  }
  if (!input.owner) throw new ValidationError('owner is required');
  if (input.effective_from && !/^\d{4}-\d{2}-\d{2}$/.test(input.effective_from)) {
    throw new ValidationError('effective_from must be an ISO date (YYYY-MM-DD)');
  }
  if (input.review_by && !/^\d{4}-\d{2}-\d{2}$/.test(input.review_by)) {
    throw new ValidationError('review_by must be an ISO date (YYYY-MM-DD)');
  }
  if (requireEvidence && (!input.evidence || input.evidence.filter((e) => e?.trim()).length === 0)) {
    throw new ValidationError('at least one evidence link is required for a binding decision — save as draft instead');
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function audit(
  action: AuditAction,
  actor: string,
  commitmentId?: string,
  detail?: Record<string, unknown>
): Promise<void> {
  const entry: AuditEntry = { ts: nowIso(), actor, action, commitmentId, detail };
  await store.appendAudit(entry);
}

async function indexCommitment(record: Commitment): Promise<void> {
  for (const key of store.indexKeysForScope(record.scope)) {
    await store.addToScopeIndex(key, record.id);
  }
}

/**
 * Create a commitment. `status` is 'draft' when a model (or a form without
 * evidence) produced it — drafts are written with confirmed_by null and bind
 * nothing (FR-09). Humans confirm separately.
 */
export async function createCommitment(
  input: CommitmentInput,
  actor: string,
  status: 'draft' | 'active'
): Promise<Commitment> {
  validateInput(input, status === 'active');
  const ts = nowIso();
  const record: Commitment = {
    id: crypto.randomUUID(),
    kind: input.kind,
    statement: input.statement.trim(),
    scope: normalizeScope(input.scope ?? []),
    status,
    owner: input.owner,
    effective_from: input.effective_from || today(),
    superseded_by: null,
    supersedes: input.supersedes ?? null,
    evidence: (input.evidence ?? []).map((e) => e.trim()).filter(Boolean),
    serves_goal: input.serves_goal ?? null,
    created_by: actor,
    created_at: ts,
    confirmed_by: status === 'active' ? actor : null,
    confirmed_at: status === 'active' ? ts : null,
    review_by: input.review_by ?? null,
  };
  await store.putCommitment(record);
  await indexCommitment(record);
  await audit('create', actor, record.id, {
    status,
    statement: record.statement,
  });
  return record;
}

/**
 * Human confirmation gate (FR-09): the only transition from draft to active.
 * `confirmedBy` must be a human account id, never the app actor.
 */
export async function confirmDraft(id: string, confirmedBy: string): Promise<Commitment> {
  const record = await store.getCommitment(id);
  if (!record) throw new ValidationError(`commitment ${id} not found`);
  if (record.status !== 'draft') throw new ValidationError('only a draft can be confirmed');
  if (confirmedBy === APP_ACTOR) {
    throw new ValidationError('the app cannot confirm its own draft — a human must');
  }
  if (record.evidence.filter((e) => e?.trim()).length === 0) {
    throw new ValidationError('at least one evidence link is required to confirm');
  }
  const confirmed: Commitment = {
    ...record,
    status: 'active',
    confirmed_by: confirmedBy,
    confirmed_at: nowIso(),
  };
  await store.putCommitment(confirmed);
  await indexCommitment(confirmed);
  await audit('confirm', confirmedBy, id);
  return confirmed;
}

/** Discards a draft. Returns whether anything was discarded (idempotent no-op on missing/non-draft). */
export async function discardDraft(id: string): Promise<boolean> {
  const record = await store.getCommitment(id);
  if (!record || record.status !== 'draft') return false;
  await store.deleteCommitment(id);
  for (const key of store.indexKeysForScope(record.scope)) {
    await store.removeFromScopeIndex(key, id);
  }
  return true;
}

export interface SupersedeOutcome {
  newRecord: Commitment;
  oldRecord: Commitment;
  resumed?: boolean;
}

/**
 * Supersede: a new commitment replaces the old one on the record (FR-04,
 * FR-11). Order: activate the new record → mark the old one. On failure of
 * the second write, demote the new record to draft and surface the partial
 * state with a resume path (T-19). Never both inactive.
 */
export async function supersedeCommitment(
  oldId: string,
  input: CommitmentInput,
  actor: string
): Promise<SupersedeOutcome> {
  const old = await store.getCommitment(oldId);
  if (!old) throw new ValidationError(`commitment ${oldId} not found`);
  if (old.status === 'draft') {
    throw new ValidationError('a draft cannot be superseded — confirm or discard it first');
  }
  if (old.superseded_by) {
    const current = await store.getCommitment(old.superseded_by);
    throw new ValidationError(
      `already replaced by ${current ? `CMT-${current.id.slice(-4).toUpperCase()}` : old.superseded_by} — supersede the current record instead`
    );
  }

  // Resume path: a previous attempt left new(draft, supersedes=old) + old active.
  // The user's fresh input wins over the abandoned draft's fields.
  const existing = await findIncompleteSuccessor(oldId);
  let newRecord: Commitment;
  let resumed = false;
  if (existing) {
    resumed = true;
    validateInput(input, true);
    newRecord = {
      ...existing,
      kind: input.kind,
      statement: input.statement.trim(),
      scope: normalizeScope(input.scope ?? existing.scope),
      effective_from: input.effective_from || today(),
      evidence: (input.evidence ?? []).map((e) => e.trim()).filter(Boolean),
      status: 'active',
      confirmed_by: actor,
      confirmed_at: nowIso(),
    };
  } else {
    validateInput(input, true);
    newRecord = {
      id: crypto.randomUUID(),
      kind: input.kind,
      statement: input.statement.trim(),
      scope: normalizeScope(input.scope ?? []),
      status: 'active',
      owner: input.owner || old.owner,
      effective_from: input.effective_from || today(),
      superseded_by: null,
      supersedes: old.id,
      evidence: (input.evidence ?? []).map((e) => e.trim()).filter(Boolean),
      serves_goal: input.serves_goal ?? old.serves_goal,
      created_by: actor,
      created_at: nowIso(),
      confirmed_by: actor,
      confirmed_at: nowIso(),
      // undefined inherits the old record's review date; an explicit null clears it.
      review_by: input.review_by !== undefined ? input.review_by : (old.review_by ?? null),
    };
  }

  // Step 1 — new record active first. If this fails, nothing changed.
  await store.putCommitment(newRecord);
  await indexCommitment(newRecord);

  // Step 2 — mark the old record. Single atomic write of the whole record.
  const marked: Commitment = { ...old, status: 'superseded', superseded_by: newRecord.id };
  try {
    await store.putCommitment(marked);
  } catch (e) {
    // Compensate: demote the new record so the old one keeps binding alone.
    const draft: Commitment = {
      ...newRecord,
      status: 'draft',
      confirmed_by: null,
      confirmed_at: null,
    };
    await store.putCommitment(draft).catch(() => undefined);
    await audit('supersede-failed', actor, oldId, { successor: newRecord.id }).catch(() => undefined);
    throw new SupersessionIncompleteError(
      old.id,
      newRecord.id,
      'supersession incomplete — the old decision still binds and the new record is saved as a draft. Retry the supersede to resume.'
    );
  }

  await audit('supersede', actor, old.id, { supersededBy: newRecord.id });
  return { newRecord, oldRecord: marked, resumed };
}

async function findIncompleteSuccessor(oldId: string): Promise<Commitment | undefined> {
  const all = await store.listAllCommitments().catch(() => [] as Commitment[]);
  return all.find((c) => c.supersedes === oldId && c.status === 'draft');
}

export interface OverlapWarning {
  selector: Selector;
  existing: Commitment[];
}

/**
 * Commitments already binding any selector in `scope`. Advisory only — it
 * never blocks a write; two commitments can legitimately coexist and the
 * product's job is to show them, not to refuse. Reuses the scope index; no
 * new keys. Superseded and draft records are not overlaps.
 */
export async function findOverlaps(scope: Selector[]): Promise<OverlapWarning[]> {
  const out: OverlapWarning[] = [];
  for (const key of store.indexKeysForScope(normalizeScope(scope))) {
    const ids = await store.readScopeIndex(key);
    const existing = (await Promise.all(ids.map((id) => store.getCommitment(id)))).filter(
      (r): r is Commitment => !!r && r.status === 'active' && r.superseded_by === null
    );
    if (existing.length) out.push({ selector: key.replace(/^scope:/, ''), existing });
  }
  return out;
}

/**
 * Override (UC-07): a human proceeds despite a block, on the record. The
 * reason becomes the new commitment's statement body; nothing is dismissed.
 */
export async function overrideBlock(
  commitmentId: string,
  reason: string,
  actor: string
): Promise<SupersedeOutcome> {
  const trimmed = reason?.trim();
  if (!trimmed) throw new ValidationError('an override requires a reason — there is no silent path');
  const old = await store.getCommitment(commitmentId);
  if (!old) throw new ValidationError(`commitment ${commitmentId} not found`);
  const outcome = await supersedeCommitment(
    commitmentId,
    {
      statement: `Override: ${trimmed}`,
      kind: 'decision',
      scope: old.scope,
      owner: actor,
      evidence: old.evidence,
      // An override is a new decision made today; it does not inherit the
      // old record's review date (which made it read as overdue on creation).
      review_by: null,
    },
    actor
  );
  await audit('override', actor, commitmentId, {
    supersededBy: outcome.newRecord.id,
    reason: trimmed,
  });
  return outcome;
}
