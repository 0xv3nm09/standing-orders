# Build feedback

Written during the build, not reconstructed at the end. Every entry is something that cost real
time, with what it cost and how it was resolved. Addressed to the Forge team as much as to a
reviewer.

## Platform findings

### 1. The Teamwork Graph is described as holding decisions, and has no Decision object type

Atlassian's own framing of the Teamwork Graph is organizational memory connecting "goals, work,
people, **decisions**, and outcomes". The object catalog does not contain a Decision type. We
checked more than 70 published object types before accepting it.

**Cost:** half a day, and an architecture decision. **Resolution:** confirmed decisions are
mirrored as `atlassian:document` objects so they are findable in Rovo Search, with the app holding
the typed record. This is the gap the whole project sits in, so the finding turned out to be the
product rather than an obstacle — but the documentation gap is real, and a connector author will
hit it.

**Ask:** either a first-class Decision object type, or wording in the graph documentation that
matches the catalog.

### 2. `kvs.query` is eventually consistent, and that is easy to miss

`kvs.get` is strictly consistent; `kvs.query` is not. `query` also filters only on `key`, only with
`beginsWith`, and returns 10 results by default with a maximum of 100.

**Cost:** a latent correctness bug that a test caught, not a crash. A scope index read through
`query` can return a stale membership list, which on the check path means a commitment that should
bind is briefly invisible — a silent false allow, the one failure this project exists to prevent.

**Resolution:** the scope index is a single value read with `kvs.get` on every check. `query` is used
only for the register's listing views, where lagging a write by a moment is harmless. Documented in
[`ARCHITECTURE.md`](ARCHITECTURE.md) §Storage layout.

**Ask:** state the consistency model in the `kvs.query` reference, beside the pagination defaults.
It is currently easy to read `query` as a more capable `get`.

### 3. `jira:workflowValidator` in expression form cannot read app storage

The expression form of the validator evaluates a Jira expression with no access to Forge storage,
so a validator that must consult records the app owns has to use the function form. The failure mode
is not a clear error; the expression simply cannot see the data.

**Cost:** a rewrite of the validator module and its tests.
**Resolution:** function form, sharing the same resolver as every other caller.
**Ask:** a note in the workflow-validator docs saying which form can reach app storage.

### 4. `rovo:mcp` permits at most one module per app

Reasonable, and not documented anywhere we found before the manifest validator rejected a second
one.

**Cost:** minutes, but only because the validator message was clear.
**Resolution:** one `rovo:mcp` module taking the action keys it exposes.
**Ask:** state the cardinality in the module reference, as other single-instance modules do.

### 5. `graph:connector` silently accepted an object missing a required field

Our connector shipped `DocumentObject`s without the `permissions` field. TypeScript did not catch
it, because the object was being passed through an `as never` cast that an earlier iteration had
introduced to get past an unrelated type mismatch — and with the cast in place, the omission was
invisible both to the compiler and to review.

**Cost:** a defect that would have surfaced only against the live graph, found by reading the
connector against the schema rather than by any test.
**Resolution:** `permissions` added, the `as never` cast removed, and the shape asserted in
`tests/connector.spec.ts`.
**Lesson, ours not the platform's:** an `as never` cast is a disabled smoke alarm. Writing that
sentence is what prompted a grep, which found a second one (D2 below) still live in the resolver.
`src/` now contains none.

### 6. Judges install into an empty site, so seed data is a functional requirement

An app that is correct but shows an empty panel on install reads as broken. This is not a platform
defect, but it changed the build: one-click seeding of a project, 20 issues and 6 standing decisions
including 2 supersession chains, with every step reporting progress, idempotent retries so a
half-finished seed can simply be re-run, and a one-click removal.

**Cost:** roughly a day that looked optional and was not.

## Our own defects, found and fixed

Kept here because the diagnosis is the interesting part.

