# System card — Standing Orders

Standing Orders contains one agent and one model call. Neither can make a binding record and
neither can decide a verdict. This document states those boundaries and, for each, the code that
enforces it — because a boundary that exists only in a prompt is not a boundary.

## Identity

| | |
| --- | --- |
| **Agent** | Decision Recorder (`rovo:agent`, key `so-capture-agent`) |
| **Where it runs** | Rovo Chat inside the customer's Atlassian site |
| **Prompt** | [`src/agent/capture-prompt.md`](src/agent/capture-prompt.md) — committed, reviewable, not generated |
| **Tools it may call** | `check-commitment`, `propose-commitment`, `record-override` (the three `action` modules in `manifest.yml`) |
| **Model** | configured via the `llm` module (`so-llm`, Claude), reached only through `@forge/llm` |

## Hard boundaries

| # | Boundary | Enforced by | Test |
| --- | --- | --- | --- |
| B1 | **The agent cannot create a binding record.** Anything it proposes is written with `status: 'draft'`, and a draft never enters a binding set. | `createCommitment(input, actor, status)` — the agent path passes `'draft'`; the matcher filters on `status === 'active'` | `tests/commitments.spec.ts`, `tests/matcher.spec.ts` |
| B2 | **The app can never confirm its own draft.** A human account id is required to promote a draft. | `confirmDraft()` refuses when the actor is `APP_ACTOR` | `tests/commitments.spec.ts` |
| B3 | **No model call on the verdict path.** The verdict is a pure function of the records and the context. | `src/core/matcher.ts` and `src/core/verdict.ts` import nothing from `@forge/llm`; only `src/assist/assist.ts` may | `tests/architecture.spec.ts` — fails the build on a new import |
| B4 | **The model is reached only after the verdict exists.** It writes one explanation sentence; it cannot change the outcome. | the resolver calls `explainBlock` only when `verdict === 'block'`, with the verdict already computed | `tests/architecture.spec.ts` |
| B5 | **The explanation is generated from the stored record, never from the caller's intent string.** | `templateExplanation(c)` takes the commitment, not the input | `tests/verdict.spec.ts` |
| B6 | **The `intent` field is never read by the decision.** It is accepted for the caller's convenience and audit trail only. | no code in `src/core/` references it — the only occurrence in that directory is a comment describing this invariant | `tests/architecture.spec.ts` — *"the decision never reads the caller intent string"*, which strips comments and asserts the remaining code is clean |
| B7 | **A record visible to the app but not to the asking user is never disclosed** — not in the panel, the register, the audit statements, the diagnostics, or the receipt. Aggregates only. | `makePermissionChecker(accountId)` filters candidates per request; `hiddenCount` is a count, never content | `tests/resolve.spec.ts`, `tests/receipt.spec.ts` |
| B8 | **Unverifiable means refuse.** An unreadable store or an inconclusive permission probe returns `unavailable`, never `allow`. | `resolveBindingSet` returns `{ok: false, reason: 'store_read_failed'}`; `PermissionProbeError` propagates | `docs/RESULTS.md` §Failure modes — 2/2 |
| B9 | **A half-finished supersession fails closed.** `superseded_by` is written on the *old* record, so a crash mid-supersession leaves the old constraint binding rather than nothing binding. | `supersedeCommitment()` writes the new active record first, then marks the old; on failure it demotes the new one back to draft | `docs/RESULTS.md` §Supersession invariants — 8/8 |

## What the model is for

Two jobs, both advisory:

1. **Proposing a draft** from a discussion thread. A human reads it and confirms or discards it.
2. **One sentence of explanation** on a `block`, generated from the cited record so a developer
   reading the refusal understands it without opening the record.

That is the whole surface. See [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

## Known limitations

These are real and currently true. None is a to-do disguised as a caveat.

1. **The check resolves scope, not meaning.** It answers *which decisions bind this context*. It
   does not judge whether a paraphrased action violates a decision's intent — that is the caller's
   or a human's job. A gate treating `block` as "consult the record first" is using it correctly; a
   gate treating it as "this change is unsafe" is not.
2. **Scope is selector-based**, over issue keys, projects, components and repo strings, and a
   decision binds where all of its selectors match. A decision whose real scope is "anything
   touching money" cannot be expressed except by enumerating selectors. The workflow gate enforces
   only component- and repository-scoped decisions; project-wide ones are reported, not enforced
   at transitions.
3. **The benchmark is offline; the live record is smaller.** The benchmark results come from the
   real engine against a seeded store with the platform calls mocked. Separately, the app runs on a
   demo site (development) and was installed from the distribution link onto a brand-new site
   (production); what it did there is in [`evidence/live/`](evidence/live/). One external MCP
   client (Claude Code) has called the tools; others were not tried.
4. **`kvs.query` is eventually consistent**, so the scope index is read with `kvs.get` (strictly
   consistent) on the check path. The register's listing views use `query` and may lag a write by
   moments.
5. **Three mutations are unaudited** — `discardDraft`, `removeSeedData`, `syncMirrorNow` take no
   actor. Every other mutation records actor and UTC timestamp. Tracked as G7.
6. **The permission probe costs a request per candidate record.** Fine at seed scale; a site with
   thousands of commitments in one scope would need batching.
7. **External MCP calls may land in another product's installation.** Atlassian's Preview MCP
   endpoint can run a tool in the app's Confluence installation, whose storage holds no decisions.
   The agent/MCP path therefore checks that a register exists before resolving; where none does it
   answers `unavailable`, never `allow` (`registerExists`, tested in `tests/actions.spec.ts`).
8. **Teamwork Graph integration is write-only.** Confirmed decisions are pushed as
   `atlassian:document` objects. The graph has no Decision object type to push into, and the read
   API was in Preview as of 11 Nov 2026.
