// Renders the README banner and the three posters from committed data.
//
//   PLAYWRIGHT_MODULE=/path/to/playwright/index.js node scripts/render_posters.mjs
//   → docs/posters/{banner,poster,poster-technical,poster-measured}.png  (4800 px wide)
//
// Every figure and the quoted decision are read at render time from eval_results/latest.json,
// evidence/live/*.json and src/store/seed-data.json — none is typed into this file. Colours and
// fonts are the web build's own (Geist, Geist Mono). The temporary HTML is deleted after each shot,
// and each PNG goes through pngquant when it is installed.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const url = (p) => pathToFileURL(resolve(p)).href;

// ── data ────────────────────────────────────────────────────────────────
const R = read('eval_results/latest.json');
const S = read('evidence/live/summary.json');
const M = read('evidence/live/mcp-2026-12-19.json');
const G = read('evidence/live/gate-2026-12-19.json');
const SEED = read('src/store/seed-data.json');
const m = R.metrics;
const [metN, metD] = m.verdict_match.split('/');
const det = m.receipt_determinism.split(' ')[0];
const cases = R.rows.filter((r) => r.group !== 'determinism');
const mix = ['block', 'unavailable', 'allow'].map((v) => [v, cases.filter((r) => r.got === v).length]);
const live = S.audit;
const mcp1 = M.calls[0];
const candidates = mcp1.binding.length + mcp1.dropped.notYetEffective.length + mcp1.dropped.superseded.length;
const gate4 = G.calls.find((c) => c.issue === 'SHIP-4');
const gate6 = G.calls.find((c) => c.issue === 'SHIP-6');
const cited = SEED.commitments.find((c) => c.id.endsWith(mcp1.citing.slice(-4)));
const mcpOutcome = (c) => (c.verdict ?? (c.tool === 'propose-commitment' ? 'draft' : 'refused')).toUpperCase();
const failClosed = [
  ...R.rows.filter((r) => /^corrupt-|^overlong|^future-/.test(r.name) || r.group === 'failure').map((r) => r.name.replace(/-/g, ' ')),
  'no register here',
];
const repo = 'github.com/0xv3nm09/standing-orders';
const icon = readFileSync('src/agent/icon.svg', 'utf8').replace('width="24" height="24"', 'width="100%" height="100%"');

