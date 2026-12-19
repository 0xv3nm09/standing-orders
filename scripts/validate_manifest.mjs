// Validates manifest.yml against the published Forge schema, plus app.rovo.
//
// Atlassian's manifest reference makes app.rovo required for apps with a
// rovo:mcp or rovo:skill module (enforced from 5 Jan 2027). Forge CLI 16.2.0
// accepts it, but the published @forge/manifest schema (13.11.0; 13.8.0 here)
// still rejects it as an unknown property. So this script checks app.rovo against the
// documented limits itself, then validates everything else with the official
// validator on a copy that has only app.rovo removed. Nothing else is relaxed.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validate } = require('@forge/manifest');
// The YAML parser @forge/manifest itself depends on — no extra dependency.
const yaml = createRequire(require.resolve('@forge/manifest'))('yaml');

const text = readFileSync('manifest.yml', 'utf8');
const doc = yaml.parseDocument(text);
const manifest = doc.toJS();
const fail = (m) => { console.log('manifest invalid:', m); process.exitCode = 1; };

const modules = manifest.modules ?? {};
const needsRovo = Boolean(modules['rovo:mcp'] || modules['rovo:skill']);
const rovo = manifest.app?.rovo;
if (needsRovo && !rovo) fail('app.rovo is required when the manifest defines rovo:mcp or rovo:skill');
if (rovo) {
  // Limits from developer.atlassian.com/platform/forge/manifest-reference/ (Rovo metadata).
  if (typeof rovo.tag !== 'string' || !rovo.tag || rovo.tag.length > 8) fail('app.rovo.tag must be 1–8 characters');
  if (typeof rovo.description !== 'string' || !rovo.description || rovo.description.length > 100)
    fail('app.rovo.description must be 1–100 characters');
  if (!Array.isArray(rovo.keywords) || rovo.keywords.length === 0 || rovo.keywords.some((k) => typeof k !== 'string' || !k))
    fail('app.rovo.keywords must be a non-empty list of strings');
  else if (rovo.keywords.join('').length > 50) fail('app.rovo.keywords must total 50 characters or fewer');
  const extra = Object.keys(rovo).filter((k) => !['tag', 'description', 'keywords'].includes(k));
  if (extra.length) fail(`app.rovo has unknown properties: ${extra.join(', ')}`);
}

doc.deleteIn(['app', 'rovo']);
// Beside the real manifest, so its resource paths resolve; removed straight after.
const copy = '.manifest-check.yml';
writeFileSync(copy, doc.toString());
let r;
try {
  r = await validate(false, copy);
} finally {
  rmSync(copy, { force: true });
}
if (!r.success) {
  for (const [k, v] of Object.entries(r.errors || {})) console.log(k, JSON.stringify(v));
  fail('the Forge schema rejected it (above)');
}
if (!process.exitCode) console.log(`manifest valid: true${rovo ? ' (app.rovo checked against the documented limits)' : ''}`);
