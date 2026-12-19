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
| **D4** | **The first deploy failed to bundle**: `TypeScript emitted no output for src/index.ts`. The root `tsconfig.json` set `noEmit: true`, which our own typecheck wanted and Forge's `ts-loader` cannot work with | the first `forge deploy`, on Dec 17 | `noEmit` removed from the config; the typecheck script and `make check` pass `--noEmit` explicitly, so nothing else changed |
| **D5** | **Every UI Kit screen crashed on load** with `ReferenceError: React is not defined`. Forge compiles UI Kit `.jsx` with the classic JSX transform (`React.createElement`) and no frontend file imported React, so the console never left Jira's loading placeholder | opening the app's own frame in a browser after the first install and reading its console — Jira's page showed only grey bars and the backend logs were empty | every `.jsx` imports React, and `tests/wiring.spec.ts` fails if one stops |
| D6 | A type check of the `.jsx` against `@forge/react`'s own types (which nothing ran, because the files are plain JS) found two components used without being imported — `Code` and `ErrorMessage`, a second crash waiting on the use-case tab — plus design tokens that do not exist (`border.radius`, `color.background.neutral.subtlest`), a Lozenge appearance UI Kit does not have (`confirmation`), and props the components ignore (`Label htmlFor`, `Inline wrap`, `LinkButton openNewTab`) | looking for what else D5's blind spot was hiding | all fixed; `npm run check:ui` runs that type check in `make check` and CI and fails on anything but untyped-property reads |
| **D7** | **Forge KVS answers at most 100 values per query page, oldest key first.** The proof-bundle export asked for 200 and failed on the live site (`LIST_QUERY_LIMIT_EXCEEDED`). The same limit hid a quieter bug: the audit log, the register and the scope counts each read one page, so past 100 entries the newest audit events — and every decision after the hundredth — would have silently disappeared from the console, the CSV export and the mirror | the first **Build proof bundle** click on the demo site, Dec 17, then reading every `kvs.query` call for the same pattern | all three reads now follow cursors in pages of 100 with a stated cap (2,000 audit entries, 5,000 decisions); the audit view keeps the newest and says when older ones are not shown. `tests/store-paging.spec.ts` runs a fake KVS that enforces the limit and fails on any literal `.limit(n)` above 100 |
| D8 | The console labelled CMT-0013 **Binding** and counted it in the headline, though its effective date (2027-07-01) is ahead and the matcher drops it as `not_effective`. The verdict path was right; the label was not | looking at the register on the demo site after seeding | a decision whose date is ahead now reads **Scheduled — not binding yet** and is counted apart; a wiring test pins it |
| D9 | **The graph mirror needs a one-time admin connection, and the console hid that.** A sync before the connection exists is skipped ("no connection"), but Settings showed it as `LAST SYNC <time>`, the same as a sync that worked | the first **Sync mirror now** on the demo site; the skip was only visible in the exported proof bundle | Settings now says *Not syncing* and where to connect it (Atlassian Administration → Connectors → Add connector → Standing Orders mirror). After connecting, the next sync pushed 1 record. A wiring test pins the order |
| **D10** | **"1 record pushed" was never checked.** `graph.setObjects` does not throw when the graph refuses: it answers `success: false`, or lists objects under `results.rejected`. The mirror ignored both and counted what it *sent*. The test mock returned a shape the real SDK never sends (`acceptedObjects`), so the suite could not see it. Separately, *pushed* and *findable in Rovo Search* are different facts — indexing runs afterwards, on Atlassian's schedule | Rovo Search did not find CMT-0013 after a sync reported 1 pushed; reading the SDK's own types (`BulkObjectResponse`, `getObjectIndexStatusByExternalId`) | the push is now counted from `results.accepted`; a refusal fails the sync and keeps the graph's own validation messages. **Check search index** in Settings asks the graph per record (`INDEXED` / `NOT_INDEXED`) and stores the answer, so it travels in the proof bundle. The mock now returns the SDK's real shape |
| **D11** | **The Rovo agent could not run its own action.** None of the three actions declared `inputs`, so the agent had nowhere to put the issue key: it showed the confirmation as *Title: SHIP-5*, the action answered "pass the issueKey", and Rovo asked for confirmation again in a loop. The handlers also ignored `payload.context.jira.issueKey`, which Rovo sends when the person is on an issue. And `check-commitment`'s string input was named `context` — the same name Rovo uses for its own context object | asking the Decision Recorder on SHIP-5 to propose a decision, Dec 17 | every action now declares typed inputs (`issueKey`; `target` + `intent`; `commitmentId` + `reason` + `issueKey`), falls back to the issue being viewed, and an override accepts the display id (`CMT-0007`) — an ambiguous one is refused, never guessed. Inputs stay untrusted: the actor still comes only from the call's `accountId`. `tests/rovo-input.spec.ts` reads the manifest and fails on an action without inputs or with one named `context` |
| **D12** | **Every mirror push had been refused by the graph.** The graph requires `atlassian:document.type.category`; the SDK's types mark it optional, so the type check passed. The refusal ("AtlassianDocumentType … category … missing") only became visible once D10 made the mirror read the graph's answer. The graph's index-status call also answered `NOT_INDEXED` for the object it had never accepted | the first sync on 4.5.0, Dec 17 — Settings showed the graph's own error | `category: 'DOCUMENT'` sent and asserted in a test; **Check search index** now reads the object back first and says *Not in the graph* plainly instead of *not indexed yet* |
| **D13** | **The actions never knew who called them.** Forge passes the invoking user as `context.principal.accountId`; the three Rovo actions read `context.accountId`, which Forge does not set. So every check from the agent or an MCP client came back *unavailable — identity unverified* (fail-closed, as designed, never an allow), every proposal failed with *could not be attributed*, and every override was refused. The workflow validator had the twin mistake (`payload.context.accountId`; Forge uses `payload.user.accountId`), which meant a documented "strict filter with an accountId" branch had never run | the Decision Recorder's second attempt on SHIP-5, after D11's fix got the issue key through | one helper (`invokingAccountId`) reads `principal.accountId`, used by all three actions; a test fails if any action reads `context.accountId` again. The validator now reads `user.accountId` and states plainly that it checks every binding decision unfiltered — a filter on a gate can only fail open |
| D14 | **The demo could not be reset.** *Remove example data* deleted only the seven seeded ids, so an override (CMT-0CAD) and the agent's draft (CMT-D403) survived; *Reload* skipped records that already existed. Reloading would have left CMT-0007 active **beside** the override that replaced it. Remove also deletes the SHIP project, and Jira Cloud keeps deleted projects in its trash, so the key may not be free to recreate | preparing the site for filming, Dec 17 | one rule decides what the example team owns — the seeded records, anything chained to them by supersession, anything evidenced by a SHIP issue. **Reset example decisions** removes those, rewrites the seven, rebuilds every index they touched, keeps the Jira project, and is audited. `tests/seed-reset.spec.ts` replays the live state |
| **D15** | **The workflow gate refused every issue in the project.** Two causes. A scope matched if *any* selector matched, so `[project:SHIP, component:payments]` ("payments writes go through the ledger") bound a checkout-copy change, SHIP-6, and the gate cited it. And any binding decision refused the transition, so the two project-wide decisions alone would have stopped all work in SHIP. No test told any-of from all-of: switching the rule left all 212 tests and all 23 benchmark cases green | wiring the validator onto SHIP's Start Progress and trying SHIP-4 and then SHIP-6, Dec 17 | a decision now binds where **all** its selectors match; the gate enforces only decisions that name a component or a repository, while project-wide ones still bind and show in the panel. Benchmark after the change: all expectations met, 0 false allows, 100/100 identical receipts. New tests pin both rules, including the SHIP-6 case |
| D16 | **Two kinds of work left no proof.** The workflow gate refused SHIP-4 on the live site, but wrote nothing to the audit log, so no file showed it. And calls that change nothing — opening the panel, reading the register, exporting CSV, checking the index — left no trace at all, so the live record could prove only 15 of the 32 features | building [docs/LIVE.md](LIVE.md), where every figure must come from a committed file | the gate now audits each refusal (`surface: workflow`). A **call ledger** counts every resolver, Rovo action, the gate and the mirror — runs, failures, first and last time, no payloads or account ids — and the proof bundle exports it. Tests fail if an entry point is added without being counted |
| D17 | **The audit log recorded the opposite of what happened.** Turning advisory mode on wrote `advisory-off`, and turning it off wrote `advisory-on`; the setting itself was right. No test read the label back | toggling advisory on and off on the live site and reading the exported proof bundle, Dec 17 | the resolver writes `advisory-on` when enforcement is switched off. `tests/proof.spec.ts` toggles it both ways and checks the two labels; it fails on the old code. The two entries already on the site's log keep the swapped labels — the log is append-only |
| D18 | **Every deploy stopped at "Packaging app files" after 30 s — then one shipped HTML as the runtime.** While packaging, the CLI downloads two runtime files from `forge-node-runtime.prod-east.frontend.public.atl-paas.net` with Node. On the developer's network Node's request to that host hung while `curl` got an answer in a second, so the 30-second limit always fired. The first workaround (`FORGE_RUNTIME_PATH` with files fetched by `curl`) took the CDN's index page for both files; 4.8.0 deployed, and every function failed with `Unexpected token '<'` until 4.9.0 replaced it minutes later | three failed deploys, then the CLI's source: the timeout is in `RuntimeBundler.packageCode`, and the only network call there is the runtime download; a one-line Node request reproduced it | `make forge-deploy` fetches both files with `curl` on every deploy (a Node probe decided this at first, but on Dec 19 it passed while the CLI's own fetch still timed out), refuses any file that starts with `<`, and sets `FORGE_RUNTIME_PATH`. `make forge-deploy-prod` does the same for production. [Screenshot of the broken version](../evidence/live/screens/deploy-broken-runtime.jpg) |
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
down by hand, keep them apart from the results, and have CI compare them.

D4–D6 are D3's lesson again, one layer further out. All 177 tests, the
typechecker, the manifest schema and a headless run of every web page passed
while the real app could not draw a single screen. The defects lived in the two
places nothing local exercised: Forge's own bundler, and the UI Kit files that
the TypeScript check never read. The first install on a real site found D4 and
D5 within the hour; D6 was found by asking what else that blind spot covered.

## Tooling friction

- **`npm test` failed with `Cannot find module @rollup/rollup-linux-arm64-gnu`** when the suite was
  run from a Linux shell against a `node_modules` installed on macOS, through a shared folder. A
  platform artifact of the setup, not a project defect; `npm i --no-save @rollup/rollup-<platform>`
  resolves it, and it is in [`RUN-GUIDE.md`](RUN-GUIDE.md) §Troubleshooting because it looks alarming.
- **`forge` is also Foundry's binary name.** On a machine with Foundry installed (Homebrew puts it at
  `/opt/homebrew/bin/forge`), `npm install -g @forge/cli` fails with `EEXIST`, and `--force` would
  break Foundry. `make forge-deploy` runs the Atlassian CLI through `npx -p @forge/cli` instead, so
  neither tool needs to move.