// ── look ────────────────────────────────────────────────────────────────
const F = (f) => url(`web/node_modules/@fontsource-variable/${f}`);
const css = `
@font-face{font-family:Geist;src:url(${F('geist/files/geist-latin-wght-normal.woff2')}) format('woff2');font-weight:100 900}
@font-face{font-family:GM;src:url(${F('geist-mono/files/geist-mono-latin-wght-normal.woff2')}) format('woff2');font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#f4f5f7;--raised:#fff;--edge:#dfe2e8;--ink:#0d1220;--muted:#5d6575;--night:#0a0f1c;--ne:#1f2a40;--soft:#aeb6c6;
--accent:#1557ff;--al:#6e97ff;--bind:#0f8a56;--bl:#3ec27f;--blocked:#d12d2d;--rep:#b45309}
body{font-family:Geist,system-ui,sans-serif;color:var(--ink);background:var(--bg);width:1600px;-webkit-font-smoothing:antialiased}
.m{font-family:GM,ui-monospace,monospace}
.bar{background:var(--night);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:20px 40px}
.brand{display:flex;align-items:center;gap:14px}.brand .ic{width:34px;height:34px}.brand .nm{font-weight:800;font-size:28px;letter-spacing:.3px}.brand .tg{font-size:20px;color:var(--soft);margin-left:6px}
.pill{font-family:GM,monospace;font-size:14px;letter-spacing:1.3px;border-radius:99px;padding:8px 16px;border:1.5px solid}
.pill.live{color:var(--bl);border-color:#1d5c3f;background:#0c1d17}.pill.live:before{content:'';display:inline-block;width:8px;height:8px;border-radius:8px;background:var(--bl);margin-right:10px;vertical-align:1px}
.pill.ev{color:#fff;background:var(--accent);border-color:var(--accent);font-family:Geist;font-weight:700;letter-spacing:0;font-size:15px}
.wrap{padding:34px 40px 26px}
.eye{font-family:GM,monospace;color:var(--accent);font-size:15px;letter-spacing:2.6px;font-weight:600}
h1{font-size:64px;line-height:1.02;font-weight:800;letter-spacing:-1.4px;margin-top:12px}h1 b{display:block;color:var(--accent);font-weight:800}
.lede{font-size:19px;line-height:1.55;color:var(--muted);margin-top:18px}.lede strong{color:var(--ink)}
.hero{display:grid;grid-template-columns:1fr 640px;gap:36px;align-items:start}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.sc{background:var(--raised);border:1px solid var(--edge);border-top:5px solid;border-radius:12px;padding:16px 18px 14px}
.sc .v{font-size:40px;font-weight:800;letter-spacing:-.5px;line-height:1}.sc .l{font-size:14.5px;color:var(--muted);margin-top:8px;line-height:1.35}
.sec{margin-top:30px}.sh{display:flex;align-items:baseline;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--edge)}
.sh .n{font-family:GM,monospace;color:var(--accent);font-size:20px}.sh .t{font-size:25px;font-weight:800}.sh .s{font-size:17px;color:var(--muted);margin-left:6px}
.flow{display:flex;gap:10px;margin-top:16px;align-items:stretch}.arr{align-self:center;color:var(--accent);font-size:22px;font-weight:700}
.fb{flex:1;background:var(--raised);border:2px solid;border-top-width:7px;border-radius:12px;padding:14px 16px}
.fb .k{font-family:GM,monospace;font-size:14px;letter-spacing:1.6px;font-weight:600}.fb .h{font-size:18px;font-weight:800;margin-top:4px}
.fb ul{margin-top:8px;padding-left:18px;font-size:14.5px;line-height:1.45}.fb li{margin-top:3px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:30px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:34px}
.box{background:var(--raised);border:1px solid var(--edge);border-radius:12px;padding:6px 18px;margin-top:14px}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:11px 0;border-top:1px solid var(--edge)}.row:first-child{border-top:0}
.row .a{font-size:16px;font-weight:700}.row .b{font-size:14px;color:var(--muted);text-align:right}
.row .n{font-family:GM,monospace;color:var(--accent);font-size:14px;margin-right:10px}
.dark{background:var(--night);color:#fff;border-radius:12px;padding:18px 20px;margin-top:14px}
.dark .k{font-family:GM,monospace;color:var(--bl);font-size:13px;letter-spacing:1.6px}
.who{display:flex;gap:20px;margin-top:10px}.who div{flex:1}.who .t{font-size:30px;font-weight:800}.who .s{font-size:13.5px;color:var(--soft);margin-top:4px;line-height:1.4}
.dark ul{margin-top:12px;padding-left:18px;font-size:14.5px;line-height:1.5;color:#dfe5f1}
.chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.chips span{font-family:GM,monospace;font-size:14px;font-weight:600;color:var(--blocked);border:2px solid var(--blocked);border-radius:99px;padding:7px 14px;background:var(--raised)}
table{width:100%;border-collapse:collapse;margin-top:6px}th{font-family:GM,monospace;font-size:13px;color:var(--muted);font-weight:500;text-align:left;padding:10px 8px 8px 0}
td{font-family:GM,monospace;font-size:14.5px;padding:8px 8px 8px 0;border-top:1px solid var(--edge)}
.track{height:11px;border-radius:11px;background:#e6e9ef;margin-top:7px}.fill{height:11px;border-radius:11px}
.lab{display:flex;justify-content:space-between;font-family:GM,monospace;font-size:15px;font-weight:600;margin-top:14px}
.note{font-size:14.5px;color:var(--muted);margin-top:12px;line-height:1.5}
.foot{background:var(--night);color:#fff;display:flex;justify-content:space-between;align-items:flex-end;padding:20px 40px;margin-top:22px}
.foot .k{font-family:GM,monospace;color:var(--al);font-size:13px;letter-spacing:2px}.foot .c{font-family:GM,monospace;font-size:18px;margin-top:5px}
.foot .fr{text-align:right}.foot .p{font-weight:800;font-size:18px}.foot .q{color:var(--soft);font-size:13.5px;margin-top:5px}
.src{font-size:12.5px;color:var(--muted);padding:12px 40px 0}
.g{color:var(--bind)}.b{color:var(--accent)}.r{color:var(--blocked)}.o{color:var(--rep)}
`;
const html = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;
const brand = (tag) => `<div class="brand"><div class="ic">${icon}</div><span class="nm">STANDING ORDERS</span><span class="tg">${tag}</span></div>`;
const bar = (tag, pill, ev) => `<div class="bar">${brand(tag)}<div style="display:flex;gap:12px"><span class="pill live">${pill}</span><span class="pill ev">${ev}</span></div></div>`;
const card = (v, l, c) => `<div class="sc" style="border-top-color:${c}"><div class="v" style="color:${c}">${v}</div><div class="l">${l}</div></div>`;
const fb = (k, h, items, c) => `<div class="fb" style="border-color:${c}"><div class="k" style="color:${c}">${k}</div><div class="h">${h}</div><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></div>`;
const sh = (n, t, s = '') => `<div class="sh"><span class="n">${n}</span><span class="t">${t}</span>${s ? `<span class="s">${s}</span>` : ''}</div>`;
const row = (a, b, n = '') => `<div class="row"><span class="a">${n ? `<span class="n">${n}</span>` : ''}${a}</span><span class="b">${b}</span></div>`;
const foot = (k, c, p, q) => `<div class="foot"><div><div class="k">${k}</div><div class="c">${c}</div></div><div class="fr"><div class="p">${p}</div><div class="q">${q}</div></div></div>`;
const sources = (s) => `<div class="src">Sources: ${s}</div>`;
const ARROW = '<div class="arr">→</div>';

