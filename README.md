# JobTracker

A single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place.

## Run

Needs Docker with Docker Compose.

### First time

```sh
cp .env.example .env
docker volume create jobtracker_db_data
```

> [!IMPORTANT]
> Set `POSTGRES_PASSWORD` in `.env` before the first start.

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

## License
