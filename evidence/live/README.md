# Live runs — recorded on a real Jira site

Everything else in `evidence/` is produced offline by the benchmark against a seeded store with the
platform calls mocked. The files here were captured from the deployed app on a real site, exported
from its own controls, unedited: **View receipt JSON** after a check (`standing-orders/receipt@1`),
or **Audit → Build proof bundle** for the whole register and audit log
(`standing-orders/proof-bundle@1`). `make live-import FILE=<path>` validates the schema and files
the export here; the web build's Live on Jira and Achievements pages read every file in this
folder, so a new export needs no code change.

A proof bundle carries no account ids (people appear as `person`) and no statement the person
exporting it could not see in the console. Each export below was captured from the app's own
response in the signed-in browser and compared with the file by length and checksum.

| File | What it proves |
| --- | --- |
| `2026-12-17-SHIP-4-check.json` | The first live check. Development build on a Forge demo site, after **Load the example team**. "Check this work" on SHIP-4 (`project:SHIP`, `component:payments`) returned **block**, citing **CMT-0007** — the same verdict and citation as the recorded `blocked-by-june-decision` case. The trace shows the live permission probe (`6/6 visible`), the site-wide CMT-0013 dropped as `not_effective`, and both superseded records dropped. |
| `bundle-2026-12-17T09-56-55-927Z.json` | The first proof bundle, on 4.3.0. Eight decisions (two chains, the override CMT-0CAD that replaced CMT-0007, the scheduled site-wide CMT-0013) and the six audit events behind them, including a mirror sync skipped because the connector had no connection yet. |
| `receipt-2026-12-17T13-30-42-325Z.json` | The check on SHIP-4 on 4.7.0, after **Reset example decisions** and the all-of scope rule (FEEDBACK D15): **block**, citing **CMT-0007**, binding CMT-0011, CMT-0007, CMT-0009 — the same verdict, citation and trace steps as the recorded case. |
| `bundle-2026-12-17T13-36-24-807Z.json` | The demo path on 4.7.0 in one export: the reset, the SHIP-4 check, the agent's draft CMT-0B3E and the person who confirmed it, the override CMT-15D8 with its reason, the use cases, a mirror sync with the graph's own `INDEXED`, and the mirror's earlier refused push with Atlassian's error text (D12). |
| `bundle-2026-12-17T20-43-12-242Z.json` | The full feature run on 4.9.0, the first version with the **call ledger**: how many times each entry point ran on the site, with failures and first and last times. Every console feature, the workflow gate on SHIP-4 and SHIP-6, all three Rovo actions, mirror sync and index check, the use cases, then a reset for filming — so the register is the clean seeded state and the audit log holds the whole run. |
| `gate-2026-12-17T20-34-57Z.json` | Jira's own answers to Start Progress on SHIP-4 (HTTP 400, refused, naming CMT-0007) and SHIP-6 (HTTP 204, allowed, then moved back), sent through Jira's workflow API. The bundle's audit log records the same refusal (`surface: workflow`). |
| `fresh-install/` | **The judge path, from zero, on Dec 18:** a brand-new developer site, the production app (2.1.0) installed from the public distribution link, the example team loaded, the use cases 4 of 4 as expected, the SHIP-4 panel blocking on CMT-0007, and Jira's workflow refusing SHIP-4 and allowing SHIP-6 after the validator was added. `install-2026-12-18.json` holds each step's result, Jira's HTTP answers and what was not run (the Rovo agent, the mirror) with why; one screenshot per step. The steps judges follow are [`docs/JUDGES.md`](../../docs/JUDGES.md). |
| `mcp-2026-12-19.json` | **An AI tool outside Atlassian, over MCP, on Dec 19:** Claude Code signed in to `https://mcp.atlassian.com/forge/7a522f7c-…` on the demo site (production 2.4.0), listed the two tools, and made five requests — SHIP-4 BLOCK citing CMT-0007 (also on the app's audit log under the person's name), an unrelated change ALLOW, SHIP-7 BLOCK with the replaced decisions dropped, a draft from SHIP-5 that binds nothing, and an override request refused for want of a tool. Each request with its screenshot (`screens/mcp-*.jpg`), plus what it took to get there. |
| `gate-2026-12-19.json` | **The workflow gate on the production install, Dec 19:** after the demo site moved from the development to the production install, the dead validator rule was replaced with the production one; Jira then refused SHIP-4 at Start Progress (HTTP 400, citing CMT-0007 by name and date) and let SHIP-6 through (204). The same refusal in Jira's own screen: `screens/gate-refused-ship4-production.jpg`. |
| `screens/` | Screenshots taken on the site during the 4.9.0 run: the panel, the check, the gate refusing SHIP-4, the Rovo agent's check, draft and override, the register, the audit log, the reset, the mirror settings, Rovo Search finding CMT-0013, and the use cases. Captioned in `docs/features.yaml`; shown feature by feature in `docs/ACHIEVEMENTS.md`. |
| `defects.json` | Every defect found by running on the real site, each with what went wrong. Written up in `docs/FEEDBACK.md` D4 onward. |
| `summary.json` | **Generated** by `scripts/live_summary.mjs` from the files above and `docs/features.yaml` — every live figure the README, `docs/LIVE.md`, `docs/ACHIEVEMENTS.md` and the web build show, with the file each came from. `make check` fails if it is stale. |

## How the 4.9.0 run was driven

The panel, the check, the gate, the reset, the mirror and the use cases were clicked in Jira; the
three Rovo actions were asked in Rovo chat. The remaining console features (record, confirm,
discard, replace, override, overlap, advisory, CSV, seed step, proof bundle) were run by sending the
console's own request from the signed-in Jira page — the same request its buttons send — so one
pass could cover them all. `docs/ACHIEVEMENTS.md` says which way each feature ran.

## How to verify independently

Every figure: `node scripts/live_summary.mjs --check`, and the `jq` command beside it in
[`docs/LIVE.md`](../../docs/LIVE.md). Call counts: `jq '.calls' evidence/live/bundle-2026-12-17T20-43-12-242Z.json`.

1. Install the app and load the example team (`docs/RUN-GUIDE.md` Path B).
2. Open SHIP-4 → Standing Orders → **Check this work** → **View receipt JSON**.
3. Compare: `verdict`, `citing.displayId` and every `trace` step should match the receipts above.
   Only `checkedAt`, the owner's account id and the site in the evidence links differ.
