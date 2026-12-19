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

### Design (20%)

| What | Proof |
| --- | --- |
| Five surfaces, one visual language, built on UI Kit native render | [`DESIGN.md`](DESIGN.md); [`src/frontend/`](../src/frontend/) |
| Four explicit panel states, including the non-binding model draft | [`DESIGN.md`](DESIGN.md) §The four panel states |
| A design system as code | [`web/tailwind.config.js`](../web/tailwind.config.js) — palette, type, radius, elevation; [`web/src/index.css`](../web/src/index.css) — component classes |
| A complete product experience without a Jira site — ten pages, zero credentials, running the shipped matcher | `make dev` → `http://localhost:4321`; 13 interaction flows verified headlessly |
| Cold start handled: one-click seed of a project, 20 issues, 7 decisions (one site-wide, not yet in force, so the graph mirror has something to show), 2 supersession chains, with idempotent retries and one-click removal | [`src/store/seed.ts`](../src/store/seed.ts); `tests/seed-fixture.spec.ts`, `tests/seed-scenario.spec.ts` |
| Accessibility — contrast and non-colour status encoding | [`DESIGN.md`](DESIGN.md) §Accessibility |
| Screenshots from the live site for every feature, captioned in plain words | [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md); [`../evidence/live/screens/`](../evidence/live/screens/) |

### Potential Impact (20%)

| What | Proof |
| --- | --- |
| A gap in Atlassian's own model: the Teamwork Graph is framed as holding "decisions" and has no Decision object type, verified across 70+ published types | [`COMPETITION.md`](COMPETITION.md) §The mandate; [`FEEDBACK.md`](FEEDBACK.md) §1 |
| Demand evidenced, not asserted: 93% of developers call source attribution at least somewhat important for trusting an AI answer (52% *very*); 44% want prior team decisions as AI context; 6.6% would trust an AI with an important decision | [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/), cited in README §The problem |
| Who has the problem — developers re-arguing settled decisions, agents that never see them — and the survey evidence | [README §The problem](../README.md#the-problem) |
| The honest boundary stated rather than oversold: the check resolves scope, not meaning | [MCP §The honest boundary](MCP.md#the-honest-boundary); [`SYSTEM_CARD.md`](../SYSTEM_CARD.md) §Known limitations 1 |

### Innovation/Idea (20%)

| What | Proof |
| --- | --- |
| Supersession as a first-class, fail-closed primitive — `superseded_by` written on the *old* record, so a crash mid-supersession leaves the old constraint binding rather than nothing binding | [`src/store/commitments.ts`](../src/store/commitments.ts) `supersedeCommitment`; `evidence/corrupt-draft-successor.json` |
| The resolution receipt — a replayable, byte-identical trace of how a verdict was reached | `evidence/blocked-by-june-decision.json`; `tests/receipt.spec.ts` |
| The model proposes and explains; code decides — as a structural property, not a policy | [`MODEL_CARD.md`](MODEL_CARD.md); [`tests/architecture.spec.ts`](../tests/architecture.spec.ts) |
| The override is on the record, with a reason and a name — not a config flag | `overrideBlock` in [`src/frontend/resolver.ts`](../src/frontend/resolver.ts); `record-override` deliberately absent from the MCP surface |

### Presentation (20%)

| What | Proof |
| --- | --- |
| ⏳ **The demo video** | under five minutes, recorded last; linked in the submission |
| Judge instructions written and run on a brand-new site | [`JUDGES.md`](JUDGES.md) |
| A reviewer can reach the convincing moment in 60 seconds with no credentials | §The 60-second tour, below |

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
| Demo video | ⏳ recorded last | §2.5 G2 |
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
