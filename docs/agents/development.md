# Development

The host has only Docker. Node, npm and every dependency live in the containers.

## First-time setup

On a fresh clone, copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` to a random value. Without it, compose stops with a missing `.env` error.

`./start` creates the external volumes `nextrole_db_data` (decisions D6) and `nextrole_tailscale_state` (decisions D4) if missing, stops the dev pair, runs `docker compose up -d` (which builds the web app again), then prints the Tailscale login link while the node needs one, and the app's tailnet address once it is up. The login is a human step, once per state volume. The tailnet needs MagicDNS and HTTPS certificates enabled.

## Modes

- `./start`: the built app. `web-build` builds `apps/web/dist`, `api` serves it beside the api with no file watcher, and the tailnet address points at `api`. Run it again after a change to rebuild.
- `./start dev`: the same, plus the dev pair under compose profile `dev`: `web-dev` (Vite, hot reload) at `http://127.0.0.1:5173` on the host only, and `api-dev` (`tsx watch`) behind it. Both modes use the one database. The tailnet keeps showing the built app.

## Services

`compose.yaml`:

- `db`: PostgreSQL, data in the external `nextrole_db_data` volume (decisions D6). Not published to the host. Credentials come from `.env` (template `.env.example`); compose passes them to `deps` and `api` as `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`.
- `deps`: runs `npm install` into the `node_modules` volume, then exits. The node services wait for it, so a changed lockfile is picked up on every `docker compose up`. Waits for `db`, so commands run through it can reach the database.
- `web-build`: runs `vite build` into `apps/web/dist` (gitignored), then exits. Only `./start` runs it (profile `build`), so a check or a `docker compose run` never replaces the files the live app serves. Checks at `http://api:3000` see the app as `./start` last built it.
- `api`: Fastify, `tsx` without a watcher. Applies the baseline to an empty database, installs starter data, then listens. Also serves `apps/web/dist` (`apps/api/src/web-files.ts`): `/assets/*` cached a year as `immutable` (Vite hashes those names), everything else `no-cache`, so a new build reaches an installed app on its next open; any other GET outside `/api/` answers `index.html`. Text goes through the compression hook. Not published to the host; health check at `/api/health` reports the database too (503 when down), and compose's health check uses it.
- `api-dev`: the api under `tsx watch`, profile `dev`. Starts once `api` is healthy, since migrations take no lock and two at once could clash.
- `web-dev`: Vite, profile `dev`, published on `127.0.0.1:5173`, proxies `/api` to `api-dev`.
- `tailscale`: official `tailscale/tailscale` sidecar (decisions D4). Joins the tailnet as `nextrole` and serves `https://nextrole.<tailnet>.ts.net` to `api` through the declarative serve config `tailscale_serve` in `compose.yaml` (tailnet only, no Funnel). State in the external `nextrole_tailscale_state` volume. Kernel networking (`/dev/net/tun`, `NET_ADMIN`). Check: `docker compose exec tailscale tailscale serve status`.
- `browser`: Playwright's official image, on demand only (compose profile `tools`, never started by `up` or `./start`). See "Browser checks".
- `backup`: `prodrigestivill/postgres-backup-local`, scheduled `pg_dump` of the whole database to `BACKUP_DIR` (default `./backups`, gitignored), with daily, weekly and monthly retention (`BACKUP_KEEP_DAYS`, `BACKUP_KEEP_WEEKS`, `BACKUP_KEEP_MONTHS`; defaults in `compose.yaml`; decisions D7). Runs as uid 1000 so dumps are owned by the host user. Restore steps: README, "Restore". Run a backup now: `docker compose exec backup /backup.sh`.

Ports and hosts are set once, in `compose.yaml`.

Source is bind-mounted; in dev mode edits in `apps/` hot reload in `web-dev` and `api-dev`. The built app changes only on the next `./start`.

## Commands

Run through the `deps` service:

```sh
docker compose run --rm deps npm run check
docker compose run --rm deps npm run typecheck
docker compose run --rm deps npm install <pkg> -w @nextrole/api
docker compose run --rm deps npm install -D <pkg> -w @nextrole/web
```

`check` runs lint (Biome), typecheck and all tests (Vitest), and exits non-zero on any failure. GitHub runs it on pushes to `main` and on pull requests (`.github/workflows/check.yml`), against a throwaway Postgres service, so a test that needs more than `PG*` env vars fails there. `lint`, `typecheck` and `test` also run alone. One test file: `docker compose run --rm deps npm test -w @nextrole/web -- src/App.test.tsx`.

One test file running for minutes usually means a render loop, not a slow test. Stop the stuck container with `docker ps -q --filter name=deps-run | xargs -r docker stop`, then check the page in the live app.

Coverage per workspace: `docker compose run --rm deps npm run coverage`. It prints a table per workspace and writes `coverage/coverage-summary.json` in each (gitignored). Not part of `check`.

Database tests create a throwaway database per run with `createTestDatabase` (`apps/api/src/db/test-database.ts`) and drop it after, so they never touch app data.

A dependency with an install script is blocked until approved with `npm approve-scripts <pkg>` (recorded in root `package.json` `allowScripts`).

## Browser checks

For looking at the running app in a real browser (screenshots, phone sizes, clicking through). Not part of `check`; use it when a change needs eyes.

```sh
docker compose run --rm browser npx playwright screenshot --device "Pixel 7" http://api:3000/ .browser/phone.png
docker compose run --rm browser node .browser/<script>.mjs
```

