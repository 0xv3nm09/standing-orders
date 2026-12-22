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
| R3 | "a genuine, working, non-trivial implementation", not "a shallow wrapper or a single hardcoded demo path" | ✅ run end to end on a real site (development) on Dec 17 — panel, gate, Rovo agent, override, graph mirror via Rovo Search, use cases; on production 2.4.0 on Dec 19 — the workflow gate again, and the MCP tools from Claude Code | One resolver shared by all five callers; 235 tests; [`evidence/live/`](evidence/live/) | `make check`; `evidence/live/README.md` |
| R4 | Category selection: Apps for Software Teams | ✅ | `docs/COMPETITION.md` §The mandate | — |
| R5 | "must be capable of being successfully installed in a judge's test environment via an installation link, it must run consistently" | ✅ installed from the distribution link onto a brand-new developer site on Dec 18 and run from zero (Confluence needed one retry) | production 2.1.0; [`evidence/live/fresh-install/`](evidence/live/fresh-install/) | [`docs/JUDGES.md`](docs/JUDGES.md) |
| R6 | "must function as depicted in the video" | ❌ | — | — (no video yet; depends on R5) |
| R7 | Demo video "under 5 minutes", public on YouTube, "no third-party trademarks or copyrighted music" | ❌ | — | — |
| R8 | Installation link **plus all instructions** for judges to test | ✅ link enabled (Sharing with anyone; Jira, Confluence); instructions rehearsed on a brand-new site | [`docs/JUDGES.md`](docs/JUDGES.md) | follow it cold on a new developer site |
| R9 | "Explanation of how the project meets the technology requirement" | ✅ | `docs/COMPLIANCE.md`, README §Atlassian surface table | — |
| R10 | Originality — "newly created during the submission period", sole original work | ✅ | First commit **2026-11-08**, inside the period that opened Oct 27. The history was deliberately re-initialised on Nov 8 to one clean commit; the earlier lineage is preserved as a private bundle outside this repo and itself begins **2026-11-07**, also inside the window. Stated here so the date is not taken on trust. Never published anywhere. | `git log --reverse --date=iso --format='%ad %s' \| head -1`; the re-init is recorded in [`docs/RECORDS.md`](docs/RECORDS.md) §Repo history note |
| R11 | "All materials in English" | ✅ | every document and every UI string | — |
| R12 | IP: no infringing third-party assets | ✅ | the images are of three kinds, all made for this repo: screenshots of this app's own web build (`docs/screenshots/`, captured by script); screenshots of this app running on our own Jira site and of Claude Code calling its MCP tools (`evidence/live/screens/`, `evidence/live/fresh-install/`), where Atlassian's and Anthropic's interfaces appear only as the place the app runs or the client that called it, never as our branding; and the banner and posters (`docs/posters/`), rendered from the committed data by `scripts/render_posters.mjs`. The web build bundles Geist and Geist Mono under SIL OFL 1.1; no audio or video; `src/agent/icon.svg` is original | `git ls-files \| grep -Ei '\.(png\|jpg\|ttf\|woff\|mp3\|mp4)$'` → only `docs/screenshots/`, `docs/posters/` and `evidence/live/` images |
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
| `.github/workflows/ci.yml` | A green badge that means something | present — typecheck + 235 tests + manifest schema + a case-sensitive link check + a counts check + a contrast audit on Node 22 and 24, **plus** a `guarantee` job asserting zero false allows and reproducible receipts, **plus** `numbers-in-sync` failing the build if a figure in `docs/RESULTS.md` was hand-edited |
| `.github/workflows/pages.yml` | The demo outlives the event | present — builds `web/` and publishes it with the recorded runs |
| `index.html` | Pages entry stub | not needed — the interface's own `web/dist/index.html` is the site root, and Vite's hashed asset names make the old cache-busting redirect redundant |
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
| `docs/DESIGN.md` + `web/tailwind.config.js` | Design system as code | present |
| `docs/RECORDS.md` | Running ledger of gates, reviews and decisions | present |
| `evidence/` + `evidence/README.md` | Raw machine artifacts the docs render from | present — 14 packs |
| `eval_cases/` + `eval_results/` | Expectations committed up front; raw output | present |
| `scripts/render_results_md.mjs` | Renders the document from the artifact | present |
| `docs/screenshots/` | `poster.png` plus every page | present — ten screenshots, regenerated by `scripts/capture_screenshots.mjs` from the built site, which fails on a page error or a missing heading |
| `docs/diagrams/` raster pair + `make_diagrams.py` | Hero diagram surviving both GitHub themes | **missing** — see §2.5 G4 |
| `docs/DEPLOY-forge.md` | The runbook actually followed | **dropped** — the runbook that was followed is `make forge-deploy` / `make forge-deploy-prod` ([RUN-GUIDE](docs/RUN-GUIDE.md)), and the judge install is [JUDGES.md](docs/JUDGES.md), both run for real |

**Deviations from the standard, with reasons.**

