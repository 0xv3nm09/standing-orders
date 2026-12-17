# Live runs — recorded on a real Jira site

Everything else in `evidence/` is produced offline by the benchmark against a seeded store with the
platform calls mocked. The files here were captured from the deployed app on a real site, exported
from its own controls, unedited: **View receipt JSON** after a check (`standing-orders/receipt@1`),
or **Audit → Build proof bundle** for the whole register and audit log
(`standing-orders/proof-bundle@1`). `make live-import FILE=<path>` validates the schema and files
the export here; the web build's Live on Jira page reads every file in this folder, so a new export
needs no code change.

| File | What it proves |
| --- | --- |
| `2026-12-17-SHIP-4-check.json` | The first live check. Development build on a Forge demo site, after **Load the example team**. "Check this work" on SHIP-4 (`project:SHIP`, `component:payments`) returned **block**, citing **CMT-0007** — the same verdict and citation as the recorded `blocked-by-june-decision` case. The trace shows the live permission probe (`6/6 visible`), the site-wide CMT-0013 dropped as `not_effective`, and both superseded records dropped. |

A proof bundle carries no account ids (people appear as `person`) and no statement the person
exporting it could not see in the console.

| `bundle-2026-12-17T09-56-55-927Z.json` | The first proof bundle, exported from the console's Audit tab on 4.3.0 and imported with `make live-import`, unedited. Eight decisions (two chains, the override CMT-0CAD that replaced CMT-0007, the scheduled site-wide CMT-0013) and the six audit events behind them: the seed, the first block on SHIP-4, the override with its reason, the block that then cited the override, and a mirror sync that was skipped because the connector had no connection yet. Captured from the app's own response; its checksum matched the copy shown in the console. |

| `receipt-2026-12-17T13-30-42-325Z.json` | The check on SHIP-4 on version 4.7.0, after **Reset example decisions** and the all-of scope rule (FEEDBACK D15): **block**, citing **CMT-0007**, binding CMT-0011, CMT-0007, CMT-0009 — the same verdict, citation and trace steps as the first receipt above and as the recorded case. Captured from the app's response; its checksum matched. |
| `bundle-2026-12-17T13-36-24-807Z.json` | The full live run on 4.7.0 in one export: the reset, the SHIP-4 check, the agent's draft CMT-0B3E and the person who confirmed it, the override CMT-15D8 with its reason, all four use cases, a mirror sync with the graph's own answer (`INDEXED`), and the day's earlier history — including the mirror's refused push with Atlassian's error text (D12). 9 decisions, 27 audit events. Captured from the app's response and compared character for character. |

| `defects.json` | The 16 defects found by running on the real site, each with what went wrong. Written up in `docs/FEEDBACK.md` D4 onward. |
| `summary.json` | **Generated** by `scripts/live_summary.mjs` from the files above — every live figure the README, `docs/LIVE.md` and the web build show, with the file each came from. `make check` fails if it is stale. |

## How to verify independently

Every figure: `node scripts/live_summary.mjs --check`, and the `jq` command beside it in
[`docs/LIVE.md`](../../docs/LIVE.md).


1. Install the app and load the example team (`docs/RUN-GUIDE.md` Path B).
2. Open SHIP-4 → Standing Orders → **Check this work** → **View receipt JSON**.
3. Compare: `verdict`, `citing.displayId` and every `trace` step should match the file above. Only
   `checkedAt`, the owner's account id and the site in the evidence links differ.
