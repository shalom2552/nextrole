# JobTracker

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

Prints the app's address.

### Stop

```sh
docker compose down
```

> Data persist in `jobtracker_db_data` volume.

### Sample data

```sh
docker compose run --rm deps npm run db:seed -w @jobtracker/api
```

> Only works on an empty database.

## Backups

Daily to `./backups`. Location, schedule and retention: `.env.example`.

### Restore

```sh
docker compose down
docker volume rm jobtracker_db_data
docker volume create jobtracker_db_data
docker compose up -d --wait db
gunzip -c backups/last/jobtracker-latest.sql.gz | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose up -d
```

> `docker volume rm` deletes current data. Skip it on a new machine.

## License
