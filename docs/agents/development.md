# Development

How to run, check and measure the app. How the code works is in the code; why, and what bit before, is in `wiki/`.

The host has only Docker. Node, npm and every dependency live in the containers.

## Setup and modes

On a fresh clone, copy `.env.example` to `.env` and change `POSTGRES_PASSWORD` before the first start: Postgres sets it only when the volume is new.

- `./start`: the built app. It creates the external volumes if missing, builds the image and the web app, runs `docker compose up -d` and restarts `app` so it serves the current code. It is the user's command: it puts the current code on their own app. When the checkout's baseline differs from the one their database was built from, it changes nothing and prints the steps to move their data. It prints the Tailscale login link while the node needs one (a human step, once per state volume), then the app's tailnet address.
- `./start dev`: starts only `db`, `api` (the built app on the dev database, serving the web app `./start` last built), `web-dev` (Vite, hot reload) at `http://127.0.0.1:5173` and `api-dev` (`tsx watch`) behind it. It never builds the web app or starts, restarts or recreates `app`, `tailscale` or `backup`, even when they are stopped, so it skips the baseline check. Run it again after a change. The tailnet keeps showing `app`.

Two databases on the one server: `POSTGRES_DB` is the dev database, and every service, command and script here uses it. `APP_DB` in `.env` is the user's own database with their real records; only `app` and `backup` open it, and it is `POSTGRES_DB` when unset. Leave `app`, its database and the dumps in `BACKUP_DIR` alone.

## Services

Defined in `compose.yaml`, where ports and hosts are set once.

- `db`: PostgreSQL, not published to the host. Credentials come from `.env`.
- `deps`: runs `npm install` into the `node_modules` volume, then exits. Commands run through it reach the database.
- `web-build`: builds `apps/web/dist`. Only `./start` runs it, so a check never replaces the files the live app serves.
- `app`: Fastify with no watcher on the user's database; also serves the built web app. Not published to the host. Health: `/api/health`. The tailnet address serves it, and it is the only one of the three that plain `./start` runs.
- `api`: `app` again, on the dev database, profiles `dev` and `tools`: it runs under `./start dev` and whenever `browser` runs. The three mount `BACKUP_DIR` read-only to show the last backup's time.
- `api-dev`, `web-dev`: the dev pair, profile `dev`. `web-dev` is published on port 5173 of every host interface with no login: anyone on the network can read and change the data. Another hostname must be added to `ALLOWED_HOSTS`.
- `tailscale`: serves the tailnet HTTPS address to `app`. Check: `docker compose exec tailscale tailscale serve status`.
- `browser`: Playwright's image, on demand only (profile `tools`). See "Browser checks".
- `backup`: scheduled dumps of the user's database to `BACKUP_DIR`. Run one now: `docker compose exec backup /backup.sh`. Restore: README "Restore".

## Commands

Run through the `deps` service:

```sh
docker compose run --rm deps npm run check
docker compose run --rm deps npm run typecheck
docker compose run --rm deps npm test -w @nextrole/web -- src/App.test.tsx
docker compose run --rm deps npm run coverage
docker compose run --rm deps npm install <pkg> -w @nextrole/api
docker compose run --rm deps npm install -D <pkg> -w @nextrole/web
docker compose run --rm deps npx shadcn@latest add <component> -c apps/web
```

- `check` runs Biome (lint, where a warning fails too, and formatting), typecheck and all tests, and exits non-zero on any failure. Format before a commit with `docker compose run --rm deps npx biome format --write .`. GitHub runs it on pushes to `main` and on pull requests against a throwaway Postgres, so a test that needs more than the `PG*` env vars fails there.
- `lint`, `typecheck` and `test` also run alone. `coverage` is not part of `check`.
- Database tests run on their own databases (`nextrole_test_<run>_<id>`) and never touch app data.
- One test file running for minutes usually means a render loop, not a slow test. Stop it with `docker ps -q --filter name=deps-run | xargs -r docker stop`, then check the page in the live app.
- A dependency with an install script is blocked until approved: `npm approve-scripts <pkg>`.
- shadcn/ui components go in `apps/web/src/components/ui` through the CLI line above, never by hand.

## Browser checks

