# Standing Orders — your team's decisions, where your agents can't miss them

[![ci](https://github.com/0xv3nm09/standing-orders/actions/workflows/ci.yml/badge.svg)](https://github.com/0xv3nm09/standing-orders/actions/workflows/ci.yml)
![false allows](https://img.shields.io/badge/false%20allows-0-1f845a)
![expectations met](https://img.shields.io/badge/expectations%20met-15%2F15-1f845a)
![receipt determinism](https://img.shields.io/badge/receipt%20determinism-100%2F100-1f845a)
![corrupt states held](https://img.shields.io/badge/corrupt%20states%20held-8%2F8-1f845a)
![license](https://img.shields.io/badge/license-Apache--2.0-blue)

<p align="center">
  <img src="docs/screenshots/poster.png" width="820"
       alt="The home page of the Standing Orders web build. A dark sidebar lists the pages: Home, Issue panel, Register and Recorded evidence; MCP check, Rovo capture and Workflow gate; How it works, Use cases and Atlassian stack, with a badge reading 0 FALSE ALLOWS. The hero card's status strip reads RECORDED ENGINE, 23 CASES, EVERY VERDICT TYPE, DETERMINISTIC REPLAY, beside a Codegeist 2026 Apps for Software Teams badge. The headline reads 'The model proposes. Code decides.' Beside it, a verdict panel shows four checks: SHIP-4 'add an event bus publisher' returns BLOCK citing CMT-0007, owner Amara Okafor, effective 2026-06-21, and repo:unrelated-repo returns ALLOW, both marked LIVE because they were just computed in the browser by the shipped matcher; a supersession cycle returns BLOCK HELD; an unreadable scope index returns UNAVAILABLE. Below them: 0 false allows, 8/8 corrupt states held, 100/100 identical receipts, 8/8 end-to-end cases.">
</p>

**Standing Orders** turns a team's standing decisions and requirements into typed, versioned,
superseding records, then answers one question for anyone who asks: *which of these bind this piece
of work?* It reads the scope indexes, re-reads every candidate record, filters them by the asking
user's own permissions, and resolves status, effective dates and supersession chains in a pure
function. It refuses when it cannot verify. What comes back is a verdict, the decision that
produced it — statement, owner, effective date, evidence, what it replaced — and a resolution
receipt: the deterministic steps that got there, byte-identical if you run it again.

> Built for [Codegeist 2026](https://codegeist2026.devpost.com/), category **Apps for Software
> Teams**, entering the Rovo agents, Atlassian MCP and Teamwork Graph bonus tracks. Atlassian frames
> the Teamwork Graph as organizational memory connecting *"goals, work, people, decisions, and
> outcomes"* — and its object catalog has no Decision type. This app lives in that gap.

**Docs:** [REPO-SPEC](REPO-SPEC.md) (requirements, gaps, build order) ·
[ARCHITECTURE](docs/ARCHITECTURE.md) (the pipeline, with file references) ·
[RESULTS](docs/RESULTS.md) (generated from the run) ·
[EVIDENCE](docs/EVIDENCE.md) (criterion → proof) ·
[DIAGRAMS](docs/DIAGRAMS.md) (six Mermaid diagrams) ·
[SYSTEM CARD](SYSTEM_CARD.md) (boundaries, each with the test that enforces it) ·
[MODEL CARD](docs/MODEL_CARD.md) (what the model may not do) ·
[FEEDBACK](docs/FEEDBACK.md) (what broke, and the defects we found in ourselves) ·
[COMPLIANCE](docs/COMPLIANCE.md) (rule by rule) ·
[RUN GUIDE](docs/RUN-GUIDE.md) (zero to running)

## The problem

Every team has standing decisions — *EU data stays in Frankfurt*, *payments writes go through the
ledger only* — and they live in comment threads and pages nobody re-reads. Developers discover them
in code review. AI agents re-litigate settled questions, because nothing they consult knows the
decision exists.

The demand is measured, not assumed: 93% of developers call source attribution at least somewhat
important for trusting an AI answer (52% say *very*); 44% want prior team decisions as AI context;
6.6% would trust an AI with an important decision — [Stack Overflow Developer Survey
2026](https://survey.stackoverflow.co/2026/).

## Atlassian surfaces used

| Capability | How Standing Orders uses it |
| --- | --- |
| **`jira:issuePanel`** (`so-issue-panel`) | Every decision binding the open issue, newest first, with owner, effective date, evidence link, view-only record JSON and supersession chains. Model drafts render dashed and labelled non-binding. UI Kit native render — no custom resource bundle, no iframe. |
| **`jira:globalPage`** (`so-console`) | The register console: scope counts, review-due filter, CSV export, the audit log with actor and UTC timestamp, the enforcement off switch, diagnostics as data, and a Use-cases tab that runs the seeded scenarios through the real engine — so running one writes genuine audit entries. |
| **`jira:workflowValidator`** (`so-validator`) | Refuses a transition a standing decision binds, naming the decision, its owner and its date. **Function form, not expression form** — the expression form cannot read app storage, so a validator that consults app-owned records has to be a function. |
| **`rovo:agent`** (`so-capture-agent`) | "Decision Recorder" reads a discussion thread and proposes a draft. Its prompt is committed at [`src/agent/capture-prompt.md`](src/agent/capture-prompt.md). Nothing it proposes binds: drafts are written `status: 'draft'` and `confirmDraft()` refuses the app's own actor id. |
| **`rovo:mcp`** (`so-mcp`) | Exposes `check_commitment` to Rovo Studio and any external MCP client. `record-override` is deliberately **not** exposed — asserted by a test — because a remote caller should not be able to grant itself a bypass. One `rovo:mcp` module per app is the platform limit. |
| **`action` × 3** | `check-commitment`, `propose-commitment`, `record-override` — reusable tools other agents can invoke. |
| **`graph:connector`** (`so-graph-mirror`) | Pushes confirmed **site-wide** decisions into the Teamwork Graph as `atlassian:document` objects, readable by the whole workspace — the connector cannot express a project-scoped permission, so scoped decisions stay in the app behind its permission filter. The example team includes one site-wide requirement announced ahead (in force from July 2027), so Rovo Search finds it on a fresh install without it binding any check today. Manifest: `replicatesPermissions: false`, `syncFidelity: upsert`. The **write** path was chosen because it is GA; the TWG read API was still in Preview as of 11 Nov 2026. |
| **`scheduledTrigger`** (`so-mirror-sync`) | Daily reconcile of the mirror against the store. |
| **`llm`** (`so-llm`, Claude) | The only model access, reached through `@forge/llm` from one file. Two advisory jobs: propose a draft, and write one sentence of explanation **after** a `block` has already been decided. No API key, no provider account, no egress outside the platform. |
| **Forge KVS** | The entire persistence layer, imported by [`src/store/store.ts`](src/store/store.ts) alone. The scope index is read with `kvs.get` (strictly consistent) on the check path; `kvs.query` is eventually consistent and is used only for listing views. |

## How it works

```
context ─▶ scope index (kvs.get) ─▶ re-read candidates ─▶ permission filter (asUser)
        ─▶ pure matcher (status · dates · supersession · scope) ─▶ verdict + citation + receipt
        ─▶ [only if block] one explanatory sentence from the record
```

Five callers — the issue panel, the MCP tool, a Rovo agent, the workflow validator and a CI gate —
go through **one** resolver, so the refusal a developer sees in Jira is the refusal a build gets
from `check_commitment`. Trust zones, the full sequence and the corrupt-chain decision table are in
[docs/DIAGRAMS.md](docs/DIAGRAMS.md).

**The model decides nothing.** `core/matcher.ts` and `core/verdict.ts` import nothing from
`@forge/llm`, and [`tests/architecture.spec.ts`](tests/architecture.spec.ts) fails the build if that
changes. That is why the receipts are reproducible.

## Results

**Zero false allows across 15 cases**, scored against hand-authored expectations kept apart from the results. The full table is
[docs/RESULTS.md](docs/RESULTS.md), generated from [`eval_results/latest.json`](eval_results/latest.json)
by [`scripts/render_results_md.mjs`](scripts/render_results_md.mjs) — no figure in this repo is typed
by hand, and CI fails if one is.

| Outcome | Cases | What that means |
| --- | --- | --- |
| `block` | 11 | A decision bound the context, and the citation named it |
| `unavailable` | 2 | Store unreadable, caller unverified — refused rather than guessed |
| `allow` | 1 | Genuinely unconstrained, so the gate is not a blanket refusal |

```
block                  11  ███████████████████████████
unavailable             2  █████
allow                   1  ██
—————————————————————— 14  cases   (+1 determinism check)
```

**At a glance**

- ✅ **Zero false allows** — the one failure this project exists to prevent: a constraint that
  silently stops binding. Asserted by CI's `guarantee` job on every push.
- ✅ **Eight corrupt supersession states all fail closed** — cycles, dangling pointers, draft and
  retired successors, a not-yet-effective replacement, an over-long chain. Each keeps the old
  constraint binding *and* reports the anomaly; there is exactly one path that drops a record.
- ✅ **Receipts reproducible 100/100** — identical verdict, citation and trace over 100 consecutive
  runs, which is only possible because no model sits on the path.
- ✅ **Fail-closed on both unverifiable paths** — an unreadable store and an unverified caller both
  return `unavailable`, never `allow`.
- ✅ **Privacy holds on every surface** — records the asking user cannot see are absent from the
  panel, the register, the audit statements, the diagnostics *and* the receipts; only a count remains.
- ✅ **Supersession cannot corrupt into revocation** — `superseded_by` is written on the *old* record
  after the replacement is already active, so a crash mid-supersession leaves the old constraint in
  force rather than nothing.
- ✅ **The verdict path has no model in it** — enforced by inspecting the import graph, not by policy.
- ⚠️ **Never run on a real Jira site.** Every result above comes from the real resolver, matcher,
  verdict and receipt code against a seeded store with the Forge platform calls *mocked*. The app has
  not been registered, deployed or installed. See
  [Known gaps](docs/FEEDBACK.md#known-gaps--documented-not-hidden).

## Quickstart — no credentials, no Atlassian site

```bash
npm ci         # the exact lockfile CI installs
make check     # typecheck · 218 tests · manifest schema · links · counts · contrast
make dev       # the interface, hot reload → http://localhost:4321
```

Reproduce the numbers:

```bash
make guarantee   # → OK — 15 cases, false allows: 0 , determinism: 100/100 identical
```

It re-runs the benchmark, so it rewrites the run timestamps under `evidence/` and `eval_results/`
(nothing else changes); `git checkout -- evidence eval_results` puts them back.

## For judges and reviewers — 60 seconds

1. `make dev` → `http://localhost:4321`. The **Home** verdict panel shows two checks marked **LIVE**:
   they were just computed in your browser by the shipped `src/core/matcher.ts`, not rendered from a
   fixture. SHIP-4 returns **BLOCK** citing **CMT-0007** — owner Amara Okafor, effective
   **2026-06-21**.
2. **Issue panel** → **Check this work**. Expand the receipt: every deterministic step, including the site-wide requirement dropped as not yet in force. Then press
   **Override** and try to submit without a reason — it is refused. There is no silent path.
3. **Recorded evidence** → open **UC-04**. A failure is injected into the second write of a
   supersession, and the old constraint is still in force afterwards. That is the case a decision
   tool without defined behaviour for broken chains gets wrong — silently.
4. `make guarantee` — the assertion CI makes on every push. Then open
   [`evidence/corrupt-cycle.json`](evidence/corrupt-cycle.json): a supersession cycle keeps **both**
   records binding, because dropping them would silently revoke a constraint and return `allow`.

| | |
| --- | --- |
| <img src="docs/screenshots/issue-panel.png" width="400" alt="The issue panel on SHIP-4: the Jira issue with its three-comment thread on the left; on the right, 3 binding, 2 replaced, 0 drafts, three decision rows with green status rails, and a Check this work button."> | <img src="docs/screenshots/recorded-evidence.png" width="400" alt="Recorded evidence: 8/8 end-to-end use cases, 0 false allows, 15/15 expectations met, 8/8 corrupt states held, 2/2 fail closed, 100/100 receipt determinism, read from the committed artifacts."> |
| **Issue panel** — what binds this work, checked as you | **Recorded evidence** — every figure read from a committed run |
| <img src="docs/screenshots/mcp-check.png" width="400" alt="The MCP check_commitment page: a request with context SHIP-4 and an intent the decision never reads, and the JSON response with verdict block, the citation and the trace."> | <img src="docs/screenshots/how-it-works.png" width="400" alt="How it works: four trust zones — callers, resolver seam, the pure deterministic core highlighted in green, and the model kept advisory only."> |
| **MCP** — the response an agent or CI gate gets | **How it works** — the model sits outside the decision |

These are screenshots of the web build in `web/`, which runs the shipped matcher on the example team.
Installed in Jira, the same surfaces render in Atlassian's UI Kit: same data, same verdicts, same receipts,
native styling.

## Gate a merge or an agent

`check_commitment` answers one question: *does the team already constrain this?*

```jsonc
// tool: check_commitment (MCP)
{
  "target": "repo:payments-api",          // issue key or selector; defaults to the issue being viewed
  "intent": "add an event bus publisher"  // free text, deliberately never read by the decision
}
```

```jsonc
{
  "verdict": "block",
  "bindingCount": 2,
  "citing": {
    "displayId": "CMT-0007",
    "statement": "Payments writes go through the ledger service only.",
    "owner": "<account-id>",
    "effective_from": "2026-06-21",
    "evidence": ["https://your-site.atlassian.net/browse/SHIP-18"]
  },
  "trace": [
    { "step": "context",     "detail": "repo:payments-api @ 2026-11-10" },
    { "step": "index",       "detail": "3 keys → 4 candidate ids" },
    { "step": "permissions", "detail": "4/4 visible" },
    { "step": "binding",     "detail": "<id-1>, <id-2>" },
    { "step": "citation",    "detail": "CMT-0007 (narrowest scope of 2)" }
  ]
}
```

A gate should read `block` as *consult the record first* — the citation names the decision, its
owner, its date and its evidence, and the only legitimate way past it is an override on the record,
with a reason and a name attached. `unavailable` means nothing was verified; a gate that cannot
verify should stop, not proceed.

**The honest boundary:** the check resolves **scope, not meaning.** It tells you what binds a
context. Judging whether a paraphrased action violates a decision's intent is the caller's job, or a
human's.

## Install into a Jira site

Requires a Jira Cloud site; a free [developer site](https://www.atlassian.com/developer) works.

```bash
npm install -g @forge/cli@latest
forge login
forge register                 # first run only — writes the app id into manifest.yml
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

Then **Apps → Standing Orders → Load the example team**: one click seeds a project (SHIP), 20 issues
and 6 standing decisions including 2 supersession chains, with idempotent retries and a one-click
removal. Full procedure and troubleshooting in [docs/RUN-GUIDE.md](docs/RUN-GUIDE.md).

> This path has not been run yet — see the ⚠️ above.

## Roadmap

- **Confluence surfaces** — the same panel on pages and spaces, with space-level scope selectors.
- **Semantic scope** — today a decision's reach is a list of selectors; *anything touching money*
  has to be enumerated. A derived scope resolver would close that.
- **Batched permission probes** — one request per candidate record is fine at seed scale and will
  not hold at thousands of commitments in one scope.
- **Audit on the remaining three mutations** — `discardDraft`, `removeSeedData`, `syncMirrorNow`
  take no actor today, where every other mutation records actor and UTC timestamp.

## Repo layout

```
├── manifest.yml              10 Forge modules: Jira, Rovo, Teamwork Graph, llm
├── src/
│   ├── core/                 pure decision logic — matcher, verdict, selectors, types
│   ├── store/                the only @forge/kvs importer, plus domain writes and the seed
│   ├── actions/              runCheck, the three action modules, the validator, scenarios
│   ├── assist/               the only @forge/llm importer — drafts and explanations
│   ├── connector/            Teamwork Graph mirror
│   ├── agent/                the Rovo agent prompt and icon
│   └── frontend/             UI Kit surfaces and the 22 resolvers
├── tests/                    19 suites, 218 tests — incl. architecture and wiring guards
├── eval_cases/cases.json     expectations, hand-authored and committed before any run
├── eval_results/latest.json  the machine artifact every document is rendered from
├── evidence/                 one replayable receipt per case
├── scripts/                  benchmark render, site build, screenshot capture
├── web/                      the interface — React + Vite + Tailwind, runs the shipped matcher
└── docs/                     architecture, results, evidence, diagrams, compliance, feedback
```

## Feedback

The build was not friction-free. [docs/FEEDBACK.md](docs/FEEDBACK.md) records every platform issue
that cost real time — the Teamwork Graph's missing Decision type, `kvs.query`'s consistency model,
the workflow validator's two forms, a connector field a cast was hiding — and, in the same place,
the four defects we found in our own code, including a test whose name promised *fails closed* while
its assertion did the opposite.

## Rules compliance

- **Forge app using the platform** — 10 modules across Jira, Rovo and Teamwork Graph; Forge KVS is
  the only storage; no external backend.
- **Category** — Apps for Software Teams.
- **Bonus tracks** — Rovo agents ✅, Atlassian MCP ✅, Teamwork Graph ✅, Marketplace ❌ (optional;
  only one bonus prize is winnable per submission).
- **Originality** — first commit 2026-11-08, inside the submission period that opened Oct 27.
- **Third-party material** — none bundled; the single icon is original. See
  [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **English** — all materials.
- **Judge install link** ❌ and **demo video** ❌ — outstanding; tracked in
  [REPO-SPEC.md](REPO-SPEC.md) §2.5 as G1 and G2.

Rule-by-rule with evidence: [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## Documentation map

| Document | What it covers |
| --- | --- |
| **[REPO-SPEC.md](REPO-SPEC.md)** | The contract with itself: every requirement lifted verbatim, its status, the file manifest, and the ranked gap list that is the build order |
| **[PRIVACY.md](PRIVACY.md)** · **[TERMS.md](TERMS.md)** | What the app stores (decision records, the audit log, Atlassian account IDs — no names or emails), that nothing leaves Atlassian, and the terms it is offered under |
| **[SYSTEM_CARD.md](SYSTEM_CARD.md)** | The agent's identity and nine hard boundaries, each with the code and the test that enforces it, plus seven real limitations |
| **[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)** | Licence hygiene — every dependency, and proof nothing binary is bundled |
| **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** | The check pipeline, failure contract, supersession, model containment, KVS layout, layering |
| **[docs/RESULTS.md](docs/RESULTS.md)** | Generated. Expected vs got for all 15 cases, the metrics, the outcome mix |
| **[docs/EVIDENCE.md](docs/EVIDENCE.md)** | Each judging criterion mapped to the file, command or run that proves it, plus the 60-second tour |
| **[docs/DIAGRAMS.md](docs/DIAGRAMS.md)** | Trust zones, the check sequence, record lifecycle, the corrupt-chain decision table, module map, write path |
| **[docs/MODEL_CARD.md](docs/MODEL_CARD.md)** | Per-role model use, what is forbidden and the mechanism that makes it impossible |
| **[docs/COMPLIANCE.md](docs/COMPLIANCE.md)** | Rule by rule, with a closing section on what a reviewer should distrust |
| **[docs/FEEDBACK.md](docs/FEEDBACK.md)** | Platform findings, our own defects, tooling friction, known gaps |
| **[docs/RUN-GUIDE.md](docs/RUN-GUIDE.md)** | Prerequisites, the zero-key path, the Jira path, costs, troubleshooting |
| **[docs/EVALUATION.md](docs/EVALUATION.md)** | Test inventory, the adversarial corpus, scenario walkthroughs |
| **[docs/COMPETITION.md](docs/COMPETITION.md)** | The brief of record — dates, judging weights, bonus tracks, rules, quoted |
| **[docs/DESIGN.md](docs/DESIGN.md)** | The design system: surfaces, the four panel states, colour, accessibility |
| **[docs/RECORDS.md](docs/RECORDS.md)** | Running ledger of gates, reviews and decisions |
| **[evidence/README.md](evidence/README.md)** | What each receipt proves, and how to verify it independently |

## License

Apache-2.0 — see [LICENSE](LICENSE).
