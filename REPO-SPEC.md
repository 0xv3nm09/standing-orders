# REPO-SPEC — Standing Orders

**Tier: T1 Showcase.** A judged submission with a cash prize, scored by reviewers who will never
speak to the author and who install the app into an empty site. Everything has to convince on its
own.

| | |
| --- | --- |
| **Project** | Standing Orders |
| **Brief** | [Codegeist 2026](https://codegeist2026.devpost.com/) · [rules](https://codegeist2026.devpost.com/rules) · category **Apps for Software Teams** |
| **Deadline** | **Dec 22, 2026, 12:00 pm PT** |
| **Positioning** | A Forge app that turns standing decisions into typed, versioned, superseding records, and resolves which of them bind a given context with a deterministic matcher — no model on the verdict path — returning a citation and a replayable receipt. |
| **Brief of record** | [`docs/COMPETITION.md`](docs/COMPETITION.md) — fetched and quoted verbatim, not paraphrased |
| **Judged state** | tag `v1.0-submission` — *not yet tagged; tag at submission* |

The positioning names the mechanism: *typed records · deterministic matcher · citation + receipt*.
Not "AI-powered decision intelligence".

---

## §2.2 Hard requirements → status → evidence

Lifted from the rules page. Wording in the second column is the brief's, not a restatement.

| # | Requirement (verbatim from brief) | Status | Satisfied by | Verify with |
|---|---|---|---|---|
| R1 | A Forge app "integrating at least one of Jira, Confluence, Jira Service Management, Bitbucket, Teamwork Graph, or Rovo" | ✅ | `manifest.yml` — Jira (`issuePanel`, `globalPage`, `workflowValidator`), Rovo (`rovo:agent`, `rovo:mcp`), Teamwork Graph (`graph:connector`) | `npm run manifest:validate` |
| R2 | Stage One: "unmistakably a Forge app using the platform" (pass/fail gate) | ✅ | 10 module types, Forge KVS storage, `@forge/*` only — no external backend | `grep -c '^  [a-z]' manifest.yml`; `docs/ARCHITECTURE.md` §Manifest modules |
| R3 | "a genuine, working, non-trivial implementation", not "a shallow wrapper or a single hardcoded demo path" | ⚠️ **partial — the code is complete and tested, but has never run on a real Jira site; the app id in `manifest.yml` is still all zeros** | 38 source files, one resolver shared by all five callers, 150 tests | `make check`; see §2.5 G1 |
| R4 | Category selection: Apps for Software Teams | ✅ | `docs/COMPETITION.md` §The mandate | — |
| R5 | "must be capable of being successfully installed in a judge's test environment via an installation link, it must run consistently" | ❌ | — | — (blocked on `forge register` + `forge deploy`; deliberately held — see §2.5 G1) |
| R6 | "must function as depicted in the video" | ❌ | — | — (no video yet; depends on R5) |
| R7 | Demo video "under 5 minutes", public on YouTube, "no third-party trademarks or copyrighted music" | ❌ | — | — |
| R8 | Installation link **plus all instructions** for judges to test | ⚠️ **partial — instructions written and rehearsed against the preview; the link itself needs R5** | `../submission/judge-instructions.md` | read it cold and follow it |
| R9 | "Explanation of how the project meets the technology requirement" | ✅ | `docs/COMPLIANCE.md`, README §Atlassian surface table | — |
| R10 | Originality — "newly created during the submission period", sole original work | ✅ | First commit **2026-11-08**, inside the period that opened Oct 27. The history was deliberately re-initialised on Nov 8 to one clean commit; the earlier lineage is preserved as a private bundle outside this repo and itself begins **2026-11-07**, also inside the window. Stated here so the date is not taken on trust. Never published anywhere. | `git log --reverse --date=iso --format='%ad %s' \| head -1`; the re-init is recorded in [`docs/RECORDS.md`](docs/RECORDS.md) §Repo history note |
| R11 | "All materials in English" | ✅ | every document and every UI string | — |
| R12 | IP: no infringing third-party assets | ✅ | `src/agent/icon.svg` is app-owned; no bundled fonts, images or audio | `git ls-files \| grep -Ei '\.(png\|jpg\|ttf\|woff\|mp3\|mp4)$'` → empty |
| R13 | Complete the Devpost form before the deadline | ❌ | — | — |
| **B1** | Bonus — Rovo/Assignable agents: "`rovo:agent` module, `rovo:agentConnector`, or reusable `rovo:skill`/`rovo:action` modules other agents invoke as tools" | ✅ | `rovo:agent` (Decision Recorder) + 3 `action` modules | `manifest.yml` |
| **B2** | Bonus — Atlassian MCP: "a Forge app exposing an MCP server" | ✅ | `rovo:mcp` (`so-mcp`), 2 tools | `manifest.yml` |
| **B3** | Bonus — Teamwork Graph: "connects data into the graph and/or consumes data from the TWG API" | ✅ | `graph:connector` pushing `atlassian:document` objects — the *write* path, which is GA, rather than the read API still in Preview | `src/connector/mirror.ts`; `tests/connector.spec.ts` |
| **B4** | Bonus — Marketplace published app: "published to the Marketplace or submitted for listing" | ❌ | — | — (optional 4th track; only one Bonus Prize is winnable per submission, so this is not on the critical path) |

---

## §2.3 Required-file manifest

| Path | Why it exists | State |
| --- | --- | --- |
| `README.md` | The only document most readers open | present — rewritten to the §4 blueprint |
| `LICENSE` | At repo root so GitHub detects it in the About sidebar | present — Apache-2.0 (permitted by the rules; open source is not required) |
| `.gitignore` | No secrets, no build output | present |
| `.env.example` | A reader configures the project without asking | present |
| `Makefile` | One obvious command per intent | present — `check` `test` `typecheck` `manifest` `bench` `render` `guarantee` `dev` |
| `.github/workflows/ci.yml` | A green badge that means something | present — typecheck + 150 tests + manifest schema on Node 22 and 24, **plus** a `guarantee` job asserting zero false allows and reproducible receipts, **plus** `numbers-in-sync` failing the build if a figure in `docs/RESULTS.md` was hand-edited |
| `.github/workflows/pages.yml` | The demo outlives the event | present — publishes `preview/` plus the recorded runs |
| `index.html` | Pages entry stub | present — forwards into `preview/`, carrying the hash route |
| `SYSTEM_CARD.md` | Agent identity, hard boundaries, limitations | present |
| `THIRD-PARTY-NOTICES.md` | Licence hygiene | present |
| `docs/ARCHITECTURE.md` | How it works, with file references | present |
| `docs/EVIDENCE.md` | Criteria → proof | present |
| `docs/RESULTS.md` | The measured outcome | present — **generated**, never hand-edited |
| `docs/FEEDBACK.md` | Build retrospective; sponsors read it and almost nobody writes it | present |
| `docs/DIAGRAMS.md` | Mermaid, renders on GitHub with no build step | present |
| `docs/MODEL_CARD.md` | Which model does what, and what it may not do | present |
| `docs/RUN-GUIDE.md` | Zero to running | present |
| `docs/COMPLIANCE.md` | Reviewer-facing rule-by-rule evidence | present |
| `docs/COMPETITION.md` | The brief of record, quoted | present |
| `docs/EVALUATION.md` | Test inventory and the adversarial corpus | present |
| `docs/DESIGN.md` + `preview/tokens.css` | Design system; tokens in their own real file | present |
| `docs/RECORDS.md` | Running ledger of gates, reviews and decisions | present |
| `evidence/` + `evidence/README.md` | Raw machine artifacts the docs render from | present — 14 packs |
| `eval_cases/` + `eval_results/` | Expectations committed up front; raw output | present |
| `scripts/render_results_md.mjs` | Renders the document from the artifact | present |
| `docs/screenshots/` | `cover.png`, `poster.png`, claimed UI states | **missing** — see §2.5 G3 |
| `docs/diagrams/` raster pair + `make_diagrams.py` | Hero diagram surviving both GitHub themes | **missing** — see §2.5 G4 |
| `docs/DEPLOY-forge.md` | The runbook actually followed | **missing** — cannot be written honestly until R5 runs; see §2.5 G1 |

**Deviations from the standard, with reasons.**

1. `eval_cases/cases.json` instead of `cases.yaml`. The project has no YAML dependency; adding one
   for the case library would be a new failure surface for no gain. The separation the standard
   actually requires — hand-authored expectations, committed before the run, never machine-edited —
   is intact.
2. `scripts/render_results_md.mjs` instead of `.py`. This is a Node/TypeScript repo; a Python
   dependency would break the zero-extra-tooling quickstart.
3. No `docs/<SPONSOR>.md`. The sponsor *is* the platform, so the per-surface call detail lives in
   `docs/ARCHITECTURE.md` §Manifest modules and the README's Atlassian surface table rather than in
   a separate file that would duplicate both.
4. `LICENSE` is Apache-2.0, not MIT. The rules do not require open source at all; Apache-2.0 is
   permitted and GitHub detects it.

---

## §2.4 Evidence map plan

`docs/EVIDENCE.md` maps each of the five criteria (20% each) to its proof.

| Criterion | What the project does for it | Proof |
| --- | --- | --- |
| Technological Implementation | One resolver serves five callers; strictly-consistent index reads; per-user permission filtering; fail-closed contract; 10 Forge module types | `make check` · `docs/ARCHITECTURE.md` · `tests/architecture.spec.ts` |
| Design | Five coherent surfaces with one visual language; four explicit panel states; a zero-credential preview of all of them | `make dev` · `docs/DESIGN.md` · `preview/tokens.css` |
| Potential Impact | A named gap in Atlassian's own model (no Decision object type) plus survey evidence of the demand | `docs/COMPETITION.md` §The mandate · README §The problem |
| Innovation/Idea | Supersession as a first-class, fail-closed primitive; the receipt; the model proposes, code decides | `docs/RESULTS.md` invariants table · `docs/MODEL_CARD.md` |
| Presentation | ❌ the video — the single largest unscored share | — |

**The 60-second tour** (for a reviewer with no Jira site and no credentials):

1. `make dev` → `http://localhost:4321`. Open the **Issue panel** tab: three decisions bind SHIP-4,
   each with an owner, a date and its evidence link.
2. **Use cases** tab → run `blocked-by-june-decision`. The verdict is `block` citing `CMT-0007`,
   dated 2026-06-21. Expand the receipt: eight deterministic trace steps.
3. Open [`evidence/blocked-by-june-decision.json`](evidence/blocked-by-june-decision.json). It is
   the same receipt, recorded by `npm run bench`, with the expectation that was committed before
   the run.
4. `make guarantee` → `OK — 15 cases, false allows: 0, determinism: 100/100 identical`. That is the
   assertion CI makes on every push.

---

## §2.5 Gap list, ranked by what a reviewer notices first

| | Gap | Why it ranks here | Fix |
| --- | --- | --- | --- |
| **G1** | **Never deployed.** `manifest.yml` app id is `00000000-…-000000000000`; no distribution link exists. R5 and R6 both fail on this, and it caps Technological Implementation. | It is the first thing a judge tries to do, and the rules make it a hard requirement. **Deliberately held at the author's instruction** — not an oversight. | `forge register` → `forge deploy -e development` → `forge install` → smoke the five surfaces → `forge deploy -e production` → share link. Then write `docs/DEPLOY-forge.md` from what actually happened. |
| **G2** | **No demo video.** A full 20% of the score, and the criterion most entrants under-invest in. | Presentation is scored on the video alone; there is nothing else to score. | Script exists in the build plan. Record after G1, under 5:00, YouTube public, no third-party music. |
| **G3** | **No screenshots.** `docs/screenshots/` is empty, so the README has no poster and the claimed UI states are unillustrated. | A README with no picture reads as unfinished before a word is read. | Capture from the running preview (and from the real site after G1): `poster.png`, `cover.png`, the four panel states, the console register and audit tabs. |
| **G4** | **No hero diagram raster pair.** `docs/DIAGRAMS.md` is Mermaid-only; the README has no themed diagram. | Lower cost than G3 and only affects the README's middle. | `docs/diagrams/make_diagrams.py` → `how-it-works-{light,dark}.png`, embedded via `<picture>`. |
| **G2.5** | **The idea is in a crowded clone cluster** — at least six Codegeist entries, most named *Precedent*, occupy it; one shares the tagline almost verbatim. Innovation/Idea (20%) will be shared. | A judge who has already scored five of these reaches ours with the novelty spent. | Compete on execution, which the field is thin on: the end-to-end benchmark, the receipts, and a video that shows a corrupt chain failing closed. Full analysis in [`docs/CLONE-CHECK.md`](docs/CLONE-CHECK.md). |
| **G5** | **The Build Workbook is stale.** The planning `.md` outside this repo is dated Nov 14 and predates receipts, the `@forge/llm` assist path, FR-15…FR-18 and T-20…T-45. | Judges never see it; it only misleads the author. | Reconcile against the code, or mark it superseded by `docs/`. |
| **G6** | **Marketplace listing not submitted** (B4). | Optional. Only one Bonus Prize is winnable per submission and B1–B3 already qualify. | Ecoscanner checks before Dec 31 if time allows. |
| **G7** | `discardDraft`, `removeSeedData` and `syncMirrorNow` take no actor and write no audit entry. | A reviewer reading the resolver may notice the asymmetry with the audited paths. | Thread `accountId` through and append an audit entry, as the other mutations do. |
| **G8** | `core/` imports `store/store` and `@forge/api` (finding F4), so the layering guard is weaker than the doc implies. | Internal consistency only; no behavioural effect. | Either move the seams behind injected deps, or narrow the doc's claim to what the test actually enforces. |

**Build order for the remaining 13 days: G1 → G2 → G3 → G4, then G7/G8 if time allows.**
G1 unblocks G2 and half of G3, so nothing else should start before it.

---

## §5 GitHub surface

| Setting | Value |
| --- | --- |
| **About** | Decisions and requirements as versioned records that bind people and AI agents — a Forge app for Jira. |
| **Topics** | `atlassian-forge` · `jira` · `rovo` · `mcp` · `teamwork-graph` · `decision-records` · `ai-agents` · `codegeist` · `typescript` |
| **Website** | the Pages URL (live once the repo is public), then the Marketplace listing if B4 happens |
| **Pages** | `pages.yml`, publishing `preview/` + the recorded runs. Private repos need a paid plan; it goes live when the repo does. |
| **Social preview** | `docs/screenshots/poster.png` — blocked on G3 |
| **License detected** | confirm the sidebar reads "Apache-2.0" |
| **Releases** | tag `v1.0-submission` at submission so the judged commit is unambiguous |
| **Default branch** | `main`, clean history, no archives in the tree |
| **Visibility** | **private until submission.** The rules require a judge-testable install link, not a public repo. |