For looking at the running app in a real browser. Not part of `check`.

```sh
docker compose run --rm browser npx playwright screenshot --device "Pixel 7" http://api:3000/ .browser/phone.png
docker compose run --rm browser node .browser/<script>.mjs
```

- Inside `browser` the built app is at `http://api:3000` and the dev server (in dev mode) at `http://web-dev:5173`. `127.0.0.1` and `localhost` reach the browser's own container.
- Browser checks act on the live app and its real data. Undo only what the script itself changed: one Ctrl+Z per save it made, or the toast's Undo. Ctrl+Z beyond that undoes the user's own changes.
- It does not rebuild: it sees the app as `./start` last built it. Check unfinished work on the dev server, or on a copy (`scripts/perf/perf.sh start s prod`).
- Scripts and screenshots go in `.browser/` (gitignored); scripts there can `import { chromium, devices } from "playwright"`.

To click through the app yourself, use the Playwright MCP servers in `.mcp.json`: `playwright-phone` (Pixel 7, touch; 360 and 412 wide) and `playwright` (desktop; resize to 1440x900). They need `api` running.

- Load both sets of tools in one `ToolSearch select:` call.
- One `browser_run_code_unsafe` per scenario, doing every step and returning one JSON object. Start with `page.setDefaultTimeout(5000)` so a missed selector fails in seconds. `location` and `document` exist only inside `page.evaluate`.
- Close stray tabs first (`browser_tabs`) and start a script with `await page.bringToFront()`: a background tab never finishes exit animations, so a dialog locator waits out its timeout.
- Read the DOM and computed styles first; take a screenshot only when layout itself is the question. Leave out `filename`: other paths are refused.
- Focus order: after each `page.keyboard.press("Tab")` wait about 400 ms, then read `document.activeElement`.
- Set a width in a script with `page.setViewportSize({ width: 360, height: 915 })`.

### ui-check

`scripts/ui-check.mjs` measures layout, wrapping, cut controls, menus, the page bar and text contrast on every page kind at 360, 412, 768, 1024 and 1440 wide, in both themes. At 360 and 412 it also measures each page under a mouse and flags a text box that is shorter or cut on touch (`touch-text`), and a container that grows more than 8 px on touch beyond what the pieces inside it grow (`touch-grow`); rows that grow to the finger height are expected, except in Calendar day cells, where nothing may grow. At every width it flags a line of text cut by the box that clips it (`text-cut`). A page still loading 3 s after its last request ended, or animating after 3 s, is reported as not checked. It opens each type's longest-named record with its names lengthened. One line per issue, exit 1 on any. It blocks every api write, so it changes no data. A full run takes about 12 minutes.

```sh
docker compose run --rm browser node scripts/ui-check.mjs
docker compose run --rm browser node scripts/ui-check.mjs /fields/built-in 360,412
docker compose run --rm -e UI_CHECK_THEME=light browser node scripts/ui-check.mjs /settings 1440
docker compose run --rm -e UI_CHECK_BASE=http://web-dev:5173 browser node scripts/ui-check.mjs /applications
```

- Arguments: a path, which checks that page and the pages under it (`/` is the Dashboard alone), then widths. `UI_CHECK_THEME` is `dark`, `light` or `both` (default). By default it checks the web app `./start` last built; `./start dev` builds nothing, so check your own work with `UI_CHECK_BASE=http://web-dev:5173`. `UI_CHECK_LONG=1` lengthens every record and option name it loads, without changing data.
- Contrast does not see placeholders, `::before` and `::after` text, a segmented control's chosen label, icons or a hovered row: measure those by hand.
- On `/` it checks only the Widgets on the Dashboard it opens: add a Saved View of a table and of a board before running it after a change there.
- Run it after any UI change on the pages you touched, and on every page after a change to a shared piece (a component, token or rule others use).
- A UI builder also checks by hand: zero rows, one row, Tab order, keyboard reorder, and a 70-character name with a 70-character second line at 360 wide where ui-check does not show one (it covers record pages).

### ui-flows

