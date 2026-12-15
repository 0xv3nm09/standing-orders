/**
 * Demo state. The mutations mirror src/store/commitments.ts — including the
 * write order that makes supersession fail closed — and every one lands in the
 * audit log with an actor and a UTC timestamp, as in production.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Commitment } from '@core/types';
import { SEED, TODAY } from './engine';

export interface AuditRow { ts: string; actor: string; action: string; id?: string; detail?: string }
export interface DraftInput { statement: string; scope: string[]; evidence: string; kind?: Commitment['kind']; review_by?: string | null }

interface Store {
  records: Commitment[];
  audit: AuditRow[];
  advisory: boolean;
  restricted: boolean;
  canSee: (c: Commitment) => boolean;
  setAdvisory: (v: boolean) => void;
  setRestricted: (v: boolean) => void;
  createDraft: (input: DraftInput, by: string) => Commitment;
  confirm: (id: string, by: string) => void;
  discard: (id: string, by: string) => void;
  supersede: (oldId: string, statement: string, by: string, reason?: string) => Commitment | null;
  reset: () => void;
  /** FR-01: the first click on a fresh install. */
  loadExample: () => void;
  removeExample: () => void;
}

const Ctx = createContext<Store | null>(null);
let seq = 100;
const now = () => new Date().toISOString();
const SEED_IDS = new Set(SEED.map((c) => c.id));
const seedDetail = `project SHIP · 20 issues · ${SEED.length} decisions`;
const SEED_AUDIT: AuditRow[] = [
  { ts: '2026-11-03T09:12:04.181Z', actor: 'Standing Orders', action: 'seeded the example team', detail: seedDetail },
];

export function StoreProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<Commitment[]>(SEED);
  const [audit, setAudit] = useState<AuditRow[]>(SEED_AUDIT);
  const [advisory, setAdvisoryState] = useState(false);
  const [restricted, setRestricted] = useState(false);

  const log = (actor: string, action: string, id?: string, detail?: string) =>
    setAudit((a) => [{ ts: now(), actor, action, id, detail }, ...a]);

  const store = useMemo<Store>(() => {
    const canSee = (c: Commitment) =>
      !restricted || !(c.scope.includes('project:SHIP') || c.scope.includes('component:payments'));

    const make = (input: DraftInput, by: string, status: Commitment['status']): Commitment => {
      seq += 1;
      return {
        id: `00000000-0000-4000-8000-000000000${seq}`, kind: input.kind ?? 'decision',
        statement: input.statement.trim(), scope: input.scope, status, owner: by,
        effective_from: TODAY, superseded_by: null, supersedes: null,
        evidence: input.evidence ? [`https://your-site.atlassian.net/browse/${input.evidence}`] : [],
        serves_goal: null, created_by: by, created_at: now(),
        confirmed_by: status === 'active' ? by : null, confirmed_at: status === 'active' ? now() : null,
        review_by: input.review_by || null,
      };
    };

    return {
      records, audit, advisory, restricted, canSee,
      setAdvisory: (v) => { setAdvisoryState(v); log('You', v ? 'switched enforcement to advisory' : 'switched enforcement back on'); },
      setRestricted,
      createDraft: (input, by) => {
        const d = make(input, by, 'draft');
        setRecords((r) => [d, ...r]);
        log(by === 'app' ? 'Decision Recorder' : 'You', 'proposed a draft', d.id, 'drafts never bind');
        return d;
      },
      confirm: (id, by) => {
        // confirmDraft refuses the app actor: only a person makes a record binding.
        if (by === 'app') return;
        setRecords((r) => r.map((c) => (c.id === id ? { ...c, status: 'active', confirmed_by: by, confirmed_at: now() } : c)));
        log('You', 'confirmed a draft', id, 'now binding');
      },
      discard: (id) => {
        setRecords((r) => r.filter((c) => c.id !== id));
        log('You', 'discarded a draft', id);
      },
      supersede: (oldId, statement, by, reason) => {
        const old = records.find((c) => c.id === oldId);
        if (!old || old.status !== 'active') return null;
        // Write order is the mechanism: the replacement goes active FIRST, then
        // the old record is marked. A failure between the two leaves more bound.
        const next = { ...make({ statement, scope: old.scope, evidence: '' }, by, 'active'), supersedes: oldId };
        setRecords((r) => [next, ...r.map((c) => (c.id === oldId ? { ...c, status: 'superseded' as const, superseded_by: next.id } : c))]);
        log('You', reason ? 'overrode a block' : 'superseded a decision', oldId, reason ? `reason: ${reason}` : `replaced by new record`);
        return next;
      },
      reset: () => { setRecords(SEED); setAudit(SEED_AUDIT); setAdvisoryState(false); setRestricted(false); },
      loadExample: () => {
        setRecords((r) => [...SEED.filter((c) => !r.some((x) => x.id === c.id)), ...r]);
        log('Standing Orders', 'seeded the example team', undefined, seedDetail);
      },
      removeExample: () => {
        setRecords((r) => r.filter((c) => !SEED_IDS.has(c.id)));
        log('You', 'removed the example data', undefined, `${SEED.length} decisions and the SHIP project`);
      },
    };
  }, [records, audit, advisory, restricted]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
