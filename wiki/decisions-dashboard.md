# Decisions: Notifications and the Dashboard

_Cap: 150 lines. List them: `grep -n '^## D' decisions-dashboard.md`._

Decisions on Notifications and the Dashboard, split out of [decisions](decisions.md) at its cap. Format and numbering: [decisions](decisions.md).

## D82 Notifications are derived on each read; only read and dismissed state is stored, outside the change journal
- Why: like Quiet (decisions-follow-ups D106), a derived list cannot go stale and needs no scheduler.
- Read, unread and dismiss never enter the journal, an exception to decisions D15: undoing "read" later would surprise. Their toast has its own Undo. (user)
- Ctrl+Z runs that toast's Undo only while the toast shows (`outsideJournal` in `undo.tsx`): otherwise it undid an unrelated record right after a dismiss. (user)
- State is keyed by Notification and cause, so a dismissed one returns only when its cause changes. (user)
- Rejected: stored Notification rows written by a timer, because they must be kept in step with every record change.

## D83 The Dashboard is one row: the whole layout as one JSON value, read and written whole
- Why: the layout follows the user between phone and desktop and undoes like any change; the user approved this shape. (user)
- One `parseDashboard` checks it on `PUT /api/dashboard`; nothing queries it by field. No row means `defaultDashboard`.
- Each Widget is one entry with id, kind, options, `home`, `stack` and `width`: the prototype's three maps keyed by id drift on add and remove.
- `home` is the zone (Left Column, Main, Right Column); `stack` is a card's column in Main under Stacks only; array order is the order within a home.
- A card whose side column is off draws in Main at its own place (array order, its `stack`) and goes home when the side returns. `setLayout` deals its stack once when the user turns the side off, so a drop next to it lands exactly; a drop never moves a card into an off side.
- `readDashboard` drops an unreadable entry, so the next Save removes it; a kind with no file stays stored and undrawn.
- Rejected: a row per Widget, because a move rewrites many rows and gains nothing for one user.
- Rejected: a JSON setting, because settings are typed columns (decisions D19); browser storage, because it neither follows the user between phone and desktop nor undoes.
- Rejected: free placement (react-grid-layout), because it adds a dependency with fixed row heights, its own drag and weak keyboard support.

## D84 Dashboard Widgets read the records through their own cut routes, not the bell's list
- Why: a Widget lists what the records say, like the Applications list, so dismissing a Follow-Up or Reminder in the bell does not hide its row.
- The Reminders Widget lists every open Reminder, due ones first, then the ones ahead, from `GET /api/reminders`; Choose a Note reads `GET /api/notes/choices`.
- Each route answers a fixed, cut amount with totals: the full waiting list was 362 KB decoded at the L speed seed, the cut 9 KB (as of 2026-11-27).
- `GET /api/tasks/open` answers open Tasks only; a row ticked in the Tasks Widget stays, done, until the Widget loads again (`keptTicks`), so a tick never makes rows jump.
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
- Its only option is a Note id; its tint is the Note's own color. The api drops any other key sent, so the old text, title and color cannot return.
- Rejected: keeping the Widget's own text beside Notes, because the user wanted no old code left behind. (user)

## D92 Dashboard Edit mode works on a draft; Save Changes, Done, Esc, phone Back and leaving the page save it in one write
- Why: the design's Edit mode has Save changes and Discard changes (`docs/design/dashboard/behavior.md`); trying layouts takes many steps, saved as one undo step (`useDashboardDraft`).
- Leaving without Done saves rather than asks, so no work is lost and Ctrl+Z undoes it. Discard Changes stays in Edit mode with an Undo toast.
- Option edits outside Edit mode still save in place, one `PATCH /api/dashboard` each (`setWidgetOptions`); in Edit mode bodies are inert, so none races the draft.
- Rejected: each edit written on the server as its own undo step, the old way, because Discard would then need many undos.

## D93 The phone column is built from the saved desktop layout, not stored on its own
- Why: one layout serves both, and the phone order stays the same at any phone width.
- The phone reads the left side, then Main, then the right side (`phoneOrder`), so a phone drop changes only the dropped card: it takes the home and stack of the neighbor on the half it was aimed at (`DropPlace.joins`). This replaces the first "Phone" line of `docs/design/dashboard/behavior.md` (user, 2026-12-06).
- Edit mode keeps the columns view mode draws: `DashboardFrame` (`Page.tsx`) measures the frame holding board and panel, so cards do not reflow when the panel opens.
- Masonry sets each card's row span from a `ResizeObserver` (`use-masonry.ts`): native masonry (`display: grid-lanes`) is not in Chromium (as of 2026-12-04).
- A wide Masonry card starts under the tallest column it covers; the card above the hole stretches down to the next card by `min-height`, not row span, so the stretch never moves a card (user, 2026-12-06).
- Rejected: CSS columns for Masonry, because order runs down each column and no card can be two wide.
- Rejected: reading the columns rank by rank on the phone (the design's line), because one phone drop then reordered other cards and moved them between Main and a side.

## D94 The board drag runs on Pointer Events with a live layout, not dnd-kit
- Why: dnd-kit's context re-rendered nested dnd-kit users (Saved View boards) on every pointer move (`use-board-drag.tsx`); dnd-kit stays for Kanban and `SortableRows`.
- During a drag the board draws the layout the drop would save, with the lifted card in place as the slot (`data-drop-slot`), so slot and neighbors sit where release puts them; sides, wide cards, Masonry, Stacks and the phone column share one path.
- A place is offered only where `dropCard` lands the card exactly; others return `null`, because a card landing away from the slot surprises.
- Rejected: dnd-kit sortable strategies, because they move siblings with transforms that assume equal sizes.

## D110 Today lists today's Blocks only, the Tasks Widget the open Tasks, and Timeline draws today's Calendar column read-only
- Why: with Tasks in it, overdue Tasks led and the row cut hid the day's Blocks, so Today read as a Tasks list. (user)
- The Tasks Widget is tied to no saved view, so editing or deleting To Do cannot break it. (user)
- Today has no time grid: a grid in a Widget is tall, mostly empty and traps the page scroll on a phone. (user)
- Timeline is the shared Calendar in `glance` mode: no drag, resize, create or all-day band; a press opens the Calendar's Day view. (user)
- Timeline Size: Compact (default) and Tall open an hour before now and scroll inside from `md`, not on phones, where it would trap the page scroll; Full Day fits Day Starts to Day Ends, widened to any Block outside them, in the Tall height with no inner scroll. (user)
- Timeline reads today only, not the Calendar's week: the week was 104 KB at the L speed seed (as of 2026-12-12).
