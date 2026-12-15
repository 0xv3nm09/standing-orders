# Results

<!-- GENERATED FILE — do not edit by hand.
     Produced by scripts/render_results_md.mjs from eval_results/latest.json.
     Regenerate: npm run bench && npm run render -->

Run `2026-12-15T05:43:52.656Z` · mode `offline/seed-fixture · real engine, mocked store+api` · **all expectations met: yes**

Expectations are hand-authored in [`eval_cases/cases.json`](../eval_cases/cases.json) and kept apart from the results: no script writes to `eval_cases/`, so every `expected` below was set by hand, not fitted to the `got` beside it. The raw bundle is [`eval_results/latest.json`](../eval_results/latest.json); the per-case receipts are in [`evidence/`](../evidence/).

## Headline

| Metric | Value | What it means |
| --- | --- | --- |
| **False allows** | **0** | The failure this project exists to prevent: a constraint that silently stops binding. Zero across every case. |
| Expectations met | 15/15 | Every committed expectation matched the observed verdict. |
| Corrupt states held | 8/8 | Cycles, dangling pointers, draft and retired successors, a not-yet-effective replacement, an over-long chain. |
| Fail-closed | 2/2 | Unreadable store and unverified identity both return `unavailable`. |
| Receipt determinism | 100/100 identical | Identical verdict, citation and trace over 100 consecutive runs. |
| **End-to-end use cases** | **8/8** | Full lifecycle through the real write path: create · confirm · supersede · override · crash recovery. |
| Mutations audited | 4/4 types — create, confirm, supersede, override | Every mutation type lands in the audit log with an actor and a UTC timestamp. |

## Engine scenarios — the real check path

Each row runs `runCheck` against the seeded store: the same function the MCP tool, the issue panel, the workflow validator and the CI gate call. No fixtures stand in for the engine.

| | Case | Expected | Got | Detail |
| --- | --- | --- | --- | --- |
| ✅ | `blocked-by-june-decision` | `block` | `block` | Provenance: the refusal names a person and a date<br/><sub>citation=CMT-0007 · traceSteps=9</sub> |
| ✅ | `unconstrained-change-passes` | `allow` | `allow` | The gate is not a blanket refusal<br/><sub>traceSteps=8</sub> |
| ✅ | `superseded-no-longer-binds` | `block` | `block` | Supersession is respected — the trace shows the old record dropped, still readable<br/><sub>citation=CMT-0007 · traceSteps=9</sub> |
| ✅ | `narrowest-scope-cited` | `block` | `block` | The citation rule: component scope beats project scope<br/><sub>citation=CMT-0007 · traceSteps=9</sub> |

## Supersession invariants — corrupt graphs never vacate a constraint

The pure matcher against hand-built graph states. The failure being tested for is a *false allow*: a constraint that silently stops binding because its supersession chain is broken. Every state must keep something binding and report the anomaly.

| | Case | Expected | Got | Detail |
| --- | --- | --- | --- | --- |
| ✅ | `healthy-active` | `block` | `block` | Baseline: a single active commitment binds.<br/><sub>binding=1 · unresolved=0 · dropped=0</sub> |
| ✅ | `proper-supersession` | `block` | `block` | The successor binds, the predecessor is dropped cleanly — no anomaly reported.<br/><sub>binding=1 · unresolved=0 · dropped=1</sub> |
| ✅ | `corrupt-cycle` | `block` | `block` | THE failure this project exists to prevent. A→B→A must not empty the binding set; dropping both would silently revoke a constraint and return allow.<br/><sub>binding=2 · unresolved=2 · dropped=0</sub> |
| ✅ | `corrupt-dangling` | `block` | `block` | A pointer to a record that does not exist must keep the old constraint binding, not vacate it.<br/><sub>binding=1 · unresolved=1 · dropped=0</sub> |
| ✅ | `corrupt-draft-successor` | `block` | `block` | A half-finished supersession: the old record marked, the replacement never confirmed. Must fail closed.<br/><sub>binding=1 · unresolved=1 · dropped=0</sub> |
| ✅ | `corrupt-retired-successor` | `block` | `block` | Same shape as above with a retired successor — the gap must not open.<br/><sub>binding=1 · unresolved=1 · dropped=0</sub> |
| ✅ | `future-replacement-no-gap` | `block` | `block` | If the replacement is not yet effective, naive logic leaves a window where neither binds. There must be no window.<br/><sub>binding=1 · unresolved=1 · dropped=1</sub> |
| ✅ | `overlong-chain` | `block` | `block` | Past the hop cap the walk is surfaced as unresolved, never silently truncated; the head still binds.<br/><sub>binding=1 · unresolved=2 · dropped=10</sub> |

