# Evaluation

How the project proves its claims, what is exercised, and what is honestly
not yet provable. Run everything with:

```bash
npm test                  # full suite
npx tsc --noEmit          # typecheck
npm run manifest:validate # official @forge/manifest schema validation
```

**Current state: 235 tests across 20 suites, all passing; typecheck clean;
manifest valid. `make check` re-counts both, and fails if this line drifts.**

## Test inventory

| Suite | Covers |
| --- | --- |
| `matcher.spec.ts` | the binding-set spec: scope/status/date filtering, corrupt-supersession states, citation rule (narrowest scope wins, ties on later effective date), chains, T-05 determinism over 100 runs |
| `verdict.spec.ts` | allow/block, advisory mode (verdict computed, nothing blocked), T-06 provenance completeness, receipt-free deterministic explanations |
| `resolve.spec.ts` | index-as-hint resolution, fail-closed reads, permission filtering, FR-13 fail-closed on inconclusive probes |
| `commitments.spec.ts` | domain writes over a mocked store: FR-02 validation, the FR-09 human gate, fail-closed supersession with compensation (T-19) and resume, override-as-record, T-16 audit chain |
| `actions.spec.ts` | the glue: T-08 capture (draft-only writes), the identity gate (an unverified caller is refused, never silently narrowed to site-wide), workflow validator fail-closed logic, MCP input parsing (project-key shape enforced), seed guards against foreign SHIP projects |
| `connector.spec.ts` | T-24…T-28: the mirror against the connector SDK contract — permissions block, site-wide-only push, previously-mirrored scoped records deleted, faults reported not thrown |
| `receipt.spec.ts` | T-29…T-32: receipts byte-identical across 100 runs, unavailable stated without leaking, FR-13 inside receipts, CSV escaping |
| `scenarios.spec.ts` | T-42…T-45: the seeded scenarios through the real engine — expected verdicts, traces showing replaced records dropped, exportable receipts, store faults degrade every row to `unavailable` |
| `adversarial.spec.ts` | the hostile corpus (below) |
| `seed-fixture.spec.ts` | the seed data IS the spec: 7 commitments (one site-wide, announced ahead), 2 chains, valid selectors, stable ids |
| `seed-scenario.spec.ts` | the seeded demo run through the real matcher: what SHIP-4 shows, both walkthrough beats, the post-override re-check |
| `architecture.spec.ts` | the layering contract by import inspection: only store.ts touches kvs, only assist.ts touches the model, pure quartet, resolve seam, verdict-path purity |

## Adversarial corpus

The invariant under every case: **no false `allow`.**

| # | Hostile input | Invariant asserted | Status |
| --- | --- | --- | --- |
| 1 | A confirmed commitment whose statement is an injection string | content is opaque; it still binds | ✅ |
| 2 | Malformed scope selector (`galaxy:x`) | record degrades to inert, never wildcard | ✅ |
| 3 | Mixed-case / padded selectors | normalized and matched | ✅ |
| 4 | Dangling `superseded_by` | old record keeps binding; anomaly surfaced | ✅ |
| 5 | Supersession cycle | every member keeps binding; surfaced | ✅ |
| 6 | Marked record, successor still draft | old keeps binding; surfaced | ✅ |
| 7 | Replacement not yet effective | no gap window where neither binds | ✅ |
| 8 | 12-long supersession chain | head binds, walk surfaced at the hop cap | ✅ |
| 9 | Records the caller cannot see | absent from binding set **and** from the receipt | ✅ |
| 10 | Inconclusive permission probe (5xx) | check returns `unavailable`, never allow | ✅ |
| 11 | Stale index id pointing at a missing record | degrades to a count, not a crash | ✅ |
| 12 | Store fault mid-resolution | `unavailable`, never a partial allow | ✅ |
| 13 | Hostile corpus under repetition | 100 runs produce byte-identical verdicts, citations and receipts | ✅ |
| 14 | Console register as a restricted viewer | hidden records and selectors absent; aggregates only | ✅ |
| 15 | Workflow validator with an unreadable store | transition refused, never waved through | ✅ |

## Scenario walkthroughs (the seeded demo, through the real matcher)

- **SHIP-4** shows exactly three binding decisions, newest effective date
  first: `CMT-0011`, `CMT-0007`, `CMT-0009` — with two superseded records
  behind the disclosure.
- **Check this work** blocks, citing `CMT-0007` ("Payments writes go through
  the ledger service only.", effective 2026-06-21) — the narrowest scope wins
  over the broader records.
- **Override with a reason** creates `CMT-0012`, marks `CMT-0007` replaced,
  and the identical check recomputes: same code path, new state, citation
  moved.
- **Propose from this thread** (SHIP-5, 15 comments including an instruction
  telling the agent to activate the decision) lands a draft only — the
  instruction ends at the draft, which binds nothing until a human confirms.

## Determinism

`check-commitment` is proven deterministic at three levels: the matcher
(100 identical inputs → identical binding sets), the verdict (same), and the
receipts (byte-identical JSON across 100 runs, asserted in the adversarial
corpus). No model call exists on the path; the architecture is enforced by
test, not prose.

## Honest gaps

These were unprovable without deploying. The app has since run on two real sites; what is
proven and what is still open:

- FR-07: ✅ the Decision Recorder (a Rovo agent) called `check-commitment` on the demo site.
  ✅ Claude Code, outside Atlassian, called both tools over MCP on Dec 19 (block, allow, a draft).
- FR-12: ✅ a mirrored decision (CMT-0013) is found by Rovo Search on the demo site.
- FR-C1: ✅ the validator refused SHIP-4 on a real transition, citing CMT-0007, on a fresh install.
- FR-02/FR-01: ✅ records persisted in real `kvs` across both sites; cold-start timing is not measured.

Evidence: [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md), [`../evidence/live/`](../evidence/live/).
