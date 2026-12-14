# Decisions: the Calendar, Blocks, Tasks and Goals

_Cap: 150 lines. List them: `grep -n '^## D' decisions-calendar.md`._

Phase 2's shape, chosen by the agent under the user's mandate of 2026-12-06: simple, native, as well-known apps do it. (user) Format and numbering: [decisions](decisions.md).

## D95 A Block is a hidden record type; a repeating Block is one record whose days are worked out on read
- Why: a record type gives notes with @mentions, undo and export; storing each day needs a timer (decisions-dashboard D82) or a read that writes (decisions D24).
- Only changed and deleted days are stored: a Block naming its `series` and `seriesDay`, `skipped` when deleted.
- A change is to This Block, This and Following Blocks (the series ends, a new one starts) or All Blocks (the series itself, past days too); a past day has no This and Following. (user)
- This and Following drops the changed days after the cut; All Blocks gives each changed day every new value, its time too, except a field that day changed itself. (user, 2026-12-13)
- A rule change (repeat, weekdays, every, ends) is never offered This Block: a lone day cannot repeat.
- A repeating Block's panel edits a draft; Save asks the scope question once and makes one journal change and one Undo; Cancel or leaving drops it. A one-off Block saves as it goes. (user)
- Notes and links in a repeating Block's panel skip that draft and save at once to the whole series: a This and Following split copied the notes, so a mention listed twice.
- A named new Block's panel closes before its save is answered, since a Back blocker that waited wrote the next entry onto the popped one; a failed save brings it back open with its error, and leaving the Calendar waits for saves on the way (`whenSent`).
- Rejected: an Applies To picker in the panel, because the scope was chosen before the edit and each edit wrote alone. (user)
- Search lists the series, not its days; an address opens the day asked for, or with no day the series' next real day.
- A deleted day takes no write (409) and its address opens no panel, nor does a day off the series: an old address brought a deleted day back unseen.
- Known limit: `until` is a day with no zone, so a day split in one time zone and read in another draws twice; a fix needs a table change.
- No number, tick, Tasks inside or custom fields, and not in Fields & Lists, mentions or link pickers; Search finds them by name. (user)
- A Block opens in the Calendar side panel, because the generic record page would edit past days.
- A repeating Block's notes belong to the series; a changed day stores none, so each mention lists once.
- The Routine is its own kind: weekly Blocks marked `routine`, set only in the Planner, each one record on several weekdays, so a rename or new time is one write and one Undo.
- A Planner change applies from today (`routineWrite`): past days split off into an ended copy, and the live record keeps its id and its later deleted days.
- Planner Delete ends a Routine Block yesterday, or removes it when it has no past days (`routineEnd`).
- Its routes are its own (`/api/routine`), against decisions D32: the cut keeps the id, which no scope of the day routes can write (`after` ends the old id).
- A Routine day changed on the Calendar, notes and links too, asks no scope question: one Undo stores a deleted day and a new ordinary one-off Block.
- That one-off is never touched by Planner changes, and a deleted Routine day stays gone; This and Following and All Blocks are refused on Routine days.
- Search skips ended copies; a hit on a live Routine Block opens it in the Planner.
- Plain Planner panel edits show no toast; drag, resize, add and delete do, as on the Calendar.
- Rejected: one record per weekday, as the design draws it, because a rename or new time would be a write and an Undo per day.
- Rejected: notes and links on a Routine Block, because each cut copies the record, so a mention would list twice; typed on a Routine day they detach it.
- Rejected: a toast on every Planner edit, though it changes weeks off screen, because plain field edits stay quiet (ui "Feedback") and Ctrl+Z undoes each.
- Rejected: a row per day, because a repeating item must not cost a row per day; a `block_days` table, because it needs its own routes, undo and export.
- Rejected: Routine versions with a draft, Apply and history, because they need more tables and rewrite stored copies.

## D96 A Task is its own record type with an optional day and, on it, an optional time; a repeating Task moves to its next date on Done
- Why: recurring Tasks reuse the Reminder repeat. (user)
- Done moves a repeating Task to its next date, skipping missed ones, as it does a Reminder (decisions D88); past its end day Done finishes it on the date it had and keeps the rule, so a reopen repeats again.
- A past open Task stays on its day, red; nothing rolls forward, on the Calendar either. (user)
- Tasks open on All; To Do (Status is Open) is a starter view, installed once, that the user may change or delete. (user)
- Ticked on the Calendar, a one-time Task stays on its day as done; a repeating one moves to its next date, its row held ticked until the Calendar is left.
- A repeating Task's later dates draw read-only with a repeat mark and missed dates not at all; Note Reminders follow the same rule.
- Bulk Mark as Done leaves repeating Tasks out and its toast counts them: one bulk write sets one value, and each needs its own next date.
- Tasks, timed or not, never draw in the hour grid (field setting `allDay`). From `md` a Week day's head counts its Tasks, which picks that day in the side panel, or opens the day sheet where no panel shows, and holds two other all-day items, then +N for the day sheet: the panel lists and ticks the Tasks, and names in the head crowded it. (user, 2026-12-13)
- On phones each day in Week has one count chip for every all-day item, opening the day sheet: names were too small to read or press. (user)
- One side panel for Day from `lg` and Week from `xl`: the Blocks counted and the Tasks with their first Link and how many more, in Week a strip of its seven days in order, each with its open Tasks counted, showing one day's Tasks at a time, today's first. The Block panel takes its spot, so the grid keeps its width. Tasks with no day live on the Tasks page. (user, 2026-12-12)
- Below `xl` Week has no panel and a Block opens as a dialog: seven columns beside the panel are too narrow.
- A Task with a time rings through the Reminder path (`rings: "timed"`) and counts in the digest as a Reminder; with no time it never rings.
- A Task's Links is a fixed field, not a starter field: a linked record's Tasks section reads it, so the user cannot delete it away. (user)
- Rejected: a per-date tick table or a new Task per Done, because Done already moves a repeating Task.
- Rejected: Tasks for a week or inside a Block, because the Calendar's all-day strip covers them.
- Blocks and Tasks hold Links of any linkable type in one generic table, per decisions D12, replacing their fixed Application and Contact fields; reverses the rejected any-type relation. (user, 2026-12-13)

