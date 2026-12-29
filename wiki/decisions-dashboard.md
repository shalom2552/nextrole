# Decisions: Notifications and the Dashboard

_Cap: 150 lines. List them: `grep -n '^## D' decisions-dashboard.md`._

Format and numbering: [decisions](decisions.md).

## D82 Notifications are derived on each read; only read and dismissed state is stored, outside the change journal
- Why: like Quiet (decisions-follow-ups D106), a derived list cannot go stale and needs no scheduler.
- Read, unread and dismiss never enter the journal, an exception to decisions D15: undoing "read" later would surprise. Their toast has its own Undo. (user)
- State is keyed by Notification and cause, so a dismissed one returns only when its cause changes. (user)
- Rejected: stored Notification rows written by a timer, because they must be kept in step with every record change.

## D83 The Dashboard is one row: the whole layout as one JSON value, read and written whole
- Why: the layout follows the user between phone and desktop and undoes like any change. (user)
- Rejected: a row per Widget, because a move rewrites many rows and gains nothing for one user.
- Rejected: a JSON setting, because settings are typed columns (decisions D19); browser storage, because it neither follows the user between devices nor undoes.
- Rejected: free placement (react-grid-layout), because it adds a dependency with fixed row heights, its own drag and weak keyboard support.

## D84 Dashboard Widgets read the records through their own cut routes, not the bell's list
- Why: a Widget lists what the records say, so dismissing a Follow-Up or Reminder in the bell does not hide its row.
- Each route answers a fixed, cut amount with totals: the full waiting list was 362 KB at the L speed seed, the cut 9 KB (as of 2026-11-27).
- Rejected: the web reading full lists and cutting them, because bytes on `/` then grow with the records (engineering "Speed").

## D85 A Saved View Widget's rows are the list page's own function run by the api, which answers only the rows shown
- Why: the Widget must match its list exactly, and bytes on `/` must not grow with the records (D84).
- Rejected: a second, database-side copy of the list function, because two copies drift.

## D86 A Widget row acts on every member of its thread in one write and one undo step
- Why: a Follow-Up set from a merged row came back as two Follow-Ups Due rows, cleared by two Dones (#100).
- The merge runs on the server in `sharedThreads`, so the cut and totals count rows as drawn.
- Rejected: writing only the opened record, because the other member then shows as a row of its own.

## D89 A Sticky Note shows one Note from the Notes page and holds no text of its own
- Why: the user wanted the Widget to show a Note from the page, edited in either place, with @ mentions (2026-11-29). (user)
- Rejected: keeping the Widget's own text beside Notes, because the user wanted no old code left behind. (user)

## D92 Dashboard Edit mode works on a draft; Save Changes, Done, Esc, phone Back and leaving the page save it in one write
- Why: trying layouts takes many steps, saved as one undo step (`useDashboardDraft`).
- Leaving without Done saves rather than asks, so no work is lost and Ctrl+Z undoes it.
- Rejected: each edit written as its own undo step, because Discard would then need many undos.

## D93 The phone column is built from the saved desktop layout, not stored on its own
- Why: one layout serves both, and the phone order stays the same at any phone width.
- The phone reads the left side, then Main, then the right side (`phoneOrder`), so a phone drop changes only the dropped card. Replaces the first "Phone" line of `docs/design/dashboard/behavior.md`. (user, 2026-12-06)
- Rejected: reading the columns rank by rank on the phone (the design's line), because one drop then reordered other cards.

## D94 The board drag runs on Pointer Events with a live layout, not dnd-kit
- Why: dnd-kit's context re-rendered nested dnd-kit users (Saved View boards) on every pointer move; dnd-kit stays for Kanban and `SortableRows`.
- Rejected: dnd-kit sortable strategies, because they move siblings with transforms that assume equal sizes.

## D110 Today lists today's Blocks only, the Tasks Widget the open Tasks, and Timeline draws today's Calendar column read-only
- Why: with Tasks in it, overdue Tasks led and the row cut hid the day's Blocks, so Today read as a Tasks list. (user)
- The Tasks Widget is tied to no saved view, so editing or deleting To Do cannot break it. (user)
- Today has no time grid: a grid in a Widget is tall, mostly empty and traps the page scroll on a phone. (user)

## D111 Every Widget has one gear, the same in and out of Edit mode: Width, Hide When Empty, Remove
- Why: Remove in one place; a header trash in Edit took the title's room on narrow Widgets. (user, 2026-12-18)
- Out of Edit a gear change saves at once with a journal Undo; in Edit it changes the draft (D92), and the toast's Undo or Ctrl+Z restores it.
- Hide When Empty is `hideEmpty` in the Widget's options (D83); Edit mode still shows the Widget, dashed with a Hidden tag, so it can be found. (user)
- The band line under the greeting is the next timed thing still ahead today, empty when the day is clear. (user)
- The band has four numbers, Applied added, so wrapped boxes pair up and none is left alone. (user)

## D114 Phone and browser push uses Web Push (VAPID) in unjournaled tables, holds day-only items until Digest Time, bundles over 3, and sends no silent pushes
- Why: works with the app closed on phones and desktop with no extra service or account; auto-generated keys live in `push_config` outside exports. (user)
- Day-only Follow-Ups and Reminders wait for Digest Time on the next Digest Day (`pushReadyAt`) so dateless items do not buzz at 00:00; up to 3 due at once push individually, more bundle into one summary; enabling on a device or importing marks current items seen to avoid a flood. (user)
- Rejected: silent cross-device dismiss pushes, because Chrome shows a fallback banner and iOS Safari revokes subscriptions after 3 silent pushes; tray clearing runs immediately on the acting device and reconciles on open or refresh elsewhere. (user)