`scripts/ui-flows.mjs` uses the dev app on the phone profile (412 wide, touch, CPU 6x slower), or 1440 wide for a flow marked `desktop`, and records each state from the press until the page settles. It checks that an option picked in a phone sheet shows once, with late timers; that a card held on the next column of a day board and a status board lands there; that a Task tick in the Calendar day sheet and in the Tasks list changes once; that a held Block shows its handle ring on its bottom edge, leaves nothing behind after release and opens on a tap on its lower half, and after a hold and drag a tap on another Block opens it at once; that Enter in a new Block's name and in a record name sends one save and takes focus out of the box; that a new Block closed by Back, Escape or a tap outside saves once when named and asks when it holds only a Link; that Links in a Block's sheet take two types, drop one on a tap and come back on Undo, and a deleted linked record leaves a Task's Links and comes back on Undo; that one whose save fails after Back comes back open with its name and the error, and Notes typed during its save are saved after it; that a name typed in a Block's panel, on the Calendar and in the Planner, saves once on Back, a drag down, a tap outside and the close button; that a Routine Block moved on the Calendar asks nothing, loses its Routine mark, leaves the Planner as it was and comes back on Undo; that the Calendar's Planner button opens the Planner and Back comes back to the Calendar; that a Planner drag to the next column moves that one weekday once and Undo puts it back, a rename in the Planner panel saves once and every copy shows it, and the phone weekday strip and a swipe change the day once; that a hand Goal's + in the Calendar side panel counts once, and two quick taps on a Custom Goal's trash delete one Goal; that a slow drag down of an eighth of a sheet closes it and a scroll in a tall sheet does not; that a repeating Block's draft shows its saved name from Save on, in the panel and the grid, for each scope; and that the mention list takes a tap and closes alone on Back or Escape. It writes to the dev database and undoes each change it made by change id, also when a flow fails, skipping one a flow undid itself. About ten minutes.

```sh
docker compose run --rm browser node scripts/ui-flows.mjs
docker compose run --rm browser node scripts/ui-flows.mjs tick
```

- Arguments: parts of flow names. It needs `./start dev`; `UI_FLOWS_BASE` sets another app, `UI_FLOWS_THROTTLE=0` runs at full speed.
- Run all flows after any UI change.
- A new flow is an entry in `flows`: open a page, `f.watch(read)` with a function that returns the state to follow, act, then check what `await f.settle()` returns. Make its records with `f.make` so they are undone.

### demo

`scripts/demo.mjs` records the demo video of the app, 1920x1080, about two and a half minutes. It clicks and types through one scene per entry in `scenes`, then undoes every change it made and puts the Notification it read back to unread, also when a scene fails.

```sh
docker compose run --rm browser node scripts/demo.mjs
```

- It needs `./start dev` and the dev database reset and seeded the same day (see "Dev data"): it opens seeded records by name, and the Tasks of today come from the day of the seed.
- It runs on weekdays only, with the page's clock held at 10:47 of the real day.
- Each run writes a new `.browser/demo-<date>.webm`. A step that cannot be done stops the run: no video, exit 1, the scene's name and a screenshot in `.browser/demo-<date>-failed.png`. An error in the browser console keeps the video and exits 1.
- A run killed midway undoes nothing: reset and seed before the next one.
- Pace is set once, in the constants at the top. `scripts/dev-changes.mjs`, shared with `ui-flows`, finds and undoes the changes.
- The Dashboard it opens on is the layout in the seed, arranged by the user for the demo: change it only when they ask. (user)

### Changing data for a live check

The api is not published to the host. Run these from the repo root; pass `{}` on every call that has no body, since the api refuses an empty JSON body. Undo each change with the last line.

```sh
api() { docker compose exec -T api node -e 'fetch("http://127.0.0.1:3000"+process.argv[2],{method:process.argv[1],headers:{"content-type":"application/json"},body:process.argv[3]}).then(async r=>console.log(r.status,await r.text()))' "$@"; }
api POST /api/custom-fields '{"entityType":"contacts","label":"Tmp","kind":"list","list":{"new":"Tmp list"},"several":false}'
api PATCH /api/entities/contacts/<record id> '{"<field id>":"<option id>"}'
api POST /api/changes/undo-latest '{}'
```

## Dev data

Reset the dev database. Nothing in it is real.

