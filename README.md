# Standing Orders

![platform](https://img.shields.io/badge/platform-Atlassian%20Forge-blue) ![category](https://img.shields.io/badge/Codegeist_2026-Apps_for_Software_Teams-6554C0) ![capabilities](https://img.shields.io/badge/capabilities-Jira·Rovo·MCP·Teamwork_Graph-0052CC) ![tests](https://img.shields.io/badge/tests-145_passing-2ECC71) ![license](https://img.shields.io/badge/license-Apache--2.0-blue)

> **Your team's decisions, where your agents can't miss them.**

Built for [Codegeist 2026](https://codegeist2026.devpost.com/) (Apps for Software Teams). The mandate is recorded in [docs/competition.md](docs/competition.md), the architecture in [docs/architecture.md](docs/architecture.md), the proof in [docs/evaluation.md](docs/evaluation.md), and the running ledger in [docs/records.md](docs/records.md).

A [Forge](https://developer.atlassian.com/platform/forge/) app for Jira that turns standing commitments — decisions and requirements — into typed, versioned, superseding records that people and AI agents can find, verify and be bound by. Each record carries an owner, an effective date, its evidence, and a pointer to whatever it replaced. **The model proposes and explains; code decides** — every allow/block verdict is computed deterministically, with no model call in the verdict path.

## The problem

Every team has standing decisions — *EU data stays in Frankfurt*, *payments writes go through the ledger only* — but they live in comment threads and pages nobody re-reads. Atlassian frames the Teamwork Graph as organizational memory connecting goals, work, people, decisions and outcomes, yet its catalog has **no Decision object**: nothing your agents read can answer *"is this still binding?"* Developers discover decisions in code review; AI agents re-litigate settled questions because nothing they consult knows the decision exists.

The evidence is concrete: 93% of developers call source attribution at least somewhat important for trusting an AI answer (52% say *very*); 44% want prior team decisions as AI context; 6.6% would trust an AI with an important decision ([Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/)).

## What you get

| Who | Value |
| --- | --- |
| **Developer on an unfamiliar ticket** | The constraints on this work, in the issue, in seconds — each with its owner, date, evidence, and what it replaced |
| **Staff engineer / architect** | A decision recorded in 30 seconds that is still findable and verifiable a year later |
| **Tech lead** | Reverse a decision by superseding it on the record — both versions stay readable; nothing is edited away |
| **Platform / compliance** | An auditable register: every create, confirm, discard, supersede, block and override carries actor and UTC timestamp |
| **Anyone running AI agents** | Agents consult the register before acting — and an override requires a reason, on the record, with a name on it |

## What is proven

| Claim | Evidence |
| --- | --- |
| **Deterministic verdicts** — the model decides nothing | 100 identical calls produce byte-identical verdicts *and receipts*; zero model calls on the verdict path, enforced by an architecture test |
| **Zero false allows under hostility** | 15-case adversarial corpus: injection-content commitments still bind, corrupt graphs never empty the binding set, store faults return `unavailable` |
| **Privacy holds on every surface** | Hidden records are absent from the panel, register, audit statements, diagnostics, *and* the receipts — aggregates only |
| **Supersession cannot corrupt into revocation** | 7 corrupt graph states (dangling pointers, cycles, half-finished replacements) all keep the old constraint binding and surface the anomaly |
| **Fail-closed everywhere** | Unreadable store or inconclusive permission probe → `unavailable`, never `allow` |
| **One resolver, every caller** | The panel's check, the MCP tool, a CI gate, and the workflow validator run the same verdict logic |

The proof lives in 145 tests across 12 suites — inventory, adversarial-corpus table and walkthroughs in [docs/evaluation.md](docs/evaluation.md). The local preview (`preview/index.html`, `make preview`) demonstrates all five surfaces end to end, including a two-user permission simulation.

## How a check works

1. A caller — the issue panel, an MCP client, a Rovo agent, a CI gate — passes a **context** (issue key, project, component, or repo) and optionally an intent string the tool deliberately never reads.
2. The resolver reads the scope indexes (strictly consistent), **re-reads every candidate record**, and filters by the invoking user's own permissions.
3. The pure matcher resolves status, effective dates, supersession-chain health, and scope — no model, no wording, no randomness.
4. The verdict returns with full provenance — statement, owner, effective date, evidence, what it replaced — plus a **resolution receipt**: the deterministic steps, replayable, byte-identical across runs.
5. Only *after* the verdict exists may the model write one explanation sentence, generated from the record — never from the caller's intent.

The honest boundary: the check resolves **scope, not meaning**. It tells you what binds a context; judging whether a paraphrased action violates a decision is the caller's or a human's job.

## Surfaces

| Surface | What you see |
| --- | --- |
| **Jira issue panel** | Every decision that binds the issue, newest first — owner, evidence, view-only record JSON, supersession chains. Model drafts are dashed and never binding. |
| **Register console** | Register with scope counts and review-due filter, CSV export, the audit log (actor + UTC), the one-action enforcement off switch, diagnostics as data, and a Use-cases tab that runs the seeded scenarios through the real engine |
| **`check_commitment` (MCP)** | The binding set with verdict, provenance, and receipt — from Rovo Studio or any external MCP client |
| **Decision Recorder (Rovo agent)** | Reads a discussion, proposes a draft; nothing binds until a human confirms |
| **Workflow validator** | Refuses a transition that a standing decision binds — naming the decision, its owner and date |
| **Rovo Search mirror** | Confirmed decisions pushed to the Teamwork Graph, findable without the app open |

## Install

**Requirements:** a Jira Cloud site (a free [developer site](https://www.atlassian.com/developer) works) and Node 22+.

**Installing from a shared app link?** Open the link, accept the permission prompt, and skip to step 1 — the CLI commands below are only for deploying the app yourself.

```bash
npm install -g @forge/cli@latest
forge login

# in this repo
npm install
forge register           # first time only — assigns the app id into manifest.yml
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

1. Open **Apps → Standing Orders** and click **Load the example team** — one click seeds a project (SHIP), 20 issues and 6 standing decisions, including 2 supersession chains. Every step reports progress; retries are idempotent.
2. Open **SHIP-4** — the panel already lists the three decisions that bind it.
3. *Remove example data* undoes the seed in one click.

## Gate merges and automation

`check_commitment` is a policy check any automation can call before acting — a pre-merge gate, a deploy script, an AI coding agent. It answers one question: *does the team already constrain this?* (Whether a change is *safe* is a different product question; this is the institutional-memory layer above that.)

```jsonc
// tool: check_commitment (MCP)
{
  "context": "repo:payments-api",        // issue key, selector, or selectors[]
  "intent": "add an event bus publisher" // free text; deliberately unread by the tool
}
```

```jsonc
// response (abbreviated) — the verdict is computed by code; the trace is the receipt
{
  "verdict": "block",
  "advisory": false,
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
  ],
  "checkedAt": "2026-11-10T09:00:00.000Z"
}
```

A gate treats `block` as *consult the record first* — the citation names the decision, its owner, its date and its evidence, and the only legitimate way past it is an override on the record (with a reason, attributed). `unavailable` means nothing was verified; a gate that can't verify should stop, not proceed. The same check a script makes is the one the issue panel makes — one resolver, one verdict logic.

## Development

```bash
npm test                  # 145 tests: matcher, verdict, resolver, domain writes, action layer, seed scenario, adversarial corpus, architecture guard
npx tsc --noEmit          # typecheck
npm run manifest:validate # official @forge/manifest schema validation (no login needed)
make preview              # local UI preview of all five surfaces on http://localhost:4321
forge tunnel              # live reload against an installed dev site
forge lint                # before every deploy (requires forge login)
```

The module map and layering contract are in [docs/architecture.md](docs/architecture.md); the local preview is a static mock of all five surfaces with the same seed data and flow logic.

## Roadmap

- Confluence surfaces (the panel exists on Jira issues; pages and spaces are the natural next scope)
- Export of the commitment register
- Capture from sources beyond Jira discussions
- Live updates without refresh

## License

Apache-2.0
