# Decisions

_Cap: 150 lines. List them: `grep -n '^## D' decisions.md`._

What is in force and why. How it is built: the code.
Notifications and the Dashboard (D82 to D86, D89, D92 to D94, D110) are on [decisions-dashboard](decisions-dashboard.md); the Calendar, Blocks, Tasks and Goals (D95 to D104, D108) on [decisions-calendar](decisions-calendar.md); Quiet and Follow-Ups (D106, D107) on [decisions-follow-ups](decisions-follow-ups.md). Numbers run across all four pages: a new one is the highest plus one.

## D1 Application is the hub; there is no Role entity
- Why: referrals often have no opening yet; a Role option on the Application covers the rest. (user)
- Rejected: Role as an entity; a Job title text field.

## D3 Stages are user-editable, each mapped to a fixed Stage category
- Why: logic reads the category, so the user can rename and add columns freely. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
- Why: one language defines each schema once; React has the best libraries for boards, tables and palettes. (user)
- The Tailscale state volume is external: lost state means a new certificate per restart, and those are rate-limited (as of 2026-05-25).
- Rejected: Next.js (SSR buys nothing behind a tailnet); FastAPI (two languages duplicate types); SQLite (stats, pg_trgm, JSONB).
- Rejected: Prisma and Kysely (Drizzle keeps the schema in TypeScript); separate dev and prod stacks.

## D6 The api builds the database on start; the data volume is external
- Why: a schema change lands on the next start, and `docker compose down -v` cannot delete the data. (user)
- No migration files: a table change regenerates the one baseline, and the user's own database is updated by hand, once per change, with their go. (user)
- Rejected: a one-shot migrate service; pushing the schema on start (it skips changed checks).
- Rejected: migration files, because the user is the only user. (user)

## D11 One entity-type registry in the shared package describes every type; api and web extend it by slug
- Why: every feature reads one description, and a missing part is a type error. (user)
- Rejected: one object per type holding everything, which pulls Drizzle and lucide into shared.

## D12 Meaningful relations are foreign keys or join tables; generic `(type, id)` links only where "any entity" is the need
- Why: generic links cannot enforce integrity or cascade, so only Tasks, Blocks and Tags use them. (user)
- Ids are UUID v7, unique across types. (user)
- Deleting an Organization deletes its Applications, with Undo. Rejected: refusing until they are moved.

## D13 Option lists share one shape, each in its own table; colors come from an editable Colors list
- Why: a foreign key into a list's own table enforces that a Stage is a Stage. (user)
- Rejected: one generic options table with a `list` column.

## D14 Users add custom fields to any entity type from the UI, stored in a JSONB column per entity table
- Why: the user configures instead of asking for code changes. (user)
- Rejected: `ALTER TABLE` at runtime, because the database would drift from the typed schema.

## D15 Every change is undoable through a server change journal for 24 hours; deletes are hard
- Rejected: soft delete, because every query and unique index would filter it. (user)
- Rejected: delaying deletes in the browser, because closing the tab loses them.

## D18 Notes are one rich-text field per record, stored as editor JSON with a mentions table
- Why one field, not dated entries: Interactions are already the timeline. (user)

## D19 Settings live in a typed single-row table
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
- Why: a trigger sees the writes Postgres makes itself, such as cascades. (user)
- A write outside a change fails, so a forgotten journal fails tests. (user)

## D31 The rich-text schema lives in the shared package; the api validates documents and derives their plain text
- Rejected: the client sending the text too, because the two could disagree. (user)

## D32 Entities are generic: registry fields drive validation, storage, api and pages
- Each field kind has one parser, storage part, control and cell, and ships complete. (user)
- Rejected: a table, routes and pages per entity or per link. (user)

## D35 Record lists share one table, and one search, sort, filter and group function over the full list
- Why the function sits outside the table: phone rows, Kanban and widgets do not use the table. (user)
- A filter naming something deleted is kept in the URL and views, so Undo of the delete brings it back.
- A relation filter on a record no row links to any more still applies and shows No Matches; `use-chosen-records.ts` reads it to tell it from a deleted one. (user)

## D66 A mention shows its record's live name and greys out when the record is deleted
- Rejected: removing a deleted record's mentions from every note, which edits other records. (user)

## D67 Built-in fields cannot be hidden, reordered or renamed
- Why: the user sees them as the system's own; custom fields come after them. (user)

## D68 Built-in fields are each type's core; everything else is a custom field
- LinkedIn, websites and most recurring values are custom fields; a fresh install brings editable starter fields. (user)

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
- Rejected: a join table per field, because fields are made at runtime.

## D73 Saved views are rows that store the whole list state except Search
- Search lives only in the URL, as on the Pipeline: typing it is no edit; a search stored by an older view is ignored.
- A view keeps parts naming deleted fields, for Undo; an unreadable part is skipped, never rewritten.

