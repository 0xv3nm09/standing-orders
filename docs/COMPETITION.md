# Competition reference — Codegeist 2026

The mandate this project was built against, recorded for traceability.
Fetched and verified 18 Nov 2026 from
[the Devpost page](https://codegeist2026.devpost.com/) and
[the official rules](https://codegeist2026.devpost.com/rules).

## The mandate

> Build with context. Ship with confidence.

A Forge app integrating at least one of Jira, Confluence, Jira Service
Management, Bitbucket, Teamwork Graph, or Rovo. Atlassian frames the Teamwork
Graph as organizational memory connecting "goals, work, people, **decisions**,
and outcomes" — notable, because the graph's object catalog still has no
Decision object type. This project exists in exactly that gap.

**Category entered:** Apps for Software Teams.

## Dates

| Milestone | Date | Status |
| --- | --- | --- |
| Submission period opens | Oct 27, 2026 (9:00 am PT) | passed |
| Live build session (Zoom) | Nov 17, 2026, 12:00–12:45 ET | passed; recording on YouTube |
| **Submission deadline** | **Dec 22, 2026, 12:00 pm PT** | open |
| Judging period | Jan 5 – Feb 3, 2027 | — |
| Winners announced | on or around Feb 15, 2027 | — |

## Judging

Stage One is pass/fail viability (unmistakably a Forge app using the platform).
Stage Two scores five criteria, **20% each**:

1. **Technological Implementation** — "a genuine, working, non-trivial
   implementation", not "a shallow wrapper or a single hardcoded demo path".
2. **Design** — "complete, coherent product experience", not just a proof of
   concept.
3. **Potential Impact** — "credible, specific case for solving a real problem
   for a real audience".
4. **Innovation/Idea** — novelty versus existing concepts.
5. **Presentation** — the video shows the project working end to end and
   communicates problem, audience, and why it matters.

Ties break on the first listed criterion, then sequentially; full ties go to a
judge vote.

## Bonus prize tracks ($1,500 × 6 winners each)

| Track | Requirement (from the page) | This project |
| --- | --- | --- |
| Best Agents – Rovo/Assignable agents | `rovo:agent` module, `rovo:agentConnector`, or reusable `rovo:skill`/`rovo:action` modules other agents invoke as tools | ✅ `rovo:agent` (Decision Recorder) + three `rovo:action` modules |
| Best app with Atlassian MCP | "a Forge app exposing an MCP server" | ✅ `rovo:mcp` exposing `check-commitment` and `propose-commitment` |
| Best apps with Teamwork Graph integration | "connects data into the graph and/or consumes data from the TWG API" | ✅ `graph:connector` pushing `atlassian:document` objects |
| Best Marketplace published app | "published to the Marketplace or submitted for listing" — listing link or review ticket required | ⏳ optional; requires submitting for listing |

One submission may win at most one Grand Prize and one Bonus Prize; entering
several tracks is allowed.

## Prizes

| Place | Per category (3 categories) |
| --- | --- |
| 1st | $15,000 + 2 tickets to Team 2027 (AMER, travel excluded) + blog recognition + Williams Racing swag |
| 2nd | $8,000 |
| 3rd | $5,000 |
| Participation | swag pack, first-come first-served, 300 total, one per entrant, max 4 per submission |

## Submission requirements (the checklist)

- [ ] **Access** — installation link + all instructions for judges to test
      (Forge app distribution share link; draft template in the submission
      folder, not in this repo)
- [ ] **Demo video** — under 5 minutes, public on YouTube, demonstrating the
      project and any bonus-prize specifics; no third-party trademarks or
      copyrighted music
- [ ] **Category + bonus selections** with supporting materials
- [ ] **Explanation** of how the project meets the technology requirement
- [ ] **All materials in English**
- [ ] Complete the full Devpost form before the deadline — drafts are editable
      until it closes; nothing may change afterward except sponsor-permitted
      fixes

## Rules that bind this project

- **Originality:** newly created during the submission period (this repo's
  first commit is inside it), or rebuilt in Forge with a manifest and at least
  one module; sole original work; no financial/preferential support from the
  sponsor.
- **IP:** entrants retain ownership; the sponsor receives a non-exclusive
  judging license; **open source is not required** (this repo is Apache-2.0,
  which is permitted); no malware or infringing material.
- **Judge environments:** the app "must be capable of being successfully
  installed in a judge's test environment via an installation link, it must
  run consistently", and "must function as depicted in the video".
- **AI usage:** no disclosure requirement in the rules; judges assess
  genuineness of the implementation.
- **Disqualification risks to manage:** IP violations (third-party assets —
  the manifest references only our own resources), malware, ineligible
  territories, conflicts of interest.
- **Verification:** winners complete affidavits within 10 business days of
  request; prizes deliver within 60 days; taxes on the winner.

## Compliance snapshot

| Requirement | Status | Evidence |
| --- | --- | --- |
| Forge platform + ≥1 Atlassian capability | ✅ | manifest: Jira, Rovo, Teamwork Graph modules |
| Category | ✅ | Apps for Software Teams |
| Originality window | ✅ | created inside the period; never published before |
| Judge-environment install | ⏳ | blocked on `forge register` + distribution link — see [records](RECORDS.md) |
| Video | ⏳ | script drafted in the build plan; not yet recorded |
| Bonus tracks | ✅ eligible ×3, optional 4th | modules present; demonstrated in the local preview |
| Third-party assets | ✅ | icons reference app-owned resources only |
| English materials | ✅ | all docs and copy |
