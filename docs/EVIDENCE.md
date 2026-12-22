# Evidence map

Criterion → what the project does → the file, command or recorded run that proves it. Nothing here
asks a reviewer to take a claim on trust.

Codegeist Stage Two scores five criteria at **20% each**. Stage One is a pass/fail viability gate.

## Stage One — viability

| Gate | Proof |
| --- | --- |
| "unmistakably a Forge app using the platform" | [`manifest.yml`](../manifest.yml) — 10 module types across Jira, Rovo and Teamwork Graph. Storage is Forge KVS and nothing else. No external backend, no own database, no own HTTP server. Verify: `npm run manifest:validate` |

## Stage Two — the five criteria

### Technological Implementation (20%)

> *Does the app feel like a genuine, working, non-trivial implementation when tested, not just a shallow wrapper or a single hardcoded demo path?*

**In short:** every check reads the judge's own issue and the register at the moment of asking, through one engine shared by five entry points. Replace a decision and the next verdict cites the new one.

| What | Proof |
| --- | --- |
| One resolver serves all five callers — panel, MCP tool, Rovo agent, workflow validator, console | [`src/core/resolve.ts`](../src/core/resolve.ts); [`ARCHITECTURE.md`](ARCHITECTURE.md) §The check pipeline |
| 235 tests across 20 suites, typecheck clean, manifest schema valid | `make check` |
| The verdict is deterministic — no model on the path, enforced by the import graph | [`tests/architecture.spec.ts`](../tests/architecture.spec.ts), 10 assertions |
| Zero false allows across 15 committed expectations | [`RESULTS.md`](RESULTS.md) §Headline; `make guarantee` |
| Receipts reproducible 100/100 | [`RESULTS.md`](RESULTS.md) §Determinism |
| Eight corrupt supersession states all fail closed | [`RESULTS.md`](RESULTS.md) §Supersession invariants; `evidence/corrupt-*.json` |
| Strictly-consistent index reads — `kvs.get`, not `kvs.query`, on the check path | [`ARCHITECTURE.md`](ARCHITECTURE.md) §Storage layout; [`FEEDBACK.md`](FEEDBACK.md) §2 |
| Per-request permission filtering, fail-closed on an inconclusive probe | [`src/core/permissions.ts`](../src/core/permissions.ts); `tests/resolve.spec.ts` |
| CI asserts the guarantee, not just formatting | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — the `guarantee` and `numbers-in-sync` jobs |
| Run end to end on a real Jira site — panel, gate, Rovo agent, override, graph mirror via Rovo Search, use cases | [`LIVE.md`](LIVE.md) — every figure read from the app's own exports in [`evidence/live/`](../evidence/live/), each with the `jq` command that recomputes it; `make check` fails if one drifts |
| Live receipts identical to the recorded benchmark case — verdict, citation, binding set, every trace step | [`LIVE.md`](LIVE.md) §Receipts against the recorded benchmark |
| Every feature listed from the code, each with its proof on file from the site | [`LIVE.md`](LIVE.md) §Every feature, and its proof — read from `manifest.yml` and the resolver file |
| Going live found 18 defects every local check had passed; all fixed and guarded | [`evidence/live/defects.json`](../evidence/live/defects.json); [`FEEDBACK.md`](FEEDBACK.md) D4–D18 |
| Installed from the public link onto a brand-new site and run from zero; the demo site runs the same production install | [`../evidence/live/fresh-install/`](../evidence/live/fresh-install/); [`JUDGES.md`](JUDGES.md) |
| Called from outside Atlassian over MCP (Claude Code): block, allow, a non-binding draft, no override tool | [`../evidence/live/mcp-2026-12-19.json`](../evidence/live/mcp-2026-12-19.json) |
| **Not a single hardcoded demo path**: the example team is ordinary data. Each check reads the issue's project and components from Jira and the decisions from storage at request time; a decision a judge records or supersedes changes the next verdict | [`JUDGES.md`](JUDGES.md) §8 Go off the script; [`src/core/resolve.ts`](../src/core/resolve.ts); over MCP, a repository no decision covers answered **allow** ([record](../evidence/live/mcp-2026-12-19.json), call 2) |

### Design (20%)

> *Does the project deliver a complete, coherent product experience — not just a technical proof of concept?*

**In short:** the whole life of a decision is in the product: record or draft, confirm, bind, take an exception with a reason, replace, and find it again later.

