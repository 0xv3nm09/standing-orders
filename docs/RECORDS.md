# Records

The ledger: gates, review history, and the decisions that shaped the build.
Newest first. This file is the running record; [evaluation](EVALUATION.md)
holds the proof, [architecture](ARCHITECTURE.md) the design.

## Gate ledger

| Gate | Question | Status | Notes |
| --- | --- | --- | --- |
| G1 | Is `check_commitment` invocable from a Rovo Studio agent (and an external MCP client)? | ⏳ blocked on deploy | UC-05 is the designed fallback if external clients cannot reach `rovo:mcp` |
| G2 | Can the validator's **function form** read KVS on a real transition? | ⏳ blocked on deploy | if it fails, FR-C1 is cut and the demo leads with the MCP path |
| G3 | Does `graph:connector` install without an org-admin wall? | ⏳ blocked on deploy | the app is fully functional without the mirror |
| G4 | Capture drafts correctly from the seeded discussion? | ⏳ blocked on deploy | draft-only write is test-asserted offline |
| G5 | Marketplace listing submitted (optional bonus track)? | not started | requires a listing or review ticket; decide before December's scanner rollout |
| G6 | Does the seed populate a cold site in under 60s? | ⏳ blocked on deploy | no fallback by design; rehearse on a site created that morning |
| G7 | Re-check the project gallery for similar submissions | not started | ~mid-December |

## Review history

| Date | Review | Outcome |
| --- | --- | --- |
| Nov 7 | First external code review | 5 findings; the fail-open supersession read path (the most important) closed Nov 8; version control established |
| Nov 8 | Internal end-to-end audit | 12 fixes: fail-open permission probes (5xx now throw), validator fail-open without an account id, Confluence probe path, seed idempotency, explicit draft-save path; layering contract added to the architecture tests |
| Nov 8 | UI audit (live browser pass) | preview binding list rendered empty (field-shape mismatch); stale register after mutations; settings parity; panel header stacking for narrow widths |
| Nov 14 | Consolidated hardening review | **console bypassed the permission filter** — register/audit/diagnostics now filter through the same checker as the check path (FR-16); actor+audit on discard/unseed/mirror-sync (FR-S3 closed); T-06/T-16 tests; `preview/tokens.css` shipped |
| Nov 22 | Full audit round | **two deploy-blockers caught before they shipped**: (1) the MCP/agent check surface without a verified caller silently narrowed the binding set to site-wide — scoped blocks became allows; now refused with `unavailable` (identity gate, FR-13 fail-closed); (2) the seed's project create passed an ADF document as `description`, but the v3 project API takes a plain string — FR-01 would have 400'd on the first real deploy. Plus a foreign-SHIP-project guard (demo data never mixes into someone's existing project), regression tests for all three, and the evaluation/README counts refreshed |
| Nov 18 | Complete end-to-end re-read | **the panel's superseded/drafts disclosure lists bypassed the filter too** (the Nov 14 audit's blind spot) — all panel lists now filter; action-layer tests added (capture draft-only, validator fail-closed, MCP parser); a real parser bug fixed (garbage input silently became a project selector) |

## Decision log

| Decision | Why |
| --- | --- |
| The read path verifies the writer (chain health on every binding check) | a corrupted graph must never produce an empty binding set, which reads as "nothing constrains this" |
| Receipts on every verdict | provenance you can replay beats provenance you claim; byte-identical across 100 runs, test-asserted |
| `kvs.get` for the binding path, `kvs.query` only for register/audit views | `kvs.get` is strictly consistent; `query` is eventually consistent and would silently drop a just-confirmed commitment |
| `superseded_by` lives on the old record, written second | half-finished supersession fails closed: old keeps binding, new stays draft, never both inactive |
| Override is a record, never a flag | a third state ("dismissed") reintroduces exactly the rot the register exists to prevent |
| Editable YAML/JSON config deliberately not built | it would bypass validation, the audit trail, and the human gate; records change only through audited flows |
| CSV export and an in-app landing page named roadmap | the spine (panel → check → supersede/override) is the product; everything else stays out of v1 |
| The model sees only record fields when explaining a block | explanations are generated from the selected record, never from the caller's intent |
| Access simulation in the local preview | demonstrates the permission model end to end (and the two-user story) without a second account |
| The MCP surface exposes check + propose but never record-override | an agent must never be able to overturn a human decision; the action exists, the tool list withholds it (guard-enforced) |
| The mirror pushes site-wide commitments only | the connector cannot reproduce per-scope ACLs — scoped records stay in the app where the permission filter governs; previously-mirrored scoped records are deleted on the next sync |
| Review dates are facts, never scores | `review_by` is owner-set, displayed, filtered — and never read by the matcher/verdict/resolve (guard test); the shelved staleness-score idea returns as something verifiable |
| The overlap warning is advisory, never a block | two commitments can legitimately coexist; blocking would be the model-owns-the-verdict mistake in another costume |
| The Use-cases tab runs only honest scenarios | four scenarios the seed can actually demonstrate; staging corrupt state to then resolve it would be theatre, not evidence |

## Repo history note

The git history was intentionally re-initialized on Nov 8 to a single clean
commit; earlier history exists as a private bundle outside this repository.
Commits since then are additive and product-focused.

On Dec 9, ahead of the first push, every commit's author and committer metadata
was normalised to a single identity — `0xv3nm09 <0xv3nm09@users.noreply.github.com>`.
The repository had been using `v3nm@users.noreply.github.com`, which matches no
GitHub account, so commits did not link to the author's profile. Author and
committer dates were preserved unchanged (the first commit remains
2026-11-08 01:45:02 +0500, inside the submission window) and the content tree is
byte-identical to the pre-rewrite tree: only metadata changed. Verify with
`git log --format='%an <%ae>' | sort -u`, which returns exactly one identity.
