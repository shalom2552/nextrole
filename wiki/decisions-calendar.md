# Decisions: the Calendar, Blocks, Tasks and Goals

_Cap: 150 lines. List them: `grep -n '^## D' decisions-calendar.md`._

Phase 2's shape, chosen by the agent under the user's mandate of 2026-12-06: simple, native, as well-known apps do it. (user) Format and numbering: [decisions](decisions.md).

## D95 A Block is a hidden record type; a repeating Block is one record whose days are worked out on read
- Why: a record type gives notes with @mentions, undo and export; storing each day needs a timer (decisions-dashboard D82) or a read that writes (decisions D24).
- A change is "only this day" (a Block naming its `series`) or "this day and after" (the series ends, a new one starts); past days never change.
- No number, tick, Tasks inside or custom fields, and not in Search or Fields & Lists.
- A Block opens in the Calendar side panel, because the generic record page would edit past days.
- A repeating Block's notes belong to the series; a changed day stores none, so each mention lists once.
- The Routine is the repeating Blocks; its change routes are Blocks' own, against decisions D32.
- Rejected: Routine versions with a draft, Apply and history, because they need more tables and rewrite stored copies.

## D96 A Task is its own record type with an optional day; a repeating Task moves to its next date on Done
- Why: recurring Tasks reuse the Reminder repeat. (user)
- Done moves a repeating Task to its next date, as it does a Reminder (decisions D88).
- A past open Task stays on its day, shown first as Overdue; nothing rolls forward.
- Tasks never enter the Notifications inbox: a Reminder rings, a Task does not.
- Rejected: a per-date tick table, because Done already moves a repeating Task.
- Rejected: Tasks for a week or inside a Block, because the Calendar's all-day strip covers them.
- Rejected: a relation field taking any type and #28's link table, because mentions and single-type starter fields cover links; decisions D12 stands.

## D97 A Goal is a weekly number per countable activity, stored in Settings and counted on read
- Why: each Goal can be switched off and its number changed. (user)
- No history: last week is scored against today's number.
- Rejected: Targets on Blocks, manual counters, a per-week override and a goals table, because each adds a number to keep or reconcile.

## D98 One Calendar component serves the Calendar page and a list's Calendar view type
- Why: both must look and edit alike; two components drift.

## D99 Phase 2 has no Planner page, Week record or weekly planning Notification
- Why: the Calendar Week view and Tasks cover planning, and the Goals Widget's Last week covers looking back; a page can come later if missed.
- Focus is a starter checkbox on Applications with a starter saved view; a week's review is an ordinary Note.
- Rejected: the design's Planner, because it brought a page, a hidden type and a Notification for what Widgets already show.

## D100 The dated read (`GET /api/dated`) answers every dated value in the range, past Interactions and done one-time Reminders included; only archived records are left out
- Rejected: leaving out past or done items, because the Calendar also shows what happened; a done mark on dated items comes with Tasks (#33).
