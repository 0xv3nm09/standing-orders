# Testing Standing Orders — for judges

About 10 minutes on your own Jira Cloud site. Every step below was run on Dec 18 on a brand-new
free developer site, installed from the same link you have; the screenshots are in
[`evidence/live/fresh-install/`](../evidence/live/fresh-install/), and what happened at each step is
in [`install-2026-12-18.json`](../evidence/live/fresh-install/install-2026-12-18.json).

No site? A free one takes two minutes: [go.atlassian.com/cloud-dev](https://go.atlassian.com/cloud-dev).

## 1. Install (1 minute)

1. Open the **installation link** from the submission → **Get app**.
2. Pick your site. Leave **Jira** and **Confluence** ticked → **Install**.
3. If Confluence shows *Installation failed*, click **Install** again. On a site created minutes
   earlier it failed once and then succeeded; Jira installed first time.

## 2. Load the example team (1 click)

**Apps → Standing Orders** (Jira's sidebar). Click **Load the example team**. It creates one project,
**SHIP**, with 20 issues and 7 standing decisions, including two that were replaced.

You should see: **4 binding · 1 scheduled · 2 replaced · 0 drafts**, mode **ENFORCING**.
Nothing else on your site is touched, and **Settings → Remove example data** deletes all of it.

## 3. Run every use case (1 click)

Console → **Use cases** → **Run all**. Four scenarios run through the real write path on your site,
each with its expected answer beside it and a receipt you can open:

| Scenario | Expected |
| --- | --- |
| An agent is blocked by a decision made in June | BLOCK, cites CMT-0007 |
| An unconstrained change passes | ALLOW |
| A replaced decision no longer binds | BLOCK, cites CMT-0007; the replaced record drops out of the trace, still readable |
| The narrowest scope is cited when several decisions bind | BLOCK, cites CMT-0007 |

## 4. See what binds a real issue

Open **SHIP-4**. The panel is behind the **app actions** icon just under the issue title →
**Standing Orders**. It lists the three decisions that bind SHIP-4.

Click **Check this work** → *Blocked by a standing decision*: **CMT-0007**, who decided it, its
effective date and its evidence (SHIP-18). **Show resolution trace** shows every deterministic step;
**Override with a reason** refuses to proceed without a reason and writes the override to the audit log.

## 5. Watch Jira refuse the work (2 minutes, one-time setup)

Jira never attaches a workflow validator by itself, so add it once:

**Settings (⚙) → Work items → Workflows** (or `https://<your-site>.atlassian.net/jira/settings/issues/workflows`)
**→ SHIP: Simple Issue Tracking Workflow → ⋯ → Edit → Text → Start Progress → Validate details (+) →
Standing Orders validator → Add → Update workflow.**

Then on **SHIP-4**, change the status to **In Progress**. Jira refuses: *Blocked by standing decision
CMT-0007 (effective 2026-06-21): "Payments writes go through the ledger service only."* On **SHIP-6**
the same transition goes through — the gate enforces decisions scoped to a component or repository,
and project-wide decisions inform without blocking.

## 6. Ask the agent (needs Rovo on your site)

If your site shows **Ask Rovo** in the top bar: open Rovo chat on SHIP-4, choose the
**Decision Recorder** agent, and ask *"Check SHIP-4 before work starts — does any standing decision
bind this?"* It answers **Block** with the citing decision. Ask it to *"draft a standing decision from
the discussion on SHIP-5"*: the draft appears in the console under **Drafts** and binds nothing until
a person confirms it.

On our brand-new test site Rovo had not appeared 15 minutes after the site was created, so this step
depends on your site having Rovo. Everything in steps 1–5 works without it. The agent's three actions
are recorded on our demo site in [`docs/ACHIEVEMENTS.md`](ACHIEVEMENTS.md).

## What you just tested

The same deterministic core answered every surface — the panel, the use cases, the gate and, with
Rovo, the agent — with the same citation. No model is on that path; the model only drafts.
Every feature, with its proof from the live site, is in [`docs/ACHIEVEMENTS.md`](ACHIEVEMENTS.md).

## If something goes wrong

| What you see | Do this |
| --- | --- |
| Confluence: *Installation failed* | Click **Install** again |
| No **Standing Orders** under Apps | Reload Jira; the app appears under **Apps → Your apps** |
| No panel on SHIP-4 | Use the **app actions** icon under the title → **Standing Orders** |
| SHIP-4 moves to In Progress | The validator is not on the Start Progress transition yet — step 5 |
| No **Ask Rovo** button | Rovo is not on your site yet; steps 1–5 do not need it |
| Anything else | [Open an issue](https://github.com/0xv3nm09/standing-orders/issues) |
