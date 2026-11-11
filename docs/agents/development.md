# Development

The host has only Docker. Node, npm and every dependency live in the containers.

## First-time setup

On a fresh clone, before the first `docker compose up`:

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` to a random value.
2. `docker volume create jobtracker_db_data`. The volume is external, so `docker compose down -v` leaves the data alone (decisions D6).
3. `docker volume create jobtracker_tailscale_state`. External for the same reason; losing it means a new node and a new certificate (decisions D4).

Without these, compose stops with a missing `.env` or missing volume error.

After the first `docker compose up`, the `tailscale` service waits for a login. A human opens the latest `https://login.tailscale.com/a/...` link from `docker compose logs tailscale` and approves the device. The tailnet needs MagicDNS and HTTPS certificates enabled.

## Services

`compose.yaml`:

- `db`: PostgreSQL, data in the external `jobtracker_db_data` volume (decisions D6). Not published to the host. Credentials come from `.env` (template `.env.example`); compose passes them to `deps` and `api` as `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`.
- `deps`: runs `npm install` into the `node_modules` volume, then exits. `api` and `web` wait for it, so a changed lockfile is picked up on every `docker compose up`. Waits for `db`, so commands run through it can reach the database.
- `api`: Fastify, `tsx watch`. Applies pending migrations, then listens. Not published to the host; health check at `/api/health` through `web` reports the database too (503 when down).
- `web`: Vite, published on `127.0.0.1`, proxies `/api` to `api`.
- `tailscale`: official `tailscale/tailscale` sidecar (decisions D4). Joins the tailnet as `jobtracker` and serves `https://jobtracker.<tailnet>.ts.net` to `web` through the declarative serve config `tailscale_serve` in `compose.yaml` (tailnet only, no Funnel). State in the external `jobtracker_tailscale_state` volume. Kernel networking (`/dev/net/tun`, `NET_ADMIN`). Check: `docker compose exec tailscale tailscale serve status`.
- `backup`: `prodrigestivill/postgres-backup-local`, scheduled `pg_dump` of the whole database to `BACKUP_DIR` (default `./backups`, gitignored), with daily, weekly and monthly retention (decisions D7). Runs as uid 1000 so dumps are owned by the host user. Restore steps: README, "Restore". Run a backup now: `docker compose exec backup /backup.sh`.

Ports and hosts are set once, in `compose.yaml`.

Source is bind-mounted; edits in `apps/` hot reload in both services.

## Commands

Run through the `deps` service:

```sh
docker compose run --rm deps npm run check
docker compose run --rm deps npm run typecheck
docker compose run --rm deps npm install <pkg> -w @jobtracker/api
docker compose run --rm deps npm install -D <pkg> -w @jobtracker/web
```

`check` runs lint (Biome), typecheck and all tests (Vitest), and exits non-zero on any failure. `lint`, `typecheck` and `test` also run alone. One test file: `docker compose run --rm deps npm test -w @jobtracker/web -- src/App.test.tsx`.

Database tests create a throwaway database per run and drop it after, so they never touch app data.

A dependency with an install script is blocked until approved with `npm approve-scripts <pkg>` (recorded in root `package.json` `allowScripts`).

## Migrations

Drizzle. Schema in `apps/api/src/db/schema.ts`, SQL migrations in `apps/api/drizzle/`. After a schema change:

```sh
docker compose run --rm deps npm run db:generate -w @jobtracker/api
```

Commit the generated files. `api` watches `apps/api/drizzle/` and applies them on reload.

## Traps

- Calls inside a container use `127.0.0.1`, not `localhost` (decisions D4).
- `apps/web/vite.config.ts` skips dev server settings in Vitest's `test` mode, so tests run without the dev server env vars.
- PostgreSQL 18+ images keep data under `/var/lib/postgresql`, not `/var/lib/postgresql/data`; the volume mounts the former.
- The empty root-owned `node_modules/` on the host is Docker's mount point for the volume. Leave it.
- Backups must cover every schema, not only `public`: Drizzle's migration journal lives in the `drizzle` schema. Without it, `api` reruns all migrations on a restored database and fails.
- A missing bind-mounted `BACKUP_DIR` is created root-owned by Docker, and `backup` exits on start ("insufficient permissions"). `backups/.gitkeep` keeps the default one in the repo.
- Tailscale login links expire after about a minute: the image's boot step gives `tailscale up` 60 seconds, then the container restarts with a new link. Always use the latest one in the logs.
- `tailscale serve` keeps the browser's `Host` header, so Vite answers 403 "Blocked request" unless the tailnet name is allowed. `ALLOWED_HOST_SUFFIX` on `web` in `compose.yaml` sets Vite's `allowedHosts`.
- The image's default iptables backend fails on nftables hosts ("can't initialize iptables table `filter'" in `tailscale status`). `TS_DEBUG_FIREWALL_MODE=auto` makes Tailscale detect the host's backend; this is the fix, not a workaround.
- A dump sets table owners to `POSTGRES_USER`. Restore with the same `POSTGRES_USER`, or `psql -v ON_ERROR_STOP=1` aborts.
