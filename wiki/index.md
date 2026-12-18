# Wiki index

_Cap: 60 lines. Linted: 2026-12-18._

Single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place. (user)

Read the pages whose "Read when" matches your task, and only those. On long pages, list the headings first (`grep -n '^## ' <page>`) and read the sections you need. Lines orient you; before a change depends on one, confirm it in the source. Read [rules](rules.md) before writing.

## Sources

| What | Where |
| --- | --- |
| Intent, requirements, decisions | the user |
| Product direction and phases; `decisions` win where they differ | [docs/vision.md](../docs/vision.md) |
| Progress by phase and ticket | [docs/roadmap.md](../docs/roadmap.md) |
| Look and feel of every screen; it says JobTracker, the old name (user) | [docs/design/](../docs/design/README.md) |
| How each code area is built | the code |
| Setup, run, test, scripts | [docs/agents/development.md](../docs/agents/development.md) |
| Issues and their labels | GitHub Issues, per [docs/agents/issue-tracker.md](../docs/agents/issue-tracker.md) |

## Pages

| Page | Read when |
| --- | --- |
| [rules](rules.md) | before your first wiki write in a session |
| [engineering](engineering.md) | planning, writing or reviewing code; briefing agents |
| [glossary](glossary.md) | naming anything in the domain; read only your area's group |
| [decisions](decisions.md) | changing the stack, storage, undo, Archived, import, or the generic entity model |
| [decisions-fields](decisions-fields.md) | changing fields, Option lists, list search, sort and filters, or saved views |
| [decisions-records](decisions-records.md) | changing Stage history, Interactions, Notes and Reminders, or the Profile |
| [decisions-dashboard](decisions-dashboard.md) | changing Notifications, the Dashboard or its Widgets |
| [decisions-calendar](decisions-calendar.md) | changing the Calendar, Blocks, the Routine, Tasks or Goals |
| [decisions-follow-ups](decisions-follow-ups.md) | changing Quiet, Needs You, Follow-Ups or logging an Interaction |
| [ui](ui.md) | building, reviewing or briefing UI work |
| [motion](motion.md) | adding or fixing an animation, a slide, a fade or a closing surface |
| [ui-writing](ui-writing.md) | writing or reviewing text a user sees or hears |
| [testing](testing.md) | before writing, changing or deleting a test |
| [gotchas/](gotchas/index.md) | before writing or debugging code, tests, scripts or config; its index names the page |
| [tech-debt](tech-debt.md) | changing code near a listed shortcut, or paying one off |

## Open

- Not checked on a real device: date boxes and pickers, Search or Create under a phone keyboard and on a Mac, the list toolkit with a screen reader; on iOS long press against scroll, Edit mode, Calendar and Planner touch (as of 2026-12-14).
- Android Chrome bugs parked by the user: pull-to-refresh lost after a dialog closes; a picker sheet's first swipe with the keyboard up.
- Not built: filter or group by a link with a Role; a custom field in a record header or phone row; a repeating Block into a Routine Block; the Planner marking changed days on the Calendar.
- Offline, a record not viewed lately does not open (default `gcTime`); `PageError` Retry only resets the boundary, so a cached-data crash repeats; with the server down, the error stays until Retry, refocus or another answered read.
- A picker's New row (a relation's, Choose a Note's) saves the record at once: two undo steps, and cancelling a New page leaves it behind.
- For the user to decide: whether the Roles list, which mixes Contact roles (Recruiter) with kinds of job, is one list or two.
- Known gaps, told to the user: the `,` key (Go to Settings) fails on a Hebrew layout (`matchesChord`); a reload within 200 ms of the last typed letter loses it (`typeSearch`).
- Dashboard: one error per Widget when only data calls fail; the api accepts a second copy of a once-only kind.
- A Notes segment switch takes about 210 ms at L on the slow phone profile; cause not found, not the search work (as of 2026-11-29).
- For the user: notes on phone card rows, day counts on the Quiet pill, date shortcuts per field; another device shows its old theme until its settings load; finishing or archiving a dateless Note; Redo in the Undo toast and Undo and Redo in the phone More menu (parked).
