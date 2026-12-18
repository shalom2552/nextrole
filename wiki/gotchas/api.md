# Gotchas: api, database and shared code

_Cap: 60 lines._

Traps in the api, the database and `packages/shared`, and why code there that looks needless stays.

## Database

- Drizzle runs the baseline by its `when` alone: a regenerated baseline silently crashes `api` on an old database. Reset the dev database; for `app`, `scripts/baseline-check.sh` stops plain `./start` first.
- pg's `query_timeout` leaves the statement running with its locks: use Postgres's `statement_timeout`.
- Postgres may evaluate AND and OR in any order, so a shape check beside an array operator is a CASE (`isArray`).
- SQL on custom values reads each row's `jsonb_typeof`, not the field: an undo can leave either shape.
- An undo can restore a custom option id the list no longer has: `readCustomOptions` and `isFilled` skip it.
- `holdsRecord` looks each held id up by index (`id::text = held`, exact like `?|`): `?| ARRAY(every record id)` cost rows times records, 1.5 s per type at 50,000 (as of 2026-11-28).
- The pool sets `jit = off` (`apps/api/src/db/database.ts`): the planner guesses 100 elements per jsonb value, and JIT took longer than the reads (as of 2026-11-30).
- Postgres checks a unique index row by row in one UPDATE, so undo writes such a table a row at a time (`writeRows`).
- The journal trigger costs batch size times change size, so undo shrinks its batch as a change grows (`rowsPerWrite`).
- An option move sees only plain unique column sets: a partial or expression unique index breaks it (`uniqueKeys`).
- `notification_states` rows outlive their Notification for `keptForMs` (`apps/api/src/notifications/store.ts`): one can stop deriving briefly and return with the same cause.
- Notification state is keyed by the draft's full `key`: renaming a kind's key prefix shows its read and dismissed ones afresh.
- Drizzle prints a column bare in a `sql` select field of a one-table select, so a correlated subquery binds by name luck: write table-qualified identifiers (`qualified`, `apps/api/src/entities/table.ts`).
- Postgres journals a cascade's parent row before the rows its foreign keys delete, so undo orders by foreign key rank (`writeRows`). A foreign key cycle throws at startup.
- A write to a journaled table outside `journal.record` fails (`NR002`): a system write nobody should undo uses `withoutJournal`.
- In psql, `SET nextrole.unjournaled = on` allows a hand edit; a row edited that way can no longer be undone (409).
- `updated_at` is set by Drizzle (`baseColumns()`), not by a trigger, so a raw SQL edit leaves it stale.
- A `starterFields` key is its install marker (`installed_starter_fields`, in exports too): reuse or change one and a field the user deleted comes back.
- Never remove a node or mark from `richTextExtensions`: stored documents that use it stop parsing.

## Locks

- Every write locks in one order: field definitions, the user list row, Colors, options, the records its relation values name, its own row, its links. Out of order is a deadlock (503).
- Several rows of one table lock in id order: `ORDER BY id` on a locking read, `inIdOrder` in a statement that updates or deletes several.
- Record tables lock in `recordLockOrder` (`apps/api/src/entities/registration.ts`); undo and redo sort by `lockOrder`. Proof: the `whileHeld` races in `interactions.test.ts`.
- Rows sorted in JS for locking must use Postgres's uuid order, plain code units: `localeCompare` deadlocks (`compareKeys`).
- `bulkLimit` is sized so a bulk request ends before the web's request timeout.

## Shared code

- Editors write only what `readsAsFilter` accepts: `readListSetting` drops a refused filter silently.
- `resolveFilterDay` uses `setUTCFullYear`: `Date.UTC` maps years 0 to 99 to the 1900s.
- `new Date("YYYY-MM-DD")` is UTC midnight, the day before west of UTC: a local day comes from `dayOf`.
- A day-only Follow-Up or Reminder stores UTC midnight of its day (`dayOnlyAt`): read its day with `whenText` or `whenDay`, never the local day of `at`; older rows hold local midnight.
- `lists/fields.ts` importing an entity file is a Biome import cycle: leaf constants such as `updatedKey` live in `lists/keys.ts`.
- The search text cache is keyed by `context.options` and fields too, since option names live outside the record (`haystacks`).
- Rich-text search text comes from walking the stored JSON: a ProseMirror node per record is too slow (`docText`).
- `packages/shared` type-checks with the `DOM` lib for globals both runtimes have (`URL`), so `document` and `window` compile there and crash the api.
- Currency codes are the fixed `currencyCodes`, not `Intl.supportedValuesOf`, which differs between runtimes.
- A writer that skips the generic entity routes must call `withImplied`, or a Note's Reminder is written with no State.
