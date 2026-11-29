# Gotchas

_Cap: 60 lines._

Traps in the api, the database, shared code and tooling, and why code there that looks needless stays.

## Tooling

- A tsconfig `paths` entry for an installed package fails in the dev server: use `resolve.alias` in `apps/web/vite.config.ts`.
- A new `@tiptap/*` package must pin `@tiptap/core`'s exact version, or it nests a second core.
- The speed harness runs its api without `--use-aliases` and its web on own volumes, or it takes over the dev web (`perf.sh`).
- The scroll probe swipes the descendant with most room to scroll, so a Widget's inner scroller can win: a page scroll must ask for the page (`wholePage`, `scripts/perf/web.mjs`).
- The speed seed ends with `VACUUM ANALYZE`: without planner statistics, timings are quietly wrong.
- The harness's `reset` ages journal timestamps by a minute, so undo and expiry behave on the first measured write.
- Vite's watcher in `web-dev` twice missed an edit made by `sed -i` or a script: `touch` the file to reload (as of 2026-11-29).
- `vi.useFakeTimers()` fakes `setInterval` too, which can stop jsdom's `requestAnimationFrame` for later files in the worker (`isolate: false`): pass `toFake` with only what the code uses.

## Api tests

- A run drops its test databases together at its end: `DROP DATABASE` forces a checkpoint, and per-file drops serialized files.
- `createSchemaTables` imports `drizzle-kit/api` lazily: the import takes over a second.

## Database

- Drizzle runs the baseline by its `when` alone: a regenerated baseline crashes `api` on an old database, silently. Reset the dev database.
- pg's `query_timeout` leaves the statement running with its locks: use Postgres's `statement_timeout`.
- Postgres may evaluate AND and OR in any order, so a shape check beside an array operator is a CASE (`isArray`).
- SQL on custom values reads each row's `jsonb_typeof`, not the field: an undo can leave either shape.
- An undo can restore a custom option id the list no longer has: `readCustomOptions` and `isFilled` skip it.
- `holdsRecord` looks each held id up by index: `?| ARRAY(every record id)` cost rows times records (1.5 s per type at 50,000, as of 2026-11-28). `id::text = held` keeps `?|`'s exact match.
- The filled count (`filled` in `custom-fields/store.ts`) sets `jit = off`: the planner guesses 100 elements per value, and JIT compiling took longer than the count (as of 2026-11-28).
- Postgres checks a unique index row by row in one UPDATE, so undo writes such a table a row at a time (`writeRows`).
- The journal trigger costs batch size times change size, so undo shrinks its batch as a change grows (`rowsPerWrite`).
- An option move sees only plain unique column sets: a partial or expression unique index breaks it (`uniqueKeys`).
- `notification_states` rows outlive their Notification for a while (`keptForMs` in `apps/api/src/notifications/store.ts`): one can stop deriving briefly and return with the same cause.
- State is keyed by the draft's full `key`, so renaming a kind's key prefix shows its read and dismissed ones afresh; old rows go after `keptForMs`.

## Locks

- Rows sorted in JS for locking must use Postgres's uuid order, plain code units: `localeCompare` deadlocks (`compareKeys`).
- `bulkLimit` is sized so a bulk request ends before the web's request timeout.

## Lists (shared)

- Editors write only what `readsAsFilter` accepts: `readListSetting` drops a refused filter silently.
- `resolveFilterDay` uses `setUTCFullYear`: `Date.UTC` maps years 0 to 99 to the 1900s.
- `new Date("YYYY-MM-DD")` is UTC midnight, the day before west of UTC: a local day comes from `dayOf`.
- A day-only Follow-Up or Reminder (`followUp`, `reminder`) is local midnight where it was set, so its due test is right only in that zone.
- `lists/fields.ts` importing an entity file is a Biome import cycle: leaf constants such as `updatedKey` live in `lists/keys.ts`.
- The search text cache is keyed by `context.options` and fields too, since option names live outside the record (`haystacks`).
- Rich-text search text comes from walking the stored JSON: a ProseMirror node per record is too slow (`docText`).
