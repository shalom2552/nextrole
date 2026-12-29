#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

out=$(docker compose up -d --wait db 2>&1) || { printf '%s\n' "$out" >&2; exit 1; }

checkout=$(cat apps/api/drizzle/*.sql | docker compose exec -T db sha256sum | cut -d ' ' -f 1)
when=$(sed -n 's/.*"when": *\([0-9]*\).*/\1/p' apps/api/drizzle/meta/_journal.json | sort -n | tail -n 1)
applied=$(docker compose exec -T -e PGOPTIONS='-c default_transaction_read_only=on' -e CHECK_DB="${1:-}" db sh -c '
psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "${CHECK_DB:-${APP_DB:-$POSTGRES_DB}}" <<"SQL"
SELECT to_regclass($$drizzle.__drizzle_migrations$$) IS NOT NULL AS built \gset
\if :built
SELECT hash || $$ $$ || created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1;
\endif
SQL
')

if [ -z "$applied" ]; then exit 0; fi
if [ "${applied% *}" = "$checkout" ] && [ "${applied#* }" -ge "$when" ]; then exit 0; fi

cat >&2 <<'EOF'
NextRole was not updated. This version changes the database tables, so your
data has to be moved over by hand. Nothing was changed: NextRole still runs
the version it had.

Do these in order:
  1. In NextRole, open Settings and Export. Keep the file it saves.
  2. Only once you have the file, empty your database:
     docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "${APP_DB:-$POSTGRES_DB}" -c "DROP SCHEMA public, drizzle CASCADE; CREATE SCHEMA public"'
  3. Run ./start again.
  4. In NextRole, open Settings and Import the file from step 1.
  5. The file leaves out calendar links and devices: connect your calendars
     and turn on push notifications again.
EOF
exit 1
