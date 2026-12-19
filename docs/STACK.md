# Atlassian surfaces

Every Forge module Standing Orders declares, and what it does with it. The short version is in the
[README](../README.md#built-on-atlassian); the module list with keys is in
[ARCHITECTURE](ARCHITECTURE.md#manifest-modules), and each feature's proof from the live site is in
[ACHIEVEMENTS](ACHIEVEMENTS.md).

| Capability | How Standing Orders uses it |
| --- | --- |
| **`jira:issuePanel`** (`so-issue-panel`) | Every decision binding the open issue, newest first, with owner, effective date, evidence link, view-only record JSON and supersession chains. Model drafts render dashed and labelled non-binding. UI Kit native render — no custom resource bundle, no iframe. |
| **`jira:globalPage`** (`so-console`) | The register console: scope counts, review-due filter, CSV export, the audit log with actor and UTC timestamp, the enforcement off switch, diagnostics as data, and a Use-cases tab that runs the seeded scenarios through the real engine — so running one writes genuine audit entries. |
| **`jira:workflowValidator`** (`so-validator`) | Refuses a transition a standing decision binds, naming the decision, its owner and its date. **Function form, not expression form** — the expression form cannot read app storage, so a validator that consults app-owned records has to be a function. |
| **`rovo:agent`** (`so-capture-agent`) | "Decision Recorder" reads a discussion thread and proposes a draft. Its prompt is committed at [`src/agent/capture-prompt.md`](../src/agent/capture-prompt.md). Nothing it proposes binds: drafts are written `status: 'draft'` and `confirmDraft()` refuses the app's own actor id. |
| **`rovo:mcp`** (`so-mcp`) | Exposes `check-commitment` and `propose-commitment` (drafts only — a human confirms) to Rovo Studio and any external MCP client, at `https://mcp.atlassian.com/forge/7a522f7c-1cb6-4631-ad4c-769e1d322a86` once a site admin enables it. **Called from Claude Code, outside Atlassian, on Dec 19** — [record](../evidence/live/mcp-2026-12-19.json). `record-override` is deliberately **not** exposed — asserted by a test — because a remote caller should not be able to grant itself a bypass. `app.rovo` metadata declared; `app.compatibility` makes Jira and Confluence one installation, which external MCP needed. |
| **`action` × 3** | `check-commitment`, `propose-commitment`, `record-override` — reusable tools other agents can invoke. |
| **`graph:connector`** (`so-graph-mirror`) | Pushes confirmed **site-wide** decisions into the Teamwork Graph as `atlassian:document` objects, readable by the whole workspace — the connector cannot express a project-scoped permission, so scoped decisions stay in the app behind its permission filter. The example team includes one site-wide requirement announced ahead (in force from July 2027), so Rovo Search finds it on a fresh install without it binding any check today. Manifest: `replicatesPermissions: false`, `syncFidelity: upsert`. The **write** path was chosen because it is GA; the TWG read API was still in Preview as of 11 Nov 2026. |
| **`scheduledTrigger`** (`so-mirror-sync`) | Daily reconcile of the mirror against the store. |
| **`llm`** (`so-llm`, Claude) | The only model access, reached through `@forge/llm` from one file. Two advisory jobs: propose a draft, and write one sentence of explanation **after** a `block` has already been decided. No API key, no provider account, no egress outside the platform. |
| **Forge KVS** | The entire persistence layer, imported by [`src/store/store.ts`](../src/store/store.ts) alone. The scope index is read with `kvs.get` (strictly consistent) on the check path; `kvs.query` is eventually consistent and is used only for listing views. |
