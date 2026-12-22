# Decisions: the Calendar, Blocks, Tasks and Goals

_Cap: 150 lines. List them: `grep -n '^## D' decisions-calendar.md`._

Format and numbering: [decisions](decisions.md).

## D95 A Block is a hidden record type; a repeating Block is one record whose days are worked out on read
- Why: a record type gives notes with @mentions, undo and export; storing each day needs a timer (decisions-dashboard D82) or a read that writes (decisions D24).
- Only changed and deleted days are stored: a Block naming its `series` and `seriesDay`, `skipped` when deleted.
- A repeating Block's notes and links belong to the series: a This and Following split copied the notes, so a mention listed twice.
- The Routine is weekly Blocks marked `routine`, set only in the Planner, each one record on several weekdays, so a rename or new time is one write and one Undo.
- A Planner change applies from today (`routineWrite`): past days split off into an ended copy, and the live record keeps its id.
- Routine routes are their own (`/api/routine`), against decisions D32: the cut keeps the id, which no scope of the day routes can write.
- A Routine day's notes and links save on a linked `routine` part (`occurrenceWrite`), so it stays on the Routine and follows future Planner edits. (user)
- Changing a Routine day's time, name or color detaches it into a one-off Block carrying its notes and links.
- Removing a Routine day's weekday or its Routine detaches noted future days too.
- A Planner note shows on every Routine day from today on; a day with its own note, or one emptied (`notesCleared`), keeps it.
- Ended copies of a Routine Block are left out of backlinks, so a mention made in the Planner lists once.
- Remind belongs to the Block or series: one alert at a time, the newest day replacing the last; a Routine sets it only in the Planner.
- Rejected: one record per weekday for the Routine, as the design draws it, because a rename or new time would be a write and an Undo per day.
- Rejected: a row per day, because a repeating item must not cost a row per day; a day table, because it needs its own routes, undo and export.
- Rejected: Routine versions with a draft, Apply and history, because they need more tables and rewrite stored copies.

## D96 A Task is its own record type with an optional day and, on it, an optional time; a repeating Task moves to its next date on Done
- Why: recurring Tasks reuse the Reminder repeat. (user)
- A past open Task stays on its day; nothing rolls forward. (user)
- A Task's Links is a fixed field, not a starter field: a linked record's Tasks section reads it, so the user cannot delete it away. (user)
- Blocks and Tasks hold Links of any linkable type in one generic table, per decisions D12. (user, 2026-12-13)
- A timed Task draws as a strip at its time on Week and Day, its tick over the strip; untimed ones stay in the day's head.
- Rejected: a per-date Done record or a new Task per Done, because Done already moves a repeating Task; `task_ticks` only counts Goals (D97).
- Rejected: Tasks for a week or held by a Block, because the day's head and the grid strips already place them.

## D97 A Goal is a weekly number: one per countable activity, counted on read, or one the user names and counts by hand
- Why: each Goal can be switched off and its number changed. (user)
- A hand Goal saves each + as a row in `goal_ticks` with its time, so its weeks follow week start and time zone and past weeks stay. (user, 2026-12-13)
- Tasks Done counts `task_ticks` rows, one per tick, with no foreign key: deleting or archiving a Task must not lower a past week's count.
- No per-week numbers: last week is scored against today's number.
- Replies Received is not a Goal, since the user cannot make it happen. (user, 2026-12-13)
- Rejected: Targets on Blocks and a per-week override, because each adds a number to keep or reconcile.
- Rejected: one number per hand Goal reset each week, because last week's count would be lost.

## D98 One Calendar component serves the Calendar page, a list's Calendar view type, the Timeline Widget and the Planner
- Why: they must look and edit alike; two components drift.

## D100 The dated read (`GET /api/dated`) answers every dated value in the range, past and done ones included; only archived records are left out
- Rejected: leaving out past or done items, because the Calendar also shows what happened.

## D102 Block writes go out per Block in order and only the newest answer touches the cache
- A delete outranks pending writes; one gate holds refetches until writes settle (`calendar/write-lines.ts`).
- Rejected: restoring a cache snapshot on failure, because it undid other drops made meanwhile.

## D108 Day, List and Month views read the Week's own week reads
- Why: no new request shape, the cache is shared, and a Block over midnight from the day before still draws.
- A Month cell's fit and "+N more" are worked out in the browser, after Show and the Routine are taken out.
- Rejected: one request per day or per screen of days, because it adds a request shape and splits the cache.
- Rejected: one long read cut to a few items a day on the api (#107), because it cut before Show and the Routine were applied, and only the browser knows how many fit.

## D113 A Month cell lists timed items first, then untimed, done last, and leaves Routine Blocks out with a note in the Show menu
- Why: timed items (calls, interviews, Blocks) are set commitments and untimed ones (Tasks, notes) can move, so a full cell gives its rows to what cannot.
- Why: Routine Blocks fill every weekday and push the rest into "+N more"; Day, Week and the Planner show them.
- Rejected: untimed first, as Week's day order has it, because a full cell then hid the day's calls behind "+N more".
- Rejected: leaving them out with no note, because data never disappears without notice (`wiki/ui.md`).
- Rejected: a Routine row in Show that starts off in Month, because it is more state for the same result.

## D115 Connected Calendars pull iCal feeds into unjournaled tables and share lanes with Blocks on Day, Week and Timeline
- Why: iCal addresses need no OAuth app; leaving them out of `journaledTables` keeps secret URLs out of undo and exports while backups still cover them. (user)
- Why: a separate busy-events route keeps feed failures from affecting `/api/dated`; sharing overlap lanes with Blocks keeps both visible and clickable to open a read-only detail panel.
- Rejected: skipping `TRANSP:TRANSPARENT` events, because providers mark all-day and personal events transparent by default, hiding real events.
- Rejected: including feeds in JSON export or adding an export toggle, because secret tokens stay safer on the server and an extra toggle adds clutter. (user)
