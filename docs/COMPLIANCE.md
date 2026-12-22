# Compliance

Rule-by-rule, with the evidence in the "where" cell. **Every "where" is checkable in this repo.**

**Legend** — ✅ met · ⚠️ partial, with the gap named in the same cell · ❌ not met

The brief is quoted verbatim in [`COMPETITION.md`](COMPETITION.md); nothing below paraphrases a
requirement into something easier to satisfy.

## Platform and category

| Rule | Status | Where |
| --- | --- | --- |
| A Forge app "integrating at least one of Jira, Confluence, Jira Service Management, Bitbucket, Teamwork Graph, or Rovo" | ✅ | [`manifest.yml`](../manifest.yml) declares **three** of the six: Jira (`jira:issuePanel` `so-issue-panel`, `jira:globalPage` `so-console`, `jira:workflowValidator` `so-validator`), Rovo (`rovo:agent` `so-capture-agent`, `rovo:mcp` `so-mcp`), Teamwork Graph (`graph:connector` `so-graph-mirror`). Verify: `npm run manifest:validate` |
| Stage One — "unmistakably a Forge app using the platform" | ✅ | 10 module types; storage is Forge KVS via [`src/store/store.ts`](../src/store/store.ts) and nothing else; no external backend, no own database, no own HTTP server. `grep -rln '@forge/kvs' src/` returns exactly one file |
| Category — Apps for Software Teams | ✅ | [`COMPETITION.md`](COMPETITION.md) §The mandate |
| "a genuine, working, non-trivial implementation", not "a shallow wrapper or a single hardcoded demo path" | ✅ **non-trivial, tested, and run on real Jira sites** — on the demo site, and installed from the distribution link onto a brand-new site ([`../evidence/live/fresh-install/`](../evidence/live/fresh-install/)) | One resolver — [`src/core/resolve.ts`](../src/core/resolve.ts) — serves all five callers: the issue panel, the MCP tool, the Rovo agent, the workflow validator and the console. 235 tests across 20 suites, including the adversarial corpus. No branch of the check is demo-only: the Use-cases tab runs the same `runCheck` the MCP tool calls, which is why running it writes real audit entries. Live record: [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md) |

## Submission artifacts

