#!/usr/bin/env bash
# Verify the migration against the existing table and RLS definitions in a disposable cluster.
set -euo pipefail

project="$(cd "$(dirname "$0")/.." && pwd)"
pg_bin="${PG_BIN:-$(pg_config --bindir)}"
fixture_dir="$(mktemp -d)"
mkdir "$fixture_dir/socket"
pg_run=()
pg_user="$(id -un)"

cleanup() {
  "${pg_run[@]}" "$pg_bin/pg_ctl" -D "$fixture_dir/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$fixture_dir"
}
trap cleanup EXIT

if [ "$(id -u)" = 0 ]; then
  pg_run=(runuser -u postgres --)
  pg_user=postgres
  chown -R postgres:postgres "$fixture_dir"
fi

"${pg_run[@]}" "$pg_bin/initdb" -D "$fixture_dir/data" --auth=trust --no-locale -E UTF8 >/dev/null
"${pg_run[@]}" "$pg_bin/pg_ctl" -D "$fixture_dir/data" -l "$fixture_dir/server.log" \
  -o "-k $fixture_dir/socket -c listen_addresses=''" -w start >/dev/null
psql=("$pg_bin/psql" -X -h "$fixture_dir/socket" -U "$pg_user" -d postgres -v ON_ERROR_STOP=1)

cat <<'SQL' | "${psql[@]}"
CREATE SCHEMA auth;
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
  SELECT '12345678-1234-1234-1234-123456789000'::uuid
$$;
CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$
  SELECT current_setting('request.jwt.claim.role', true) = $2::text
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
SQL

baseline="$project/supabase/migrations/20251203180321_remix_migration_from_pg_dump.sql"
awk '
  /^CREATE TABLE public\.(gallery_photos|featured_videos) \(/ { table = 1 }
  table { print }
  /^\);/ { table = 0 }
  /^CREATE POLICY .* ON public\.(gallery_photos|featured_videos) / { print }
  /^ALTER TABLE (ONLY )?public\.(gallery_photos|featured_videos) ENABLE ROW LEVEL SECURITY/ { print }
' "$baseline" | "${psql[@]}"

"${psql[@]}" -c "GRANT SELECT, INSERT, UPDATE, DELETE ON public.gallery_photos, public.featured_videos TO anon, authenticated"
"${psql[@]}" -f "$project/tests/national-multimedia-db.sql"
echo "PASS national multimedia migration, public reads and admin-only writes"
