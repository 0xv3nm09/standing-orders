# Diagrams

Mermaid, so they render on GitHub with no build step. Each is preceded by the claim it supports.

1. [Trust zones](#1-trust-zones) — what can talk to what, and where the model is not allowed
2. [The check pipeline](#2-the-check-pipeline) — how a context becomes a verdict and a receipt
3. [Record lifecycle](#3-record-lifecycle) — the only ways a record starts and stops binding
4. [Corrupt-chain decision table](#4-corrupt-chain-decision-table) — why no graph state empties the binding set
5. [Module map](#5-module-map) — which Forge module serves which caller, through one resolver
6. [The write path](#6-the-write-path) — how a decision gets recorded, and why supersession cannot half-commit

---

## 1. Trust zones

The claim: **the model sits outside the decision**, and a record the asking user cannot see never
reaches them. The zones are ownership and trust boundaries, not deployment units — everything here
runs inside Forge, so there is no network egress of our own to draw. Note that Zone 3 has exactly
one inbound edge, from Zone 2, and no outbound edge back into it.

```mermaid
flowchart LR
  subgraph Z0["Zone 0 · Callers (untrusted input)"]
    PANEL["Jira issue panel<br/>@forge/react · UI Kit native"]
    CONSOLE["Register console<br/>globalPage · 3 tabs + use-cases"]
    MCPC["External MCP client<br/>Rovo Studio, CI gate, coding agent"]
    AGENT["Decision Recorder<br/>rovo:agent · so-capture-agent"]
    WF["Workflow validator<br/>function form — expression form<br/>cannot read app storage"]
  end

  subgraph Z1["Zone 1 · Resolver seam (trusted, our code)"]
    RES["src/frontend/resolver.ts<br/>22 resolvers · actor(ctx) from Forge context"]
    ACT["src/actions/check-core.ts<br/>runCheck · toReceipt"]
  end

  subgraph Z2["Zone 2 · Deterministic core (pure, no I/O)"]
    MATCH["core/matcher.ts<br/>selectBinding · pickCitation<br/>MAX_CHAIN_HOPS = 10"]
    VERD["core/verdict.ts<br/>verdictFor — allow | block | unavailable"]
  end

  subgraph Z25["Zone 2b · Platform seams"]
    STORE["store/store.ts<br/>the ONLY @forge/kvs importer<br/>scope index read with kvs.get"]
    PERM["core/permissions.ts<br/>asUser probe per candidate<br/>5xx → throws → unavailable"]
  end

  subgraph Z3["Zone 3 · Model (advisory only, never consulted on a verdict)"]
    LLM["assist/assist.ts<br/>the ONLY @forge/llm importer<br/>proposeDraft · explainBlock"]
  end

  subgraph Z4["Zone 4 · Outbound mirror"]
    GRAPH["connector/mirror.ts<br/>graph:connector → atlassian:document<br/>confirmed records only"]
  end

  PANEL --> RES
  CONSOLE --> RES
  MCPC --> ACT
  AGENT --> ACT
  WF --> ACT
  RES --> ACT
  ACT --> STORE
  ACT --> PERM
  ACT --> MATCH
  MATCH --> VERD
  VERD -. "only if verdict == block" .-> LLM
  RES -. "draft proposal, human confirms" .-> LLM
  STORE --> GRAPH

  classDef model fill:#2b1d3a,stroke:#9d7bd8,color:#e7dcff
  classDef pure fill:#102a1e,stroke:#4ec9a0,color:#d6ffee
  class LLM model
  class MATCH,VERD pure
```

**What this tells you:** every caller converges on one resolver, the verdict is computed in a zone
with no I/O at all, and the only two edges into the model zone are dotted — one reachable solely
after a `block` has already been decided, the other producing a draft that a human must confirm.
`tests/architecture.spec.ts` asserts this shape against the import graph, so a new edge fails CI.

---

## 2. The check pipeline

The claim: a verdict is a function of records, context and date — nothing else. The receipt is the
same sequence, serialised. Note step 3: candidates are **re-read** individually with `kvs.get`
rather than trusted from the index, because `kvs.query` is eventually consistent and a stale
membership list on this path would be a silent false allow.

```mermaid
sequenceDiagram
  autonumber
  participant C as Caller (panel · MCP · agent · validator)
  participant A as check-core.runCheck
  participant S as store.ts (Forge KVS)
  participant P as permissions.ts (asUser)
  participant M as matcher.ts (pure)
  participant V as verdict.ts (pure)
  participant L as assist.ts (model)

  C->>A: context (issue key | selectors) + intent (never read)
  alt no verified accountId
    A-->>C: unavailable · reason bad_request
    Note over A: audit: check-failed · identity_unverified<br/>never allow
  end
  A->>S: readScopeIndex(scope:*) — kvs.get, strictly consistent
  alt index read throws
    S-->>A: error
    A-->>C: unavailable · reason store_read_failed
  end
  S-->>A: candidate ids
  A->>S: getCommitment(id) for each — re-read, not trusted from the index
  A->>P: canSee(record) per candidate
  alt probe inconclusive (5xx)
    P-->>A: PermissionProbeError
    A-->>C: unavailable
  end
  P-->>A: visible set (+ hiddenCount, a number only)
  A->>M: selectBinding(visible, {selectors, onDate})
  M-->>A: {binding, unresolved, dropped}
  A->>V: verdictFor(binding, advisory)
  V-->>A: allow | block + citation (narrowest scope wins)
  A-->>C: verdict + provenance + receipt (8 trace steps)
  opt verdict == block, and only then
    C->>L: explainBlock(citedRecord)
    L-->>C: one sentence, generated from the record
  end
```

**What this tells you:** there are four places this pipeline can refuse and none where it can guess.
Every arrow into the model is after the verdict exists. The eight trace steps in the receipt are
these numbered steps.

---

## 3. Record lifecycle

The claim: a record's binding force changes only through explicit, audited transitions, and the app
cannot perform the one that matters. `confirmDraft` refuses `APP_ACTOR`, so the promotion from
draft to active always carries a human account id.

```mermaid
stateDiagram-v2
  [*] --> draft: createCommitment(..., 'draft')<br/>by a human OR by the Rovo agent
  draft --> active: confirmDraft(id, humanAccountId)<br/>refuses APP_ACTOR
  draft --> [*]: discardDraft (G7: unaudited today)
  active --> superseded: supersedeCommitment()<br/>new active written FIRST,<br/>then superseded_by set on the OLD record
  active --> retired: retire — stops binding, stays readable
  superseded --> [*]: never deleted — readable forever
  retired --> [*]: never deleted — readable forever

  note right of draft
    A draft never binds.
    Shown dashed in the panel,
    labelled non-binding.
  end note
  note right of superseded
    Still readable. If its successor
    is missing, draft, retired or
    not yet effective, the record
    KEEPS binding and is reported
    unresolved — see diagram 4.
  end note
```

**What this tells you:** nothing is ever edited away, and the write order is deliberate. Because
`superseded_by` lands on the old record only after the replacement is active, a crash between the
two writes leaves the old constraint in force — the safe direction.

---

## 4. Corrupt-chain decision table

The claim this repo exists to defend: **no supersession graph state empties the binding set.** The
dangerous bug is not a crash, it is a constraint that quietly stops binding, because an empty
binding set returns `allow`. These eight states are permanent benchmark cases; CI fails if any one
of them starts returning `allow`.

```mermaid
flowchart TD
  START["Record A is marked superseded_by = B"] --> Q1{"Does B exist?"}
  Q1 -->|no · dangling| KEEP1["A KEEPS binding<br/>unresolved += A"]
  Q1 -->|yes| Q2{"Is B active?"}
  Q2 -->|"draft"| KEEP2["A KEEPS binding<br/>unresolved += A"]
  Q2 -->|"retired"| KEEP3["A KEEPS binding<br/>unresolved += A"]
  Q2 -->|yes| Q3{"Is B effective<br/>on or before today?"}
  Q3 -->|"not yet"| KEEP4["A KEEPS binding<br/>no gap window opens"]
  Q3 -->|yes| Q4{"Does the walk revisit<br/>a record, or exceed<br/>MAX_CHAIN_HOPS = 10?"}
  Q4 -->|"cycle"| KEEP5["BOTH keep binding<br/>unresolved += both"]
  Q4 -->|"too long"| KEEP6["chain head binds<br/>unresolved += 2"]
  Q4 -->|no| DROP["A is dropped — B binds<br/>the ONLY path that drops A"]

  classDef safe fill:#102a1e,stroke:#4ec9a0,color:#d6ffee
  classDef clean fill:#0f1e30,stroke:#5b8cff,color:#dbe7ff
  class KEEP1,KEEP2,KEEP3,KEEP4,KEEP5,KEEP6 safe
  class DROP clean
```

**What this tells you:** there is exactly one path to dropping a record — a healthy, active,
currently-effective, acyclic replacement — and six paths that keep it binding while flagging the
anomaly. Every leaf is a row in [`RESULTS.md`](RESULTS.md) §Supersession invariants and a file in
[`../evidence/`](../evidence/).

---

## 5. Module map

The claim: five product surfaces and one decision. The point of the diagram is the convergence — if
each surface had its own logic, the panel and the CI gate could disagree about the same question.

```mermaid
flowchart LR
  subgraph JIRA["Jira"]
    M1["jira:issuePanel<br/>so-issue-panel"]
    M2["jira:globalPage<br/>so-console"]
    M3["jira:workflowValidator<br/>so-validator · function form"]
  end
  subgraph ROVO["Rovo"]
    M4["rovo:agent<br/>so-capture-agent"]
    M5["rovo:mcp<br/>so-mcp · check-commitment, propose-commitment<br/>(record-override withheld)"]
    M6["action ×3<br/>check · propose · override"]
  end
  subgraph TWG["Teamwork Graph"]
    M7["graph:connector<br/>so-graph-mirror"]
    M8["scheduledTrigger<br/>so-mirror-sync · daily"]
  end
  subgraph PLAT["Platform"]
    M9["llm<br/>so-llm · claude"]
  end

  ONE["ONE resolver<br/>core/resolve.ts → matcher → verdict"]

  M1 --> ONE
  M2 --> ONE
  M3 --> ONE
  M4 --> M6 --> ONE
  M5 --> ONE
  ONE --> KVS["Forge KVS<br/>store/store.ts"]
  KVS --> M7
  M8 --> M7
  ONE -. "block only" .-> M9

  classDef hub fill:#1a1733,stroke:#9d7bd8,color:#eee6ff,font-weight:bold
  class ONE hub
```

**What this tells you:** the issue panel, the MCP tool, the Rovo agent and the workflow validator
reach the same verdict logic, so a refusal a developer sees in Jira is the refusal a CI gate gets
from `check-commitment`. The dotted edge is the model's only reachable entry.

---

## 6. The write path

The claim: supersession cannot half-commit into revocation. The order of the two writes is the
mechanism, and the compensating action on failure is the backstop.

```mermaid
sequenceDiagram
  autonumber
  participant U as Human (a named account)
  participant W as store/commitments.ts
  participant K as Forge KVS
  participant X as Scope index
  participant AU as Audit log

  U->>W: supersedeCommitment(oldId, newInput, actor)
  W->>W: validateInput — statement ≤ 280 chars, scope selectors well-formed
  W->>K: putCommitment(new, status 'active', supersedes = oldId)
  Note over W,K: the replacement becomes binding FIRST
  W->>X: addToScopeIndex(new.scope, new.id)
  W->>K: putCommitment(old, status 'superseded', superseded_by = new.id)
  Note over W,K: only now does the old record stop binding
  alt the second write fails
    W->>K: demote new back to 'draft'
    W-->>U: SupersessionIncompleteError + resume hint
    Note over W: the OLD constraint is still in force.<br/>Nothing was silently revoked.
  end
  W->>AU: append — action, actor, UTC timestamp, both ids
  AU-->>U: visible in the console Audit tab
```

**What this tells you:** at no instant between the two writes is the scope unconstrained. A failure
after step 3 leaves two active records — strictly more binding, not less — and a failure of step 5
is compensated by demoting the replacement, which is the fail-closed direction. The audit entry is
written last, so an entry in the log implies the transition completed.
