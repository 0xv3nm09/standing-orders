/**
 * Product-permission probing (FR-13). The decision to filter belongs to the
 * resolver; this file only asks Jira/Confluence, under the *invoking user's*
 * own credentials (api.asUser), whether a selector's target is visible.
 *
 * Fail-closed in two directions, deliberately split:
 *   - A definitive "no" (401/403/404, or a search with zero visible hits)
 *     returns false: the record is hidden. No statement text leaks.
 *   - An *inconclusive* probe (5xx, network error) THROWS, so the resolver
 *     returns `unavailable` instead of a verdict. Hiding the record would
 *     have failed open — a binding set that silently lost a constraint and
 *     returned `allow` (T-14 applies to permissions too).
 */
import api, { route } from '@forge/api';
import type { Commitment, Selector } from './types';
import { parseSelector } from './selectors';

export class PermissionProbeError extends Error {
  constructor(selector: string, status: number) {
    super(`permission probe for ${selector} failed (${status})`);
  }
}

export type PermissionChecker = (scope: Selector[]) => Promise<boolean>;

/**
 * A commitment is visible to the caller when its scope is empty (site-wide)
 * or at least one of its selectors points at something the caller can see.
 * `repo:` selectors cannot be probed with Jira/Confluence scopes and are
 * treated as visible — documented, not silent.
 */
export function makePermissionChecker(accountId?: string): PermissionChecker {
  const cache = new Map<Selector, boolean>();

  const probe = async (sel: Selector): Promise<boolean> => {
    if (cache.has(sel)) return cache.get(sel)!;
    // Throws propagate: an inconclusive probe must not become "hidden".
    const visible = await probeSelector(sel, accountId);
    cache.set(sel, visible);
    return visible;
  };

  return async (scope: Selector[]) => {
    if (scope.length === 0) return true;
    const results = await Promise.all(scope.map(probe));
    return results.some(Boolean);
  };
}

async function probeSelector(sel: Selector, accountId?: string): Promise<boolean> {
  const parsed = parseSelector(sel);
  if (!parsed) return false;
  if (parsed.type === 'repo') return true;
  if (!accountId) {
    // No verified caller identity: prove nothing, hide the record. (The
    // workflow-validator path is the one legitimate exception — it passes
    // its own permissive checker because its selectors come from the issue
    // the transitioning user is already acting on.)
    return false;
  }
  switch (parsed.type) {
    case 'project':
      return await canSeeProject(parsed.value);
    case 'space':
      return await canSeeSpace(parsed.value);
    case 'component':
      return await canSeeComponent(parsed.value);
    default:
      return false;
  }
}

/** 401/403/404 are a definitive "not visible"; anything else is inconclusive. */
function definitiveNo(status: number): boolean {
  return status === 401 || status === 403 || status === 404;
}

async function canSeeProject(key: string): Promise<boolean> {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${key}`);
  if (res.ok) return true;
  if (definitiveNo(res.status)) return false;
  throw new PermissionProbeError(`project:${key}`, res.status);
}

async function canSeeSpace(key: string): Promise<boolean> {
  // Confluence REST v2 (the v1 space endpoint is deprecated); Forge's
  // requestConfluence takes the path including /wiki.
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${key}`);
  if (res.ok) {
    const body = (await res.json()) as { results?: unknown[] };
    return (body.results?.length ?? 0) > 0;
  }
  if (definitiveNo(res.status)) return false;
  throw new PermissionProbeError(`space:${key}`, res.status);
}

async function canSeeComponent(name: string): Promise<boolean> {
  // An asUser JQL search only returns issues the caller can see, so a hit
  // proves visibility. Zero results proves nothing about access — but the
  // component itself must exist in a project the caller can see for the
  // commitment to be actionable, so zero-visible-hits hides the record
  // (fail closed against leaks, never a false allow: the resolver treats
  // this as a definitive no, not an error).
  const jql = `component = "${name.replace(/"/g, '\\"')}"`;
  const res = await api
    .asUser()
    // /rest/api/3/search answers 410 Gone on Jira Cloud; /search/jql is its
    // replacement and returns the same `issues` array.
    .requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=1&fields=summary`);
  if (res.ok) {
    const body = (await res.json()) as { issues?: unknown[] };
    return (body.issues?.length ?? 0) > 0;
  }
  // 400 usually means JQL the site rejects (odd component name): hide.
  if (definitiveNo(res.status) || res.status === 400) return false;
  throw new PermissionProbeError(`component:${name}`, res.status);
}

/**
 * FR-13 applies to every surface that shows statements, not only the check
 * path. Splits a register into the records the caller may read and the count
 * of those they may not — aggregate only; hidden records never cross the
 * boundary in any form. An inconclusive probe (PermissionProbeError) throws:
 * the caller must degrade to `unavailable`, never to an empty register,
 * which would read as "no commitments".
 */
export interface RegisterView {
  visible: Commitment[];
  hiddenCount: number;
}

export async function filterRegister(
  records: Commitment[],
  canView: PermissionChecker
): Promise<RegisterView> {
  const checks = await Promise.all(records.map((r) => canView(r.scope)));
  const visible = records.filter((_, i) => checks[i]);
  return { visible, hiddenCount: records.length - visible.length };
}

/**
 * Which of these selectors may the caller see? Used to filter the register's
 * scope-count dropdown: a selector a caller cannot probe stays out of their
 * view entirely. Inconclusive probes throw, same contract as filterRegister.
 */
export async function filterSelectors(
  selectors: Selector[],
  canView: PermissionChecker
): Promise<Selector[]> {
  const checks = await Promise.all(selectors.map((s) => canView([s])));
  return selectors.filter((_, i) => checks[i]);
}

/**
 * FR-13 for the advisory overlap warning: existing commitments the caller
 * cannot see never appear in the suggestion. Inconclusive probes throw,
 * same contract as filterRegister.
 */
export async function filterOverlaps(
  overlaps: Array<{ selector: Selector; existing: Commitment[] }>,
  canView: PermissionChecker
): Promise<Array<{ selector: Selector; existing: Commitment[] }>> {
  const out: Array<{ selector: Selector; existing: Commitment[] }> = [];
  for (const w of overlaps) {
    const checks = await Promise.all(w.existing.map((c) => canView(c.scope)));
    const visible = w.existing.filter((_, i) => checks[i]);
    if (visible.length) out.push({ selector: w.selector, existing: visible });
  }
  return out;
}
