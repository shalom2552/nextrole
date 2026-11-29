# Decisions: Notifications and the Dashboard

_Cap: 150 lines. List them: `grep -n '^## D' decisions-dashboard.md`._

Decisions on Notifications and the Dashboard, split out of [decisions](decisions.md) at its cap. Same format; numbers run across both pages.

## D82 Notifications are derived on each read; only read and dismissed state is stored, outside the change journal
- Why: like Waiting (decisions D16), a derived list cannot go stale and needs no scheduler.
- Read, unread and dismiss never enter the journal, an exception to decisions D15: undoing "read" later would surprise. Their toast has its own Undo. (user)
- Ctrl+Z runs that toast's Undo only while the toast shows (`outsideJournal` in `undo.tsx`): otherwise it undid an unrelated record right after a dismiss. (user)
- State is keyed by Notification and cause, so a dismissed one returns only when its cause changes. (user)
- Rejected: stored Notification rows written by a timer, because they must be kept in step with every record change.

## D83 The Dashboard is one row: a layout preset and an ordered list of Widgets as JSON
- Why: the layout follows the user between phone and desktop and undoes like any change; the user approved this shape. (user)
- No row means the default layout (`defaultDashboard`); Reset deletes the row.
- Each edit is applied on the server (`applyEdit`) as one undo step (decisions D15); one that changes nothing writes nothing.
- A Widget's stored width is what was asked (1 to 3): clamping to the columns shown and filling a row happen only when drawing (`drawnSpans`), so a Large Widget is Large again on a wider screen.
- An unreadable entry or a kind with no file stays stored and is left off the screen, as in decisions D73.
- The grid flows: order plus a width of Small, Medium or Large, with the columns set by the preset. (user)
- Rejected: a row per Widget, because a move rewrites many rows and gains nothing for one user.
- Rejected: a JSON setting, because settings are typed columns (decisions D19); browser storage, because it neither follows the user between phone and desktop nor undoes.
- Rejected: free placement (react-grid-layout), because it adds a dependency with fixed row heights, its own drag and weak keyboard support.

## D84 Dashboard Widgets read the records through their own cut routes, not the bell's list
- Why: a Widget lists what the records say, like the Waiting views, so dismissing a Follow-Up or Reminder in the bell does not hide its row.
- The Reminders Widget lists every open Reminder, due ones first, then the ones ahead, from `GET /api/reminders`; Choose a Note reads `GET /api/notes/choices`.
- Each route answers a fixed, cut amount with totals: the full waiting list was 362 KB decoded at the L speed seed, the cut 9 KB (as of 2026-11-27).
- Rejected: reading the bell's list, because a dismiss would hide a row the record still has.
- Rejected: the web reading full lists and cutting them, because bytes on `/` then grow with the records (wiki `engineering` "Speed").

## D85 A Saved View Widget's rows are the list page's own function run by the api, which answers only the rows shown
- Why: the Widget must match its list exactly, and bytes on `/` must not grow with the records (D84).
- The api checks a kind's options with the shared readers (`widgetOptionReaders`) and runs the shared `applyListState` over the view's records in the browser's day and zone (`GET /api/views/:id/cut`); the web never recounts the cut.
- A Saved View Widget narrower than `--container-widget-table` draws phone rows on any device. (user, 2026-11-27)
- Rejected: the web reading the full list and cutting it, as in D84.
- Rejected: a second, database-side copy of the list function now, because two copies drift; moving it to the database is #101.

## D86 A Widget row acts on every member of its thread in one write and one undo step; due rows of one thread with equal Follow-Ups are one row
- Why: a Follow-Up set from a merged row came back as two Follow-Ups Due rows, cleared by two Dones (#100).
- The merge runs on the server in `sharedThreads`, so the cut and totals count rows as drawn; the bell keeps one item per record.
- Rejected: writing only the opened record, because the other member then shows as a row of its own.
- Rejected: merging due rows on the web, because the cut and totals would count records, not rows.

## D89 A Sticky Note shows one Note from the Notes page and holds no text of its own
- Why: the user wanted the Widget to show a Note from the page, edited in either place, with @ mentions, which its own text lacked (2026-11-29). (user)
- Its options are a Note id and a color; the color stays on the Widget, since Notes have no color. The api drops any other key, so the old text and title cannot return.
- Rejected: keeping the Widget's own text beside Notes, because the user wanted no old code left behind. (user)