| # | Defect | How it was found | Fix |
| --- | --- | --- | --- |
| D1 | The Teamwork Graph connector omitted the required `permissions` field, hidden by an `as never` cast | reading the code against the published schema | field added, cast removed, shape asserted in a test |
| H1 | The register console listed commitments without applying the per-user permission filter the panel applies — the privacy guarantee held on one surface and not the other | auditing every read path against FR-13 rather than testing the surfaces separately | the console resolver now uses the same filter and surfaces `hiddenCount` |
| **D3** | **The resolver was never wired to Forge.** The frontend called `invoke()` for 19 functions, `resolver.ts` defined all 19, and nothing connected them: no `resolver` key on either Jira module, no `function` entry pointing at it, no export from `src/index.ts`. Every call would have failed in a real site and both surfaces would have rendered and done nothing | Starting the Custom UI conversion and reading the manifest's module wiring against the frontend's calls | `export { default as resolver }` added to `src/index.ts`, a `resolver` function key added, and `resolver: function: resolver` attached to both surfaces. `tests/wiring.spec.ts` now asserts the whole chain and fails with the offending module named |
| D2 | `proposeCommitment`'s signature declared `context: { accountId?: string }` while the body read `context.siteUrl` through a second cast, and the call site passed the extra property through `as never`. Two casts hiding one missing field | grepping `src/` to check the claim in this document that no `as never` remained — the claim was false | `siteUrl` declared on the signature; both casts deleted. `src/` now contains no `as never`: `grep -rn 'as never' src/` returns nothing |
| F2 | Three paths in the supersession matcher could empty the binding set on a corrupt chain, which returns `allow` | running the real matcher against hand-built corrupt graphs instead of reasoning about it | all three closed; the eight states are now permanent benchmark cases, and CI fails on a regression |
| F3 | A test named *"corrupt supersession fails closed"* asserted that the old record was **dropped** — the opposite of its name. It had passed since it was written | reading the assertions, not the test names | assertion corrected to keep the record binding and report it unresolved. A green suite is only worth what its assertions say |

D3 is the most serious defect found in this repo, and the most instructive. Three
layers of checking all reported green while the app was unusable: 159 unit tests
passed, because they import the resolver module directly and skip the Forge
wiring that was broken; `@forge/manifest` reported `valid: true`, because the
manifest was correct YAML against the official schema the whole time; and the
typechecker was satisfied, because nothing was type-incorrect. Only a deploy
would have revealed it, and the app had never been deployed. A test suite can
only fail on something it actually exercises, and none of ours exercised the
seam between the two halves of the app.

The F2/F3 pair is the reason this repo has a benchmark at all: a passing test suite had been
asserting the wrong thing, and the only way to stop that recurring was to write the expectations
down separately, commit them before the run, and have CI compare them.

## Tooling friction

- **`npm test` failed with `Cannot find module @rollup/rollup-linux-arm64-gnu`** when the suite was
  run from a Linux shell against a `node_modules` installed on macOS, through a shared folder. A
  platform artifact of the setup, not a project defect; `npm i --no-save @rollup/rollup-<platform>`
  resolves it, and it is in [`RUN-GUIDE.md`](RUN-GUIDE.md) §Troubleshooting because it looks alarming.
- **`@forge/manifest` validation without a login** is genuinely useful and underadvertised. It is
  wired to `npm run manifest:validate` and runs in CI on every push, which caught two module
  mistakes before any deploy.

## What worked well

- **UI Kit native render** was the right default. Two product surfaces, no custom resource bundle,
  no iframe, and `@forge/react` components that already match Jira — the Design criterion largely
  looked after itself.
- **`@forge/llm` removed a whole category of work.** No API key to manage, no provider account, no
  billing path, and the model stays inside the platform's trust boundary — which is what made it
  defensible to have a model in the app at all while claiming the verdict is deterministic.
- **The architecture test was the single highest-value file in the repo.** Asserting the import
  graph — only `store.ts` touches `@forge/kvs`, only `assist.ts` touches `@forge/llm`, the verdict
  path touches neither — turns "the model proposes and code decides" from a sentence in a README
  into something a build can fail on.

## Known gaps — documented not hidden

1. **The app has never been deployed.** No `forge register`, no distribution link; the app id in
   `manifest.yml` is still all zeros. This gap hid D3 above — a defect that made every surface
   non-functional — for the whole build, which is the strongest argument there is for closing it
   first. Every result in this repo comes from the real engine against a
   seeded store with the platform calls mocked. This is the largest gap in the submission and it
   caps the Technological Implementation criterion. Fix: [`../REPO-SPEC.md`](../REPO-SPEC.md) §2.5 G1.
2. **No demo video** — 20% of the score, entirely unaddressed until the deploy lands. §2.5 G2.
3. **No screenshots**, so the README carries no poster and the claimed UI states are unillustrated.
   §2.5 G3.
4. **Three mutations are unaudited** — `discardDraft`, `removeSeedData`, `syncMirrorNow` take no
   actor, where every other mutation records actor and UTC timestamp. §2.5 G7.
5. **`core/` imports `store/store` and `@forge/api`**, so the layering guard is narrower than the
   architecture document's framing implies. Either the seams move behind injected dependencies or
   the claim narrows to what the test enforces. §2.5 G8.
