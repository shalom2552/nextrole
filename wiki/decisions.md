# Decisions

_Cap: 150 lines. List them: `grep -n '^## D' decisions.md`._

What is in force and why. How it is built: the code.
This page holds the stack, storage, undo and the generic entity model. Other areas: [decisions-fields](decisions-fields.md), [decisions-records](decisions-records.md), [decisions-dashboard](decisions-dashboard.md), [decisions-calendar](decisions-calendar.md), [decisions-follow-ups](decisions-follow-ups.md). Numbers run across all six pages: a new one is the highest plus one (`grep -h '^## D' decisions*.md`).

## D1 Application is the hub; there is no Role entity
- Why: referrals often have no opening yet; a Role option on the Application covers the rest. (user)
- Rejected: Role as an entity; a Job title text field.

## D3 Stages are user-editable, each mapped to a fixed Stage category
- Why: logic reads the category, so the user can rename and add columns freely. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
- Why: one language defines each schema once; React has the best libraries for boards, tables and palettes. (user)
- Rejected: Next.js (SSR buys nothing behind a tailnet); FastAPI (two languages duplicate types); SQLite (stats, pg_trgm, JSONB).
- Rejected: Prisma and Kysely (Drizzle keeps the schema in TypeScript); separate dev and prod stacks.

## D6 The api builds the database on start; the data volume is external
- Why: a schema change lands on the next start, and `docker compose down -v` cannot delete the data. (user)
- A table change regenerates the one baseline; the user's own database is updated by hand, once per change, with their go. (user)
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
- Markdown only enters and leaves at the edges (paste, copy, .md import/export) via `@tiptap/markdown`; stored JSON stays unchanged.

## D19 Settings live in a typed single-row table
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
- Why: a trigger sees the writes Postgres makes itself, such as cascades. (user)
- A write outside a change fails, so a forgotten journal fails tests. (user)

## D31 The rich-text schema lives in the shared package; the api validates documents and derives their plain text
- Rejected: the client sending the text too, because the two could disagree. (user)
- Checkboxes (`TaskList`/`TaskItem`) and markdown conversion live in `packages/shared/src/rich-text/` so validation, paste/copy and .md import/export share one schema.

## D32 Entities are generic: registry fields drive validation, storage, api and pages
- Each field kind has one parser, storage part, control and cell, and ships complete. (user)
- Rejected: a table, routes and pages per entity or per link. (user)

## D66 A mention shows its record's live name and greys out when the record is deleted
- Rejected: removing a deleted record's mentions from every note, which edits other records. (user)

## D90 Archived is a date on each record table; the api list answers live records, archived ones only when asked
- Why: every reader of a list (pickers, Widgets, the Notes page) leaves archived records out with no code of its own, and lists stay as light as the live records.
- Not the soft delete D15 rejected: a record's page, the records linked to it and search still show an archived record, marked.
- An archived Interaction still counts for Quiet, Last Contact and the timeline, because it happened; archiving an Organization leaves its Applications.
- Rejected: one list with a filter in the shared list function, because each other reader would need the same filter.

## D91 Import, Reset Everything and Delete All Records cannot be undone and clear the undo history
- Why: one undo step holding every row needs an index on the journal and a slow whole-database write; a confirm that suggests an export first is as safe and leaves the journal alone. Older steps would point at rows that are gone. (user)
- Rejected: an automatic export download before each wipe, because Download is on the same tab. (user)
- The export is one JSON file: every journaled table's rows, which import reads, and a readable copy per record type. Rejected: CSV in a zip, because it needs a dependency and import cannot read it back whole.
