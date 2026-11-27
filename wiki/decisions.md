# Decisions

_Cap: 150 lines. List them: `grep -n '^## D' decisions.md`._

What is in force and why. How it is built: the code and docs/agents/development.md.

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
- Rejected: a one-shot migrate service; pushing the schema on start (it skips changed checks).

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

## D16 Waiting is derived per subject, an Application or a Contact, never stored
- A Follow-Up overrides the latest Interaction. (user)
- Rejected: a Thread entity grouped by hand; a per-Interaction "awaiting reply" flag. (user)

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

## D73 Saved views are rows that store the whole list state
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

## D81 A Contact's Waiting reads every Interaction with the Contact, including ones about an Application
- Why: the design shows it that way. (user)
- Every feature is optional and an unused one stays silent: a user who logs nothing gets no nagging states. (user)
- Logging clears the Follow-Ups of the records in its threads; the toast offers Keep. (user)

## D82 Notifications are derived on each read; only read and dismissed state is stored, outside the change journal
- Why: like Waiting (D16), a derived list cannot go stale and needs no scheduler.
- Read, unread and dismiss never enter the journal, an exception to D15: undoing "read" later would surprise. Their toast has its own Undo. (user)
- Ctrl+Z runs that toast's Undo only while the toast shows (`outsideJournal` in `undo.tsx`): otherwise it undid an unrelated record right after a dismiss. (user)
- State is keyed by Notification and cause, so a dismissed one returns only when its cause changes. (user)
- Rejected: stored Notification rows written by a timer, because they must be kept in step with every record change.

## D83 The Dashboard is one row: a layout preset and an ordered list of Widgets as JSON
- Why: the layout follows the user between phone and desktop and undoes like any change; the user approved this shape. (user)
- No row means the default layout (`defaultDashboard`); Reset deletes the row.
- Each edit is applied on the server (`applyEdit`) as one undo step (D15); one that changes nothing writes nothing.
- A Widget's stored width is what was asked (1 to 3): clamping to the columns shown and filling a row happen only when drawing (`drawnSpans`), so a Large Widget is Large again on a wider screen.
- An unreadable entry or a kind with no file stays stored and is left off the screen, as in D73.
- The grid flows: order plus a width of Small, Medium or Large, with the columns set by the preset. (user)
- Rejected: a row per Widget, because a move rewrites many rows and gains nothing for one user.
- Rejected: a JSON setting, because settings are typed columns (D19); browser storage, because it neither follows the user between phone and desktop nor undoes.
- Rejected: free placement (react-grid-layout), because it adds a dependency with fixed row heights, its own drag and weak keyboard support.

## D84 Dashboard Widgets read the records through their own cut routes, not the bell's list
- Why: a Widget lists what the records say, like the Waiting views, so dismissing a reminder in the bell does not hide its row.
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
- Why: a reminder set from a merged row came back as two Follow-Ups Due rows, cleared by two Dones (#100).
- The merge runs on the server in `sharedThreads`, so the cut and totals count rows as drawn; the bell keeps one item per record.
- Rejected: writing only the opened record, because the other member then shows as a row of its own.
- Rejected: merging due rows on the web, because the cut and totals would count records, not rows.
