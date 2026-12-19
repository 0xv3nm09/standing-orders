# Bonus prizes — write-ups

Codegeist 2026 asks each bonus entry for a write-up. One bonus prize is winnable per submission;
Standing Orders qualifies for three. Rule-by-rule status is in [COMPLIANCE](COMPLIANCE.md#bonus-tracks).

**Best app with Atlassian MCP** — `rovo:mcp` (`so-mcp`) exposes `check-commitment` and
`propose-commitment` at `https://mcp.atlassian.com/forge/7a522f7c-1cb6-4631-ad4c-769e1d322a86`.
Proven from outside Atlassian: Claude Code got BLOCK, ALLOW, a non-binding draft, and no override
tool ([record](../evidence/live/mcp-2026-12-19.json), [how to connect](MCP.md)).
The design choice that matters: an outside agent can **ask** and **propose**, never overturn —
`record-override` is withheld, and a test fails the build if it is ever exposed.

**Best Agents — Rovo** — `rovo:agent` "Decision Recorder" with three reusable `action` modules
(`check-commitment`, `propose-commitment`, `record-override`). On the demo site it checked work,
drafted decisions from issue threads and recorded overrides behind Rovo's confirm step; every draft
waited for a person ([ACHIEVEMENTS](ACHIEVEMENTS.md)). The agent proposes; code decides.

**Best apps with Teamwork Graph integration** — `graph:connector` (`so-graph-mirror`) writes
confirmed site-wide decisions into the Teamwork Graph, which has no Decision type of its own. On the
demo site the graph reported CMT-0013 `INDEXED` and Rovo Search returned it, attributed to the
Standing Orders mirror ([LIVE](LIVE.md)). Project-scoped decisions deliberately stay out: the
connector cannot carry a project permission, so they stay behind the app's permission filter.
