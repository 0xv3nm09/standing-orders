# Live runs — recorded on a real Jira site

Everything else in `evidence/` is produced offline by the benchmark against a seeded store with the
platform calls mocked. The files here were captured from the deployed app on a real site, copied
from its own **View receipt JSON** control, unedited.

| File | What it proves |
| --- | --- |
| `2026-12-17-SHIP-4-check.json` | The first live check. Development build on a Forge demo site, after **Load the example team**. "Check this work" on SHIP-4 (`project:SHIP`, `component:payments`) returned **block**, citing **CMT-0007** — the same verdict and citation as the recorded `blocked-by-june-decision` case. The trace shows the live permission probe (`6/6 visible`), the site-wide CMT-0013 dropped as `not_effective`, and both superseded records dropped. |

## How to verify independently

1. Install the app and load the example team (`docs/RUN-GUIDE.md` Path B).
2. Open SHIP-4 → Standing Orders → **Check this work** → **View receipt JSON**.
3. Compare: `verdict`, `citing.displayId` and every `trace` step should match the file above. Only
   `checkedAt`, the owner's account id and the site in the evidence links differ.
