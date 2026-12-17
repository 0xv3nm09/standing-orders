/**
 * The architecture is a claim: the model proposes and explains; code decides.
 * This suite enforces it by inspection — the imports themselves are the
 * invariant (FR-S1, FR-05).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else if (/\.(ts|tsx|jsx)$/.test(name)) out.push(p);
  }
  return out;
}

const files = listFiles(SRC);
const importsOf = (file: string): string[] => {
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
};

describe('architecture guard — enforceable by inspection', () => {
  it('only store/store.ts imports @forge/kvs', () => {
    const violators = files.filter((f) => !f.endsWith('store.ts') && importsOf(f).some((i) => i.includes('@forge/kvs')));
    expect(
      violators.map((f) => relative(SRC, f)),
      'every kvs import must live in src/store/store.ts'
    ).toEqual([]);
  });

  it('only assist/assist.ts imports the model client (@forge/llm)', () => {
    const violators = files.filter((f) => !f.endsWith('assist.ts') && importsOf(f).some((i) => i.includes('@forge/llm')));
    expect(violators.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('the verdict path contains no model import: matcher, verdict, resolve, actions, validator', () => {
    const verdictPath = files.filter((f) =>
      /\/(matcher|verdict|resolve|selectors)\.ts$/.test(f) ||
      /\/actions\/(checkCommitment|check-core|validateTransition|recordOverride)\.ts$/.test(f)
    );
    expect(verdictPath.length).toBeGreaterThanOrEqual(7);
    const withModel = verdictPath.filter((f) => importsOf(f).some((i) => i.includes('@forge/llm') || i.includes('assist/')));
    expect(withModel.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('assist.ts does not write records or resolve bindings — drafts and sentences, never bindings', () => {
    const assist = files.find((f) => f.endsWith('assist/assist.ts'))!;
    // Importing the pure templateExplanation fallback is fine; touching the
    // store or the resolver is not.
    const bad = importsOf(assist).filter((i) => i.includes('store/') || i.includes('core/resolve'));
    expect(bad).toEqual([]);
  });

  it('core layering: within src/core only permissions.ts may import product APIs (@forge/api)', () => {
    const coreFiles = files.filter((f) => /\/core\//.test(f));
    const violators = coreFiles.filter(
      (f) => !f.endsWith('permissions.ts') && importsOf(f).some((i) => i.startsWith('@forge/'))
    );
    expect(violators.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('core layering: matcher, verdict, selectors, types are pure — no platform, store or model imports', () => {
    const pure = files.filter((f) => /\/(matcher|verdict|selectors|types)\.ts$/.test(f));
    expect(pure.length).toBe(4);
    const bad = pure.filter((f) =>
      importsOf(f).some((i) => i.startsWith('@forge/') || i.includes('store/') || i.includes('assist/'))
    );
    expect(bad.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('core layering: resolve.ts is the orchestration seam — it may import the store, never the model', () => {
    const resolveImports = importsOf(files.find((f) => f.endsWith('core/resolve.ts'))!);
    expect(resolveImports.some((i) => i.includes('store/'))).toBe(true);
    expect(resolveImports.some((i) => i.includes('@forge/llm') || i.includes('assist/'))).toBe(false);
  });

  // B6 in SYSTEM_CARD.md: the caller's free-text `intent` is accepted for the
  // audit trail and never consulted by the decision. Stated as a boundary, so
  // it is enforced here rather than trusted. Comments are stripped first — the
  // rule is about code, and the files legitimately discuss the invariant in prose.
  it('the decision never reads the caller intent string: no code in src/core touches it', () => {
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const offenders: string[] = [];
    for (const f of files.filter((f) => relative(SRC, f).startsWith('core'))) {
      const code = stripComments(readFileSync(f, 'utf8'));
      if (/\bintent\b/.test(code)) offenders.push(relative(SRC, f));
    }
    expect(offenders, 'src/core must not reference intent in code').toEqual([]);
  });

  it('T-07, static half (FR-07): the MCP server lists check and propose, never record-override', () => {
    const manifest = readFileSync(join(ROOT, 'manifest.yml'), 'utf8');
    const mcp = manifest.slice(manifest.indexOf('rovo:mcp:'), manifest.indexOf('jira:workflowValidator:'));
    expect(mcp).toContain('check-commitment');
    expect(mcp).toContain('propose-commitment');
    expect(mcp).not.toMatch(/^\s+-\s+record-override\s*$/m);
  });

  it('frontend resolver may import assist only for the explain step (after the verdict)', () => {
    const resolverSrc = readFileSync(join(SRC, 'frontend/resolver.ts'), 'utf8');
    expect(resolverSrc).toContain("from '../assist/assist'");
    // explainBlock must be called on a result that already has verdict === 'block'
    const runCheckIdx = resolverSrc.indexOf("define('runCheck'");
    const explainIdx = resolverSrc.indexOf('explainBlock', runCheckIdx);
    const verdictIdx = resolverSrc.indexOf("verdict === 'block'", runCheckIdx);
    expect(explainIdx).toBeGreaterThan(runCheckIdx);
    expect(verdictIdx).toBeGreaterThan(runCheckIdx);
    expect(verdictIdx).toBeLessThan(explainIdx);
  });

  // Retired Atlassian endpoints fail only on a real site — Jira's legacy JQL
  // search now answers 410 Gone — so they are caught here instead. Comments
  // are stripped: the files may name the old endpoint to explain the change.
  it('no code calls a retired Atlassian REST endpoint (/rest/api/{2,3}/search answers 410 Gone)', () => {
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const retired = /\/rest\/api\/(2|3|latest)\/search(?!\/jql)/;
    const offenders = files.filter((f) => retired.test(stripComments(readFileSync(f, 'utf8')))).map((f) => relative(SRC, f));
    expect(offenders, 'use /rest/api/3/search/jql').toEqual([]);
  });
});