- **The CLI's Node range is narrow**: 16.x requires `^22.23.4 || ^24.22.1 || >=26.12.1`, so a current
  Node 26.10 is rejected. The script prefers Homebrew's `node@24` when it is installed, matching
  the app's own `nodejs24.x` runtime.
- **`forge logs` has no follow mode**, so `make forge-logs` fetches the last 30 minutes and saves them.
- **`forge lint` warned that `app.rovo` is required with `rovo:mcp` from 5 Jan 2027, while the
  published `@forge/manifest` package (13.11.0, and the 13.8.0 this repo's CI uses) rejects
  `app.rovo` as an unknown property.** Forge CLI 16.2.0 itself accepts it: with the block added,
  `forge lint` reported no issues and both environments deployed (production 2.3.0, development
  4.13.0, Dec 19). So `app.rovo` is declared within the documented limits (tag ≤ 8, description
  ≤ 100, keywords ≤ 50 characters); `npm run manifest:validate` checks those limits itself and runs
  the official package's validator on everything else. `make forge-deploy` keeps a fallback that
  passes `--no-verify` only if `app.rovo` is ever the single lint error; it was not needed.
- **`rovo:mcp` external access (Preview) failed for a Jira + Confluence app until the app declared
  `app.compatibility`.** Without it, Forge installs the app twice per site — a Jira installation and a
  Confluence installation, each with its own storage and its own *Expose tools* switch. On Dec 19 an
  external client (Claude Code) signed in but listed no tools (*Capabilities: none*) while the switch
  was on; with Confluence uninstalled the same client listed both tools at once, and reinstalling
  Confluence broke it again. Declaring Jira required and Confluence optional gives one installation
  and one store — and with Confluence connected that way, the client still listed both tools. Along the way: the sign-in lists no site when the browser is signed in to another
  Atlassian account (a private window fixed it), and `asUser()` tools are reported elsewhere to loop on
  *User consent required*. Because an external call could land where no decisions are stored, the
  agent/MCP path refuses when the installation it runs in holds no register — never a silent allow.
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

1. **Proven on a real site, and installed from the public link onto a new one; two surfaces only
   on the demo site.** On Dec 17 and 18 the app ran end to end on a demo site — every feature on
   the call ledger, in [`../evidence/live/`](../evidence/live/) and
   [ACHIEVEMENTS.md](ACHIEVEMENTS.md). On Dec 18 the production version was installed from the
   distribution link onto a brand-new developer site and worked from zero
   ([`fresh-install/`](../evidence/live/fresh-install/)). There, Confluence failed to install once
   and succeeded on retry, and Rovo had not appeared 15 minutes after the site was created — so
   the Rovo agent and the Teamwork Graph mirror (which needs an admin to connect it) are proven on
   the demo site only. [JUDGES.md](JUDGES.md) tells judges both. Going live found D4–D18.
   [`../REPO-SPEC.md`](../REPO-SPEC.md) §2.5 G1.
2. **No demo video yet** — recorded on the real site once item 1 is done. §2.5 G2.
3. **The Jira surfaces render in UI Kit; the screenshots show the web build.** The README says so
   under the gallery. Serving `web/` as Custom UI waits on item 1. §2.5 G9.
4. **CI validates `app.rovo` with our own check, not Atlassian's package.** The published
   `@forge/manifest` schema still rejects the field the Forge CLI accepts (see Tooling friction), so
   `npm run manifest:validate` checks `app.rovo` against the documented limits and runs the official
   validator on the rest. It drops out once the package catches up.
5. **Confirming a draft does not check for overlap.** On the live run the agent drafted a decision
   that restates CMT-0011, and confirming it raised no warning; the overlap check runs when a
   person writes a new decision, not when one confirms a draft. Both decisions then bind.
6. **The MCP tool has not been called from an outside client.** It needs an MCP client signed in
   to the site. The same action ran live through the Rovo agent.
