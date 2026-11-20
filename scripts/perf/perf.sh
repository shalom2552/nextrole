#!/bin/sh
# Perf harness: seed, start and stop the measured instance, run each measure. Run from anywhere on the host.
#   scripts/perf/perf.sh seed <s|l>                  build perf_<size>_seed (never the dev database)
#   scripts/perf/perf.sh start <s|l> [dev|prod]      fresh perf_<size> from the seed, api and web on it (default dev)
#   scripts/perf/perf.sh stop                        stop both
#   scripts/perf/perf.sh api <s|l> <out.json>        every api route, median of 5
#   scripts/perf/perf.sh web <s|l> <out.json> [only] screens and flows, phone profile (needs start)
#   scripts/perf/perf.sh bundle <out.json>           production build: chunks raw and gzip, service worker precache
#   scripts/perf/perf.sh report <file.json...>       markdown tables from any of the above
set -eu
cd "$(dirname "$0")/../.."

api=nextrole-perf-api
web=nextrole-perf-web
lock=/tmp/nextrole-perf/measure.lock

out_mount() {
  dir=$(cd "$(dirname "$1")" && pwd)
  echo "-v $dir:$dir"
}
abs() { echo "$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; }

wait_for() {
  i=0
  until docker exec "$1" wget -qO- "$2" >/dev/null 2>&1; do
    i=$((i + 1))
    [ "$i" -gt 180 ] && { echo "$1 did not answer $2" >&2; docker logs --tail 30 "$1" >&2; exit 1; }
    sleep 1
  done
}

# Waits (up to 15 minutes) for the 1-minute load average to drop under PERF_MAX_LOAD (default 3), so a measure does
# not start while other work loads the machine; goes ahead anyway after that, and the load stays in the result.
max_load=${PERF_MAX_LOAD:-3}
wait_idle() {
  i=0
  while [ "$(cut -d' ' -f1 /proc/loadavg | cut -d. -f1)" -ge "$max_load" ] && [ "$i" -lt 180 ]; do
    [ "$i" = 0 ] && echo "waiting for load under $max_load (now $(cut -d' ' -f1-3 /proc/loadavg))" >&2
    i=$((i + 1))
    sleep 5
  done
}

stop() {
  docker stop "$web" "$api" >/dev/null 2>&1 || true
}

case "${1:-}" in
  seed)
    docker compose run --rm --no-deps deps npx tsx scripts/perf/seed.mjs "$2"
    ;;
  start)
    size=$2
    mode=${3:-dev}
    stop
    docker compose run --rm --no-deps deps node scripts/perf/db.mjs reset "$size"
    # The api as `npm run dev` runs it, minus the file watcher, plus the statement counter. No --use-aliases: the dev
    # web keeps reaching the dev api by the name `api`.
    docker compose run -d --rm --no-deps --name "$api" -e PGDATABASE="perf_$size" api \
      node --import /app/scripts/perf/sql-count.mjs --import tsx apps/api/src/server.ts >/dev/null
    wait_for "$api" http://127.0.0.1:3000/api/health
    # Own dev-dist and dependency cache (fresh volumes, handed to the node user), so the dev web's files are never
    # rewritten.
    common="-d --rm --no-deps --name $web -u root -e PORT=5174 -e API_PROXY_TARGET=http://$api:3000 -e ALLOWED_HOSTS=$web -v /app/apps/web/dev-dist -v /app/apps/web/node_modules/.vite -w /app/apps/web"
    as_node="chown node:node dev-dist node_modules/.vite && exec su node -s /bin/sh -c"
    if [ "$mode" = prod ]; then
      # shellcheck disable=SC2086
      docker compose run $common web-dev sh -c "$as_node 'npx vite build --outDir /tmp/dist >/tmp/build.log 2>&1 && npx vite preview --outDir /tmp/dist --port 5174 --strictPort'" >/dev/null
    else
      # shellcheck disable=SC2086
      docker compose run $common web-dev sh -c "$as_node 'npx vite'" >/dev/null
    fi
    wait_for "$web" http://127.0.0.1:5174/
    echo "perf instance up: $mode on perf_$size, http://$web:5174 from the browser service"
    ;;
  stop)
    stop
    ;;
  api)
    out=$(abs "$3")
    wait_idle
    # shellcheck disable=SC2046
    flock "$lock" docker compose run --rm --no-deps $(out_mount "$out") -e PERF_MAX_LOAD deps npx tsx scripts/perf/api.mjs "$2" "$out"
    ;;
  web)
    out=$(abs "$3")
    wait_idle
    # shellcheck disable=SC2046
    flock "$lock" docker compose run --rm --no-deps $(out_mount "$out") -e PERF_MAX_LOAD -e PERF_READY_MS -e PERF_RUNS -e PERF_COLD -e PERF_THROTTLE browser node scripts/perf/web.mjs "$2" "$out" "${4:-}"
    ;;
  bundle)
    out=$(abs "$2")
    # shellcheck disable=SC2046
    flock "$lock" docker compose run --rm --no-deps $(out_mount "$out") -w /app/apps/web web-dev \
      sh -c "npx vite build --outDir /tmp/dist >/tmp/build.log 2>&1 && npx vite build --sourcemap --outDir /tmp/dist-map >>/tmp/build.log 2>&1 || { cat /tmp/build.log; exit 1; }; node /app/scripts/perf/bundle.mjs /tmp/dist '$out' /tmp/dist-map"
    ;;
  report)
    shift
    mounts=""
    files=""
    for f in "$@"; do
      mounts="$mounts $(out_mount "$f")"
      files="$files $(abs "$f")"
    done
    # shellcheck disable=SC2086
    docker compose run --rm --no-deps $mounts deps node scripts/perf/report.mjs $files 2>/dev/null
    ;;
  *)
    sed -n 2,9p "$0"
    exit 1
    ;;
esac
