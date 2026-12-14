#!/usr/bin/env bash
# Start a fresh PostgreSQL cluster on a private Unix socket.
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
pg_bin="${PG_BIN:-/usr/lib/postgresql/16/bin}"
test_dir="$(mktemp -d /tmp/media-albums-pg.XXXXXX)"
mkdir "$test_dir/socket"
pg_run=()
pg_user="$(id -un)"
cleanup() {
  "${pg_run[@]}" "$pg_bin/pg_ctl" -D "$test_dir/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$test_dir"
}
trap cleanup EXIT
if [ "$(id -u)" = 0 ]; then
  chown -R postgres:postgres "$test_dir"
  pg_run=(runuser -u postgres --)
  pg_user=postgres
fi

"${pg_run[@]}" "$pg_bin/initdb" -D "$test_dir/data" --auth=trust --no-locale -E UTF8 >/dev/null
"${pg_run[@]}" "$pg_bin/pg_ctl" -D "$test_dir/data" -l "$test_dir/server.log" \
  -o "-k $test_dir/socket -c listen_addresses=''" -w start >/dev/null
"$pg_bin/psql" -X -h "$test_dir/socket" -p 5432 -U "$pg_user" -d postgres -v ON_ERROR_STOP=1 \
  -f "$project_dir/tests/media-albums-db.sql"
echo "PASS media albums SQL acceptance (disposable database)"
