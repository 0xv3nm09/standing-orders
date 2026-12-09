# Standing Orders — design system

Four panel states and the visual grammar, implemented with UI Kit design
tokens only: flat, border-defined cards on a quiet surface; uppercase
micro-labels for metadata; monospace for technical values; soft secondary
actions; counts as content.

No hard-coded colours, no shadows, no motion. Every state carries a text
label, never colour alone.

## Surfaces and structure

| Rule | Treatment |
| --- | --- |
| Cards are flat and border-defined | `Box` with `borderWidth: border.width`, `borderColor: color.border`, `borderRadius: border.radius`, `backgroundColor: color.background.neutral.subtlest`, padding `space.200`. No shadows anywhere. |
| Metadata is micro-labelled | Tiny caps labels — `DECIDED BY`, `SCOPE`, `EVIDENCE`, `EFFECTIVE FROM`, `REPLACED BY` — in `size="small"`, `color="color.text.subtlest"`, sitting above or left of their value. Quiet, scannable. |
| Technical values are monospace | Record ids (`CMT-0007`), selectors (`project:SHIP`), issue keys, dates and audit timestamps render in `Code`. Values that identify things look like identifiers. |
| Selectors render as mono chips | Each scope selector is a small `Box` (`color.background.neutral`, radius) wrapping `Code`. |
| Counts are content | Both surfaces carry a stat strip — binding / replaced / drafts, and the enforcement mode — number in `size="large" weight="semibold"`, micro-label beneath. The scope filter shows per-selector counts. An empty selector reads as "nothing committed here", never as a failed load. |
| Actions sit top-right | Primary action top-right of the header row; secondary actions as `subtle` buttons. |
| Empty states are centred and calm | Heading, one muted line, one primary CTA. The seed screen is the model: no feature list, no spinner theatre. |
| Spacing | 8px grid: `space.100` inside rows, `space.150–200` between cards, `space.200` card padding. |
| Typography | Statement is the content: `medium`, `semibold`, max 3 lines (capped at 280 characters upstream). Everything else steps down: body `medium` regular, metadata `small` subtlest. Headings medium-weight, not bold. |

## The four panel states (binding)

| State | Treatment | Meaning |
| --- | --- | --- |
| **Binding** | Solid `color.border` card, green `success` lozenge `Binding` | The default; the only state that constrains |
| **Draft** | **Dashed** `color.border.discovery` card, `Draft — not binding` lozenge | A model wrote this; it binds nothing |
| **Blocked** | `SectionMessage appearance="error"`; names the person and date before the app | A decision by a human, not a system error |
| **Unavailable** | `SectionMessage appearance="warning"` with explicit text + retry | Must never resemble an empty list |

## Colour

State colour comes from the lozenge/section-message appearances (success,
moved, discovery, error, warning) — Atlassian tokens that re-theme for dark
mode automatically. The palette maps onto these:

| State | Equivalent in this build |
| --- | --- |
| Binding green | Lozenge `success` |
| Replaced amber | Lozenge `moved` + struck statement |
| Blocked red | SectionMessage `error` |
| Draft grey-blue | Lozenge `default` + dashed `discovery` border |

Every pairing holds ≥4.5:1 on its surface in both themes because it inherits
the platform's own accessible tokens; the app adds no colours of its own.

## Technical surfaces

View-only record JSON (the stored KVS document) is available per card, and
the Settings tab shows the effective configuration as data. Read-only by
design — records change through supersession and override, which are audited
flows, never by editing JSON.

Every check — panel or MCP tool — ships its **resolution receipt** behind a
disclosure: the deterministic steps (context, index reads, records re-read,
permission counts, drops with reasons, binding set, citation) as a replayable
JSON trace. Receipts carry only what the caller may see: hidden records
appear solely as aggregate counts, never as ids.

## Accessibility

- Every state has a text label, not only a colour.
- The superseded disclosure is a real button with its count in the label.
- The block card is a section message (status region semantics): a
  screen-reader user hears the commitment, owner and date, not "error".
- Evidence links carry the target's title (SHIP-18), never "click here".