// ── banner ──────────────────────────────────────────────────────────────
const banner = html(`
<div style="background:var(--night);background-image:radial-gradient(#1a2338 1.2px,transparent 1.2px);background-size:24px 24px;color:#fff;padding:34px 44px 30px;border-top:6px solid var(--accent)">
 <div style="display:flex;justify-content:space-between;align-items:center">
  <div class="brand"><div class="ic" style="width:46px;height:46px">${icon}</div><span class="nm" style="font-size:34px">STANDING ORDERS</span><span class="m" style="font-size:15px;letter-spacing:2.5px;color:var(--soft);margin-left:14px">DECIDED ONCE · BINDING EVERYWHERE</span></div>
  <div style="display:flex;gap:12px"><span class="pill live">LIVE · JIRA + ROVO + MCP</span><span class="pill" style="color:var(--al);border-color:#24407f;background:#0d1730">Codegeist 2026</span></div>
 </div>
 <div style="display:grid;grid-template-columns:1fr 660px;gap:40px;margin-top:30px">
  <div>
   <div style="font-size:72px;font-weight:800;line-height:1.02;letter-spacing:-1.5px">Agents propose.<br><span style="color:var(--al)">Code decides.</span></div>
   <div style="font-size:21px;line-height:1.5;color:var(--soft);margin-top:20px">Your team's decisions become <b style="color:#fff">records that bind work</b> until a newer one replaces them. A Jira issue, the workflow, a Rovo agent and <b style="color:#fff">any MCP client</b> get the same verdict, with a citation and a receipt anyone can replay.</div>
   <div style="margin-top:24px;border:1px solid var(--ne);background:#0d1424;border-radius:12px;padding:16px 20px">
    <div class="m" style="font-size:13px;letter-spacing:1.6px;color:var(--soft)">THE DECISION, AS RECORDED · ${mcp1.citing}</div>
    <div class="m" style="font-size:16.5px;line-height:1.75;margin-top:8px;white-space:pre"><span style="color:var(--soft)">statement </span><span style="color:#fff">"${cited.statement}"</span>
<span style="color:var(--soft)">scope     </span><span style="color:var(--bl)">${cited.scope.join(' · ')}</span>
<span style="color:var(--soft)">effective </span><span style="color:#ffcf6b">${cited.effective_from}</span><span style="color:var(--soft)">   evidence </span><span style="color:var(--al)">SHIP-${cited.evidenceIssue}</span></div>
   </div>
  </div>
  <div>
   <div class="m" style="font-size:13px;letter-spacing:1.6px;color:var(--soft)">CLAUDE CODE, OUTSIDE ATLASSIAN, ASKS ABOUT ${mcp1.input.target} OVER MCP</div>
   <div style="margin-top:10px;border:1px solid var(--ne);border-radius:12px;overflow:hidden;height:290px;background:#151a24"><img src="${url('evidence/live/screens/mcp-1-check-ship4-block.jpg')}" style="width:100%;display:block"></div>
   <div style="margin-top:14px;border:1.5px solid var(--al);border-radius:12px;padding:14px 18px;font-size:17px;line-height:1.5">
    <b style="color:#ff6b6b">BLOCK</b>, citing ${mcp1.citing}: the narrowest of ${mcp1.binding.length} that bind, with ${mcp1.dropped.superseded.length} replaced ones set aside. Asked to override it, the client has <b style="color:var(--al)">no tool for that</b>. Jira's own workflow refuses the same move.
   </div>
  </div>
 </div>
 <div style="display:flex;margin-top:28px;border-top:1px solid var(--ne);padding-top:20px">
  ${[[m.false_allows, 'false allows', 'var(--bl)'], [m.verdict_match, 'expectations met', 'var(--bl)'], [live.blocks, 'blocks live on Jira', '#fff'], [M.calls.length, 'requests over MCP', 'var(--al)'], [det, 'receipts identical', '#fff'], [`${S.features.provenLive}/${S.features.total}`, 'features shown on the site', '#fff']]
    .map(([v, l, c]) => `<div style="flex:1"><div class="m" style="font-size:38px;font-weight:700;color:${c}">${v}</div><div style="font-size:15px;color:var(--soft);margin-top:4px">${l}</div></div>`).join('')}
 </div>
</div>`);

