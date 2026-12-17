# NextRole

A single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place.

https://github.com/user-attachments/assets/04b11830-83ec-4e11-8397-94bd4428c491

## Project

### Stack

TypeScript end to end, one npm workspace.

| Part | Built with |
| --- | --- |
| Web | React 19, Vite, Tailwind 4, shadcn/ui on Radix |
| Routing and data | TanStack Router, Query, Table, Virtual |
| Editor and drag | Tiptap, dnd-kit |
| Api | Fastify, Drizzle |
| Database | PostgreSQL 18 |
| Checks | Vitest, Biome, Playwright, GitHub Actions |

### Services

One Docker Compose stack.

| Service | Does |
| --- | --- |
| `db` | PostgreSQL, data on an external volume |
| `app` | Fastify api, also serves the built web app on the tailnet address |
| `backup` | Daily database dumps to `./backups` |
| `tailscale` | HTTPS address on the tailnet |
| `api`, `web-dev`, `api-dev` | A second copy on development data, the Vite dev server and its api, only under `./start dev` |

### Development

Built with Claude Code agents, following [Matt Pocock's skills](https://github.com/mattpocock/skills).

- Tickets: GitHub Issues, ordered by [docs/roadmap.md](docs/roadmap.md).
- Decisions, traps and terms: [wiki/](wiki/index.md).
- Checks: `npm run check` in CI on every push.

## Quick Start

Needs Docker with Docker Compose.

### First time

```sh
cp .env.example .env
```

> Change `POSTGRES_PASSWORD` in `.env` before the first start.

### Start

```sh
./start
```

Builds the app and prints its address.

> [!NOTE]
> When an update changes the database tables, `./start` changes nothing and prints the steps to move your data over: export in Settings first.

### Dev

```sh
./start dev
```

Hot reload at http://127.0.0.1:5173 on the development data. It leaves your own app as it is.

### Stop

```sh
docker compose down
```

> Data persist in `nextrole_db_data` volume.

### Sample data

```sh
docker compose run --rm deps npm run db:seed -w @nextrole/api
```

> Only works on an empty database.

## Backups

Daily to `./backups`. Location, schedule and retention: `.env.example`.

### Restore

```sh
docker compose down
docker volume rm nextrole_db_data
docker volume create nextrole_db_data
docker compose up -d --wait db
gunzip -c backups/last/nextrole-latest.sql.gz | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose up -d
```

> `docker volume rm` deletes current data. Skip it on a new machine.

## License

MIT. See [LICENSE](LICENSE).