Browser checks act on the live app and its real data. Undo only changes the script itself made (one Ctrl+Z per save it made, or the toast's Undo); Ctrl+Z beyond that undoes the user's own changes. The built app is at `http://api:3000` from inside `browser`, the dev server (in dev mode) at `http://web-dev:5173`. Put scripts and screenshots in `.browser/` (gitignored); scripts there can `import { chromium, devices } from "playwright"`. Starts `api` if it is not running. It does not rebuild: it checks the app as `./start` last built it, so check unfinished work on the dev server or a copy (`scripts/perf/perf.sh start s prod`). The first run pulls a large image.

To click through the app yourself, use the Playwright MCP servers in `.mcp.json`: `playwright-phone` (Pixel 7, touch) for phone checks, `playwright` for desktop (resize to 1440x900). Open `http://api:3000`; `127.0.0.1` and `localhost` reach the browser's own container, not the app. They need `api` running (`./start`) and join the `nextrole_default` network. Same real-data and Undo rules as above.

`scripts/ui-check.mjs` measures layout on every page kind (lists as a table and as a kanban (`?type=kanban`), the Pipeline, a record and New page of each type, each Settings and Fields & Lists section, a list sheet, a field sheet, a dialog) at 360, 412, 768, 1024 and 1440 wide. It reports controls side by side in a row off one center, and in a `data-action-row` same-kind controls off one height; controls cut by the viewport or a parent; sideways page scroll; a glyph off center in an icon button; the bar's first edge against the first column's; a dialog footer's last button against the body's edge; text on more than one line where `wiki/ui.md` says rows never wrap (the list toolbar and its count, buttons, tabs, segmented controls, page nav, table heads and cells, phone list rows, linked and editor rows, kanban column heads and cards), leaving out the places a name may wrap (Details, dialog and sheet titles, descriptions, picker rows). One line per issue, a count per rule, exit 1 on any. It blocks every api write, so it changes no data. It checks the built app; for work not yet built, point it at the dev server (`-e UI_CHECK_BASE=http://web-dev:5173`). Filter by path part and widths:

```sh
docker compose run --rm browser node scripts/ui-check.mjs
docker compose run --rm browser node scripts/ui-check.mjs /fields/built-in 360,412
docker compose run --rm --no-deps -e UI_CHECK_BASE=http://nextrole-perf-web:5174 browser node scripts/ui-check.mjs /applications
```

A UI builder runs it as the last step; each hit on a screen they touched is fixed, or reported with a reason.

A UI builder's own live pass covers zero rows, one row, a long name, Tab order, keyboard reorder, and menu item heights and tooltip taps at 360 wide; a self-check that says "partly checked" on any of these is not done.

Long name passes when, with a 70-character name and a 70-character role (or other second line) at 360 wide, on every place that shows it (list, record, New page, pickers, sections, dialogs): no word breaks mid-word, the full name is readable or reachable (a row truncates with the full text one step away; a dialog title or picker row on a phone wraps in full, see `wiki/ui.md`), and nothing else is pushed off screen. Check the same control empty too (its placeholder). A result that looks "inherent" is still a finding: fix it or report it first.

Working practice with those tools:

- Load both sets in one `ToolSearch select:` call (navigate, evaluate, resize, take_screenshot, run_code_unsafe, console_messages, tabs of each). `playwright-phone` serves 360 and 412 wide (taps: `.tap()`), `playwright` serves 1440x900. Set the width in a script with `await page.setViewportSize({ width: 360, height: 915 })`, or with `browser_resize`.
- One `browser_run_code_unsafe` per scenario, doing every step and returning one JSON object, not many single calls. Start with `page.setDefaultTimeout(5000)` so a missed selector fails in seconds, not 30. `location` and `document` exist only inside `page.evaluate`.

```js
async (page) => {
  page.setDefaultTimeout(5000);
  await page.goto("http://api:3000/contacts");
  await page.locator("main ul > li").first().waitFor();
  return page.evaluate(() => ({ query: location.search, rows: document.querySelectorAll("main ul > li").length }));
}
```

- Close stray tabs first (`browser_tabs`, action `close`, then `select` index 0) and start the next script with `await page.bringToFront()`: a record's website link opens a tab, and a background tab never finishes popover exit animations, so a dialog locator waits out its timeout.
- Focus order: after each `page.keyboard.press("Tab")` (or `"Shift+Tab"`) wait about 400 ms, then name `document.activeElement` (tag, plus `aria-label` or the start of its text) in a `page.evaluate`; `page.locator("[role=dialog]").count()` tells whether a popover closed.
- jsdom applies no `index.css`, so behavior that lives only in CSS (phone sizes, tap areas, column widths) is checked here, not in a unit test.
- Read the DOM and computed styles first (`getComputedStyle`, `getBoundingClientRect`); take a screenshot only when layout itself is the question. Leave out `filename`: other paths are refused.
- Two buttons with one accessible name on a screen break locators; keep names unique.

Changing data for a live check goes through the api, which is not published to the host. Run these from the repo root (undo each change with the last line; pass `{}` on every call that has no body, undo and DELETE included, since the api refuses an empty JSON body):

```sh
api() { docker compose exec -T api node -e 'fetch("http://127.0.0.1:3000"+process.argv[2],{method:process.argv[1],headers:{"content-type":"application/json"},body:process.argv[3]}).then(async r=>console.log(r.status,await r.text()))' "$@"; }
api POST /api/custom-fields '{"entityType":"contacts","label":"Tmp","kind":"list","list":{"new":"Tmp list"},"several":false}'   # data.id is the field id, data.list its list id
api POST /api/option-lists/<list id> '{"name":"Alpha"}'   # data.id is the option id
api PATCH /api/entities/contacts/<record id> '{"<field id>":"<option id>"}'   # custom values sit at the top level, keyed by field id
api POST /api/views '{"entityType":"contacts","name":"Tmp view","state":{"search":"tmp"}}'   # state keys left out take their defaults
api POST /api/changes/undo-latest '{}'
```

## Entity types

- One registry describes every entity type (decisions D11): `entityTypes` in `packages/shared/src/registry.ts`, each entry made with `defineEntityType`. `@nextrole/shared` is TypeScript source, no build step; api and web import it directly.
- Each app adds its part per type as `EntityParts<Part>`: `apiEntityParts` in `apps/api/src/entities/parts.ts` (its tables, from `entityTables`), `webEntityParts` in `apps/web/src/entities/parts.tsx` (its icon, for the nav and the record header; optional `cards`, the record's own content as cards in the main column under the notes, as the Organization's Applications; optional `related`, linked records in the panel under Details). In `apps/web/src/applications/ApplicationsSection.tsx`, `ApplicationsSection` is the Organization's card of its Applications by role. A type missing a part fails typecheck. Per-type looks that pages without the parts need (icon, avatar, `stackedFacts`) sit in `entityLooks`, `apps/web/src/entities/look.tsx`.
- Everything else is generic, read from the registry fields (decisions D32): validation, columns, api, list, record and new pages.
- Add a type: its entry in `packages/shared/src/entities/` and `entityTypes`, with `recordPage` saying which fields sit on the record page's facts line (the first is also the record's subtitle, its second line in rows and pickers, unless `subtitleField` names another; `recordIdentity` in `packages/shared/src/fields/entity-values.ts` builds every name from these; a subtitle may be a single option, so callers pass its name as `subtitleText`: web through `useRecordIdentity` or `useRelatedRecord` (`apps/web/src/entities/use-record-identity.ts`; biome bans the bare shared functions there), the api through `Subtitles` `of` and `one` (`apps/api/src/entities/subtitles.ts`)) and which is the notes box (the rest go to Details in its panel); its option lists (see "Option lists"); `entityTables(type, apiOptionListParts, tablesOf)` in `apiEntityParts` (`tablesOf` reads another type's tables; a built-in relation needs it for its foreign key, and leaving it out throws); its table, and each multi option link table (`.link(key)`) exported from `schema.ts` (a test fails otherwise); its icon in `webEntityParts`; then `db:generate`.
- Links between two types (decisions D12), with a role per link: each is one `defineLink({ slug, sides, roleList })` in `packages/shared/src/links/` (Contact to Organization with Roles, Contact to Application with Hiring Roles). Sides are named (`contact`, `application`); the names key requests (`contactId`, `newContact`, `?contact=`) and the table and its columns (`contact_application_links`, `contact_id`). Store, routes and web hooks are generic: `/api/links/<slug>` (`GET ?<side>=id`, `POST`, `PATCH` and `DELETE` `/:id`), `useLinks`, `useCreateLink`, `useUpdateLink`, `useRemoveLink` (`apps/web/src/links/api.ts`). A record page shows a link with `LinksSection` (`link`, `of`, optional `title`; `detail="record"` puts the record's own subtitle under its name and the role at the row's end, for Applications); its "+" picker offers a "New <Type> “<typed>”" row only when the other side's title is text. Add a link: the `defineLink`, its entry in `links` (`links/registry.ts`), its role list as any built-in list (see "Option lists"), `linkTable(link)` in `apps/api/src/links/parts.ts` with its entry in `apiLinkParts`, both exported from `schema.ts`, `db:generate`, its starter options in `starterOptions`, then a `LinksSection` in each type's `related` in `webEntityParts`. A link fixture's side names must differ from a real link's: they name its table.
- Relative imports in `packages/shared` end in `.js`; the api compiles it under `NodeNext`.
- `packages/shared` type-checks with the `DOM` lib for globals both runtimes have (`URL`); browser-only APIs (`document`, `window`) stay out of it.

## Fields and records

Code: `packages/shared/src/fields/`, `apps/api/src/entities/`, `apps/web/src/entities/`.

- Field kinds (decisions D32): each kind has one parser (`parserByKind`, shared), one api part (`kindParts`: columns, write, read) and one web part (`webKindParts`, `apps/web/src/entities/fields/kinds.ts`: `Control` for the record page, `saveOn` for when an in-place value saves, optional `placeholder` read by the controls, `wide`, `equals`) and one list part (`listParts`, `list-parts.ts` beside it: `Cell` and column `minWidth`, or null). The list parts sit apart because record hit rows in pickers (`HitRow`, `apps/web/src/search/HitRow.tsx`) show a subtitle through them, and the controls hold those pickers: one map would be an import cycle. The maps are typed per declared kind, so a new kind missing a part fails typecheck. A new kind changes the CHECK on stored kinds too: then `db:generate` (see "Schema changes"). URL values show through `UrlLink` (`cells.tsx`: `hostname` from `href.ts`, an external-link icon, the full URL in `title`, new tab) in the list cell. A `relation`'s web `Control` lives in `apps/web/src/entities/fields/relation.tsx` (single: a picker with Open and Clear, no Clear when required; several: chips with a remove button, plus Add; a "New <Type> “<typed>”" row whenever the target's title is text). The records it names come from `EntityRecord.related`.
- `salary`: `{ amount, period: "year" | "month" } | null` (`parseSalary`, `packages/shared/src/fields/salary.ts`; periods are the fixed list `salaryPeriods`). A custom Salary field keeps that object in `custom`; a built-in one has columns `<key>_amount double precision` and `<key>_period text`, with CHECKs `<table>_<key>_period_known` and `<table>_<key>_pair` (both or neither) from the kind part's `checks` hook (`KindPart.checks`, `apps/api/src/entities/kinds.ts`). Lists sort and filter it by `yearlySalary` (`ListField.filterValue`), empties last. Web: `SalaryControl` (amount saves on commit, period on change) and `SalaryCell` ("85,000 per year", `salaryText`). A field type change turns a Number into a salary per year and a salary into its amount (a monthly one reports "per month" lost); a text field gets its text, a List field its text as an option name, and other kinds clear it.
- Required fields: `required: true` on a field definition (or the title field) means NOT NULL, a parse error when empty ("<Label> is required.") and no Clear or None in its control (`isRequiredField`). A required single option whose list has `initial` (Stage) may be left out on create: the api fills it with `initialOption` and the New page drafts it (`initialListOf`).
- `parseEntityValues(type, body, "create" | "update")` validates a whole record or a patch, with one message per field; the web runs it before sending, the api again on receipt. The title field is required.
- Columns: text kinds `text`, number `double precision`, date `date` (or `timestamptz` with `time: true`, sent as ISO in UTC), checkbox `boolean not null`, single option `<key>_id` foreign key, rich text two columns (see "Rich text"). Every entity table also has a `custom` jsonb column (see "Custom fields"). A multi option field is a link table `<type>_<field>_links` (record, option, unique pair; cascades with the record).
- Built-in relation (decisions D12): a single `relation` in the registry (`several: false`) is a foreign key column `<key>_id` to the target's table; required gives NOT NULL and ON DELETE CASCADE (the target's delete deletes the record: an Organization's Applications), optional gives SET NULL. The write holds the target row `FOR KEY SHARE` before its own (a target gone is 409). `related` names it like a custom relation. A type whose title field is a relation takes its title from the target (`registration.title()`, a SQL subquery; `entityTitle(type, record)` reads `related`). The New page prefills any single relation, single option or checkbox from the URL: `/<slug>/new?<key>=<id>` (a checkbox takes `true` or `false`); a single option value is kept only if it is an option id of the field's list. A kanban column's "+" uses it to open New in that column.
- Relation fields (decisions D72): a custom field with a `target` type and `several`. The value is a record id (or ids) in the record's `custom` JSONB; `EntityRecord.related` names them by id (`{ id, title }`), left out when none. A write holds the target rows (`Relations.hold`, `entities/relations.ts`) and 409s if one is gone or of another type. `GET /:id/references` also counts records whose relation values hold the id, and the target's Mentioned In (`GET /api/mentions?to=`) lists them beside the records whose notes mention it (`Relations.holding`). Deleting a record strips its id from every relation value in the same change (`Relations.strip`).
- A record or link write holds the options it picks `FOR KEY SHARE` (`holdOptions`, `apps/api/src/option-lists/parts.ts`) before it locks its own row (see "Lock order" under "Change journal (undo)"); an option gone by then is 409.
- Wire shape: `EntityRecord` (`id`, `createdAt`, `updatedAt`, `values` by field key). Lists are ordered by title, ignoring case.
- Api: `GET /api/entities/:slug`; `POST` creates; `GET`, `PATCH` (named fields only), `DELETE` on `/:id`; `POST /:id/duplicate` (body `{}`) creates a copy of a type that declares `duplicate: { reset }` (others 404): every built-in, custom and multi option value except the reset fields, which take their create default (`duplicateValues`); link rows are never copied. `GET /:id/references` answers `{ removedFrom, deleted: [{ type, count }] }`: `deleted` counts the dependents a delete cascades to (record types whose required built-in relation targets this type, `dependentsOf` in `registration.ts`), `removedFrom` every other row pointing at it (its own link rows do not count, nor a dependent that also points at it another way: an Application referred by its own Organization). Deleting a record also deletes its dependents' mention rows and strips relation values naming them, in the same change. 400 has `message` and `errors` by field; an option deleted since, or a labeled values row removed since, is 409. Every write is one change, labeled by `changeLabel` (`packages/shared/src/change-labels.ts`): `<Type> “<title>” added`, `edited` or `deleted`, or the one value it changed.
- Bulk routes (#73): `PATCH /api/entities/:slug` `{ ids, values }` sets the same values on every record, `POST /:slug/delete` `{ ids }` deletes them, `POST /:slug/references` `{ ids }` counts for the whole set (a POST, since a long list does not fit a URL). `ids` go through `parseBulkIds` and `bulkLimit` (`packages/shared/src/bulk.ts`): 1 to `bulkLimit` uuids, duplicates dropped, one 400 wording for empty and over. Set and delete answer `Written<EntityRecord[]>` (set: the records as written; delete: as they were before); each is one change, so one undo restores all of it, and the label (`changedCount`, `editedCount`, `deletedCount`) counts only what was written. Partial failure: an id already gone is skipped (all gone: `change` null, no toast); any other refusal (option or field gone 409, a bad value 400) writes nothing. Set is batched (`store.updateMany`: holds once, then the records in id order, then their links and Stage history), and Stage history follows each record under the same merge rule as a single move; delete is batched (`store.remove(tx, ids)`). Undo and redo also lock and write a table's rows in few statements (up to 1,000 rows each; a table with a unique index updates row by row, in journal order). A statement over many rows goes through `inBatches` (`apps/api/src/db/batches.ts`), which keeps it under Postgres's 65,535 parameters. A set's `removedFrom` leaves out the set's own rows and counts link rows, so a Contact linked to two selected Organizations counts 2. Tests: `apps/api/src/entities/bulk.test.ts`.
- Web: `/<slug>` list (a click anywhere on a row opens the record; the title is its link; columns are fields with a list cell, sized by the kind's `minWidth`), `/<slug>/new` (the record page as a draft, `EntityRecordView` with every field; Save creates and opens the new record; Cancel leaves for the list, through the unsaved-changes guard), `/<slug>/$id` (`Page` `record` with a `panel`: the main column holds `RecordLayout`, a header with the type's icon, the name and the facts line, then the notes box; the panel holds Details (`RecordProperties`) with the other fields, then the type's related sections (`related` in `webEntityParts`) and Mentioned In; each field goes where the type's `recordPage` places it, `recordPageFields` in `apps/web/src/entities/record-page.ts`; every value is edited in place through `EntityInlineField` and saves alone; Delete sits in the more menu at the header's top right). Record and new pages show a back arrow and a breadcrumb to the list in the page bar (`listParent`, `apps/web/src/entities/paths.ts`). New in the list opens `/<slug>/new`. Delete goes at once with Undo on its toast; it asks first only when other records point at the record, naming how many records it deletes too and how many it leaves (`useDeleteEntityAction`). A type that declares `duplicate` also gets Duplicate in the more menu, which opens the copy (`useDuplicateEntityAction`). On a phone a list's stacked row shows the first non-fact column under the title and the facts on the right; `stackedFacts` in `entityLooks` overrides the facts for that row (Applications: Stage on the right, Role under the Organization).
- Api helpers for code that works on any type's table: `registrationOf`, `recordsTable`, `dependentsOf` (`apps/api/src/entities/registration.ts`); a type's title as SQL is `title()` on its `EntityTables` (the column, or a subquery for a relation title). A type by slug: `entityTypeOf` (shared).
- List rows are windowed (`useListWindow` in `apps/web/src/components/list-window.ts`, on `@tanstack/react-virtual`, shared by `DataTable` and each `Kanban` column): only rows near the screen plus an overscan are in the page, spacers hold the others' height, so the scrollbar is the full list's. The scroller stays the page's: the window on a phone, the table's own container from `md`. A group's band and rows are one flat run of items; the focused row stays drawn while scrolled away; `aria-rowcount` and `aria-rowindex` (table) or `aria-setsize` and `aria-posinset` (phone) give the whole count. Every row of a kind is one height (a phone row draws its own line under it), and the first one measured sizes the rest. Selection, search and every list setting work on the records, never on what is drawn. Loss: the browser's find in page misses rows off screen. Tests: jsdom has no layout, so `apps/web/src/test-setup.ts` makes the table's scroller as tall as the window and a windowed item 40px; a test with a long list scrolls the container and fires `scroll`.
- Kanban (#20): `viewType` is `table` or `kanban` on any list. A board field is one whose `grouping.dropValue` is set (`boardFields`, `packages/shared/src/lists/fields.ts`): a single option (`dropValue(key)` is the option id, null for the none column) or a checkbox (true for the checked column). Anything else (multi option, relation) cannot be a board field. A type's default board field is `list.kanban` in the registry (Applications: `stage`; it shows as `boardDefault`); `resolveListState` turns a kanban with no board field into a table and a missing or bad group into the default (`boardGroup`), so the Table and Kanban switch writes only `{ viewType }` and a table's own group survives a trip to the board. `EntityList` draws `EntityKanban` over `Kanban` (`components/Kanban.tsx`, a presentational board on `@dnd-kit/core`) when the type is kanban. `EntityList` draws the toolbar itself (`ListToolbar`); `Kanban` and `DataTable` take no toolbar. With no records at all a board shows the standard empty state; otherwise a column per group, empty ones kept; the none column of a required field shows only when it holds cards and takes no drops.
- A card move is one write: `useCardMoves` (`apps/web/src/lists/use-card-moves.ts`) PATCHes `{ [field]: dropValue(column) }` through `useUpdateEntity`, shows it at once, queues moves per card and toasts on failure, so Stage history and Undo are the record's usual (see "Stage history"). The card is a link: a tap opens the record, which is how a phone changes Stage. Touch drag is not built (#84). Keyboard: Space picks up, Left and Right move between droppable columns, Space or Enter drops, Escape cancels; the screen reader text is `copy.lists.kanban`. Each column windows its own cards (`useListWindow`, see above); the focused and the dragged card stay drawn. A column's "+" (`KanbanColumn.add`) opens New with the column's value in the URL (`/<slug>/new?<field>=<value>`, see Web above); it is left off a column that takes no drops.
- Built-in views: `builtInViews` (`packages/shared/src/lists/built-in-views.ts`) declares each by `entityType` and `key`; `database.migrate()` installs the rows (`installBuiltInViews`, `ON CONFLICT DO NOTHING`) at every start. A row with a `key` cannot be deleted or renamed (409), does not reserve its name (view names are unique among user views only: `saved_views_name_unique` is partial on `key IS NULL`), may be saved with new search, filters and sort, and is left out of the list page's view tabs. The only one is Pipeline: Applications, kanban by Stage. `/pipeline` is `PipelinePage`, `Page` plus `EntityList viewKey="pipeline"`; on such a fixed view `useListState` takes the view type and group from the definition and only `search`, `filters` and `sort` from the stored row or the URL, and the toolbar (`ListToolbar` `fixed`) has no tabs row, no Table and Kanban switch and no Group row: New sits on the search row, and Reset and Save get their own row on desktop (the count row on a phone) only while there are changes.
- Tests with records: `fakeEntitiesApi` (`apps/web/src/entities/fake-api.ts`) in front of `fakeOptionListsApi`. It serves every registered link; `link`, `links` and `roles` seed one of them (Contact to Organization by default).

## Custom fields

Fields the user adds to a type at runtime (decisions D14, D67, D68, D72). Code: `packages/shared/src/fields/custom-fields.ts` and `convert.ts`, `apps/api/src/custom-fields/`, `apps/web/src/custom-fields/`.

- Definitions: table `custom_field_definitions` (type, label unique per type ignoring case, kind, settings, position). Values: the `custom` jsonb column on each entity table, keyed by definition id. `customFieldOf` turns a definition into a `FieldDefinition`; `resolveEntityType(type, definitions)` adds them after the built-in fields, so list, record, new page, search and parsing read one field list. The api reads definitions per request (`readDefinitions`, locking on writes); the web uses `useCustomFields`. SQL that reads or rewrites custom values (holds an id, strip, replace, filled) lives in `apps/api/src/custom-fields/values-sql.ts`.
- Api: `GET /api/custom-fields?entityType=`, `POST` creates, `PATCH` and `DELETE` `/api/custom-fields/:id`, `POST /:id/preview`, `PUT /order`. Each write is one change.
- Preview and `lost`: `preview` takes the patch and answers `{ lost }`, the values the change would clear, record by record, writing nothing. `PATCH` carries the `lost` the user was shown plus their `timeZone` (dates convert in their zone); the api converts again under the lock and answers 409 when the losses differ.
- Conversion: `convertValue(value, from, to, context)` rewrites one value for a new kind or settings; `seedOptionNames` gives a new list the names the field's values hold. Both are shared, so the web preview and the api agree.
- Locks follow "Lock order" under "Change journal (undo)": a field change holds its row (`store.lock`) first. Creates for one type queue on an advisory lock named after the type, since a row lock cannot cover a type with no fields yet; `create` takes it before it holds or makes the field's list.
- Starter fields: every record type declares the custom fields a fresh install brings, in `starterFields` (`packages/shared/src/fields/starter-fields.ts`), a typed map, so a new type must list its own (empty is fine). Each has a `key`; a list field names a built-in list or `{ new: title, options }`, a user list made with it, or the user's list of that title if one exists. `installStarterFields` (`apps/api/src/custom-fields/starter-fields.ts`) runs at the end of `database.migrate()`, so on every api start and in every test database, as a system write (no undo step). On a database with nothing in `installed_starter_fields` it first fills each empty built-in list from `starterOptions` (`packages/shared/src/option-lists/starter-options.ts`), Colors first, so a deleted default never returns. Then it makes each field whose key is not in `installed_starter_fields` yet, then records the key. A field whose name the type already has (any case) is recorded, not made. So a starter field the user deletes or renames stays that way, and a key added later installs once on every database. Never reuse or change a key. The install takes one advisory lock first, so two processes starting at once both succeed. A refusal the user can fix in the app (an empty Colors list) installs nothing: `migrate()` returns it, the api logs it and starts, and the next start tries again. `installed_starter_fields` is left out of `journaledTables`: nothing should undo it.
- A new record type: its entry in `starterFields`; it widens the `entity_type` CHECK on `installed_starter_fields` (and `custom_field_definitions`), so regenerate the baseline and reset the dev database. Without it the install fails and the api does not start.
- Tests: a test database has every type's starter fields, as a real one does. A test that counts a type's custom fields or a record's values counts them too.
- User lists and relations are described under "Option lists" (user lists) and "Fields and records" (relation values, `related`).

## Stage history

Every Stage an Application has been in, with when it entered it. Code: `packages/shared/src/stage-history.ts`, `apps/api/src/stage-history/`.

- Table `application_stage_history` (`application_id` cascades with the Application, `stage_id`, `entered_at`), made in `apps/api/src/stage-history/table.ts` from the Applications table and listed in their `ownTables` (`entities/parts.ts`), so an Application's delete does not count its entries as records it is removed from.
- One rule: an Application's Stage is its newest entry's (by `entered_at`, then id). Every history write keeps it, in the same change.
- Writes: `createEntityStore`'s `afterWrite` hook, set for Applications in `app.ts`, runs after every create and update, so a create (a duplicate too) adds the first entry, and an `update` that names `stage` follows it. A change within the `stageGraceMinutes` setting (0 turns it off) of the newest entry replaces that entry's Stage and keeps its time, or deletes it when the change goes back to the Stage before; otherwise it adds an entry. The setting is read inside the write's transaction (`settings.read`). The clock is `now` on `buildApp` (tests pass their own through `createTestApp({ now })`); it reaches only the store, whose `parse` the routes call.
- Api: `GET /api/entities/applications/:id/stage-history` (newest first), `POST` `{ stageId, enteredAt }`, `PATCH` and `DELETE` `/:entryId`. Writes ignore the grace window, answer `Written<StageHistoryWritten>` (`{ entries, record }`), and set the Application's Stage to the newest entry's. A future `enteredAt` is 400 at its field (`parseStageHistoryEntry`), the last entry's delete 409.
- Locks: these writes hold every Stage (key share), then the Application's row, then its entries, since which Stage the Application ends on is known only after the write.
- A Stage is used by an Application that holds it now or only in its history, counted once (`owned` in `createReferences`), so deleting one that only history uses asks for a replacement, and the move rewrites the entries too.
- Undo and redo need nothing extra: the entries are journaled rows of the same change.

## Settings

One typed single-row `settings` table (decisions D19), shown on the Settings page, one section per sub-route (`/settings/<section id>`, the bare path opens the first), each section's settings as ruled rows in one card.

- Each setting is declared once in `settingDefinitions` (`packages/shared/src/settings/settings.ts`): kind, label, description, default, plus its kind's fields (unit and bounds, or options). `defineSettings` throws on an invalid default.
- From that entry: the api column (`settingColumns`, `apps/api/src/settings/columns.ts`), validation (`parseSettingsPatch`, used by api and web) and the control on the page.
- Placement: `settingsLayout` (`apps/web/src/settings/layout.ts`), sections of keys; a new section gets its route and nav item from there. A test fails if a setting is not in exactly one section.
- Add a setting: one entry in `settingDefinitions`, its key in a section of `settingsLayout` (or a new section there), then `db:generate` (see "Schema changes").
- Kinds: `integer`, `boolean`, `select` (up to `segmentedMax` options show side by side as a `SegmentedControl`, more in a menu; `settings/controls/SelectControl.tsx`), `swatch` (preset colors, each with a `dark` and optional `light` value; stores the key). A new kind is: its file in `packages/shared/src/settings/` (definition type and value check), its entries in `kinds.ts` (`SettingDefinition`, `SettingValue`, `valueErrors`, exports), a column in `columnByKind` (api), and a control file plus its entries in `controlByKind` and `saveOnByKind` (`apps/web/src/settings/controls/`). The maps are typed per kind, so a missing entry fails typecheck.
- Each setting saves on its own when changed, one undo step per save.
- Accent color (`accentColor`): its swatch list is the one map of accent values. `AccentSync` (`apps/web/src/settings/accent.ts`) sets the swatch as `--primary` on `<html>` and caches the key in localStorage; `main.tsx` applies the cached key before the first render. Every other accent token derives from `--primary` in `index.css`.
- Api: `GET /api/settings`, `PATCH /api/settings` (partial, 400 with `message` on invalid). The row is created on first read, as a system write.

## Option lists

Every Option list and Colors work the same way (decisions D13, D28, D68). Code: `packages/shared/src/option-lists/`, `apps/api/src/option-lists/`, `apps/web/src/option-lists/`.

- Each list is declared once in `optionLists` (`packages/shared/src/option-lists/registry.ts`) with `defineOptionList`: slug, title, labels, color source, `colored`, `ownSection` and extras. A list has no description; an extra's description describes that column's controls: every control reads it to screen readers, and its column header shows it as a tooltip where the device hovers (plain text on touch, where tips never open). Extras are setting kinds (see "Settings"), so each gets its column, validation and control from there. A `select` extra in a row is always a compact menu (`compact` on `ControlProps`), never a segmented control.
- A `select` extra also gets a database CHECK on its values (`selectChecks`, `apps/api/src/option-lists/table.ts`, named `<table>_<column>_known`), so adding one or changing its options changes the baseline.
- `ownSection: true` (Colors, Stages) marks a list that has its own Fields & Lists section: it stays off the Lists index and off custom field list choices (`useListDefinitions`, `apps/web/src/option-lists/api.ts`; `readList`, `packages/shared/src/fields/custom-fields.ts`).
- Add a list: its entry in `optionLists`; its table from `optionListTable(definition, palette)` (`apps/api/src/option-lists/table.ts`) in `apps/api/src/option-lists/parts.ts`, with its entry in `apiOptionListParts` there, re-exported from `schema.ts`; default options in `starterOptions`; a field that picks from it (the list then shows on the Lists index, `ListsIndex.tsx`), or with `ownSection` its own section in `fieldsSections`; then `db:generate`. A missing part fails typecheck.
- A field that picks from a list: `kind: "singleOption"` or `"multiOption"` with `list: <slug>` in the registry, stored as a foreign key to the list's table (multi: a link table, see "Fields and records").
- Deleting an option in use moves its records to a replacement through every foreign key pointing at the list's table, found from the schema (`createReferences`, `apps/api/src/db/references.ts`), and through custom field values in `custom` (`moveCustom`). A record that already holds the replacement under a unique key loses the duplicate link. Where the list's fields are all optional (`clearable` in the usages answer), the option can instead be cleared: its ids go in `cleared` of the `PUT`, and the records lose the value (`references.clear`, `clearCustom`).
- Names are unique per list ignoring case. Every option has a color; a new one takes the next color in Colors in turn (`nextColor`).
- Color: a list shows its options as plain text unless its definition says `colored` (Stages does; `isColored`, `apps/web/src/option-lists/colors.ts`); every option still stores a color from Colors.
- User lists (decisions D68): rows in `user_lists`, options in the shared `user_list_options` (`apps/api/src/option-lists/user-tables.ts`); a user list's id is its slug in every route below. `GET /api/option-lists` lists them, `POST` `{ title }` makes one, `PATCH` and `DELETE` `/api/option-lists/:id` rename or delete (409 for built-in lists; delete is 409 naming the fields while any uses it). A custom field keeps its user list in `user_list_id` too, a foreign key, so no undo leaves a field without its list. Field create and PATCH take `list: { new: name }` to make the list in the same change; a type change into a new list fills it from the field's values (`seedOptionNames`). Locks follow "Lock order" under "Change journal (undo)".
- Api: `GET /api/option-lists/:slug`; `POST` `{ name }` quick-adds; `PUT` `{ options, deleted, replacements }` saves the whole list in its new order as one change, and is refused when an option it neither keeps nor deletes was added since; `GET /api/option-lists/:slug/:id/usages` counts `records` (a field holds it) and `links` (a link holds it as its role) apart, since one list (Roles) can serve both, so the delete dialog and refusal name each (`copy.common.optionUsers`). Refusals are 400 or 409 with `message`.
- `defineOptionList` also takes `initial` (the option a required field starts on: Stages, the first `open` by position; `initialOption`), `rule` (a check of the whole list that `parseOptionListSave` runs, so editor and api refuse alike: Stages keeps at least one `open` Stage) and `pickerGroups` (a `select` extra whose choices head the picker's groups, in that select's order: Stages by category; `optionGroups`).
- Web: `OptionPicker` (search or create on top, "Edit List" at the bottom; a single picker opens on its current option; with `pickerGroups` its rows sit under headings, empty groups left out; `required` leaves out None), `OptionListEditor` (an untitled card of rows, for a section whose title already names the list, as Colors and Stages; `children` go in the card under the rows; `readout` adds a column the rows show but do not edit, its header an icon on phones: the Stages section's Applications count, from the Applications list) and `OptionListDialogView` (the same editor in a `ListSheet` or pushed in a `ResponsiveDialog`), `PalettePicker`, `ColorOption` (a colored value: dot and name) and `OptionBadge`. The editor has no Save: `useOptionListDraft` sends each edit at once (a `PUT` of the whole list, or a `POST` for an add), one at a time, each built on the list the last one left, and shows it before the server answers. Fields & Lists page sections: `fieldsSections` in `apps/web/src/option-lists/FieldsPage.tsx`, each a sub-route of `/fields`; Lists is an index (`ListsIndex.tsx`) whose rows open a `ListSheet`; a record type's fields open by address too (`/fields/<type>/<field key or id>`). Both sheets pass `side` to `ResponsiveDialog`, so from `xl` they dock in the config page's side panel.
- Tests that need a list with records: `createTestApp({ schema, optionLists })` (`apps/api/src/test-app.ts`) adds fixture tables and lists on top of the app's own.
- A test that empties Colors must first empty every list using it (seeded lists hold its colors), user lists included (a test database has the user list of every starter field that makes one, `starterFields`).
- An api test fixture list must not share a real list's slug (`hiring-roles`): a second table of the same name kills the suite at import. Fixtures use `desk-modes`.

## Fixed lists

Values the app's logic depends on, which the user cannot edit (decisions D13, D28): Stage categories, Interaction kinds and directions. Code: `packages/shared/src/fixed-lists.ts`, `apps/web/src/fixed-lists/`.

- Each is declared once in `fixedLists` with `defineFixedList`: slug, title, a why line and its values. Types such as `StageCategory` come from the declaration, and the Stages list's `category` extra takes its choices from `stageCategories`, so the values exist once.
- The Built-In section of Fields & Lists (`FixedListsSection`) draws one card per entry in `fixedLists`: a new entry shows with no page change.

## Rich text

Every rich-text field (`kind: "richText"`, notes) works the same way (decisions D18, D31). Code: `packages/shared/src/rich-text/`, `apps/api/src/rich-text/`, `apps/web/src/components/rich-text/`.

- The TipTap schema is `richTextExtensions` in `packages/shared`. The web editor and the api both use it; editor-only extensions (Placeholder) add no nodes or marks. Never remove a node or mark from it: stored documents that use it stop parsing.
- Columns: `...richTextColumns("notes")` gives `notes` (jsonb, the document) and `notesText` (`notes_text`, plain text). Search reads the text column (`richTextTextKey`).
- A rich-text field's plain text is capped at `fieldTextLimits.richText` (`packages/shared/src/fields/values.ts`), refused at the field before it nears the api's body limit.
- Write path: `parseRichText(label, body.notes)` validates the document against the schema and its link hrefs against `isAllowedUri`, normalizes it and derives the text, one line per block; null or an empty document gives null. Write it with `...richTextValues("notes", value)` so both columns change together. The client sends the document only.
- Web: `RichTextEditor` (`value`, `onChange`, `label`, `placeholder`). It shows a new `value` from outside (refetch, undo) without reporting a change. Content styles: `.rich-text` in `apps/web/src/index.css`.
- jsdom cannot type into ProseMirror; editor tests drive it with key commands (Ctrl+A, Backspace) and the toolbar. Typing is checked in a browser script.

## Change journal (undo)

Every change is undoable (decisions D15, D24). Code: `apps/api/src/journal/`.

- `database.migrate()` applies the baseline, then `installJournal` puts the generic `journal_row` trigger on every table in `journaledTables` (`apps/api/src/db/journaled-tables.ts`: all of `schema.ts` except `changes`, `change_rows` and `installed_starter_fields`). A new table is journaled with no extra step; it must spread `baseColumns()` (the trigger reads `id`).
- Api writes go through `journal.record(label, (tx) => ...)`: one transaction, one change, one undo step, whatever it touches (cascades, bulk). The label is the toast text. It returns `Written<T>` (`{ data, change }`, `packages/shared/src/changes.ts`); the route returns that as is. `change` is null when nothing was written.
- Lock order: every write takes its locks in this order, skipping what it does not touch: field definitions (and a type's create lock), the user list row, Colors, options, the records relation values name, the record's own row, then its links. Several rows of one table lock in id order, which no write changes; positions and storage order do: `ORDER BY id` on a locking read, and `inIdOrder` (`apps/api/src/db/lock-order.ts`) in a statement that updates or deletes several rows, which would lock them in the order it scans. Why: an option save holds the options, then moves the records off the ones it deletes; a save of Colors holds its colors, then recolors the options; a field change holds the field, then fills its list and rewrites the records. A write that took a later lock first could wait on one of these while holding what it needs next: a deadlock (503). A row the write itself inserts is no lock anyone waits on, so it may come anywhere (a link that creates its contact by name). Undo and redo follow it by construction: `lockRows` (`journal.ts`) sorts the change's own rows and what they will point at (key share: foreign-key targets, and the records relation values name, `named` on `Relations`, read with the field definitions as the change leaves them) by `lockOrder` (`apps/api/src/db/lock-order.ts`, built in `app.ts`), then table, then id. A target gone since refuses the undo. Custom option values are not held: a deleted option an undo puts back reads as empty. A record delete, of one or of up to `bulkLimit` records, is the exception: it takes `relation_strip` (only when relation fields point at it or its dependents), then its own rows in id order, then their dependents (an Organization's Applications, which the cascade deletes) `FOR UPDATE` in id order, then their mention rows, then the records whose relation values name any of them (each table in id order), so its own rows come before rows of a table whose name sorts earlier, which `lockOrder` puts first. A write that holds such a row and then needs the deleted record's (an undo of a change to records of two tables, likely an option list save that moves values in two types' records too) can deadlock with it: 503 "busy, try again", nothing lost, the retry works (wiki `tech-debt`). Only deletes take the `relation_strip` advisory lock, before the row, so two deletes whose records name each other queue instead of each waiting on the other's row.
- Strict: any other write to a journaled table fails (`NR002`). System writes nobody should undo (a missing default row) use `withoutJournal(db, (tx) => ...)`. By hand in psql: `SET nextrole.unjournaled = on;` first.
- Undo: `POST /api/changes/:id/undo` and `POST /api/changes/undo-latest` (200 `{ undone }`, 404 or 409 with `message`). Redo: `POST /api/changes/redo-latest` (200 `{ redone }`), the last change undone with no change made after its undo; it writes the after state back under the same checks. Refused when a row changed since, when undoing would touch rows outside the change, or when other rows still reference what it would delete. Changes older than 24 hours (`retentionHours` in `journal.ts`) cannot be undone and are dropped on the next change; an undo locks its change's row before anything else, so that cleanup skips a row an undo holds instead of waiting on it.
- Web: every write uses `useUndoableMutation` (`apps/web/src/undo/undo.tsx`), which shows the change's toast (a value saved in place passes `toastLabel: () => null`: it shows itself); `undoable` adds its Undo button (deletes, archives, bulk changes, field changes that rewrite values; `wiki/ui.md` "Feedback"). `UndoProvider` (in `App.tsx`) binds Ctrl+Z (undo) and Ctrl+Shift+Z (redo) outside text fields and refetches every query after an undo; an undo answers no data, so a query on screen whose refetch fails then loads afresh and one off screen is dropped, and nothing keeps showing what the undo took back.

## Server data (web)

- TanStack Query is the web's server-data layer. `QueryClientProvider` sits in `apps/web/src/App.tsx`.
- Requests go through `apiRequest` (`apps/web/src/api/client.ts`); a non-2xx response throws `ApiError` with the api's `message`.
- Each feature keeps its query and mutation hooks next to its pages (`apps/web/src/settings/api.ts`). A query key more than one feature uses lives in `apps/web/src/api/keys.ts`.
- A write puts its own answer in the cache, then refetches what else it may have changed: `useUndoableMutation` requires `cache` and `refetch`, run in that order after it cancels reads in flight under `refetch` (one sent before the write would put the old value back); the write is done once its answer is in, so nothing waits for the refetch (helpers `putRow`, `patchRow`, `dropRow` in `apps/web/src/api/cache.ts`). Why: a refetch that fails keeps the old data, so a write that only refetched showed the value from before its save, and the next save built on the cache (an option list, notes) sent that back over it. The refetch after it also replaces an answer that arrived after an undo of it. An api write answers with what the cache needs for this: the record as its GET reads it, the whole option list, a new link with both its records. A call with the same variables as one still out joins it, so a double click or tap on Save or Create writes once.
- The api answers every error as `{ message, errors? }` (`answerErrors`, `apps/api/src/errors.ts`): refusals with their reason, Fastify's own refusals (bad JSON, content type, query schema) with the plain server-error sentence and a body over its 1 MiB limit as too long (their own words go to the log), a server error with a plain sentence (500), a database timeout, deadlock or lock wait with "busy, try again" (503). The generic sentence is `somethingWentWrong` (`packages/shared/src/messages.ts`), which the web uses too.
- `apiRequest` is the one place a failure becomes words: no answer (offline, unreachable, its timeout) and a gateway page with no api body become plain sentences, and the api's `{ message, errors }` comes through on `ApiError`. `errorMessage(error, fallback)` shows only `ApiError` text, else the fallback.
- A failed write shows its failure at the field where there is one, else in a toast (`showErrorToast`, `apps/web/src/undo/undo.tsx`). A write sent with nothing awaiting it (the dialog that sent it closes) sets `errorToast` on `useUndoableMutation`. An in-place value's `onSave` lets a failure throw: `InlineField` turns it into words and knows from it that a save got no answer.
- Writes go as `keepalive` requests while the page's keepalive bodies stay under the browser's 64 KiB (counted until each answer is read), so a save made as the page goes away outlives it.
- A record field also keeps its typed value in `localStorage` while the page is hidden (`copy` on `InlineField`, `draft-copy.ts`), so a page closed before that save landed (offline, or notes too big for keepalive) has it back when the field shows again. It is compared with the record only once the server has answered the record's read (`useReadSinceMount`, `apps/web/src/api/query-client.ts`; a write's answer in the cache does not count); an edit of the field before then is the user's latest word, and the copy goes unseen. Typed over the value still saved, it saves; typed over a value changed since, it shows unsaved. The copy's key names the field's type, so a copy from before a type change is never brought back.
- Only a hidden or closed page has a copy: a page shown again drops the one it kept (never another tab's), deleting a record drops its copies, and the app sweeps those over 30 days old as it starts.
- What an in-place value (`InlineField`) does in each state, so a newer saved value is never written over and typed text is never dropped without the user's own word (Enter, an edit, Escape, Discard):
  - Typing: Enter, blur, leaving and hiding the app save it; Escape reverts; closing the tab asks.
  - Invalid, or its save failed: it stays as typed with the reason. Enter and blur try again, and Enter keeps the field when the client's check refuses it; leaving tries, then asks. A save that got no answer goes again once the browser is back online and every query on screen has been read again (`useReadAfterReconnect`).
  - Typed over a value that has changed since (a copy kept from a closed page, or a refetch bringing another device's or an undo's change under a draft): it shows unsaved with why. Blur, leaving and hiding send nothing (leaving asks, Discard drops it); Enter, or editing it, saves it over the change; Escape takes the newer value.
  - A refetch that brings the very value typed settles it.
- An undo or redo refetches everything; a query on screen whose refetch then fails loads afresh and shows its failure instead of what the undo took back (`refetchAfterMove`, `apps/web/src/undo/undo.tsx`). A write answered while that refetch is out cancels it, so its own refetch does the same (`refetchAfterWrite`).
- `createQueryClient` (`apps/web/src/api/query-client.ts`) holds the query defaults: requests run while offline and fail into the error states instead of pausing, reads retry only transient failures (`isTransient`), and refetch on reconnect, starting from the browser's online state. Any read the server answers reloads every read on screen that failed for want of an answer, so one Retry, or any load, brings the whole page back after the api restarts. A test that depends on failure behavior renders with it.
- A list, picker or section that loads goes through `Loaded` (`apps/web/src/components/LoadError.tsx`), or `loadFailure` where it draws its own failure: loading, then its data or a `LoadError` with Retry. Data once loaded stays when a refetch fails; the page bar then says so (`useRefreshFailed`). A refetch answered 404 found it gone (deleted elsewhere, or by an undo), so it shows as a failure whatever is cached, through later refetches too (`isGone`); deleting a record drops its own query once its page has left. A screen that needs two loads takes them as one (`bothLoaded`): a type's pages wait for its custom fields (`useResolvedType`), so none shows a record or form missing some. While choices are not loaded, a picker offers no add row and no "No results" (`PickerLoading`, `PickerError`), and a set value shows loading, not empty.
- Shared parsers answer `ParseResult` or, per field, `FieldsResult` (`packages/shared/src/parse.ts`, with `ok`, `fail`, `failFields`, `isRecord`, `tooLong`).

## Text

Every string a user sees or hears, from the web or the api, is in `packages/shared/src/copy/`, read as `copy` from `@nextrole/shared`. Files are named for their place (`lists.ts`, `records.ts`, `fields.ts`, `option-lists.ts`); `app.ts` holds the shell, nav, page frame and settings, `common.ts` the words several areas share and the shared components' text, `server.ts` what the api answers on its own, `changes.ts` the change labels. Voice, capitals, patterns and length limits: wiki `ui-writing`.

- Change a text: reword its value and keep its key. Add one: a key in the file for its place, or a word `common.ts` already has. Text with values is a function; counts, lists, quotes and a sentence's first capital go through `copy/format.ts`.
- A domain name is written once in `copy/terms.ts`, in title and sentence form; a rename is one edit there plus wiki `glossary`.
- Tests name text by key (`copy.common.delete`), never typed out. `copy/hard-coded-copy.test.ts`, part of `npm run check`, fails on text written outside the catalog and on test literals equal to catalog text; a literal that must stay goes in its `allowed` list with the reason.
- Names a fresh install makes (starter fields, lists, options) are in `copy/starter.ts`. Changing one there reaches new installs only; the dev database gets them on its next reset.

## UI

- Workspace pages: `apps/web/src/workspace.ts`. Sidebar footer (Fields & Lists, Settings): `footerPages` in `apps/web/src/footer.ts`. A `NavItem` with `page` gets that component; without, a `PlaceholderPage`. Collections nav: `entityNav` and the entity pages, `entityPages`, in `apps/web/src/entities/parts.tsx`, built from the entity-type registry. `createAppRouter` in `apps/web/src/router.tsx` builds the routes and one `Nav` (`apps/web/src/shell/nav.ts`) from these lists; the sidebar, and below `md` the tab bar and More sheet, draw from it. `phoneTab: true` on an entry puts it on the tab bar (four at most; `nav.test.ts` checks).
- Every page builds on `Page` and `PageSection` (`apps/web/src/components/Page.tsx`). `Page` takes a `layout` by page kind (`collection`, `record`, `config` with a `nav` for `PageNav`), an optional `parent` (shown as a breadcrumb `parent / title`; the title truncates first), and typed `actions` (label, icon, onClick or `to`, variant, `primary`) laid out by `Actions` (`apps/web/src/components/Actions.tsx`), which card headers use too. A `PageSection` takes a `description` under its title, and so do the Settings groups and add or edit sheets; where one is required is wiki `ui-writing` "Descriptions". A `NavItem` with `pages` gets those sub-routes, and its own path redirects to the first. One `UnsavedChangesGuard saveOnLeave` wraps the shell's outlet (`AppShell`): every `InlineField` registers its typed draft with the nearest guard (`useUnsavedDraft`), and a `ResponsiveDialog` with typed text registers as a draft that cannot save itself, so leaving (a link, Back, closing the tab) sees them. It saves drafts first, with "Saving…" in the page bar meanwhile (`useSavingToLeave`), and asks only when one cannot be saved; it also saves them when the page is hidden (a phone app sent to the background). A page whose values wait for its own Save (the New page) nests a guard with `when`, which asks.
- Width: the shell's nav level comes from `useShellLevel` (`apps/web/src/shell/AppShell.tsx`). Code that renders differently by window width uses `useBelow` (`apps/web/src/hooks/use-below.ts`), which asks the same media query as the `md:` classes; never `window.innerWidth`. Layout inside the main panel reacts to its width with container queries on `main` (`@rail-beside/main:`).
- shadcn/ui components go in `apps/web/src/components/ui` through the CLI, never by hand: `docker compose run --rm deps npx shadcn@latest add <component> -c apps/web`. That folder is excluded from lint (`biome.json`) because it is generated.
- Design tokens: `@theme static` in `apps/web/src/index.css` (type roles `text-<role>`, spacing steps and sizes as `--spacing-*`, opacities as `--opacity-*`). A new token name also goes into the lists in `apps/web/src/lib/utils.ts`, the app's class merger; `utils.test.ts` fails until it does. `tokens.test.ts` fails on a literal size, type step, radius or weight in app code; its short allow-list names the reasons. Generated pieces import the bare `cn`, which `resolve.alias` in `apps/web/vite.config.ts` points at that merger.
- Dark by default: `class="dark"` and `color-scheme` meta in `apps/web/index.html`; light mode is #71.
- The `@/` alias is in both `apps/web/tsconfig.json` (read by the shadcn CLI) and `apps/web/tsconfig.app.json` (read by `tsc` and Vite's `tsconfigPaths`). Change both together.

## PWA

- vite-plugin-pwa in `apps/web/vite.config.ts`. The build writes `sw.js`, which precaches the page, scripts and styles; `registerType: "autoUpdate"` makes a new build's worker take over on its own. The dev service worker is on too (`devOptions.enabled`), for `web-dev`; it writes `apps/web/dev-dist/` (gitignored).
- Icons: one source, `apps/web/public/icon.svg`. `pwaAssets` generates every PNG and the manifest icons from it at serve time; never commit PNGs. The glyph stays inside the maskable safe zone (center 80%), so maskable and Apple icons use no extra padding.
- `apps/web/vite.config.test.ts` boots the dev server and checks manifest and icons as a phone fetches them. It runs in the Vitest `node` project; `src/` tests run in `dom`.

## Dev data

Reset the dev database (deletes all data, dev only):

```sh
docker compose stop api api-dev
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP SCHEMA public, drizzle CASCADE; CREATE SCHEMA public"'
docker compose start api
```

`api` builds the database again on start; wait for it before seeding.

Seed made-up data (about 15 Organizations, 20 Contacts, 20 Applications in every Stage, most with a Role from the Roles list, with yearly, monthly and no salaries, most with a Source channel and some with referrers, links with Roles, notes with mentions, user lists, custom fields of every kind with relations between records, saved views with filters, sorts and groups). It fills the starter fields, found by name, and makes none of them; its own extra fields come after them:

```sh
docker compose run --rm deps npm run db:seed -w @nextrole/api
```

`apps/api/src/seed/seed.ts` calls the running `api` over HTTP (`SEED_API_URL`, default `http://api:3000`), so validation and the change journal apply. It refuses to run when any Organization, Contact or Application exists, and fails when a starter field it fills is missing (renamed or deleted). `src/seed/seed.test.ts` runs it against a test api. A run that fails midway leaves partial data: reset, then seed again.

The seed is ours to change whenever other sample data helps.

`scripts/add-records.mjs` adds thousands of made-up records on top of what is there, for stress checks by hand. It reads the fields from the api as it runs, so fields added or renamed later are filled too; it creates no fields and no list options. `DRY=1` builds every value and writes nothing; `VERBOSE=1` prints samples.

```sh
docker compose exec -T -e N_ORGS=1000 -e N_CONTACTS=1000 -e N_APPS=1000 api node --input-type=module - < scripts/add-records.mjs
```

## Schema changes

Drizzle. Schema in `apps/api/src/db/schema.ts`, one generated baseline in `apps/api/drizzle/`. Every table spreads `baseColumns()` from `apps/api/src/db/columns.ts` (decisions D12). While the database is development only there are no migrations. After a schema change:

1. `docker compose stop api api-dev`
2. `docker compose run --rm deps npm run db:generate -w @nextrole/api`
3. Reset and seed (see "Dev data"). Seed the speed databases again when next needed.

Every foreign key column gets an index (`foreignKeyIndexes`, `apps/api/src/db/columns.ts`); `apps/api/src/db/schema.test.ts` fails otherwise. It also fails while the schema differs from the baseline's snapshot, or when `apps/api/drizzle/` holds a second migration.

Default data lives in `starterOptions` and `starterFields`, not in SQL.

When the user says the database holds data to keep, the baseline becomes the first migration and that one-migration check goes; `db:generate` goes back to plain `drizzle-kit generate`, and a migration that writes rows needs `nextrole.unjournaled=on` back on the migration connection in `apps/api/src/db/database.ts`.

## Speed checks

Rules: `wiki/engineering.md` "Speed". The harness is `scripts/perf/perf.sh`, run on the host from anywhere; it runs everything in containers. Output paths must be on the host.

```sh
scripts/perf/perf.sh seed s|l                 # once per size, again after a schema change
scripts/perf/perf.sh start s|l [prod]         # fresh copy of the seed, api and web on it
scripts/perf/perf.sh api s|l out.json         # every api route, median of 5
scripts/perf/perf.sh web s|l out.json [only]  # screens and flows on the phone profile
scripts/perf/perf.sh bundle out.json          # production build: chunks raw and gzip, precache size
scripts/perf/perf.sh report a.json b.json     # markdown tables
scripts/perf/perf.sh stop
```

- Data: S is about 300 Applications, 100 Organizations, 200 Contacts; L is about 3,000, 1,000, 2,000. They live in the databases `perf_s` and `perf_l` (seeds `perf_s_seed`, `perf_l_seed`) on the dev Postgres server; the scripts refuse any other name, so the dev database is never touched. `seed` takes minutes at L.
- `start` copies the seed into `perf_<size>` and runs the containers `nextrole-perf-api` (statement counter loaded) and `nextrole-perf-web` (port 5174, own Vite cache). Dev web by default, a production build with `prod`. After an api edit, run `start` again. `web` writes data, so `start` again before the next `web` run.
- `api` resets `perf_<size>` from the seed itself, then reports per route: `statements`, `bytes`, `ms`. `web` reports per screen and flow: ready time, requests, bytes, long tasks.
- Phone profile for `web`: 412x915, touch, CPU 6x slower, Slow 4G. Its `only` filter is `screens`, `flows`, `flows:<name part>`, `/<path part>` or `desktop` (1440x900, no throttling).
- Switches (env vars on the command): `PERF_RUNS` samples per measure (default 5), `PERF_COLD=0` skips cold loads, `PERF_READY_MS` how long a screen may take to get ready before its sample fails (default 180000), `PERF_THROTTLE=0` keeps the phone layout but drops the throttling (for request counts), `PERF_MAX_LOAD` the 1-minute load average a measure waits to fall under before it starts (default 3 for `api`, 4 for each `web` sample); `PERF_MAX_LOAD=99` skips the wait.
- Compare before and after a change with `report before.json after.json`. Read `statements`, `bytes` and request counts first.

- Counts (statements, requests, bytes) are the same at any machine load. Timings are not: measure them on a quiet machine, and run before and after back to back.
- One measured instance at a time: they share ports and the containers' names, and a measure takes a lock. A second `start` stops the first.

## Traps

- Calls inside a container use `127.0.0.1`, not `localhost`.
- Api answers of 1 KiB or more go compressed (`apps/api/src/compress.ts`): brotli, else gzip, as the request's `Accept-Encoding` allows, with `Vary: Accept-Encoding`. Smaller answers, HEAD, an answer already encoded and a stream go plain. `wget` and `curl` send no `Accept-Encoding`, so they get plain JSON; to see the bytes on the wire send it yourself (`wget -S -O /dev/null --header="Accept-Encoding: br" <url>`, read `content-length`).
- The api refuses a write whose `Sec-Fetch-Site` names another site, or, from a browser that sends no fetch metadata, whose `Origin` is not the request's host (403). It takes JSON bodies only (415 otherwise; `apps/api/src/security.ts`). A script that calls it sends JSON and neither header, as the seed does.
- Keep the dev proxy in object form (`apiProxy`, `apps/web/vite.config.ts`): Vite's string shorthand rewrites `Host`, and the api's Origin check needs the browser's.
- `apps/web/vite.config.ts` skips dev server settings in Vitest's `test` mode and in a build, so tests and `web-build` run without the dev server env vars.
- `apps/web/tsconfig.json` is solution style (`files: []`), so `tsc -p .` there checks nothing. Use `npm run typecheck` (`tsc -b`) or `tsc -p tsconfig.app.json --noEmit`.
- Web tests have no jest-dom: `toBeInTheDocument` and friends do not exist. Use `toBeTruthy()` and `toBeNull()`.
- PostgreSQL 18+ images keep data under `/var/lib/postgresql`, not `/var/lib/postgresql/data`; the volume mounts the former.
- The empty root-owned `node_modules/` on the host is Docker's mount point for the volume. Leave it.
- Backups must cover every schema, not only `public`: Drizzle's migration journal lives in the `drizzle` schema. Without it, `api` applies the baseline again on a restored database and fails.
- A missing bind-mounted `BACKUP_DIR` is created root-owned by Docker, and `backup` exits on start ("insufficient permissions"). `backups/.gitkeep` keeps the default one in the repo.
- Tailscale login links expire after about a minute: the image's boot step gives `tailscale up` 60 seconds, then the container restarts with a new link. `./start` prints each new one.
- Vite answers 403 "Blocked request" to a `Host` it does not allow. `ALLOWED_HOSTS` on `web-dev` in `compose.yaml` (comma separated) sets Vite's `allowedHosts`: `web-dev` for the `browser` service (localhost is always allowed).
- Compose does not recreate `tailscale` when only the serve config's content changes. After editing it: `docker compose up -d --no-deps --force-recreate tailscale` (the state volume keeps the login).
- Over plain http (`http://api:3000` in the `browser` service) Chrome logs that it ignored the `Cross-Origin-Opener-Policy` header. That is expected; over the tailnet's HTTPS it applies. The CSP leaves out `upgrade-insecure-requests` (`security.ts`), which would send the page's scripts to `https://api:3000` there.
- The `playwright` version in root `package.json` must equal the `browser` image tag in `compose.yaml`; the image ships browsers for that version only. Bump both together.
- `browser` runs as uid 1000 so screenshots are owned by the host user; the image's own `pwuser` is uid 1001 and cannot write to the repo.
- A kanban test needs layout jsdom lacks: `stubColumnHeight` (a column's scroller reports a height, or the virtualizer draws no cards) and `placeBoard` (rects for columns, cards and dnd-kit's overlay) from `apps/web/src/components/kanban-fixtures.ts`, which also has `drag` for a keyboard move.
- jsdom has no `matchMedia`, `scrollTo`, `scrollIntoView`, pointer capture or `ResizeObserver`; `apps/web/src/test-setup.ts` stubs them for the sidebar, router, Radix Select and cmdk. Its `matchMedia` answers width queries (`(width < 48rem)`) from `window.innerWidth`, so a test sets the width by assigning it before rendering.
- cmdk: `forceMount` on a `CommandGroup` also force-shows every item in it, so search stops filtering them. Force-mount single items, or a group of its own.
- dnd-kit cannot be driven in jsdom (every rect is zero); drag is checked in a browser script. Wait about 200 ms between key presses there, or the keyboard drag never drops.
- The image's default iptables backend fails on nftables hosts ("can't initialize iptables table `filter'" in `tailscale status`). `TS_DEBUG_FIREWALL_MODE=auto` makes Tailscale detect the host's backend; this is the fix, not a workaround.
- The service worker answers navigations with `index.html`. `navigateFallbackDenylist` keeps `/api/` out of it; a new non-SPA path prefix needs adding there too.
- A package installed while `web-dev` runs leaves Vite's prebundled deps stale: the page loads blank with 504 "Outdated Optimize Dep" in the console. `docker compose restart web-dev` fixes it.
- The dev service worker precaches only `index.html`, with a new revision on each `web-dev` start. Edits in `src/` load as usual; an `index.html` edit shows only after `docker compose restart web-dev` and one reload.
- In dev, vite-plugin-pwa skips the head links from `pwaAssets` (theme-color meta, apple-touch-icon). Android install needs only the manifest; browsers still find `/favicon.ico`.
- Service workers need a secure context, and `http://api:3000` is not one. A browser check of the SW needs `chromium.launchPersistentContext(dir, { channel: "chromium", args: ["--unsafely-treat-insecure-origin-as-secure=http://api:3000"] })`; plain `launch` ignores the flag.
- Drizzle prints a column bare (no table name) when it sits directly in a `sql` select field of a one-table select, so a correlated subquery binds by name luck. Write table-qualified identifiers (`qualified`, `apps/api/src/entities/table.ts`).
- A popover menu opens with a zoom from 95%, so an item measured in its first frames reads about 5% short (42 for 44 px). Measure after the animation.
- Postgres journals a cascade's parent row before the rows its foreign keys delete or null (the RI trigger's writes fire after the outer statement's triggers). Undo therefore orders by foreign key rank, not journal order (`writeRows` in `apps/api/src/journal/journal.ts`). A foreign key cycle between tables throws at startup; a self-referencing table restores in journal order.
- A journaled row edited outside a change (psql with the unjournaled flag) can no longer be undone (409): its state no longer matches the journal.
- `updated_at` is set by Drizzle (`baseColumns()`), not by a trigger, so a raw SQL edit leaves it stale.
- Sonner keeps toasts in a module-level store and replays active ones to a new `Toaster`; `apps/web/src/test-setup.ts` dismisses them after each test.
- Sonner injects its CSS unlayered, so Tailwind classes lose to its styled toast rules. Toasts are `unstyled` and take token classes from `UndoProvider`; layout overrides sit unlayered in `apps/web/src/index.css`.
- Sonner's `visibleToasts` only hides older toasts: their timers keep running, and a hidden one shows again when the front one closes. `showToast` in `apps/web/src/undo/undo.tsx` dismisses the last toast first.
- A dump sets table owners to `POSTGRES_USER`. Restore with the same `POSTGRES_USER`, or `psql -v ON_ERROR_STOP=1` aborts.