| Rule | Status | Where |
| --- | --- | --- |
| Installation link for a judge's test environment | ✅ | production 2.4.0 distribution link (Jira required, Confluence optional) in [`JUDGES.md`](JUDGES.md); installed from it onto a brand-new site on Dec 18 and run from zero — [`../evidence/live/fresh-install/`](../evidence/live/fresh-install/) |
| "all instructions for judges to test" | ✅ **rehearsed cold on a brand-new site** | [`JUDGES.md`](JUDGES.md): install, load the example team, run every use case, the workflow gate, the Rovo agent, and MCP from an outside client |
| Demo video "under 5 minutes", public on YouTube | ✅ | [https://youtu.be/0K_3kNlq7KY](https://youtu.be/0K_3kNlq7KY), under 4 minutes, with chapters; footage from the live Jira site, no music |
| "must function as depicted in the video" | ❌ | depends on the two rows above |
| Category + bonus selections with supporting materials | ✅ | this document and the README's Atlassian surface table |
| "Explanation of how the project meets the technology requirement" | ✅ | this document, §Platform and category |
| All materials in English | ✅ | every document in `docs/`, every UI string in `src/frontend/` |
| Devpost form complete before Dec 22, 2026 12:00 pm PT | ❌ | not submitted |

## Bonus tracks

Only one Bonus Prize is winnable per submission; three are qualified on module evidence.

| Track | Requirement (from the page) | Status | Where |
| --- | --- | --- | --- |
| Best Agents — Rovo/Assignable agents | "`rovo:agent` module, `rovo:agentConnector`, or reusable `rovo:skill`/`rovo:action` modules other agents invoke as tools" | ✅ | `rovo:agent` `so-capture-agent` with the committed prompt [`src/agent/capture-prompt.md`](../src/agent/capture-prompt.md), plus three `action` modules — `check-commitment`, `propose-commitment`, `record-override` — which other agents can invoke as tools |
| Best app with Atlassian MCP | "a Forge app exposing an MCP server" | ✅ | `rovo:mcp` `so-mcp`, exposing `check-commitment` and `propose-commitment`. `record-override` is deliberately **not** exposed — asserted by `tests/architecture.spec.ts` ("the MCP surface never exposes record-override"), because a remote caller should not be able to grant itself a bypass |
| Best apps with Teamwork Graph integration | "connects data into the graph and/or consumes data from the TWG API" | ✅ | `graph:connector` `so-graph-mirror` pushes confirmed decisions as `atlassian:document` objects — [`src/connector/mirror.ts`](../src/connector/mirror.ts), [`tests/connector.spec.ts`](../tests/connector.spec.ts). The **write** path was chosen because it is GA; the read API was still in Preview as of 11 Nov 2026, so building on it would have put the track's qualification behind an access gate |
| Best Marketplace published app | "published to the Marketplace or submitted for listing" | ❌ | not submitted. Optional, and off the critical path since B1–B3 already qualify |

## Rules that bind the entry

| Rule | Status | Where |
| --- | --- | --- |
| Originality — "newly created during the submission period" | ✅ | Submission period opened Oct 27, 2026; first commit **2026-11-08**. The history was deliberately re-initialised on Nov 8 to a single clean commit — the earlier lineage is kept as a private bundle outside this repo and starts **2026-11-07**, also inside the window, so the claim does not depend on the rewrite. Verify: `git log --reverse --date=iso --format='%ad %s' \| head -1`, and [`RECORDS.md`](RECORDS.md) §Repo history note |
| Sole original work; no sponsor support | ✅ | single-author history; `git log --format='%an' \| sort -u` |
| No infringing third-party material | ✅ | the images are of three kinds, all made for this repo: screenshots of this app's own web build (`docs/screenshots/`, captured by script); screenshots of this app running on our own Jira site and of Claude Code calling its MCP tools (`evidence/live/screens/`, `evidence/live/fresh-install/`), where Atlassian's and Anthropic's interfaces appear only as the place the app runs or the client that called it, never as our branding; and the banner and posters (`docs/posters/`), rendered from the committed data by `scripts/render_posters.mjs`. The web build bundles Geist and Geist Mono under SIL OFL 1.1; no audio or video. The one icon, [`src/agent/icon.svg`](../src/agent/icon.svg), is original. Full accounting in [`../THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md) |
| No malware | ✅ | no network egress outside `@forge/*`; no `eval`, no dynamic `import()` of remote code, no shell execution anywhere in `src/` |
| Open source not required; licence permitted | ✅ | Apache-2.0 at repo root — [`../LICENSE`](../LICENSE) |
| Entrant retains IP; sponsor gets a judging licence | ✅ | Apache-2.0 grants more than the judging licence requires; ownership is retained |
| Winner verification within 10 business days if requested | ✅ | understood; no repo action |

## What a reviewer should distrust

Stated plainly, because a submission that claims everything is verified is harder to believe:

- **The benchmark is not the live run.** The 15 recorded cases in `docs/RESULTS.md` run the real
  resolver, matcher, verdict and receipt code against a seeded store with the Forge platform calls
  mocked. What ran on real sites is separate and smaller — the four use cases, the panel, the
  workflow gate and the rest in [`ACHIEVEMENTS.md`](ACHIEVEMENTS.md) — and is recorded in
  [`../evidence/live/`](../evidence/live/).
- **The permission filter was observed live only for a site admin.** Real Jira permission responses
  came back on every live check, but always "can see"; the definitive-no / inconclusive split is
  asserted in tests, not observed.
- **External MCP was proven with one client.** Claude Code called both tools from outside Atlassian on
  Dec 19 ([record](../evidence/live/mcp-2026-12-19.json)); other MCP clients were not tried, and the
  endpoint is an Atlassian Preview.
