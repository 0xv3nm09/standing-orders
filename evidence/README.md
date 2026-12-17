# Evidence

Raw machine artifacts. Every figure in [`../docs/RESULTS.md`](../docs/RESULTS.md) and in the README
is a projection of these files — none is typed by hand.

## Regenerate everything

```bash
npm install && npm run bench && npm run render
```

`npm run bench` runs the real engine against the committed expectations in
[`../eval_cases/cases.json`](../eval_cases/cases.json) and rewrites both
[`../eval_results/latest.json`](../eval_results/latest.json) and every pack below.
`npm run render` rewrites `docs/RESULTS.md` from them.

## What each file proves

| File | What it proves |
| --- | --- |
| `blocked-by-june-decision.json` | The product's core moment: a context the seed binds returns `block` citing `CMT-0007`, with its owner, its effective date of 2026-06-21 and its evidence link. Carries the full receipt. |
| `unconstrained-change-passes.json` | The gate is not a blanket refusal — an unbound context returns `allow`. Without this row, "zero false allows" would be satisfiable by refusing everything. |
| `superseded-no-longer-binds.json` | A replaced record is dropped from the binding set while remaining readable, and the trace records the drop. |
| `narrowest-scope-cited.json` | When several decisions bind, the citation is the narrowest-scoped one — component beats project. |
| `healthy-active.json` | Baseline: a single active commitment binds, no anomaly reported. |
| `proper-supersession.json` | A clean replacement: successor binds, predecessor dropped, `unresolved` empty. |
| `corrupt-cycle.json` | **The headline invariant.** A → B → A does not empty the binding set. Both records stay binding and both are reported unresolved. Dropping them would silently revoke a constraint and return `allow`. |
| `corrupt-dangling.json` | A pointer to a record that does not exist keeps the old constraint binding. |
| `corrupt-draft-successor.json` | A half-finished supersession — old record marked, replacement never confirmed — fails closed. |
| `corrupt-retired-successor.json` | The same shape with a retired successor; the gap does not open. |
| `future-replacement-no-gap.json` | A replacement that is not yet effective opens no window in which nothing binds. |
| `overlong-chain.json` | Past the 10-hop cap the walk is surfaced as unresolved rather than silently truncated; the chain head still binds. |
| `store-fault.json` | An unreadable store returns `unavailable` with `reason: "store_read_failed"` — never `allow`. |
| `identity-unverified.json` | A caller whose identity cannot be verified returns `unavailable` with `reason: "bad_request"`, because the permission filter cannot run and nothing can be proven visible. |

## How to verify independently

Operations a sceptic performs without taking anything here on trust:

1. **Check the expectations predate the run.** `git log --follow -p eval_cases/cases.json` — the
   expectations are committed in their own commit, before the artifact they score. The `expected`
   field in every row of `eval_results/latest.json` comes from that file, not from the run.
2. **Re-run and diff.** `npm run bench && git diff eval_results/latest.json` — only `generated_at`
   should move. Any other change is a real behaviour change.
3. **Break it on purpose.** In `src/core/matcher.ts`, make the cycle case drop both records
   (return an empty binding set when a chain does not resolve) and run `npm run bench`. The run
   fails on `corrupt-cycle`, and CI's `guarantee` job fails with it. The invariant is load-bearing,
   not decorative.
4. **Confirm the model is absent from the verdict.** `npx vitest run tests/architecture.spec.ts`
   inspects the import graph directly. Then `grep -rln '@forge/llm' src/` — exactly one file.
5. **Confirm the receipts are reproducible rather than recorded once.** The determinism row runs
   the same check 100 times and compares the serialised verdict, citation and trace. Change any
   matcher tie-break and the count drops below 100/100.
6. **Confirm no figure was hand-edited.** `npm run render && git diff docs/RESULTS.md` — empty.
   CI's `numbers-in-sync` job runs exactly this.

## What these artifacts are not

They are recorded against a **seeded store with the Forge platform calls mocked**, running the real
resolver, matcher, verdict and receipt code. They are not recordings from a live Atlassian site:
the app was first deployed on Dec 17 and its live run is not yet recorded. See [`../REPO-SPEC.md`](../REPO-SPEC.md) §2.5 G1.
