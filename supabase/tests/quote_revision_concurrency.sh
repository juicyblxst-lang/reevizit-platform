#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
workers=2
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

actor="$(psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atq -c "select gen_random_uuid()")"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -q -c "insert into auth.users(id) values ('$actor')"

quote_id="$(psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atq \
  -v actor="$actor" <<'SQL'
select (public.reevizit_admin_create_quote_full(
  null,
  'Concurrent Revision Test',
  'concurrent-revision@example.invalid',
  'NGN',
  'Initial quote',
  'Initial scope',
  null,null,null,null,
  '[{"description":"Initial item","quantity":1,"unit_price":100}]'::jsonb,
  :'actor'::uuid,
  null,
  0
)->'quote'->>'id');
SQL
)"

if ! [[ "$quote_id" =~ ^[0-9a-f-]{36}$ ]]; then
  echo "Could not create the concurrency test quote." >&2
  exit 1
fi

for ((i=1; i<=workers; i++)); do
  (
    psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atq \
      -v quote="$quote_id" -v actor="$actor" \
      -c "select (public.reevizit_admin_create_quote_version_full(
        :'quote'::uuid,
        'Concurrent revision ' || $i,
        'Concurrent scope ' || $i,
        null,null,null,null,
        jsonb_build_array(jsonb_build_object('description','Revision item ' || $i,'quantity',1,'unit_price',100)),
        :'actor'::uuid,
        0
      )->'version'->>'version_number')" >"$tmpdir/$i.out"
  ) &
done
wait

cat "$tmpdir"/*.out >"$tmpdir/versions"
count="$(wc -l <"$tmpdir/versions" | tr -d ' ')"
unique="$(sort -u "$tmpdir/versions" | wc -l | tr -d ' ')"
if [[ "$count" -ne "$workers" || "$unique" -ne "$workers" ]] ||
  ! grep -qx '2' "$tmpdir/versions" || ! grep -qx '3' "$tmpdir/versions"; then
  echo "Concurrent quote revision failed: expected exactly versions 2 and 3." >&2
  cat "$tmpdir/versions" >&2
  exit 1
fi

state="$(psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atq \
  -v quote="$quote_id" \
  -c "select current_version || ':' || (select count(*) from public.reevizit_quote_versions where quote_id=:'quote'::uuid) from public.reevizit_quotes where id=:'quote'::uuid")"
if [[ "$state" != "3:3" ]]; then
  echo "Quote version state mismatch: expected current_version:count 3:3, got $state" >&2
  exit 1
fi

echo "PASS: two concurrent quote revisions committed distinct versions 2 and 3."
