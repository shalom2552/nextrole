# Speed rules

_Kind: current. Cap: 80 lines._

Rules that keep the app fast as records grow. A speed run (2026-11-19) found slowness that crept in ticket by ticket; each rule below would have caught one cause. How to measure: docs/agents/development.md "Speed checks".

## Api

- A write or read on N records takes a fixed number of statements, not N. A route that touches many records has a test that counts statements at two sizes and expects the same count. Why: a bulk set on 500 records ran 6,866 statements, 28 after the fix (2026-11-19, `022b95e`).
- A statement over many rows goes through `inBatches` (`apps/api/src/db/batches.ts`): Postgres refuses more than 65,535 parameters.
- A call does not wait on another call it does not depend on; run them together.

## Web

- A list row is memoized and gets only stable props. A list cell never calls a query hook: the list reads once and hands the data down. Why: 3 queries per option cell, and picking one row re-rendered every row (16,005 renders, 1,611 after; 2026-11-19, `d9ff86f`).
- No runtime write to a CSS custom property on `:root` while a page is in use: it restyles every element. Set it when the shell mounts, and only when it changes (`placeOnMainPanel`, `apps/web/src/undo/undo.tsx`).
- In CSS, never put `[data-slot=...]`, `[role=...]` or a class every row carries right after a `:has()`: the browser then restyles every element with it when one row changes. Give the target its own hook attribute. Why: picking one row restyled 7,572 elements at 200 records, 257 after (2026-11-20).
- A list of records draws only the rows near the screen (`DataTable`, windowed), short lists too, so there is one code path. Why: Applications at 3,000 records had 21,135 elements on a phone and 74,358 at 1440, all in the page; `content-visibility` on rows only skipped their layout, and table rows cannot take it (2026-11-20).
- A write's refetch names only the query keys it can change, with a one-line reason per key, and a test counts the GETs after the write. Why: a field save was followed by 5 GETs, most for data it could not have changed (2026-11-19).

## Every ticket

- A ticket that adds a list, a route, a write or a dependency measures it with the speed harness at both data sizes and states the counts (statements, requests, bytes, bundle bytes) in its hand-back. A count that grows with the number of records is a bug.