| What | Proof |
| --- | --- |
| Five surfaces, one visual language, built on UI Kit native render | [`DESIGN.md`](DESIGN.md); [`src/frontend/`](../src/frontend/) |
| Four explicit panel states, including the non-binding model draft | [`DESIGN.md`](DESIGN.md) §The four panel states |
| A design system as code | [`web/tailwind.config.js`](../web/tailwind.config.js) — palette, type, radius, elevation; [`web/src/index.css`](../web/src/index.css) — component classes |
| A complete product experience without a Jira site — ten pages, zero credentials, running the shipped matcher | `make dev` → `http://localhost:4321`; 13 interaction flows verified headlessly |
| Cold start handled: one-click seed of a project, 20 issues, 7 decisions (one site-wide, not yet in force, so the graph mirror has something to show), 2 supersession chains, with idempotent retries and one-click removal | [`src/store/seed.ts`](../src/store/seed.ts); `tests/seed-fixture.spec.ts`, `tests/seed-scenario.spec.ts` |
| Accessibility — contrast and non-colour status encoding | [`DESIGN.md`](DESIGN.md) §Accessibility |
| Screenshots from the live site for every feature, captioned in plain words | [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md); [`../evidence/live/screens/`](../evidence/live/screens/) |
| The full lifecycle, each step shown on a real site: drafted by the agent → confirmed by a person → binding in the panel and the workflow → overridden only with a named reason → superseded → in the audit log and Rovo Search | [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md) |

### Potential Impact (20%)

> *Does the project make a credible, specific case for solving a real problem for a real audience — and does the solution actually address that problem based on what's demonstrated?*

**In short:** software teams on Jira lose settled decisions, and their AI agents never see them. The demo shows a real-shaped case stopped at every point where work starts.

