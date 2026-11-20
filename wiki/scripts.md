# Scripts

_Kind: current. Cap: 30 lines._

Every script kept in the repo: what it is, when to use it, how to run it. Full usage is in docs/agents/development.md under the heading named. A script with no line here is deleted, or gets its line in the same change. (user)

- `./start`: builds and starts the app; `./start dev` adds the hot-reload pair. Run after a change to see it in the built app. "Modes".
- `docker compose run --rm deps npm run check`: lint, typecheck and all tests. Run before reporting a code change. "Commands".
- `docker compose run --rm deps npm run db:generate -w @nextrole/api`: rewrites the schema baseline. Run after every schema change, with `api` and `api-dev` stopped, then reset the dev database. "Schema changes".
- Dev database reset: the commands under "Dev data". Run after a baseline change. Deletes all data.
- `docker compose run --rm deps npm run db:seed -w @nextrole/api`: made-up records through the running api. Run on an empty database, after a reset. The seed (`apps/api/src/seed/seed.ts`) is ours to change whenever other sample data helps. "Dev data".
- `scripts/add-records.mjs`: adds thousands of made-up records on top of what is there, for stress checks by hand. Run line is in its header. No tests.
- `scripts/perf/perf.sh`: speed harness. When to run: [speed](speed.md) "Every ticket". "Speed checks".
- `docker compose run --rm browser node scripts/ui-check.mjs`: layout check of every page kind. When to run: [ui](ui.md) "Self-check". "Browser checks".
- `docker compose run --rm deps npm run coverage`: test coverage per workspace. Run when judging what tests miss. "Commands".
