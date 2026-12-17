/**
 * Manifest wiring — the chain between the frontend and the backend.
 *
 * This suite exists because the resolver was orphaned and nothing caught it:
 * the frontend called invoke() nineteen times, resolver.ts defined all
 * nineteen, and the two were never connected. No `resolver` key on either Jira
 * module, no `function` entry pointing at it, no export from src/index.ts. In a
 * real site every call would have failed and both surfaces would have rendered
 * and done nothing.
 *
 * Unit tests could not see it because they import the resolver module directly,
 * which skips Forge's wiring entirely — the part that was broken. Schema
 * validation could not see it either: the manifest was valid YAML against the
 * official schema the whole time. Only a deploy would have shown it, and the
 * app had never been deployed.
 *
 * So the wiring is asserted here, statically, against the real files.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');
const manifest = readFileSync(join(ROOT, 'manifest.yml'), 'utf8');
const indexTs = readFileSync(join(ROOT, 'src', 'index.ts'), 'utf8');
const resolverTs = readFileSync(join(ROOT, 'src', 'frontend', 'resolver.ts'), 'utf8');

function frontendFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...frontendFiles(p));
    else if (/\.(jsx?|tsx?)$/.test(name)) out.push(p);
  }
  return out;
}
const frontendPaths = frontendFiles(join(ROOT, 'src', 'frontend'));
const frontendSrc = frontendPaths
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

const uniq = (xs: string[]) => [...new Set(xs)].sort();
const invoked = uniq([...frontendSrc.matchAll(/invoke\(\s*'([A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const defined = uniq([...resolverTs.matchAll(/resolver\.define\(\s*'([A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const manifestFnKeys = uniq([...manifest.matchAll(/^\s*-\s*key:\s*(\S+)\s*\n\s*handler:\s*(\S+)/gm)].map((m) => m[1]));
const handlers = [...manifest.matchAll(/handler:\s*index\.(\w+)/g)].map((m) => m[1]);
const exported = uniq([
  ...[...indexTs.matchAll(/export\s*\{\s*([^}]+)\}/g)]
    .flatMap((m) => m[1].split(','))
    .map((part) => {
      const t = part.trim();
      const as = t.match(/\bas\s+(\w+)$/);
      return as ? as[1] : t;
    })
    .filter(Boolean),
  // export const name = … (the counted entry points)
  ...[...indexTs.matchAll(/export\s+const\s+(\w+)\s*=/g)].map((m) => m[1]!),
]);

describe('manifest wiring — the frontend can actually reach the backend', () => {
  it('every invoke() the frontend makes has a matching resolver.define()', () => {
    expect(invoked.length).toBeGreaterThan(0);
    expect(invoked.filter((n) => !defined.includes(n))).toEqual([]);
  });

  it('every resolver.define() is reachable — no dead backend functions', () => {
    expect(defined.filter((n) => !invoked.includes(n))).toEqual([]);
  });

  it('EVERY UI module that renders a resource declares a resolver function', () => {
    // The bug: `resource:` present, `resolver:` absent, so invoke() had nowhere
    // to land. Checked per module block rather than by counting keys.
    const uiModules = [...manifest.matchAll(/^ {2}(jira:\w+):\n((?: {4}.*\n|\n)*)/gm)];
    const offenders: string[] = [];
    for (const [, moduleType, body] of uiModules) {
      for (const block of body.split(/^ {4}- /m).slice(1)) {
        if (!/\bresource:/.test(block)) continue;
        const key = block.match(/key:\s*(\S+)/)?.[1] ?? '(unknown)';
        if (!/resolver:\s*\n\s*function:\s*\S+/.test(block)) {
          offenders.push(`${moduleType}/${key}`);
        }
      }
    }
    expect(offenders, 'these surfaces render a resource but declare no resolver').toEqual([]);
  });

  it('every resolver function named by a module is declared in the function list', () => {
    const named = uniq(
      [...manifest.matchAll(/resolver:\s*\n\s*function:\s*(\S+)/g)].map((m) => m[1])
    );
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((n) => !manifestFnKeys.includes(n))).toEqual([]);
  });

  it('every manifest handler resolves to a real export of src/index.ts', () => {
    expect(handlers.length).toBeGreaterThan(0);
    expect(handlers.filter((h) => !exported.includes(h))).toEqual([]);
  });

  // The first deploy rendered nothing: Forge compiles UI Kit .jsx with the
  // classic transform (React.createElement), so a file that uses JSX without
  // importing React throws "React is not defined" in the browser and the page
  // never leaves Jira's loading placeholder. Typecheck and tests cannot see it.
  it('every frontend .jsx file imports React, because Forge compiles JSX to React.createElement', () => {
    const missing = frontendPaths
      .filter((f) => f.endsWith('.jsx'))
      .filter((f) => !/^import React\b/m.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1));
    expect(missing).toEqual([]);
  });

  // React error #310 blanked the console the first time the register rendered
  // after seeding: a useState sat below the early returns for 'loading' and
  // 'needs seed', so the hook count changed between renders. React's rules of
  // hooks, checked statically: in a component body, no hook after the first
  // body-level return.
  it('no component calls a hook after an early return (React error #310)', () => {
    const offenders: string[] = [];
    for (const f of frontendPaths.filter((p) => p.endsWith('.jsx'))) {
      const lines = readFileSync(f, 'utf8').split('\n');
      let inBody = false;
      let firstReturn = 0;
      lines.forEach((l, idx) => {
        const n = idx + 1;
        if (/^(export\s+)?(const|function)\s+[A-Z]\w*\b.*(=>\s*\{|\)\s*\{)\s*$/.test(l)) {
          inBody = true;
          firstReturn = 0;
          return;
        }
        if (inBody && /^\}/.test(l)) {
          inBody = false;
          return;
        }
        if (!inBody) return;
        if (!firstReturn && /^  (if \(.*\)\s*)?return\b/.test(l)) firstReturn = n;
        if (!firstReturn && /^  if \(.*\) \{\s*$/.test(l)) {
          for (let j = idx + 1; j < lines.length && !/^  \}/.test(lines[j]!); j++) {
            if (/^    return\b/.test(lines[j]!)) {
              firstReturn = n;
              break;
            }
          }
        }
        if (firstReturn && /^  .*\buse[A-Z]\w*\(/.test(l) && !l.trim().startsWith('//')) {
          offenders.push(`${f.slice(ROOT.length + 1)}:${n} (first return at ${firstReturn})`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the resolver handler is exported and points at the resolver module', () => {
    expect(exported).toContain('resolver');
    expect(indexTs).toMatch(/export\s*\{\s*default as resolver\s*\}\s*from\s*'\.\/frontend\/resolver'/);
  });

  it('a decision whose effective date is ahead is never labelled Binding (found live: CMT-0013)', () => {
    const bits = readFileSync('src/frontend/components/bits.jsx', 'utf8');
    const card = readFileSync('src/frontend/components/CommitmentCard.jsx', 'utf8');
    const consoleSrc = readFileSync('src/frontend/console.jsx', 'utf8');
    // The lozenge checks the date before it says Binding.
    expect(bits.indexOf('Scheduled — not binding yet')).toBeLessThan(bits.indexOf("'Binding'"));
    expect(card).toContain('effectiveFrom={c.effective_from}');
    // The headline count excludes scheduled records.
    expect(consoleSrc).toContain('active.length - scheduled.length');
  });

  it('a skipped mirror sync never reads as a successful one (found live)', () => {
    const consoleSrc = readFileSync('src/frontend/console.jsx', 'utf8');
    const skipped = consoleSrc.indexOf('data.mirrorStatus?.skipped');
    const lastSync = consoleSrc.indexOf('LAST SYNC');
    expect(skipped).toBeGreaterThan(-1);
    expect(skipped).toBeLessThan(lastSync);
  });
});
