# Testing Standing Orders — for judges

About 10 minutes on your own Jira Cloud site. Every step below was run on Dec 18 on a brand-new
free developer site, installed from the same link you have; the screenshots are in
[`evidence/live/fresh-install/`](../evidence/live/fresh-install/), and what happened at each step is
in [`install-2026-12-18.json`](../evidence/live/fresh-install/install-2026-12-18.json).

No site? A free one takes two minutes: [go.atlassian.com/cloud-dev](https://go.atlassian.com/cloud-dev).
No time for a site? The [web preview](https://0xv3nm09.github.io/standing-orders/) runs the same decision
code in your browser against the example team.

## 1. Install (1 minute)

1. Open the **[installation link](https://developer.atlassian.com/console/install/7a522f7c-1cb6-4631-ad4c-769e1d322a86?signature=AYABeP5W5R4lyrxP5HwuwQE1KXUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB3bNq%2FZ4uOSjgnBT7nraMxAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJKpCtnOWuu49Zr1ogIBEIA7ZHuPwjLm%2BqP9V8R7fev0ilYiZLtxKIjtzskC5UCaDQN6znEbzLsxejL53qwaGI4AaziYXfXYky7E6AcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEsKzkrOGk6DvUKLjzDjR4YAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxPPDUULm%2BSw9AsdxAgEQgDu5FtDbW%2BSnSLcpsIWk0B%2BACms4RgFSwPN9vtvnt7%2FbZF4kklAFpJOdB2g%2F%2BQYDZEs%2BdHxueVBhmHsz%2BAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYL7PqnGKuArS8iIcuS%2FuycAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw6BcCl1557ji7xnbECARCAOzowPlf5eX9FsgJkRFYbhAmxSK87aGkKzJCrUL%2FL%2F3s0WE2Q%2FaZFM3lhCm7YlblR8dUo5lwlPq9i5rvFAgAAAAAMAAAQAAAAAAAAAAAAAAAAABrO7S3WeLbhPNr3o8RC%2FaP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJym%2BVdGtqGtbaJYySeLmTTsdu87bbyDgJL%2F%2BMQSjBXV5JL%2FFP4VKSnQ3grkqYXAR7SPjFsrX4PUKHv2EQAnhZj77Y%3D&product=jira&product=confluence)** (also in the submission) → **Get app**.
2. **Get app** → pick your site. It installs on **Jira**; under *additional Atlassian apps*, tick
   **Confluence** too (optional — it lets decisions scoped to a Confluence space check who can see
   that space) → **Install**.
3. If Confluence shows *Installation failed*, install again. On a site created minutes earlier it
   failed once and then succeeded (Dec 18, before Jira and Confluence shared one installation).

### What the install screen asks for, and why

| Permission on the install screen | What Standing Orders uses it for |
| --- | --- |
| App Storage scope | Keeps the decisions, their scope index and the audit log, in Forge storage only |
| View Jira issue data | Reads an issue's project and components to check it, the issue's comments to draft a decision, and whether *you* can see a project before showing its decisions |
| Create and manage issues | Only **Load the example team**: creates the SHIP issues and their comments. It never edits or deletes your own issues |
| Manage Jira global settings | Creates the example SHIP project, and deletes it again when you choose **Remove example data** |
| Manage project settings | Creates the example project's *payments* and *platform* components |
| View / create and update / delete objects in the Teamwork Graph | Mirrors confirmed site-wide decisions into Rovo Search, and removes one once it is replaced or retired, so search never shows a decision that no longer binds |
| Read Confluence content summary, View spaces | Optional: for a decision scoped to a Confluence space, checks whether you can see that space |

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
effective date and its evidence (SHIP-18). **Show how it decided** lists every step in plain words;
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

## 7. Call it from your own AI tool (MCP, optional)

The app is also an MCP server, at its own address:

```
https://mcp.atlassian.com/forge/7a522f7c-1cb6-4631-ad4c-769e1d322a86
```

Atlassian keeps this off until a site admin switches it on: **admin.atlassian.com** → **Apps →
Sites → your site → Connected apps** → **Standing Orders** → **Details** tab → **Tools** section →
turn on **Expose tools to MCP-compatible apps** → **Enable tools**.
Then add the address to an MCP client and sign in. With Claude Code:
`claude mcp add --transport http standing-orders https://mcp.atlassian.com/forge/7a522f7c-1cb6-4631-ad4c-769e1d322a86`,
then `/mcp` → standing-orders → Authenticate, and pick your site (we ran it this way on Dec 19 —
[the record](../evidence/live/mcp-2026-12-19.json)). Claude, Cursor and VS Code take the same address. Two tools appear: `check-commitment` (ask it about SHIP-4 → **block**, citing
CMT-0007) and `propose-commitment` (drafts only). `record-override` is deliberately not offered: an
outside agent can ask and propose, never overturn a decision. Ask by issue key: if the call cannot
see your Jira data, the app answers **unavailable**, never a silent allow.

## 8. Go off the script (2 minutes)

Nothing above replays a recording: every check reads your Jira issue and the register at the moment
you ask. Change the inputs and the answer changes with them.

- **Replace a decision.** On **SHIP-4**, in the panel, choose **Replace…** on CMT-0007 and write
  your own replacement. **Check this work** again: the verdict now cites *your* decision, and
  CMT-0007 is counted under **Replaced**, still on the record.
- **Schedule one.** On any issue, **Record a decision** with scope `component:payments` and an
  effective date next week. It shows as not yet in force and binds nothing until that date.
- **Ask about something that is not an issue.** Over MCP (step 7), check `repo:ship-api`: it cites
  the EU data-residency decision, CMT-0002. Check a repository no decision covers: **allow**.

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
| MCP client sees no tools, or no site to pick at sign-in | The admin switch in step 7 is off for your site |
| MCP client signs in but loads no tools (*Capabilities: none*) | Turn the switch in step 7 off and on again, then reconnect the client |
| MCP sign-in lists no site although the switch is on | Your browser is signed in to another Atlassian account: open the sign-in link in a private window |
| MCP: *No decision register was found* | The call ran where your Jira data isn't visible; check from the Jira panel instead |
| Anything else | [Open an issue](https://github.com/0xv3nm09/standing-orders/issues) |