## Failure modes — nothing reaches `allow`

A store that will not read and a caller whose identity cannot be verified. Both must refuse. A gate that fails open manufactures false confidence exactly when the system is under stress.

| | Case | Expected | Got | Detail |
| --- | --- | --- | --- | --- |
| ✅ | `store-fault` | `unavailable` | `unavailable` | An unreadable store must never produce allow. A gate that fails open under load manufactures false confidence exactly when the system is stressed.<br/><sub>reason=store_read_failed</sub> |
| ✅ | `identity-unverified` | `unavailable` | `unavailable` | With no verified caller the permission filter cannot run, so nothing can be proven visible. Refuse rather than guess.<br/><sub>reason=bad_request</sub> |

## Determinism — the receipt is reproducible

Same input, byte-identical verdict, citation and trace. This is what makes the receipt checkable rather than decorative.

| | Case | Expected | Got | Detail |
| --- | --- | --- | --- | --- |
| ✅ | `receipt-determinism-100x` | `100/100 identical` | `100/100 identical` | FR-05 at receipt level: same input, byte-identical verdict, citation and trace. |

## Outcome mix

```
block                  11  ███████████████████████████
unavailable             2  █████
allow                   1  ██
—————————————————————— 14  cases
```

No case produced `allow` where a constraint was in force. The single `allow` row is the unconstrained-change case — present deliberately, because a gate that refuses everything would also score zero false allows and be useless.

## End-to-end use cases

These run the **product**, not the matcher: a decision is recorded, confirmed, binds real work, is replaced, is overridden, and every mutation is checked in the audit log — through the real write APIs against an in-memory KVS, with nothing stubbed between `runCheck` and the store. Each emits a replayable trace with numbered steps and the audit sequence numbers the run produced.

| | Use case | Expected | Got | What it proves |
| --- | --- | --- | --- | --- |
| ✅ | [`UC-01`](../evidence/UC-01.json) | `block` | `block` | A draft never binds; only a human confirmation makes a record binding. |
| ✅ | [`UC-02`](../evidence/UC-02.json) | `block` | `block` | A block carries statement, owner, effective date and evidence — enough to act on without opening another tab. |
| ✅ | [`UC-03`](../evidence/UC-03.json) | `block` | `block` | A reversal is a new record pointing at the old one. Both versions stay readable; nothing is edited away. |
| ✅ | [`UC-04`](../evidence/UC-04.json) | `block` | `block` | The write order is the mechanism: the replacement goes active first, so a failure can never leave a scope unconstrained. |
| ✅ | [`UC-05`](../evidence/UC-05.json) | `recorded` | `recorded` | There is no silent path past a block. An override is a record, with a reason and a name on it. |
| ✅ | [`UC-06`](../evidence/UC-06.json) | `refused` | `refused` | The human-in-the-loop is enforced by the writer, not by the UI. |
| ✅ | [`UC-07`](../evidence/UC-07.json) | `verified` | `verified` | A register nobody can check is not a register. Every mutation carries who and when. |
| ✅ | [`UC-08`](../evidence/UC-08.json) | `unavailable` | `unavailable` | A gate that fails open manufactures false confidence exactly when the system is stressed. |

**UC-01 · Confirmation makes it bind** — BLOCKED after confirmation, ALLOW before it — the draft→active transition is the only thing that changes, and only a human can make it