## D74 An Application's Stage is its newest Stage history entry
- So editing history can move the Stage, and the last entry cannot be deleted.

## D75 Pipeline is a built-in saved view found by a key; kanban is a view type on every list
- Rejected: a deletable starter view, because once deleted `/pipeline` is an unsaved board.

## D76 An Interaction is a record type with built-in links to Contacts, Applications and Organizations
- Why a record type: its pages, views and custom fields come from the generic pages (D32). (user)
- At least one link is required; deleting its last linked record deletes it too, with one Undo. (user)

## D77 Some built-in fields are computed and read-only: an Interaction's name, Last Contact, Applied
- Applied is read from Stage history and never stored; its picker edits that entry. (user)
- Rejected: a stored Applied date, because it could disagree with the history. (user)

## D78 Values the app's logic reads are a fixed-list field kind, not an Option list
- Why: the user could rename what logic reads (an Interaction's Type and Direction). (user)

## D80 A date filter can hold days from today, stored as `{ days }`
- Why: a saved view stays current on later days, and old filters read unchanged. (user)
- Today is the browser's local day.

## D87 The Profile is one row in its own typed table, apart from Settings
- Why: the user chose its own record, one checked column per field (2026-11-29). (user)
- Its fields are record field definitions (`profileFields`), so each kind brings its column, check, parser and control (D32).
- Target Roles, Target Locations and the user's own Location are picks from the Roles and Locations Option lists, with add-new in the picker. (user)
- It saves each value in place like the rest of Settings; #72's "cards with Save (D25)" line is out of date. (user)
- Rejected: fields on the settings row, because every records read, which reads settings, would carry the pitch, and Roles and Locations could not be links.
- Rejected: one JSON value, because the database stops checking types (D19).

## D88 Notes are a record type with a Notes page; a Reminder is a Note with a date
- Why: the user asked for a Notes page of cards, where a Note with a date, time and repeat is a Reminder (2026-11-29). (user)
- The Notes page is its own list screen, the `list` web part, against D32's "no pages per entity": routes, record and New pages, undo and custom fields stay generic, and its search runs the D35 function.
- Repeat is D109; Done moves it to the next date. (user)
- A monthly one keeps its day: the Reminder's `anchor` holds it while a short month moved the date earlier (Jan 31, Feb 28, Mar 31). An overdue one skips the missed dates.
- A repeating Reminder with State Done is done; the last Done keeps its rule (decisions-calendar D96), and a new date writes State Open.
- Rejected: a separate Reminders type on the generic list, because it gives no Notes page, and moving to Notes later rewrites the type, page and seed.
- Rejected: one thing where a Follow-Up is a Reminder on a record, because the user kept them two things and Follow-Ups unchanged. (user)
- Rejected: a cards view type on every list with the segments as built-in views, because it is bigger and the list toolkit is heavier than one page of cards needs.

## D90 Archived is a date on each record table; the api list answers live records, archived ones only when asked
- Why: every reader of a list (pickers, Widgets, the Notes page) leaves archived records out with no code of its own, and lists stay as light as the live records.
- Not the soft delete D15 rejected: a record's page, the records linked to it and search still show an archived record, marked.
- An archived Interaction still counts for Quiet, Last Contact and the timeline, because it happened; archiving an Organization leaves its Applications.
- Rejected: one list with a filter in the shared list function, because each other reader would need the same filter.

## D91 Import, Reset Everything and Delete All Records cannot be undone and clear the undo history
- Why: one undo step holding every row needs an index on the journal and a slow whole-database write; a confirm that suggests an export first is as safe and leaves the journal alone. Older steps would point at rows that are gone. (user)
- Rejected: an automatic export download before each wipe, because Download is on the same tab. (user)
- The export is one JSON file: every journaled table's rows, which import reads, and a readable copy per record type. Rejected: CSV in a zip, because it needs a dependency and import cannot read it back whole.

## D109 One Repeat for Notes, Tasks and Blocks: every N days, N weeks on chosen weekdays, or N months, with an optional end day
- Why: one rule (`fields/repeat.ts`), one wording (`repeatLines`) and one control (`RepeatFields`), so the three never drift. (user)
- "After N times" is stored as the end day of the Nth date (`dayOfTimes`) and reopens as On Date: no count column. (user)
- No yearly and no "nth weekday of the month". (user)
- Every N weeks counts weeks from the Settings week start, which the web sends as `weekStart` on each request (default Monday).
- Rejected: reading Settings in the routes, because it adds a statement per request; storing the week start on the rule, because it is a table change.
- `RepeatFields` writes once, when it folds, its surface closes or the page is left, because each rule change cuts a series; Escape drops the edit.