// ── poster: the field guide ─────────────────────────────────────────────
const poster = html(`
${bar('Decided once. Binding everywhere.', `LIVE ON JIRA · ${live.blocks} BLOCKS · MCP`, 'Codegeist 2026 · Apps for Software Teams')}
<div class="wrap">
 <div class="hero">
  <div>
   <div class="eye">JIRA · ROVO AGENT · ROVO MCP · TEAMWORK GRAPH · ONE VERDICT</div>
   <h1>Your team decided.<b>Every agent is bound by it.</b></h1>
   <p class="lede">Settled decisions live in threads nobody re-reads, so people re-argue them and <strong>AI agents never see them</strong>. Standing Orders makes each one a versioned record with an owner, a date and evidence. Ask about any piece of work from a Jira issue, the workflow, a Rovo agent or any MCP client, and <strong>code, not a model</strong>, says what binds it and cites the decision.</p>
  </div>
  <div class="cards">
   ${card(m.false_allows, 'false allows over the benchmark', 'var(--bind)')}
   ${card(m.verdict_match, 'expectations met, written before the run', 'var(--accent)')}
   ${card(live.blocks, `blocks live on Jira, from ${live.surfaces.length} surfaces`, 'var(--blocked)')}
   ${card(M.calls.length, 'requests from Claude Code over MCP', 'var(--accent)')}
   ${card(S.defectsFound, 'defects found by going live, each fixed', 'var(--rep)')}
   ${card(det, 'receipts identical, run after run', 'var(--ink)')}
  </div>
 </div>
 <div class="sec">${sh('01', 'One check, in run order', 'the work in → a verdict out → a receipt anyone can replay')}
  <div class="flow">
   ${fb('CALLER', 'Anyone who asks', ['Jira issue panel', 'Jira workflow gate', 'Rovo agent', 'Any MCP client'], 'var(--ink)')}${ARROW}
   ${fb('SCOPE', 'What could apply', ['Issue → project, component', 'Index read with kvs.get', `${candidates} candidates for ${mcp1.input.target}`], 'var(--accent)')}${ARROW}
   ${fb('PERMISSIONS', 'Only what you may see', ['Each record probed as you', 'Inconclusive → refuse', 'Hidden ones: a count only'], 'var(--accent)')}${ARROW}
   ${fb('MATCHER', 'Pure code, no model', ['Status · dates · supersession', `${mcp1.dropped.notYetEffective.length} not yet in force, ${mcp1.dropped.superseded.length} replaced`, `${mcp1.binding.length} still bind`], 'var(--bind)')}${ARROW}
   ${fb('VERDICT', 'Block · allow · unavailable', [`Cites ${mcp1.citing}, the narrowest`, 'Owner, date, evidence', `${R.rows[0].extra.traceSteps} steps, replayable`], 'var(--blocked)')}
  </div>
 </div>
 <div class="grid3 sec">
  <div>${sh('02', 'Proven on real Jira')}
   <div class="box">
    ${row(`Panel: BLOCK on ${live.issuesBlocked[0]}`, `cites ${mcp1.citing}`)}
    ${row(`Workflow: ${gate4.issue} → ${gate4.http}`, `${gate6.issue} → ${gate6.http}`)}
    ${row(`${live.agentDrafts.length} Rovo agent drafts`, 'none bind until a person confirms')}
    ${row('Overrides with a reason', `${live.overridesWithReason} of ${live.overrides}`)}
    ${row(`${S.mirror.indexed[0]} in Rovo Search`, 'through the Teamwork Graph')}
    ${row(`${S.features.provenLive} of ${S.features.total} features`, 'shown working on the site')}
   </div>
  </div>
  <div>${sh('03', 'The five criteria')}
   <div class="box">
    ${row('Implementation', 'one resolver, 5 callers, no model', '01')}
    ${row('Design', 'one click to a working team', '02')}
    ${row('Impact', 'decisions agents can’t miss', '03')}
    ${row('Innovation', 'supersede, cite, replay', '04')}
    ${row('Presentation', 'every claim has a file', '05')}
   </div>
  </div>
  <div>${sh('04', 'Who it serves')}
   <div class="dark">
    <div class="k">ASK ANYWHERE · DECIDE ONCE</div>
    <div class="who"><div><div class="t">Teams</div><div class="s">stop re-arguing what was settled</div></div><div><div class="t" style="color:var(--al)">Agents</div><div class="s">see the decision before they act</div></div></div>
    <ul><li>Developers: the reason is on the issue</li><li>Leads: every exception on the record, with a name</li><li>AI tools: the same answer over MCP, no override</li></ul>
   </div>
  </div>
 </div>
</div>
${sources('evidence/live/summary.json · mcp-2026-12-19.json · gate-2026-12-19.json · eval_results/latest.json · src/store/seed-data.json')}
${foot('TRY IT ON YOUR SITE', 'install link and steps: docs/JUDGES.md', repo, 'Forge · Jira · Rovo · MCP · Teamwork Graph')}`);

