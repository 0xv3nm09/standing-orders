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

## How to verify independently

1. Install the app and load the example team (`docs/RUN-GUIDE.md` Path B).
2. Open SHIP-4 → Standing Orders → **Check this work** → **View receipt JSON**.
3. Compare: `verdict`, `citing.displayId` and every `trace` step should match the file above. Only
   `checkedAt`, the owner's account id and the site in the evidence links differ.
