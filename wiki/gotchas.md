# Gotchas

_Kind: current. Cap: 60 lines._

Traps in the api, the database, shared code and tooling, and the reason behind code that looks needless there. Web libraries: [gotchas-web](gotchas-web.md). CSS and browsers: [gotchas-css](gotchas-css.md). Setup and containers: docs/agents/development.md "Traps".

## Tooling

- A tsconfig `paths` entry for an installed package's bare name works in tests and `tsc` but not in the dev server, which prebundles the package first. Use `resolve.alias` in `apps/web/vite.config.ts`.
- A new `@tiptap/*` package at a newer minor than `@tiptap/core` nests a second core. Pin it to the core's exact version and check the lockfile.
- `.extend` on an item of `richTextExtensions` does not type-check: cast to the concrete extension type first.
- `packages/shared/src/entity-types.ts` must not import `registry.ts` (an import cycle), so a built-in relation's target is checked by a test, not by type.
- The speed harness's api starts without `--use-aliases`: with it, it takes the name `api` and the dev web talks to it. Its web has its own `dev-dist` and Vite cache volumes, or it rewrites the dev web's files (`scripts/perf/perf.sh`).
- The speed seed ends with `VACUUM ANALYZE`: a fresh database has no planner statistics and timings are quietly wrong (`scripts/perf/seed.mjs`).
- The harness's `reset` ages the journal's timestamps by a minute, so undo works on the newest change and the expired-change cleanup does not fire on the first measured write (`scripts/perf/db.mjs`).

## Api tests

- A fixture list with a real list's slug, or a link fixture with a real link's side names, makes a second table of that name and the suite dies at import.
- A test that empties Colors must also empty every built-in list table, as `option-lists/routes.test.ts` does.
- `DROP DATABASE` forces a checkpoint, and a drop per test file made the files wait on each other, so a run drops its test databases together at its end (`dropTestDatabases`, `apps/api/src/db/test-database.ts`).
- Importing `drizzle-kit/api` takes over a second, so `createSchemaTables` imports it only when a test adds fixture tables.
- `database.migrate()` also installs starter options, fields and the built-in views, so a test that counts options, fields, values or Applications views sees them (Pipeline); `views/routes.test.ts` reinstalls it after emptying the table.

## Database

- Drizzle decides what to run by the baseline's `when` in `apps/api/drizzle/meta/_journal.json` alone: a regenerated baseline runs again on an old database, `api` crashes on start and the dev site goes down with no other sign. Reset the dev database (docs/agents/development.md "Dev data").
- A new record type changes the `entity_type` checks: regenerate the baseline and reset before its starter fields install, or the api does not start.
- Never change a starter field's key: the recorded key is what stops a reinstall, also where the user deleted the field.
- The seed finds starter fields by label, so renaming one in `starterFields` breaks the seed (`apps/api/src/seed/seed.ts`).
- pg's `query_timeout` only stops the client waiting; the statement runs on with its locks. Use Postgres's `statement_timeout` (`apps/api/src/db/database.ts`).
- Postgres does not promise to evaluate AND or OR left to right, so a shape check joined to an array operator can run the operator on a lone id; tests pass by planner luck. Keep the shape check a CASE (`isArray`, `apps/api/src/custom-fields/values-sql.ts`).
- SQL on custom values reads each row's `jsonb_typeof`, not the field: an undo of Allow Multiple can leave a lone id under a field that takes several, or the reverse.
- An undo can put back a custom option id the list no longer has (values are JSONB, decisions D14). Reads drop such ids (`readCustomOptions`) and fill counts skip them (`isFilled`).
- Postgres checks a unique index row by row inside one UPDATE, so an undo that trades names between rows fails when batched. Undo writes such a table one row at a time, in journal order (`writeRows`, `apps/api/src/journal/journal.ts`).
- The journal trigger looks each written row up among the change's rows, so a statement costs batch size times change size. Undo shrinks its batch as the change grows; a fixed batch times out (`rowsPerWrite`).
- A built-in several relation's ids come back sorted by the target's name, a custom one's in stored order (`attachRelated`, `apps/api/src/entities/store.ts`): a link table has no order column, while a custom JSONB array keeps the order the user picked. So chips reorder after a save.
- An option move knows only plain unique column sets: a partial or expression unique index on a table that references options is invisible to it, and a move that collides there fails (`uniqueKeys`, `apps/api/src/db/references.ts`).

## Locks

- A write that takes a lock out of the documented order deadlocks with one that follows it, and the user gets "busy" (503). Follow "Lock order" in docs/agents/development.md and prove a new path with a `whileHeld` race (`apps/api/src/test-app.ts`).
- A write holds all its relation targets, built-in and custom, in one `relations.hold` call, so they come in `recordLockOrder`. Held per field or by slug, an Interaction linking an Application and its Organization deadlocked with that Organization's delete (503).
- Stage history manual writes hold every Stage, not only the one named: which entry ends newest is known only after the write (`holdStages`).
- Rows sorted in JS for locking must match Postgres's `ORDER BY` on uuids, plain code-unit order: `localeCompare` deadlocks writes and no test catches it (`compareKeys`, `apps/api/src/db/lock-order.ts`). Bulk ids are lowercased for the same reason (`parseBulkIds`).
- `bulkLimit` is sized so one bulk request ends before the web's request times out. Raised, big bulk actions fail in the browser though the server finishes them.

## Lists (shared)

- Unicode NFD leaves ø, ł, æ, ß and a few more whole, so "soren" missed "Søren": the small table in `packages/shared/src/lists/apply.ts`.
- The tolerant reader (`readListSetting`) drops one refused filter or column alone, so a filter the reader refuses silently vanishes. Editors write only what `readsAsFilter` accepts.
- A relative filter day resolves by calendar math in UTC on today's day string, so no zone or DST change moves it, with `setUTCFullYear`: `Date.UTC` reads years 0 to 99 as 1900 to 1999 (`resolveFilterDay`, `packages/shared/src/lists/filters.ts`).
- `new Date("YYYY-MM-DD")` is UTC midnight, the day before west of UTC, so a day string such as `useToday`'s is never read back that way; a local day comes from `dayOf`.
- A day-only Follow-Up is the local midnight of the zone it was set in, stored as an instant, so the server's due test (`at <= now`) is right only in that zone; `timed: false` carries no zone. The seed writes UTC midnight, so west of UTC its due-today Follow-Up reads a day overdue (`placed`, `controls.tsx`; `dayStart`, `seed.ts`).
- Nothing writes the resolved list state back to the URL or a stored view: Undo of a field delete needs the unresolved state still naming the field (decisions D35).
- The search text cache is keyed by context and field list as well as by record: option names live outside the record, so keyed by record alone search keeps matching an option's old name (`haystacks`).
- Rich-text search text comes from walking the stored JSON: a ProseMirror node per record is too slow per keystroke (`docText`).
- A search's outer spaces are trimmed only where a view is saved or compared, never in the URL state, or the search box loses a space just typed between words (`asSaved`).
