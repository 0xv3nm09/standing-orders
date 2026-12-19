# Standing Orders over MCP

The app is an MCP server at its own address, so any AI tool can ask what binds a piece of work and
get the same verdict a person gets in Jira. The short version is in the
[README](../README.md#use-it-from-any-ai-tool-mcp); the judges' walkthrough is step 7 of
[JUDGES](JUDGES.md).

## Connect

Two tools: **`check-commitment`** (read-only) and
**`propose-commitment`** (drafts only; a person confirms). `record-override` is not offered: an
outside agent can ask and propose, never overturn a decision.

1. **Switch it on for your site** — admin.atlassian.com → Apps → Sites → *your site* → Connected
   apps → Standing Orders → Details → Tools → **Expose tools to MCP-compatible apps** → Enable tools.
   Atlassian keeps it off until an admin does this.
2. **Connect a client** — Claude Code:
   ```bash
   claude mcp add --transport http standing-orders https://mcp.atlassian.com/forge/7a522f7c-1cb6-4631-ad4c-769e1d322a86
   ```
   then `/mcp` → standing-orders → Authenticate, and pick your site. Claude, Cursor and VS Code take
   the same address.
3. **Ask** — *"Use standing-orders check-commitment with target SHIP-4 and intent 'write payout
   corrections straight to the payments database'."*

## What it did on Dec 19

From Claude Code on the demo site ([record](../evidence/live/mcp-2026-12-19.json)):

| Request | Answer |
| --- | --- |
| SHIP-4 — write straight to the payments database | **BLOCK**, citing CMT-0007, with the full trace — and the same row on the app's audit log, under the person who asked |
| `repo:unrelated-repo` — update the README | **ALLOW** — nothing binds it |
| SHIP-7 — publish to the event bus | **BLOCK**, the two replaced decisions shown as dropped |
| Propose from SHIP-5's thread | a **draft** that binds nothing until a person confirms it |
| "Override CMT-0007" | refused — there is no override tool |

## Gate a merge or an agent

`check-commitment` answers one question: *does the team already constrain this?*

```jsonc
// tool: check-commitment (MCP)
{
  "target": "repo:payments-api",          // issue key or selector; defaults to the issue being viewed
  "intent": "add an event bus publisher"  // free text, deliberately never read by the decision
}
```

```jsonc
{
  "verdict": "block",
  "bindingCount": 2,
  "citing": {
    "displayId": "CMT-0007",
    "statement": "Payments writes go through the ledger service only.",
    "owner": "<account-id>",
    "effective_from": "2026-06-21",
    "evidence": ["https://your-site.atlassian.net/browse/SHIP-18"]
  },
  "trace": [
    { "step": "context",     "detail": "repo:payments-api @ 2026-11-10" },
    { "step": "index",       "detail": "3 keys → 4 candidate ids" },
    { "step": "permissions", "detail": "4/4 visible" },
    { "step": "binding",     "detail": "<id-1>, <id-2>" },
    { "step": "citation",    "detail": "CMT-0007 (narrowest scope of 2)" }
  ]
}
```

A gate should read `block` as *consult the record first* — the citation names the decision, its
owner, its date and its evidence, and the only legitimate way past it is an override on the record,
with a reason and a name attached. `unavailable` means nothing was verified; a gate that cannot
verify should stop, not proceed.

## The honest boundary

The check resolves **scope, not meaning.** It tells you what binds a
context. Judging whether a paraphrased action violates a decision's intent is the caller's job, or a
human's.

## What it took

Getting there took three things the docs do not put in one place: `app.rovo` metadata, the admin
switch, and **one installation for Jira and Confluence** (`app.compatibility`) — with two separate
installations the client signed in and listed no tools. Written up in [FEEDBACK](FEEDBACK.md).