1. `eval_cases/cases.json` instead of `cases.yaml`. The project has no YAML dependency; adding one
   for the case library would be a new failure surface for no gain. The separation the standard
   actually requires — hand-authored expectations, kept apart from the results, never machine-edited —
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
| Design | Ten pages in one design system (React, Vite, Tailwind), contrast-audited in CI; the interface runs the shipped matcher | `make dev` · `web/` · `docs/screenshots/` |
| Potential Impact | A named gap in Atlassian's own model (no Decision object type) plus survey evidence of the demand | `docs/COMPETITION.md` §The mandate · README §The problem |
| Innovation/Idea | Supersession as a first-class, fail-closed primitive; the receipt; the model proposes, code decides | `docs/RESULTS.md` invariants table · `docs/MODEL_CARD.md` |
| Presentation | ❌ the video — the single largest unscored share | — |

**The 60-second tour** (for a reviewer with no Jira site and no credentials):

1. `make dev` → `http://localhost:4321`. Open the **Issue panel**: three decisions bind SHIP-4,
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
| **G1** | **Two surfaces proven on the demo site only.** The production app installs from the distribution link and runs from zero on a brand-new site (Dec 18, `evidence/live/fresh-install/`), but Rovo had not appeared there 15 minutes after the site was created, and the Teamwork Graph mirror needs an admin to connect it. Both ran on the demo site (`docs/ACHIEVEMENTS.md`). | A judge without Rovo cannot try the agent. | `docs/JUDGES.md` says so and points at the recorded agent runs; re-check Rovo on the new site before submitting. |
| **G2** | **No demo video.** A full 20% of the score, and the criterion most entrants under-invest in. | Presentation is scored on the video alone; there is nothing else to score. | Script exists in the build plan. Record after G1, under 5:00, YouTube public, no third-party music. |
| ~~G3~~ | ~~No screenshots~~ — **closed Dec 9.** Ten screenshots of the rebuilt interface, captured by script from the built site. | — | — |
| **G4** | **No hero diagram raster pair.** `docs/DIAGRAMS.md` is Mermaid-only; the README has no themed diagram. | Lower cost than G3 and only affects the README's middle. | `docs/diagrams/make_diagrams.py` → `how-it-works-{light,dark}.png`, embedded via `<picture>`. |
| **G2.5** | **The idea is in a crowded clone cluster** — at least six Codegeist entries, most named *Precedent*, occupy it; one shares the tagline almost verbatim. Innovation/Idea (20%) will be shared. | A judge who has already scored five of these reaches ours with the novelty spent. | Compete on execution, which the field is thin on: the end-to-end benchmark, the receipts, and a video that shows a corrupt chain failing closed. Full analysis in [`docs/CLONE-CHECK.md`](docs/CLONE-CHECK.md). |
| ~~G5~~ | ~~The Build Workbook is stale~~ — **closed Dec 15.** A dated addendum records every divergence since Nov 14: the site-wide-only mirror, the seventh seeded record, the two MCP tools, the web build, the counts. | — | — |
| **G6** | **Marketplace listing not submitted** (B4). | Optional. Only one Bonus Prize is winnable per submission and B1–B3 already qualify. | Ecoscanner checks before Dec 31 if time allows. |
| ~~G7~~ | ~~`discardDraft`, `removeSeedData` and `syncMirrorNow` wrote no actor~~ — **closed.** All three now write an attributed audit entry (`src/frontend/resolver.ts`). | — | — |
| ~~G8~~ | ~~`core/` layering weaker than the doc implied~~ — **closed.** The rule was narrowed to what the code does — `matcher`, `verdict`, `selectors`, `types` are pure; only `permissions.ts` calls product APIs; `resolve.ts` may read the store, never the model — and `tests/architecture.spec.ts` enforces all three. | — | — |
| **G9** | **The Jira surfaces render in UI Kit; the screenshots show the web build.** The README and the web build both say so, but a judge installs a plainer-looking panel than the pictures. | Visible on first install. | Custom UI conversion: serve `web/` as the panel and console resources, with `@forge/bridge` `invoke` in place of the in-memory store. Only after G1, so the backend is proven first. |

**Build order for the remaining days (from Dec 15): G1 → G2, then G9 and G4 if time allows.**
G1 unblocks G2 and makes G9 testable, so nothing else should start before it.

---

## §5 GitHub surface

| Setting | Value |
| --- | --- |
| **About** | Decisions and requirements as versioned records that bind people and AI agents — a Forge app for Jira. |
| **Topics** | `atlassian-forge` · `jira` · `rovo` · `mcp` · `teamwork-graph` · `decision-records` · `ai-agents` · `codegeist` · `typescript` |
| **Website** | the Pages URL (live once the repo is public), then the Marketplace listing if B4 happens |
| **Pages** | `pages.yml`, building `web/` and publishing it with the recorded runs. Private repos need a paid plan; it goes live when the repo does. |
| **Social preview** | `docs/screenshots/poster.png` — upload it under Settings → Social preview when the repo goes public |
| **License detected** | confirm the sidebar reads "Apache-2.0" |
| **Releases** | tag `v1.0-submission` at submission so the judged commit is unambiguous |
| **Default branch** | `main`, clean history, no archives in the tree |
| **Visibility** | **private until submission.** The rules require a judge-testable install link, not a public repo. |
