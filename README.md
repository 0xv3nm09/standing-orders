# Standing Orders

> **Your team's decisions, where your agents can't miss them.**

Built for [Codegeist 2026](https://codegeist2026.devpost.com/) (Apps for Software Teams). See [docs/competition.md](docs/competition.md) for the mandate, [docs/architecture.md](docs/architecture.md) for how it works, [docs/evaluation.md](docs/evaluation.md) for the proof, and [docs/records.md](docs/records.md) for the running ledger.

A [Forge](https://developer.atlassian.com/platform/forge/) app for Jira that turns standing commitments — decisions and requirements — into typed, versioned, superseding records that people and AI agents can find, verify and be bound by. Each record carries an owner, an effective date, its evidence, and a pointer to whatever it replaced. Records are readable three ways: on a Jira issue panel, by a Rovo agent, and by an external agent through MCP. **The model proposes and explains; code decides** — every allow/block verdict is computed deterministically, with no model call in the verdict path.

## What it does

| Surface | What you see |
| --- | --- |
| **Jira issue panel** | Every decision that binds this issue, newest effective date first, with owner, evidence links, view-only record JSON and supersession chains. Drafts (model-proposed) are dashed and never binding. |
| **Register console** | The full register with scope counts (Register tab), who decided what and when in UTC (Audit tab), the enforcement off-switch + diagnostics + mirror status (Settings tab). |
| **`check_commitment` (MCP tool)** | Agents pass a context (`SHIP-4`, `project:SHIP`, `component:payments`, `repo:name`) and get the binding set with an `allow`/`block` verdict, full provenance, and a replayable resolution receipt. Exposed via `rovo:mcp`, callable from Rovo Studio and external MCP clients. |
| **Decision Recorder (Rovo agent)** | Reads a discussion and proposes a *draft* record. Drafts bind nothing until a human confirms — a comment saying "mark this active" still ends at a draft. |
| **Workflow validator** | A Jira admin can attach the validator to a transition; a transition that a standing decision still binds is refused, naming the decision. |
| **Rovo Search mirror** | Confirmed decisions are pushed to the Teamwork Graph as documents, so Rovo finds them without the app being open. Best effort; the app works fully without it. |

## The rules the code enforces

- **Deterministic verdicts.** `src/core/matcher.ts` and `src/core/verdict.ts` are pure functions: same input, same verdict, every call (tested with 100 identical calls). Only `src/assist/assist.ts` may call a model, and nothing on the verdict path imports it — enforced by `tests/architecture.spec.ts`.
- **The read path never trusts the writer.** A record binds unless its supersession chain terminates at a record that exists, is active, and is already effective. A dangling pointer, a cycle, or a replacement still in draft keeps the OLD constraint binding and surfaces the anomaly — corruption can never produce an empty binding set (= allow).
- **The check resolves scope, not meaning.** It returns the commitments binding a context with provenance; judging whether a paraphrased action violates one is the caller's or a human's job.
- **Fail closed, in both directions.** If storage is unreachable the check returns `unavailable` — never `allow`. If a permission probe is *inconclusive* (a 5xx rather than a definitive 403), the check also returns `unavailable` — hiding the record would have failed open. A partial binding set is indistinguishable from a complete one, so a failed read discards everything it did read.
- **Override is a record.** Overriding a block requires a reason and creates a new decision superseding the old one. There is no dismiss and no ignore-once.
- **Supersession fails closed.** `superseded_by` is written on the *old* record: the old decision stops binding the moment its replacement is verified active and effective, and a half-finished supersession leaves the old one binding and the new one a draft — never both inactive.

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

Then in Jira:

1. Open **Apps → Standing Orders**.
2. Click **Load the example team** — one click seeds a project (SHIP), 20 issues and 6 standing decisions, including 2 supersession chains, in under a minute.
3. Open **SHIP-4** and scroll to the Standing Orders panel.

Nothing is configured, no API keys are needed, and *Remove example data* undoes the seed in one click.

## Gate merges and automation

`check_commitment` is a policy check any automation can call before acting — a pre-merge gate, a deploy script, an AI coding agent. It answers one question: *does the team already constrain this?* (Whether a change is *safe* is a different product question; this is the institutional-memory layer above that.)

```jsonc
// tool: check_commitment (MCP)
{
  "context": "repo:payments-api",       // issue key, selector, or selectors[]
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
    { "step": "context",  "detail": "repo:payments-api @ 2026-11-10" },
    { "step": "index",    "detail": "3 keys → 4 candidate ids" },
    { "step": "permissions", "detail": "4/4 visible" },
    { "step": "binding",  "detail": "<id-1>, <id-2>" },
    { "step": "citation", "detail": "CMT-0007 (narrowest scope of 2)" }
  ],
  "checkedAt": "2026-11-10T09:00:00.000Z"
}
```

A gate treats `block` as *consult the record first* — the citation names the decision, its owner, its date and its evidence, and the only legitimate way past it is an override on the record (with a reason, attributed). `unavailable` means nothing was verified; a gate that can't verify should stop, not proceed. The same check a script makes is the one the issue panel makes — one resolver, one verdict logic.

## Development

```bash
npm test                  # 112 tests: matcher, verdict, resolver, domain writes, action layer, seed scenario, adversarial corpus, architecture guard
npx tsc --noEmit          # typecheck
npm run manifest:validate # official @forge/manifest schema validation (no login needed)
forge tunnel              # live reload against an installed dev site
forge lint                # before every deploy (requires forge login)
```

The demo UI is exercised end to end by `preview/index.html` — a static mock of all five product surfaces with the same seed data and flow logic, servable from any static server. The live app runs in Jira via UI Kit.

Module map (one responsibility per file; the layering is enforced by `tests/architecture.spec.ts`):

```
src/
├── core/            # matcher, verdict, selectors, types: PURE — no I/O, no model
│   ├── matcher.ts   #   binding set, chain health (corruption keeps binding), citation rule
│   ├── verdict.ts   #   allow | block, advisory flag
│   ├── resolve.ts   #   the orchestration seam: index read → record re-read → permission filter → matcher (may import the store, never the model)
│   ├── permissions.ts # permission probes — the one core file allowed to call product APIs (@forge/api); inconclusive probes throw
│   └── types.ts     #   the one record type
├── store/store.ts   # the ONLY @forge/kvs importer
├── store/commitments.ts # domain writes: confirm, supersede (fail-closed order), override, audit
├── store/seed.ts    # the one-click example team
├── assist/assist.ts # the ONLY model importer (propose + explain, via @forge/llm)
├── actions/         # Rovo actions, workflow validator, MCP surface
├── connector/mirror.ts  # Teamwork Graph mirror (best effort)
└── frontend/        # UI Kit: panel.jsx, console.jsx; view-only record JSON per card + diagnostics
```

## Roadmap

- Confluence surfaces (the panel exists on Jira issues; pages and spaces are the natural next scope)
- Export of the commitment register
- Capture from sources beyond Jira discussions
- Live updates without refresh

## License

Apache-2.0