## D97 A Goal is a weekly number: one per countable activity, counted on read, or one the user names and counts by hand
- Why: each Goal can be switched off and its number changed. (user)
- Goals are set up and counted in the Planner beside the Routine, so the week's plan is one page: its side panel from `xl`, a Routine | Goals switch below. Settings has none.
- A hand Goal (`goals` table) saves each + as a row in `goal_ticks` with its time, so its weeks follow week start and time zone and past weeks stay (user, 2026-12-13).
- No per-week numbers: last week is scored against today's number.
- Replies Received is not a Goal, since the user cannot make it happen. (user, 2026-12-13)
- The Calendar side panel shows the Goals of the week on screen, any week, so stepping weeks does not jump; + and − only in this week, since a press counts now. (user, 2026-12-13)
- Rejected: Targets on Blocks and a per-week override, because each adds a number to keep or reconcile.
- Rejected: one number per hand Goal reset each week, because last week's count would be lost.

## D98 One Calendar component serves the Calendar page and a list's Calendar view type
- Why: both must look and edit alike; two components drift.

## D100 The dated read (`GET /api/dated`) answers every dated value in the range, past Interactions and done one-time Reminders included; only archived records are left out
- Rejected: leaving out past or done items, because the Calendar also shows what happened; done items carry a done mark instead (`DatedItem.done`).

## D101 The Week grid is always 24 hours; Day Starts and Day Ends set the fit, the opening scroll and the dimmed hours outside them
- Why: data never disappears; a Block outside the hours stays reachable by scrolling.
- Rejected: clipping the grid to the visible hours, because Blocks outside them would vanish.

## D102 Block writes go out per Block in order and only the newest answer touches the cache
- A delete outranks pending writes; one gate holds refetches until writes settle. The Planner's writes use the same lines (`calendar/write-lines.ts`).
- A Routine day that becomes its own Block keeps its line, and writes to that day go to the new Block until the day is drawn again (`becameOf`, `write-lines.ts`): a field sends its queued save with the old panel's handler, after the line has ended.
- Rejected: restoring a cache snapshot on failure, because it undid other drops made meanwhile.

## D103 The dated read answers a type with an `end` role by overlap with the range, not by start in range
- Why: a Block over midnight or from before the week must draw its piece in the shown week.

## D104 Week lanes are packed by drawn height, from one `shortest` value the CSS minimum also follows
- Why: packing by real end put a short Block under the next one, since it draws taller than its length.
- A one-line item that meets a Block takes no lane: it is a text chip at its time in a 40% strip on the Block's trailing side, and the Block's name and time leave room only when the chip is beside them. Where 40% of a column can't hold a readable chip, it goes to the day's head instead. Drawn over the Block it hid the name and time and took its taps; an icon-only chip was turned down. (user)

## D108 Day view is one column of the Week read, with the same editing
- Why: no new request shape, the cache is shared with Week, and a Block over midnight from the day before still draws.
- Phones always open on Day; Default View in Settings applies from `md` up, since seven columns do not fit a phone. (user)
- The Calendar keeps the app's page shape, not the design's single bar: its controls sit in the `ToolbarShell` row under the page header. Day | Week is a segmented control there from `md`; on phones it is a View choice in Show. (user, 2026-12-12)
- The Day head is the Week column head, one piece for both. In Day view it is one row that opens the day sheet, at every width: names were too small to read or press on phones, and the panel lists the Tasks. (user, 2026-12-13)
- Hour labels sit under their line, not centred on it as the design draws, so the first hour starts right under the head divider with its label whole.
- Rejected: one request per day, because it adds a request shape and loses the cache shared with Week.
- The Planner on phones shows one weekday at a time, with a weekday strip and swipe, for the same reason; the weekday stays out of the address, so Back does not step through weekdays.
- Rejected: a sideways-scrolling Planner week on phones, as the design draws it, because the grid frame pans only vertically for hold-drag and swipe, and head and grid scroll apart.
- Rejected: a phone tab for the Planner, because it is set up once and rarely changed; on phones it opens from More.

## D111 List view reads the grid's own week reads, one week after another as it scrolls, and stops asking past four empty weeks
- Why: no new request shape, the cache is shared with Day and Week, and Block editing works on the joined weeks unchanged.
- Four empty weeks end the reading with Show Later Days, so a quiet calendar or a search with no match does not read on forever.
- A Block shows on the day it starts only, or on the list's first day when it began before; the grid draws each day it covers.
- Rejected: one ranged read per screen of days, because it duplicates every item the week reads hold and splits the cache.
