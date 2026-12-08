# Results

<!-- GENERATED FILE — do not edit by hand.
     Produced by scripts/render_results_md.mjs from eval_results/latest.json.
     Regenerate: npm run bench && npm run render -->

Run `2026-12-08T19:57:40.629Z` · mode `offline/seed-fixture · real engine, mocked store+api` · **all expectations met: yes**

Expectations are hand-authored in [`eval_cases/cases.json`](../eval_cases/cases.json) and committed before the run, so every `expected` below predates the `got` beside it. The raw bundle is [`eval_results/latest.json`](../eval_results/latest.json); the per-case receipts are in [`evidence/`](../evidence/).

## Headline

| Metric | Value | What it means |
| --- | --- | --- |
| **False allows** | **0** | The failure this project exists to prevent: a constraint that silently stops binding. Zero across every case. |
| Expectations met | 15/15 | Every committed expectation matched the observed verdict. |
| Corrupt states held | 8/8 | Cycles, dangling pointers, draft and retired successors, a not-yet-effective replacement, an over-long chain. |
| Fail-closed | 2/2 | Unreadable store and unverified identity both return `unavailable`. |
| Receipt determinism | 100/100 identical | Identical verdict, citation and trace over 100 consecutive runs. |

## Engine scenarios — the real check path

Each row runs `runCheck` against the seeded store: the same function the MCP tool, the issue panel, the workflow validator and the CI gate call. No fixtures stand in for the engine.

| | Case | Expected | Got | Detail |
| --- | --- | --- | --- | --- |
| ✅ | `blocked-by-june-decision` | `block` | `block` | Provenance: the refusal names a person and a date<br/><sub>citation=CMT-0007 · traceSteps=8</sub> |
| ✅ | `unconstrained-change-passes` | `allow` | `allow` | The gate is not a blanket refusal<br/><sub>traceSteps=7</sub> |
| ✅ | `superseded-no-longer-binds` | `block` | `block` | Supersession is respected — the trace shows the old record dropped, still readable<br/><sub>citation=CMT-0007 · traceSteps=8</sub> |
| ✅ | `narrowest-scope-cited` | `block` | `block` | The citation rule: component scope beats project scope<br/><sub>citation=CMT-0007 · traceSteps=8</sub> |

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

## The receipts

One file per case, each replayable rather than summarised:

| File | Group | Expected | Got |
| --- | --- | --- | --- |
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