**UC-02 · Provenance on the refusal** — BLOCKED citing a named owner and a June date, with a replayable receipt behind it

**UC-03 · Supersession** — BLOCKED by the successor — the predecessor stopped binding but remains in the store, readable and linked

**UC-04 · Crash mid-supersession** — BLOCKED despite a failed write — a half-finished supersession fails closed, and the caller gets a resume path rather than a silent revocation

**UC-05 · Override with attribution** — REFUSED without a reason, RECORDED with one — the bypass is itself a decision on the register, not a config flag

**UC-06 · No self-confirmation** — REFUSED for the app actor — a model-proposed draft can only be made binding by a named person

**UC-07 · The audit log** — VERIFIED — 5 entries across four mutation types, each with an actor and a UTC timestamp

**UC-08 · Store unavailable** — UNAVAILABLE on an unreadable store — a distinct outcome from allow, so a caller can tell "nothing binds" from "nothing was checked"

## The receipts

One file per case, each replayable rather than summarised:

| File | Group | Expected | Got |
| --- | --- | --- | --- |
| [`UC-01.json`](../evidence/UC-01.json) | undefined | `undefined` | `undefined` |
| [`UC-02.json`](../evidence/UC-02.json) | undefined | `undefined` | `undefined` |
| [`UC-03.json`](../evidence/UC-03.json) | undefined | `undefined` | `undefined` |
| [`UC-04.json`](../evidence/UC-04.json) | undefined | `undefined` | `undefined` |
| [`UC-05.json`](../evidence/UC-05.json) | undefined | `undefined` | `undefined` |
| [`UC-06.json`](../evidence/UC-06.json) | undefined | `undefined` | `undefined` |
| [`UC-07.json`](../evidence/UC-07.json) | undefined | `undefined` | `undefined` |
| [`UC-08.json`](../evidence/UC-08.json) | undefined | `undefined` | `undefined` |
| [`blocked-by-june-decision.json`](../evidence/blocked-by-june-decision.json) | engine | `block` | `block` |
| [`corrupt-cycle.json`](../evidence/corrupt-cycle.json) | invariant | `block` | `block` |
| [`corrupt-dangling.json`](../evidence/corrupt-dangling.json) | invariant | `block` | `block` |
| [`corrupt-draft-successor.json`](../evidence/corrupt-draft-successor.json) | invariant | `block` | `block` |
| [`corrupt-retired-successor.json`](../evidence/corrupt-retired-successor.json) | invariant | `block` | `block` |
| [`future-replacement-no-gap.json`](../evidence/future-replacement-no-gap.json) | invariant | `block` | `block` |
| [`healthy-active.json`](../evidence/healthy-active.json) | invariant | `block` | `block` |
| [`identity-unverified.json`](../evidence/identity-unverified.json) | failure | `unavailable` | `unavailable` |
| [`narrowest-scope-cited.json`](../evidence/narrowest-scope-cited.json) | engine | `block` | `block` |
| [`overlong-chain.json`](../evidence/overlong-chain.json) | invariant | `block` | `block` |
| [`proper-supersession.json`](../evidence/proper-supersession.json) | invariant | `block` | `block` |
| [`store-fault.json`](../evidence/store-fault.json) | failure | `unavailable` | `unavailable` |
| [`superseded-no-longer-binds.json`](../evidence/superseded-no-longer-binds.json) | engine | `block` | `block` |
| [`unconstrained-change-passes.json`](../evidence/unconstrained-change-passes.json) | engine | `allow` | `allow` |

See [`evidence/README.md`](../evidence/README.md) for how to verify these independently.

## How to reproduce

```bash
npm install
npm run bench      # RECORD=1 vitest — runs the real engine, rewrites the artifact
npm run render     # regenerates this page from it
git diff --stat    # a changed number shows up here
```

The benchmark also runs as an ordinary test on `npm test`, where it asserts expected === got without writing files — so a regression fails CI rather than quietly rewriting the artifact.

