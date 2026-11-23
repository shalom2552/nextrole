# Wiki index

_Kind: current. Cap: 60 lines._

Single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place. (user)

Read the pages whose "Read when" matches your task, and only those. Lines orient you; before a change depends on one, confirm it in the source. Read [rules](rules.md) before writing.

## Sources

| What | Where |
| --- | --- |
| Intent, requirements, decisions | the user |
| Product direction: goals, concepts, phases. A first direction, so where it differs from `decisions`, decisions win | [docs/vision.md](../docs/vision.md) |
| Progress by phase and ticket | [docs/roadmap.md](../docs/roadmap.md) |
| Look and feel of every screen (user). It says JobTracker, the app's old name, and stays as is (user, 2026-11-16) | [docs/design/](../docs/design/README.md) |
| Setup, run, test, scripts; how each code area is built; setup traps | [docs/agents/development.md](../docs/agents/development.md) |
| Issues and their labels | GitHub Issues, per [docs/agents/issue-tracker.md](../docs/agents/issue-tracker.md) |

## Pages

| Page | Kind | Read when |
| --- | --- | --- |
| [rules](rules.md) | current | before your first wiki write in a session |
| [log](log.md) | history | you need what happened when |
| [engineering](engineering.md) | current | before planning, writing or reviewing code; adding a list, route, write or dependency |
| [glossary](glossary.md) | current | naming anything in the domain |
| [decisions](decisions.md) | history | changing the domain model or a settled design choice |
| [ui](ui.md) | current | building, reviewing or briefing any UI work |
| [ui-writing](ui-writing.md) | current | writing or reviewing any text a user sees or hears |
| [ui-catalog](ui-catalog.md) | current | building UI, before making a component |
| [gotchas](gotchas.md) | current | the api, database, shared code or tooling surprises you, or code there looks needless |
| [gotchas-web](gotchas-web.md) | current | React, Radix, cmdk, drag, a sheet, the editor, a query, a route or the table surprises you, or web code looks needless |
| [gotchas-css](gotchas-css.md) | current | a style does not apply, a layout is off, a browser differs, or a CSS rule looks needless |
| [tech-debt](tech-debt.md) | current | before a change near a listed shortcut; when paying one off |

## Open

- Not checked: light theme (#71) `--faint` contrast in light, and in dark on hover overlays; the list toolkit (#13 to #15) on iOS Safari, a real phone keyboard or a real screen reader; the board's column Rename box on iOS (#94); the date filter's phone sheet under a real keyboard, and in light (#95).
- Android Chrome, not reproduced in emulation, parked by the user (2026-11-14): pull-to-refresh is lost after a dialog or menu closes; in the picker sheet with the keyboard up, the first swipe does not scroll.
- Offline on a phone, a record last viewed a while ago does not open: TanStack's default `gcTime` dropped it (`apps/web/src/api/query-client.ts`). A page's crash Retry only resets the error boundary (`PageError`); when cached data caused the crash it crashes again.
- Creating a record from a picker saves it at once, so cancelling the New page leaves it behind. Relation fields cannot be filtered or grouped. A record header and phone list rows cannot show a custom field (a Contact's Role under the name); the design does.
- The Roles list mixes Contact roles (Recruiter, Founder) with kinds of job: one list or two?
- No touch drag on the kanban until #84: on a phone Stage changes on the record. (user, 2026-11-22)
- Interactions are not linkable: not in record search, not mentionable, no relation can target them. If #24 changes that, a delete that sweeps Interactions must also strip relation values naming them.
- #21 left for the user: phone card rows show no notes; the log toast drops the quotes the Toast pattern puts round a name; Contacts kanban cards could show days since Last Contact as Applications do.
- #22 left for the user: Contact states never end: one whose last message was a rejection reads Waiting on Me for good, and anyone messaged once reads Quiet for good (asked 2026-11-23, unanswered). The Quiet pill shows no day count.
- #95 left for the user: the date shortcuts are the same four on every date field (Next 7 Days on Last Contact and Applied never matches) and none is "more than 14 days ago"; weeks, months, "this week" and "this month" wait for a week-start setting (#77).
