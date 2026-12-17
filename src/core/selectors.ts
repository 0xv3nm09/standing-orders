/**
 * Selector parsing and specificity. Pure — no I/O, no platform imports.
 *
 * Selectors are the whole addressing scheme of the app:
 *   project:<KEY>  space:<KEY>  component:<name>  repo:<name>
 * Empty scope on a commitment means site-wide.
 */
import type { Commitment, Selector } from './types';

export type SelectorType = 'project' | 'space' | 'component' | 'repo';

export interface ParsedSelector {
  type: SelectorType;
  value: string;
}

export function parseSelector(s: Selector): ParsedSelector | null {
  const idx = s.indexOf(':');
  if (idx <= 0) return null;
  const type = s.slice(0, idx).trim().toLowerCase();
  const value = s.slice(idx + 1).trim();
  if (!value) return null;
  if (type === 'project' || type === 'space' || type === 'component' || type === 'repo') {
    return { type, value };
  }
  return null;
}

export function isValidSelector(s: Selector): boolean {
  return parseSelector(s) !== null;
}

/** Canonical form: lowercase type prefix, trimmed value, project keys uppercased. */
export function normalizeSelector(s: Selector): Selector | null {
  const p = parseSelector(s);
  if (!p) return null;
  const value = p.type === 'project' || p.type === 'space' ? p.value.toUpperCase() : p.value;
  return `${p.type}:${value}`;
}

export function normalizeScope(scope: Selector[]): Selector[] {
  const seen = new Set<Selector>();
  for (const s of scope) {
    const n = normalizeSelector(s);
    if (n) seen.add(n);
  }
  return [...seen];
}

export function normalizeContext(selectors: Selector[]): Selector[] {
  return normalizeScope(selectors);
}

/** The index key a selector lives under in Forge KVS. */
export function scopeIndexKey(selector: Selector): string {
  return `scope:${selector}`;
}

/** The index key holding ids of site-wide (empty-scope) commitments. */
export const SITE_INDEX_KEY = 'scope:__site__';

export function indexKeysFor(scope: Selector[]): string[] {
  return scope.length === 0 ? [SITE_INDEX_KEY] : scope.map(scopeIndexKey);
}

/**
 * Specificity of a commitment's match against a context, used for the
 * "narrowest scope wins" citation rule: site-wide = 0, project/space = 1,
 * component/repo = 2. Returns the highest specificity among the record's
 * selectors that appear in the context.
 */
export function matchSpecificity(record: Commitment, ctxSelectors: Selector[]): number {
  if (record.scope.length === 0) return 0;
  const ctx = new Set(ctxSelectors);
  let best = -1;
  for (const raw of record.scope) {
    const sel = normalizeSelector(raw);
    if (!sel || !ctx.has(sel)) continue;
    const p = parseSelector(sel)!;
    const score = p.type === 'component' || p.type === 'repo' ? 2 : 1;
    if (score > best) best = score;
  }
  return best;
}

/**
 * Does this decision name something narrower than a whole project or space —
 * a component or a repository? The workflow gate enforces only these. A
 * project-wide or site-wide decision still binds and still blocks an agent's
 * check (stop and read it), but refusing every transition in a project
 * because of it makes the gate unusable (found live: every SHIP issue was
 * refused). Pure.
 */
export function isNarrowScope(scope: Selector[]): boolean {
  return scope.some((s) => {
    const p = parseSelector(s);
    return p !== null && (p.type === 'component' || p.type === 'repo');
  });
}
