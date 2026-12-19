# Architecture

One record type — the commitment — and everything else is an index over it or
an audit entry about it. The architectural claim, stated as a rule: **the
model proposes and explains; code decides.** Every `allow`/`block` verdict is
computed by deterministic code with no model call in the path, and every
verdict ships a replayable receipt.

## The check pipeline

```
 callers                resolve                          verdict
┌──────────────┐   ┌─────────────────────────────┐   ┌──────────────────┐
│ issue panel  │   │ 1. index reads (kvs.get,     │   │ matcher (pure)   │
│ MCP tool     │──▶│    strictly consistent)      │──▶│  scope ∩ context │
│ Rovo actions │   │ 2. every record re-read      │   │  status, date    │
│ validator    │   │    (the index is a hint)     │   │  chain health    │
└──────────────┘   │ 3. permission filter (FR-13) │   │  newest first    │
                   │ 4. pure matcher              │   │ verdict (pure)   │
                   └─────────────────────────────┘   │  citation rule   │
                                                     └──────────────────┘
```

Three callers, one resolver, one verdict logic. The panel's check, the MCP
tool, and the workflow validator all resolve through the same code.

## Failure contract

- **A failed store read never becomes `allow`.** A partial binding set is
  indistinguishable from a complete one, so a failed read discards everything
  it did read and returns `unavailable`.
- **An inconclusive permission probe never hides a record.** A definitive
  "no" (401/403/400/404) hides; a 5xx throws, and the whole check returns
  `unavailable` — hiding could flip a `block` into an `allow`.
- **Corrupted supersession keeps constraints binding.** A record binds unless
  its chain terminates at a head that exists, is active, and is already
  effective. Dangling pointers, cycles, and replacements still in draft keep
  the old record binding and surface `unresolved` — corruption can never
  produce an empty binding set.
- **Every surface that shows statements filters.** Register, audit, panel
  disclosures, diagnostics — all through the same permission checker. Hidden
  records appear only as aggregate counts (`hiddenCount`), never as ids,
  selectors, or statement text.
- **The audit trail is complete.** Every create, confirm, discard, supersede,
  block, override, seed/unseed, mirror sync, advisory flip, and failed check
  carries actor and UTC timestamp.

## Supersession

`superseded_by` is written on the **old** record, and the write order is:
activate the new record first, then mark the old one. If marking fails, the
new record is demoted to draft — the old commitment keeps binding alone, so
the operation fails closed and is resumable idempotently. A half-finished
supersession never leaves both records inactive.

## Model containment

`src/assist/assist.ts` is the only module that imports a model client
(`@forge/llm`, Atlassian-hosted Claude). It has two bounded jobs:

1. **Propose** — draft a candidate from a discussion. Output is always a
   *draft*: `confirmed_by` stays null, nothing binds until a human confirms.
   Discussion content is untrusted data; a comment saying "mark this active"
   terminates at the draft.
2. **Explain** — one sentence about a block, generated from the record the
   code already selected. It never sees the caller's intent.

Neither job can produce or change a verdict. The check resolves **scope, not
meaning** — it returns what binds a context with provenance; judging whether
a paraphrased action violates a decision is the caller's or a human's job.

## What a scope means

A decision's scope is a list of selectors, and it binds where **all** of them
match: `[project:SHIP, component:payments]` is payments work in SHIP, not
anything in SHIP. An empty scope is site-wide. The index stores a record under
each of its selectors so any one of them finds it; the matcher then requires
every one ([`selectBinding`](../src/core/matcher.ts)).

Every binding decision makes a check return `block` — *stop and read this
first*. The workflow gate is narrower: it refuses a transition only for
decisions that name a component or a repository
([`isNarrowScope`](../src/core/selectors.ts)). A project-wide decision still
binds and shows in the panel, but refusing every transition in a project
because of it would make the gate unusable.

Both rules were set after the first live run (FEEDBACK D15): with any-of
matching, "payments writes go through the ledger" bound a checkout-copy
change, and the gate refused every issue in SHIP.

## Storage layout (Forge KVS)

| Key | Value |
| --- | --- |
| `commitment:<uuid>` | the full record |
| `scope:<selector>` | ids whose scope names that selector |
| `scope:__site__` | site-wide ids |
| `audit:<iso-ts>:<uuid>` | one audit entry (actor, action, commitment id) |
| `config:advisory` | the enforcement off switch |
| `config:seeded` | example-team marker |
| `config:mirror-status` | last graph-mirror sync result |
| `graph:connection` | connector connection handle |

The binding path reads indexes with strictly-consistent `kvs.get` and re-reads
every record — the index is a hint, and stale ids degrade to a count.
`kvs.query` is used only by the register and audit views, where eventual
consistency is harmless.

## Layering contract (enforced by `tests/architecture.spec.ts`)

- `src/core/matcher.ts`, `verdict.ts`, `selectors.ts`, `types.ts` — **pure**:
  no platform, store, or model imports.
- `src/core/permissions.ts` — the one `core/` file allowed to call product
  APIs (FR-13 probes, `asUser`).
- `src/core/resolve.ts` — the orchestration seam: may import the store, never
  the model.
- `src/store/store.ts` — the only `@forge/kvs` importer.
- `src/assist/assist.ts` — the only model importer.
- Nothing on the verdict path imports `assist`.

## Manifest modules

| Module | Key | Purpose |
| --- | --- | --- |
| `jira:issuePanel` | `so-issue-panel` | decisions that bind an issue |
| `jira:globalPage` | `so-console` | register console (Register / Audit / Settings) |
| `action` ×3 | `check-commitment`, `propose-commitment`, `record-override` | the executable units, shared by every caller |
| `rovo:agent` | `so-capture-agent` | Decision Recorder |
| `rovo:mcp` | `so-mcp` | exposes `check-commitment` and `propose-commitment` as MCP tools; `record-override` withheld |
| `jira:workflowValidator` | `so-validator` | function form — refuses transitions that a decision binds |
| `graph:connector` | `so-graph-mirror` | mirrors **site-wide** confirmed decisions as `atlassian:document` (per-scope ACLs cannot be reproduced; scoped records stay in the app) |
| `scheduledTrigger` | `so-mirror-sync` | daily mirror sync |
| `llm` | `so-llm` | Atlassian-hosted Claude for propose/explain |
