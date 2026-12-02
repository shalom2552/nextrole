# NextRole

A single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place.

## Run

Needs Docker with Docker Compose.

### First time

```sh
cp .env.example .env
```

> Set `POSTGRES_PASSWORD` in `.env` before the first start.

### Start

```sh
./start
```

Builds the app and prints its address. Run it again after a change to rebuild.

### Work on the app

```sh
./start dev
```

Also runs the dev server with hot reload at http://127.0.0.1:5173. The address `./start` prints keeps showing the built app. Same data in both. `./start` alone stops the dev server.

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
