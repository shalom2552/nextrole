# Development

The host has only Docker. Node, npm and every dependency live in the containers.

## Services

`compose.yaml`:

- `deps`: runs `npm install` into the `node_modules` volume, then exits. `api` and `web` wait for it, so a changed lockfile is picked up on every `docker compose up`.
- `api`: Fastify, `tsx watch`. Not published to the host; health check at `/api/health` through `web`.
- `web`: Vite, published on `127.0.0.1`, proxies `/api` to `api`.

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

A dependency with an install script is blocked until approved with `npm approve-scripts <pkg>` (recorded in root `package.json` `allowScripts`).

## Traps

- Calls inside a container use `127.0.0.1`, not `localhost` (decisions D4).
- `apps/web/vite.config.ts` skips dev server settings in Vitest's `test` mode, so tests run without the dev server env vars.
- The empty root-owned `node_modules/` on the host is Docker's mount point for the volume. Leave it.
