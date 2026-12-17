#!/usr/bin/env node
/**
 * The UI Kit screens are plain .jsx, so `npm run typecheck` never looks at
 * them. The first real deploy showed what that costs: the console crashed on
 * load, and a type check of the .jsx against @forge/react's own types also
 * finds two components used without being imported (a ReferenceError the
 * moment that row renders), design tokens that do not exist, a Lozenge
 * appearance UI Kit does not have, and props the components ignore.
 *
 * This runs that check and fails on everything except TS2339 — reading a
 * property off an untyped invoke() result or a default-{} parameter, which is
 * how plain JS is written and says nothing about what renders.
 *
 *   node scripts/check_ui.mjs
 */
import { spawnSync } from 'node:child_process';

const IGNORED = new Set(['TS2339']);
const run = spawnSync('npx', ['tsc', '-p', 'tsconfig.ui.json'], { encoding: 'utf8' });
const lines = `${run.stdout}${run.stderr}`.split('\n').filter((l) => / error TS\d+/.test(l));
const real = lines.filter((l) => !IGNORED.has(/ error (TS\d+)/.exec(l)[1]));
if (real.length) {
  console.error(`UI Kit check failed (${real.length}):\n  ` + real.join('\n  '));
  process.exit(1);
}
console.log(`ui ok — UI Kit .jsx matches @forge/react's components and props (${lines.length} untyped-property reads ignored)`);