| What | Proof |
| --- | --- |
| A gap in Atlassian's own model: the Teamwork Graph is framed as holding "decisions" and has no Decision object type, verified across 70+ published types | [`COMPETITION.md`](COMPETITION.md) §The mandate; [`FEEDBACK.md`](FEEDBACK.md) §1 |
| Demand evidenced, not asserted: 93% of developers call source attribution at least somewhat important for trusting an AI answer (52% *very*); 44% want prior team decisions as AI context; 6.6% would trust an AI with an important decision | [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/), cited in README §The problem |
| Who has the problem — developers re-arguing settled decisions, agents that never see them — and the survey evidence | [README §The problem](../README.md#the-problem) |
| The honest boundary stated rather than oversold: the check resolves scope, not meaning | [MCP §The honest boundary](MCP.md#the-honest-boundary); [`SYSTEM_CARD.md`](../SYSTEM_CARD.md) §Known limitations 1 |
| **Who it's for**: software teams on Jira. Leads and architects who make the calls, developers who need the reason on the issue, and the AI agents now doing part of the work | [README §The problem](../README.md#the-problem) |
| **Solved as demonstrated**: SHIP-4, a payout job that would write straight into the payments database, is stopped in the issue panel, by Jira's own workflow and for Claude Code over MCP. Each time the refusal cites CMT-0007, the June decision that forbids it, with its owner and evidence | [`../evidence/live/screens/gate-refused-ship4-production.jpg`](../evidence/live/screens/gate-refused-ship4-production.jpg); [`../evidence/live/mcp-2026-12-19.json`](../evidence/live/mcp-2026-12-19.json); [`LIVE.md`](LIVE.md) |

### Innovation/Idea (20%)

> *How creative and novel is the concept and does the project differ from existing concepts?*

**In short:** existing tools either record decisions or enforce rules. This one makes the recorded decision itself the thing that binds, with a citation and a history.

| What | Proof |
| --- | --- |
| Supersession as a first-class, fail-closed primitive — `superseded_by` written on the *old* record, so a crash mid-supersession leaves the old constraint binding rather than nothing binding | [`src/store/commitments.ts`](../src/store/commitments.ts) `supersedeCommitment`; `evidence/corrupt-draft-successor.json` |
| The resolution receipt — a replayable, byte-identical trace of how a verdict was reached | `evidence/blocked-by-june-decision.json`; `tests/receipt.spec.ts` |
| The model proposes and explains; code decides — as a structural property, not a policy | [`MODEL_CARD.md`](MODEL_CARD.md); [`tests/architecture.spec.ts`](../tests/architecture.spec.ts) |
| The override is on the record, with a reason and a name — not a config flag | `overrideBlock` in [`src/frontend/resolver.ts`](../src/frontend/resolver.ts); `record-override` deliberately absent from the MCP surface |

**How it differs from existing concepts**

| Existing concept | What it does | What it lacks, and this adds |
| --- | --- | --- |
| Architecture decision records, Confluence decision pages | Record a decision and its reasons | Nothing checks work against them, so they go stale quietly. Here the record is what the check reads |
| Jira workflow validators, automation rules | Block a transition | A rule has no owner, date, evidence or successor, so it cannot say why or when it stopped applying |
| Policy-as-code in pipelines | Enforce machine-written rules | Lives outside Jira and is written by engineers; not the team's own decisions in their own words |
| AI assistants that search documents | Find related pages | Can miss or misquote, and cannot refuse. Here the verdict comes from code and always cites its decision |

### Presentation (20%)

> *Does the video clearly demonstrate the project working end-to-end? Does the pitch communicate what problem is solved, who it's for, and why it matters? Is the overall presentation easy to follow?*

**In short:** one issue, SHIP-4, carries the whole story, from the problem to the install, in the video and the README alike.

| What | Proof |
| --- | --- |
| ✅ **The demo video** | [https://youtu.be/0K_3kNlq7KY](https://youtu.be/0K_3kNlq7KY): under 4 minutes, end to end on the live Jira site, with chapters |
| Judge instructions written and run on a brand-new site | [`JUDGES.md`](JUDGES.md) |
| A reviewer can reach the convincing moment in 60 seconds with no credentials | §The 60-second tour, below |
| The pitch answers the three questions up front: the problem, who it's for, why it matters | [README](../README.md) opening and §The problem |
| Easy to follow: one issue carries the story; every screen shown is from a real site | [README §Proven on a real Jira site](../README.md#proven-on-a-real-jira-site) |

## Bonus tracks

| Track | Status | Where |
| --- | --- | --- |
| Best Agents — Rovo/Assignable agents | ✅ | `rovo:agent` + 3 `action` modules — [`COMPLIANCE.md`](COMPLIANCE.md) §Bonus tracks |
| Best app with Atlassian MCP | ✅ | `rovo:mcp`, with `record-override` deliberately withheld; called from Claude Code on Dec 19 — [record](../evidence/live/mcp-2026-12-19.json) |
| Best apps with Teamwork Graph integration | ✅ | `graph:connector` write path (GA) rather than the Preview read API |
| Best Marketplace published app | ❌ | not submitted; off the critical path — only one Bonus Prize is winnable per submission |

## Deliverables

Status carries the honest tense.

| Deliverable | Status | Where |
| --- | --- | --- |
| Forge app, all modules declared and schema-valid | ✅ validated offline on every push | `manifest.yml`; CI `check` job |
| Working engine | ✅ 235 tests, 15 recorded cases, zero false allows — against a seeded store with platform calls mocked | `make check`; `make guarantee` |
| Zero-credential interface — ten pages, the shipped matcher | ✅ runs today | `make dev` |
| Benchmark scored against hand-authored expectations kept apart from the results | ✅ | `eval_cases/cases.json` → `eval_results/latest.json` |
| Recorded receipts | ✅ 14 packs | [`../evidence/`](../evidence/) |
| CI asserting the core guarantee | ✅ | `.github/workflows/ci.yml` |
| Pages snapshot so the demo outlives the event | ⚠️ workflow in place; goes live when the repo is public (Pages on a private repo needs a paid plan) | `.github/workflows/pages.yml` |
| Installed, judge-testable app | ✅ install link live; run from zero on a brand-new site (Dec 18) | [`JUDGES.md`](JUDGES.md); [`../evidence/live/fresh-install/`](../evidence/live/fresh-install/) |
| Live run record | ✅ generated from the app's own exports, checked in CI | [`LIVE.md`](LIVE.md); [`../evidence/live/`](../evidence/live/) |
| Demo video | ✅ [YouTube](https://youtu.be/0K_3kNlq7KY) | — |
| Screenshots / poster | ✅ | [`../docs/screenshots/`](screenshots/); [`../evidence/live/screens/`](../evidence/live/screens/) |
| Devpost submission | ❌ | §2.5 G6 |

## The 60-second tour

For a reviewer with no Atlassian site and no credentials.

1. **`make dev`** → `http://localhost:4321`. On **Home**, the verdict panel's two checks marked
   **LIVE** were computed in your browser by the shipped `src/core/matcher.ts`. The **Issue panel**
   shows the three decisions that bind SHIP-4 — each with an owner, an effective date, its evidence
   link and what it replaced.
2. **Use cases** tab → run **`blocked-by-june-decision`**. Verdict `block`, citing **`CMT-0007`**,
   *"Payments writes go through the ledger service only"*, effective **2026-06-21**. Expand the
   receipt: eight deterministic trace steps — context, index, permissions, binding, citation.
3. **`evidence/blocked-by-june-decision.json`** — the same receipt, recorded by `npm run bench`,
   next to the hand-authored expectation it is scored against. `eval_cases/` is never written by a script.
4. **`make guarantee`** →
   `OK — 15 cases, false allows: 0 , determinism: 100/100 identical`.
   That is the assertion CI makes on every push. Then open
   **`evidence/corrupt-cycle.json`**: a supersession cycle keeps both records binding and reports
   both unresolved — because dropping them would silently revoke a constraint and return `allow`.
