#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."

api=nextrole-perf-api
web=nextrole-perf-web
local_port=5175
lock=/tmp/nextrole-perf/measure.lock
mkdir -p "$(dirname "$lock")"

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
    mode=dev
    publish=""
    for option in "${3:-}" "${4:-}"; do
      case "$option" in
        prod) mode=prod ;;
        local) publish="-p 127.0.0.1:$local_port:5174" ;;
        "") ;;
        *)
          echo "unknown option: $option" >&2
          echo "usage: scripts/perf/perf.sh start s|l|xl [prod] [local]" >&2
          exit 1
          ;;
      esac
    done
    stop
    docker compose run --rm --no-deps deps node scripts/perf/db.mjs reset "$size"
    docker compose run -d --rm --no-deps --name "$api" -e PGDATABASE="perf_$size" api \
      node --import /app/scripts/perf/sql-count.mjs --import tsx apps/api/src/server.ts >/dev/null
    wait_for "$api" http://127.0.0.1:3000/api/health
    common="-d --rm --no-deps --name $web -u root -e PORT=5174 -e API_PROXY_TARGET=http://$api:3000 -e ALLOWED_HOSTS=$web -v /app/apps/web/dev-dist -v /app/apps/web/node_modules/.vite -w /app/apps/web $publish"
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
    if [ -n "$publish" ]; then
      echo "Open http://127.0.0.1:$local_port in your browser"
      echo "Stop it with: scripts/perf/perf.sh stop"
    fi
    ;;
  stop)
    stop
    ;;
  api)
    out=$(abs "$3")
    wait_idle
    # shellcheck disable=SC2046
    flock "$lock" docker compose run --rm --no-deps $(out_mount "$out") -e PERF_MAX_LOAD -e PERF_READY_MS deps npx tsx scripts/perf/api.mjs "$2" "$out"
    ;;
  web)
    out=$(abs "$3")
    picks=$(dirname "$lock")/picks.json
    docker compose run --rm --no-deps deps node scripts/perf/picks.mjs "$2" >"$picks"
    wait_idle
    # shellcheck disable=SC2046
    flock "$lock" docker compose run --rm --no-deps $(out_mount "$out") $(out_mount "$picks") -e PERF_PICKS="$picks" -e PERF_MAX_LOAD -e PERF_READY_MS -e PERF_RUNS -e PERF_COLD -e PERF_THROTTLE -e PERF_PROFILE browser node scripts/perf/web.mjs "$2" "$out" "${4:-}"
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