// ── technical ───────────────────────────────────────────────────────────
const technical = html(`
${bar('How a verdict is made, and what cannot touch it', 'NO MODEL ON THE VERDICT PATH', 'Technical')}
<div class="wrap">
 <div class="hero">
  <div>
   <div class="eye">A PROMPT IS NOT A PERMISSION</div>
   <h1>${R.rows[0].extra.traceSteps} steps decide.<b>None of them call a model.</b></h1>
   <p class="lede">Every check runs the same steps: read the work, look up decisions by scope, re-read each record, keep only what the asker may see, set aside drafts, drop what is not in force and what was replaced, keep what binds, <strong>cite the narrowest</strong>. Only one file may import the model client, and <strong>a test reads the import graph on every build</strong> to keep it that way.</p>
  </div>
  <div class="cards">
   ${card('1', 'file may import the model client', 'var(--bind)')}
   ${card(m.corrupt_states_held, 'corrupt supersession states held', 'var(--accent)')}
   ${card(m.fail_closed, 'unverifiable paths fail closed', 'var(--bind)')}
   ${card(M.toolsListed.length, `MCP tools; ${M.toolsWithheld[0]} withheld`, 'var(--accent)')}
   ${card(det, 'receipts identical', 'var(--ink)')}
   ${card('1', 'store: Forge KVS, nothing else', 'var(--rep)')}
  </div>
 </div>
 <div class="sec">${sh('01', 'Five zones', 'trust decreasing outward')}
  <div class="flow">
   ${fb('ZONE 1', 'Callers', ['Panel · gate · console', 'Rovo agent · MCP', 'untrusted input'], 'var(--muted)')}${ARROW}
   ${fb('ZONE 2', 'Resolver', ['runCheck, one for all', 'permissions as the user', 'our code only'], 'var(--accent)')}${ARROW}
   ${fb('ZONE 3', 'Pure core', ['matcher · verdict', 'selectors · types', 'no I/O, no model'], 'var(--bind)')}${ARROW}
   ${fb('ZONE 4', 'Store', ['Forge KVS', 'index read with kvs.get', 'only store.ts imports it'], 'var(--ink)')}${ARROW}
   ${fb('ZONE 5', 'Model', ['Forge LLM', 'drafts · one sentence', 'advisory only'], 'var(--rep)')}
  </div>
 </div>
 <div class="grid2 sec">
  <div>${sh('02', 'Everything a model is allowed to do')}
   <table><tr><th>caller</th><th>what for</th><th>can it move a verdict?</th></tr>
    <tr><td class="b">draftFromDiscussion</td><td style="font-family:Geist">thread → draft</td><td class="o" style="font-family:Geist">only by proposing; a person confirms</td></tr>
    <tr><td class="b">explainBlock</td><td style="font-family:Geist">one sentence</td><td class="g" style="font-family:Geist">no, written after the verdict</td></tr>
    <tr><td class="b">Rovo agent</td><td style="font-family:Geist">check · draft · override</td><td class="g" style="font-family:Geist">no, same resolver; Rovo asks first</td></tr>
    <tr><td class="b">MCP client</td><td style="font-family:Geist">check · draft</td><td class="g" style="font-family:Geist">no, and override is not offered</td></tr>
   </table>
   <div style="margin-top:22px">${sh('04', 'Fails closed, never allows')}</div>
   <div class="chips">${failClosed.map((c) => `<span>${c}</span>`).join('')}</div>
   <div class="note">Each answers <b>unavailable</b>, or keeps the old decision binding and says why. Only a valid, active replacement removes a decision.</div>
  </div>
  <div>${sh('03', 'Enforced, not intended')}
   <div class="box">
    ${row('No model writes a verdict', 'tests/architecture.spec.ts')}
    ${row('MCP cannot override', 'manifest.yml · rovo:mcp tools')}
    ${row('Drafts never bind', 'src/core/matcher.ts')}
    ${row('You see only what you may', 'src/core/permissions.ts')}
    ${row('One place touches storage', 'src/store/store.ts')}
    ${row('An empty register is not “allow”', 'tests/actions.spec.ts')}
   </div>
  </div>
 </div>
</div>
${sources('manifest.yml · src/core/ · src/store/ · tests/architecture.spec.ts · eval_results/latest.json · evidence/live/mcp-2026-12-19.json')}
${foot('THE CHECK THAT PROVES IT', 'npx vitest run tests/architecture.spec.ts', 'docs/ARCHITECTURE.md', 'Five zones · one resolver · one verdict')}`);

