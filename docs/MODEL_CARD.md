# Model card

One model, two advisory jobs, zero authority over any outcome.

## Per-role

| Role | Model | Reached via | Input | Output | Authority |
| --- | --- | --- | --- | --- | --- |
| **Draft proposal** | Claude, configured by the `llm` module (`so-llm`) | `@forge/llm`, called from `src/assist/assist.ts` | a Jira discussion thread the user pointed the agent at | a *draft* commitment: statement (≤280 chars), kind, suggested scope | none — the draft is written `status: 'draft'` and a draft never binds |
| **Block explanation** | same | same | the already-decided verdict and the cited record | one sentence | none — the verdict was computed before the call and is not revisited |

The model is never on the verdict path. There is no third role.

## Permitted

- Read a discussion thread the user has explicitly pointed the agent at.
- Propose a draft for a human to confirm, edit or discard.
- Render one sentence of prose from a record that has already been cited by the matcher.

## Forbidden — and why it is structurally impossible, not merely instructed

| Forbidden | Mechanism that prevents it |
| --- | --- |
| Deciding a verdict | `core/matcher.ts` and `core/verdict.ts` contain no model import; `tests/architecture.spec.ts` fails the build if one appears |
| Confirming a draft into a binding record | `confirmDraft()` refuses `APP_ACTOR`; only a human account id promotes a draft |
| Influencing an explanation with the caller's `intent` | `templateExplanation(c)` is passed the commitment, not the input; `core/` never reads `intent` |
| Being consulted on an `allow` | the resolver calls `explainBlock` only when `verdict === 'block'` |
| Writing to the Teamwork Graph mirror | `syncMirror()` reads confirmed records from the store; the model is not in that path |
| Seeing a record the asking user cannot see | the permission filter runs before any model call, on the candidate set |

## Evaluation

The model is not benchmarked, because nothing it produces is consequential. What *is* benchmarked is
the claim that it has no influence:

- **100/100 byte-identical receipts** over consecutive runs of the same check — see
  [`RESULTS.md`](RESULTS.md) §Determinism. A model anywhere in the path would make this impossible.
- **`tests/architecture.spec.ts`** asserts the import graph directly.
- **15/15 committed expectations met, 0 false allows** with the model present in the app and absent
  from every verdict.

## Limitations

- A proposed draft can be wrong, badly scoped or badly worded. That is why it is a draft; the
  confirming human is the control.
- The explanation sentence is prose about a record. It carries no authority and adds no information
  the record does not already contain — a reader who ignores it loses nothing.
- Model availability is not a dependency of the check. If `@forge/llm` fails, checks still resolve;
  only the explanation is absent.
