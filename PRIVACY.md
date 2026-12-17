# Privacy policy — Standing Orders

Effective 17 December 2026. Standing Orders is a Forge app for Jira and Confluence, built by
Muhammad Omaid as an entry to Atlassian Codegeist 2026.

## What the app stores

On the Atlassian site where it is installed, in that site's Forge storage:

- **Decision records** the site's people write or confirm: the statement, its scope (projects,
  components, repositories, spaces), its dates, links to the Jira or Confluence evidence, and the
  Atlassian **account IDs** of the people who own, created and confirmed it.
- **An audit log** of every change and every block: what happened, when, the decision it
  concerns, and the Atlassian account ID of the person who did it.
- **Settings**: whether enforcement is on, and the state of the search mirror.

The app does not store names, email addresses or profile data. Names and avatars on screen are
read from Atlassian at view time and not kept.

## Where data goes

Nowhere outside Atlassian. The app declares no external egress.

- Everything above lives in Forge storage, which Atlassian hosts for the site.
- When someone asks the Rovo agent to propose a decision, the text of that issue's comments is
  sent to **Forge LLM**, Atlassian's hosted model service, to draft it. The draft binds nothing
  until a person confirms it.
- If a site admin connects the search mirror, decisions scoped to the whole site are copied into
  that site's **Teamwork Graph** so Rovo Search can find them. Anyone on the site can then see
  those decisions in search. Decisions scoped to a project, component, repository or space are
  never copied.

## Who can see it

People on the site, through Jira and Confluence. A decision whose scope a person cannot view is
never shown to them — not in the panel, the register, the audit log or an exported proof bundle.
An exported proof bundle replaces account IDs with the word "person".

## Keeping and deleting data

Data stays until the site removes it. **Reset example decisions** and **Remove example data**
delete the example records; uninstalling the app lets Atlassian delete its Forge storage under
Atlassian's own retention rules. Superseded decisions are kept on purpose, because what replaced
what is part of the record.

## Contact

Questions or deletion requests: open an issue at
<https://github.com/0xv3nm09/standing-orders/issues>.
