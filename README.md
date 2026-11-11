# JobTracker

A single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place.

## Run

Needs Docker with Docker Compose.

### First time

```sh
cp .env.example .env
docker volume create jobtracker_db_data
docker volume create jobtracker_tailscale_state
```

> [!IMPORTANT]
> Set `POSTGRES_PASSWORD` in `.env` before the first start.

After the first start, open the latest link in `docker compose logs tailscale` within a minute to join your tailnet. The app is then at `https://jobtracker.<tailnet>.ts.net`.

### Start

```sh
docker compose up -d
```

Open http://127.0.0.1:5173.

### Stop

```sh
docker compose down
```

> [!NOTE]
> Data persist in `jobtracker_db_data` volume.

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

> [!CAUTION]
> `docker volume rm` deletes current data. Skip it on a new machine.

## License
