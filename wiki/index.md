# Wiki index

_Cap: 60 lines. Linted: 2026-11-24._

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
| [glossary](glossary.md) | naming anything in the domain |
| [decisions](decisions.md) | changing the data model, stack or a product rule |
| [decisions-dashboard](decisions-dashboard.md) | changing Notifications, the Dashboard or its Widgets |
| [decisions-calendar](decisions-calendar.md) | changing the Calendar, Blocks, the Routine, Tasks or Goals |
| [decisions-follow-ups](decisions-follow-ups.md) | changing Quiet, Needs You, Follow-Ups or logging an Interaction |
| [ui](ui.md) | building, reviewing or briefing UI work |
| [ui-writing](ui-writing.md) | writing or reviewing text a user sees or hears |
| [gotchas](gotchas.md) | the api, database or shared code surprises you, or code there looks needless |
| [testing](testing.md) | before writing, changing or deleting a test |
| [gotchas-tests](gotchas-tests.md) | writing a test or browser script, or one fails oddly, hangs, or fails only in a full run |
| [gotchas-tooling](gotchas-tooling.md) | Docker, compose, Vite, the service worker, Tailscale, backups or the speed harness misbehaves, or config looks needless |
| [gotchas-web](gotchas-web.md) | React, Radix, cmdk, dnd-kit, vaul, tiptap or TanStack surprises you, or web code looks needless |
| [gotchas-css](gotchas-css.md) | a style does not apply, a layout is off, a browser differs, or a CSS rule looks needless |
| [tech-debt](tech-debt.md) | changing code near a listed shortcut, or paying one off |

## Open

- Not checked on a real device: date boxes, the date filter sheet under a keyboard, board Rename on iOS, the list toolkit on iOS Safari and with a screen reader, the native date picker popup in light, Search or Create on a Mac (Cmd+K) and under a phone keyboard; on iOS, long press against scroll (Dashboard, boards, sortable rows, list rows), the jump when Edit mode opens (Safari has no scroll anchoring), the safe-area inset under the Dashboard Options bar, and Calendar and Planner touch (long press against scroll, the callout, the resize handle, the Planner's weekday swipe) (as of 2026-12-14).
- Android Chrome bugs parked by the user: pull-to-refresh lost after a dialog closes; a picker sheet's first swipe with the keyboard up.
- Not built: filtering or grouping by a link with a Role (a Contact's Organizations, an Application's People); a custom field in a record header or phone row; turning a repeating Block into a Routine Block; the Planner marking days changed on the Calendar.
- Offline, a record not viewed lately does not open (TanStack's default `gcTime` dropped it); `PageError` Retry only resets the error boundary, so a crash caused by cached data repeats; server unreachable, once retries are used up the error stays until Retry, a refocus or another answered read.
- A picker's New row (a relation's, Choose a Note's) saves the record at once: two undo steps, and cancelling a New page leaves it behind.
- For the user to decide: whether the Roles list, which mixes Contact roles (Recruiter) with kinds of job, is one list or two.
- Known gaps, told to the user: the `,` key (Go to Settings) does not work on a Hebrew keyboard layout (`matchesChord`); a reload within 200 ms of the last typed letter loses it (`typeSearch`).
- Dashboard: one error per Widget when only data calls fail; the api accepts a second copy of a once-only kind.
- A Notes segment switch takes about 210 ms at L on the slow phone profile; cause not found, not the search work (as of 2026-11-29).
- For the user: notes on phone card rows, day counts on the Quiet pill, date shortcuts per field; another device shows its old theme until its settings load; finishing or archiving a Note with no date; Redo in the Undo toast and Undo and Redo in the phone More menu (parked).