```sh
docker compose stop api api-dev
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP SCHEMA public, drizzle CASCADE; CREATE SCHEMA public"'
docker compose start api
```

`api` builds the database again on start; wait for it before seeding.

```sh
docker compose run --rm deps npm run db:seed -w @nextrole/api
```

- The seed (`apps/api/src/seed/seed.ts`) calls the running `api` over HTTP, so validation and the change journal apply. It refuses to run when any Organization, Contact or Application exists. A run that fails midway leaves partial data: reset, then seed again.
- There is one seed. A change that adds a kind of data (a field kind, a setting, a view option) adds a sample of it to the seed and its test in the same change.
- `scripts/add-records.mjs` adds thousands of made-up records on top, for stress checks by hand. `DRY=1` writes nothing; `VERBOSE=1` prints samples.

```sh
docker compose exec -T -e N_ORGS=1000 -e N_CONTACTS=1000 -e N_APPS=1000 -e N_INTERACTIONS=2000 api node --input-type=module - < scripts/add-records.mjs
```

## Schema changes

Drizzle. Schema in `apps/api/src/db/schema.ts`, one generated baseline in `apps/api/drizzle/`. There are no migrations. After a schema change:

1. `docker compose stop api api-dev`
2. `docker compose run --rm deps npm run db:generate -w @nextrole/api`
3. Reset and seed (see "Dev data"). Seed the speed databases again when next needed.
4. Say in the report that the tables changed, with the exact schema diff: the user's database is updated by hand from it (wiki `decisions` D6). Until then their next `./start` stops before it touches `app` and prints their steps: export in Settings, empty their database, `./start` again, import the file. The check is `scripts/baseline-check.sh`; prove a change to it by passing the dev database's name (`POSTGRES_DB` in `.env`), never with plain `./start`.

`apps/api/src/db/schema.test.ts` fails while the schema differs from the baseline, on a second migration, and on a foreign key column with no index.

## Speed checks

Rules: `wiki/engineering.md` "Speed". The harness is `scripts/perf/perf.sh`, run on the host from anywhere; it runs everything in containers. Output paths must be on the host.

```sh
scripts/perf/perf.sh seed s|l|xl                 # once per size, again after a schema change
scripts/perf/perf.sh start s|l|xl [prod] [local] # fresh copy of the seed, api and web on it
scripts/perf/perf.sh api s|l|xl out.json         # every api route, median of 5
scripts/perf/perf.sh web s|l|xl out.json [only]  # screens and flows; probes when named
scripts/perf/perf.sh bundle out.json             # production build: chunks raw and gzip, precache size
scripts/perf/perf.sh report a.json b.json        # markdown tables
scripts/perf/perf.sh stop
```

- Sizes: S is about 300 Applications, L about 3,000, XL 50,000 of each type. They live in `perf_s`, `perf_l` and `perf_xl` on the dev Postgres server; the scripts refuse any other name, so the dev database is never touched. `seed` takes about 4 minutes at L and 8 at XL.
- `start` runs dev web by default, a production build with `prod`. `local` also opens it to this computer at `http://127.0.0.1:5175`. After an api edit, run `start` again. `web` writes data, so `start` again before the next `web` run.
- `api` reports per route: `statements`, `bytes`, `ms`. `web` reports per screen and flow: ready time, requests, bytes, long tasks, and per screen the statements its api calls ran.
- `only` is `screens`, `flows`, `flows:<name part>`, `probes`, `probes:<name part>` or `/<path part>`, comma separated. Probes measure smoothness: scrolling, typing, opening menus, a filter, a sort and a card drag.
- Env switches: `PERF_PROFILE` (`phone`, the default: 412x915, touch, CPU 6x slower, Slow 4G; or `desktop`), `PERF_RUNS` (default 5), `PERF_COLD=0` skips cold loads, `PERF_THROTTLE=0` keeps the phone layout without throttling, `PERF_READY_MS` (default 180000), `PERF_MAX_LOAD` (the load average a measure waits to fall under; `99` skips the wait).
- Compare before and after with `report before.json after.json`. Read `statements`, `bytes` and request counts first: they are the same at any machine load. Timings are not: measure on a quiet machine, before and after back to back, within one profile.
- One measured instance at a time: a second `start` stops the first.
