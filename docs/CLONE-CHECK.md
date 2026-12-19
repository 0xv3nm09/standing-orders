# Clone check — Dec 9, 2026

The playbook calls for this to be re-run near the deadline, not once at the start.
It was, and the result changes where effort should go.

## The field

A large cluster of Codegeist 2026 entries occupies the same idea — most of them
literally named *Precedent*. All are public on GitHub.

| Entry | Its own positioning | Overlap with Standing Orders |
| --- | --- | --- |
| `harshkumarsingh12/precedent` | "Decisions your agents cannot ignore: records team decisions, checks Jira work items and agent plans against them, and blocks work that contradicts one" | Near-total, including the tagline |
| `bchuazw/precedent` | "remembers your team's decisions and flags work that contradicts them (Jira, Confluence, Rovo, MCP)" | Near-total, plus a Confluence surface we do not have |
| `ray3242/money-plays` → `precedent/` | Decision Ledger in Forge KVS, search, status filters, **supersede** (author-only, history never erased), `rovo:agent` with 4 actions, `rovo:mcp`, 70 vitest tests | Near-total, **including supersession and the same three bonus tracks** |
| `Shijas786/codegeist-2026-forge-app` | "Decision memory for Jira, Rovo and coding agents"; `DECISION:` comment trigger, drift view, review queue | High |
| `zouhirmahjoubi/precedent` | "Remembers what your team decided and why, flags new Jira work that goes against it"; keyword prefilter, then **the model judges**, verdict cached | High |
| `Vaishnavi0812-hub/precedent` | "surfaces past incidents and decisions at the moment of change"; déjà-vu panel, one-click guardrails | High |
| `wsjgdg/fortune` → `codegeist/precedent/` | Bitbucket app surfacing review objections already raised | Adjacent |
| `toskaman/anticipate-codegeist-2026` | "Decision Firewall" workflow validator, 6 MCP tools, slip propagation | Adjacent |

## What this means

**The idea is not defensible.** It is what a model proposes to anyone who types
"Teamwork Graph plus decisions", so Innovation/Idea (20%) will be shared across a
crowded field however the submission is written. Pretending otherwise would be the
mistake; the response is to compete where the field is thin.

## Where the field is actually thin

Read against their own descriptions, not ours:

| Dimension | The field | Standing Orders |
| --- | --- | --- |
| **Who decides** | Several route matched decisions **to a model** to judge contradiction (`zouhirmahjoubi` states this outright) | The verdict is a pure function; no model on the path, enforced by an import-graph test that fails the build |
| **Supersession under corruption** | `ray3242` has supersede; no entry shows what happens to a **broken** chain | 8 corrupt states — cycle, dangling, draft successor, retired successor, not-yet-effective replacement, over-long chain — every one keeps the old constraint binding and reports the anomaly. An empty binding set returns `allow`, so this is the difference between a guardrail and a silent revocation |
| **Evidence** | Test counts (`ray3242`: 70 tests) | Expectations committed before the run, machine artifact, documents generated from it, CI failing on a single false allow or a hand-edited figure |
| **Reproducibility** | not claimed by any entry read | Byte-identical verdict, citation and trace, 100/100 |
| **Refusal semantics** | not described by any entry read | `unavailable` is a distinct outcome from `allow`; unreadable store and unverified caller both refuse |
| **Honesty** | no entry read discloses a gap | The remaining gaps and the mocked benchmark platform calls are stated in the README, REPO-SPEC, COMPLIANCE and SYSTEM_CARD |

## Consequence for the remaining time

Do not spend it restating the idea. Spend it making the execution gap legible to a
judge in under a minute: the end-to-end benchmark, the recorded receipts, and the
demo video that shows a corrupt chain failing closed. That is the part of the score
the field cannot copy before Dec 22.

Re-run this check once more before submitting; the Devpost gallery fills up late.