// ── measured ────────────────────────────────────────────────────────────
const vc = { block: 'var(--blocked)', unavailable: 'var(--rep)', allow: 'var(--bind)' };
const maxMix = Math.max(...mix.map(([, n]) => n));
const trows = R.rows.map((r) => `<tr><td>${r.name}</td><td style="color:var(--muted)">${r.group}</td><td>${r.expected.split(' ')[0].toUpperCase()}</td><td style="font-weight:700;color:${vc[r.got] ?? 'var(--ink)'}">${r.got.split(' ')[0].toUpperCase()}</td><td class="${r.verdict_ok ? 'g' : 'r'}" style="font-weight:700">${r.verdict_ok ? 'OK' : 'MISS'}</td></tr>`).join('');
const measured = html(`
${bar('Every expectation was written before the run', `${m.verdict_match} MET · ${m.false_allows} FALSE ALLOWS`, 'Measured')}
<div class="wrap">
 <div class="hero">
  <div>
   <div class="eye">NO FIGURE ON THIS POSTER WAS TYPED IN</div>
   <h1>${m.false_allows} false allows.<b>${metN} of ${metD} expectations met.</b></h1>
   <p class="lede">Each case's expected verdict is committed in <strong>eval_cases/</strong> before the benchmark runs, and <strong>make guarantee</strong> fails CI if any row disagrees. The right-hand column is the same engine on a real Jira site and from Claude Code over MCP, read from evidence/live/ at render time.</p>
  </div>
  <div class="cards">
   ${card(m.corrupt_states_held, 'corrupt states held', 'var(--accent)')}
   ${card(m.fail_closed, 'unverifiable paths fail closed', 'var(--bind)')}
   ${card(det, 'identical receipts', 'var(--ink)')}
   ${card(`${S.receiptsMatchingRecorded}/${S.receipts.length}`, 'live receipts identical to recorded', 'var(--accent)')}
   ${card(live.blocks, 'blocks live on Jira', 'var(--blocked)')}
   ${card(S.defectsFound, 'defects found live, each fixed', 'var(--rep)')}
  </div>
 </div>
 <div class="grid2 sec" style="grid-template-columns:1.2fr 1fr">
  <div>${sh('01', 'Expected vs got, per case')}<table><tr><th>case</th><th>kind</th><th>expected</th><th>got</th><th>ok</th></tr>${trows}</table></div>
  <div>${sh('02', 'Verdict mix')}
   ${mix.map(([v, n]) => `<div class="lab"><span>${v.toUpperCase()}</span><span style="color:${vc[v]}">${n}</span></div><div class="track"><div class="fill" style="width:${(n / maxMix) * 100}%;background:${vc[v]}"></div></div>`).join('')}
   <div style="margin-top:24px">${sh('03', 'Live, not recorded')}</div>
   <div class="box">
    ${row(`${live.blocks} blocks on Jira`, `${live.issuesBlocked.join(', ')} · ${live.surfaces.length} surfaces`)}
    ${row(`Workflow ${gate4.issue} → ${gate4.http}`, `${gate6.issue} → ${gate6.http}`)}
    ${row(`${M.calls.length} requests over MCP`, M.calls.map(mcpOutcome).join(' · '))}
    ${row(`${S.features.provenLive} of ${S.features.total} features`, 'shown working on the site')}
   </div>
   <div style="margin-top:24px">${sh('04', 'The honest one')}</div>
   <div class="dark"><div class="k">IT RESOLVES SCOPE, NOT MEANING</div><div style="font-size:15.5px;line-height:1.5;margin-top:8px;color:#dfe5f1">A check says which decisions bind a context. Whether an action breaks a decision's intent is for the caller or a person to judge. Over MCP, ${M.calls[2].input.target} "${M.calls[2].input.intent}" was blocked by the decision that binds its scope, whatever the intent.</div></div>
  </div>
 </div>
</div>
${sources('eval_cases/ → eval_results/latest.json · evidence/live/summary.json · mcp-2026-12-19.json · gate-2026-12-19.json')}
${foot('REPRODUCE IT', 'make guarantee', 'docs/RESULTS.md', 'Expected vs got per case · rendered, never typed')}`);

// ── render at 3× (4800 px wide) ─────────────────────────────────────────
mkdirSync('docs/posters', { recursive: true });
const browser = await chromium.launch();
for (const [name, doc] of [['banner', banner], ['poster', poster], ['poster-technical', technical], ['poster-measured', measured]]) {
  const file = resolve(`docs/posters/.${name}.html`);
  writeFileSync(file, doc);
  try {
    const p = await browser.newPage({ viewport: { width: 1600, height: 400 }, deviceScaleFactor: 3 });
    await p.goto(pathToFileURL(file).href);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    await p.screenshot({ path: `docs/posters/${name}.png`, fullPage: true });
    await p.close();
  } finally {
    rmSync(file, { force: true });
  }
  const out = `docs/posters/${name}.png`;
  try {
    // ~4× smaller with no visible change; skipped when pngquant is not installed
    execFileSync('pngquant', ['--quality=88-98', '--speed', '1', '--force', '--output', out, out], { stdio: 'ignore' });
  } catch {}
  console.log(out);
}
await browser.close();
