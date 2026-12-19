# Run guide

Two paths. The first needs no credentials, no Atlassian site and no network beyond `npm install`;
start there. The second deploys into a real Jira site and is what a judge will ultimately do.

## Prerequisites

| | |
| --- | --- |
| Node | 22 or newer (24 matches the Forge runtime declared in `manifest.yml`) |
| Python | 3.x — only to serve the static preview on localhost |
| Disk | ~180 MB after `npm install` |
| Network | the npm registry only, for the zero-key path |

## Path A — zero-key, about 90 seconds

```bash
git clone <this-repo> && cd standing-orders
npm install
make check        # typecheck · 235 tests · manifest schema · links · counts · contrast
make dev          # the interface, hot reload → http://localhost:4321
```

`make check` is exactly what CI runs. `make dev` installs and starts the interface in `web/`
(React + Vite + Tailwind): the home page, the issue panel, the register with its audit log, the MCP
response, the Rovo capture flow, the workflow gate, and the recorded evidence. It imports the
**shipped** matcher from `src/core`, so every check you run in it is the production decision logic,
against the seeded example team, with no Jira site involved.

`make preview` builds and serves the exact site GitHub Pages publishes.

To reproduce the measured results:

```bash
make guarantee    # re-runs the benchmark, asserts zero false allows and reproducible receipts
npm run render    # rewrites docs/RESULTS.md from the artifact; git diff should be empty
```

Expected final line from `make guarantee`:

```
OK — 15 cases, false allows: 0 , determinism: 100/100 identical
```

### What to look at, in order

1. **Issue panel** tab — the three decisions binding SHIP-4, each with owner, effective date,
   evidence link and what it replaced. A model draft, if present, is dashed and explicitly
   non-binding.
2. **Use cases** tab — run `blocked-by-june-decision`. Verdict `block`, citing `CMT-0007`. Expand
   the receipt: eight deterministic trace steps.
3. **Access simulation** — switch the viewer. Records the second user cannot see vanish from the
   panel, the register, the audit statements and the receipt, leaving only a count.
4. **Audit** tab — every create, confirm, discard, supersede, block and override with its actor and
   a UTC timestamp.

## Path B — a real Jira site

Requires a Jira Cloud site **with Rovo** for the agent and MCP surfaces. A free developer site has
no Rovo; a Forge demo site (`forge site provision`) has it, one per developer for 90 days.

```bash
make forge-login               # Atlassian email + API token (id.atlassian.com → Security)
npx -y -p @forge/cli@latest forge register    # first run only — writes the app id into manifest.yml
make forge-deploy              # lint → deploy (development); installs only when SITE= is given
make forge-deploy SITE=<your-site>.atlassian.net   # or on a named site
```

`make forge-deploy` runs the Atlassian CLI through `npx` under Node 24, so it works alongside
Foundry's `forge` binary, and saves each run to `.forge-logs/`. Jira is the required product and
Confluence optional (`app.compatibility`), so both share one installation and one store. To let
`space:` decisions check Confluence permissions, connect Confluence after the Jira install:
`npx -y -p @forge/cli@latest forge install -p Confluence -s <your-site>.atlassian.net -e development`.
`make forge-deploy` only installs development when you name a site (`SITE=…`).

Then, in the site:

1. **Apps → Standing Orders → Load the example team.** One click seeds a project (SHIP), 20 issues
   and 7 standing decisions including 2 supersession chains. Each step reports progress and retries
   are idempotent, so a half-finished seed can simply be re-run.
2. Open **SHIP-4**. The panel already lists the three decisions that bind it.
3. **Remove example data** undoes the seed in one click.
4. **Audit → Build proof bundle** exports the site's register and audit log as one JSON file
   (`standing-orders/proof-bundle@1`), with the site's real issue and evidence links. Same
   permission filter as the console; people appear as `person`, never by account id.
5. Save it, then `make live-import FILE=<path>`. The script checks the schema and files it under
   `evidence/live/`, named by its own export time (importing twice is a no-op). The web build's
   **Live on Jira** page lists every file there on its next build — `make dev` to see it locally.
   A receipt from **View receipt JSON** imports the same way.

`forge tunnel` gives live reload against the installed development app.

> **Status (Dec 19):** production 2.4.0 is installed on the demo site and, through the
> installation link, on a brand-new test site — Jira, with Confluence as the optional product. Going
> live found 18 defects no local check could, each fixed ([LIVE](LIVE.md#defects-found-by-going-live)).
> Every surface's run is in [ACHIEVEMENTS](ACHIEVEMENTS.md); the MCP run from Claude Code is in
> [MCP](MCP.md).

## Costs

Nothing in Path A. In Path B, Forge's free tier covers a development site, and the two advisory
model calls go through the platform's own `llm` module rather than a billed API key of your own.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Cannot find module @rollup/rollup-<platform>` on `npm test` | `node_modules` was installed on a different OS/arch than the one running the tests (a shared folder, a container, a mounted volume) | `npm i --no-save @rollup/rollup-<your-platform>`, or delete `node_modules` and re-run `npm install` locally. Not a defect in this project. |
| `make dev` reports port 4321 in use | another process already holds port 4321 | `make dev PORT=4400`. To see what has it: `lsof -nP -iTCP:4321 -sTCP:LISTEN` |
| `make dev` fails installing `web/` with an esbuild or rollup binary error | `web/node_modules` was installed on a different OS or CPU than the one running it | `rm -rf web/node_modules && make dev` reinstalls the right native binaries |
| `npm run manifest:validate` fails after editing `manifest.yml` | the official `@forge/manifest` schema rejected the change | the error names the failing key path; `rovo:mcp` allows at most one module, and `jira:workflowValidator` must use the function form — the expression form cannot read app storage |
| `forge deploy` stops at **Packaging app files** with `Request timed out after 30000ms` | the CLI downloads its runtime files from `forge-node-runtime.prod-east.frontend.public.atl-paas.net` with Node, and Node cannot reach that host from this network even when `curl` can (FEEDBACK D18) | use `make forge-deploy` (or `make forge-deploy-prod`): it always fetches the two files with `curl` into `.forge-runtime/`, checks they are JavaScript, and deploys with `FORGE_RUNTIME_PATH`. Test the host with `curl -sI https://forge-node-runtime.prod-east.frontend.public.atl-paas.net/` |
| `forge install` reports missing scopes | scopes changed since the last deploy | `forge deploy` again, then `forge install --upgrade` |
| The panel is empty on a fresh site | the seed has not been run | **Apps → Standing Orders → Load the example team** |
| CI's `numbers-in-sync` job fails | a figure in `docs/RESULTS.md` was edited by hand, or the artifact changed without re-rendering | `npm run bench && npm run render`, then commit both |
