#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
workers="${DOCUMENT_NUMBER_CONCURRENCY_WORKERS:-32}"
if ! [[ "$workers" =~ ^[0-9]+$ ]] || (( workers < 2 || workers > 128 )); then
  echo "DOCUMENT_NUMBER_CONCURRENCY_WORKERS must be between 2 and 128" >&2
  exit 2
fi

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

for ((i=1; i<=workers; i++)); do
  (
    psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atq \
      -c "select public.reevizit_next_document_number('quote', 2099)" \
      >"$tmpdir/$i.out"
  ) &
done

wait
cat "$tmpdir"/*.out >"$tmpdir/numbers"
count="$(wc -l <"$tmpdir/numbers" | tr -d ' ')"
unique="$(sort -u "$tmpdir/numbers" | wc -l | tr -d ' ')"
invalid="$(grep -vcE '^QT-2099-[0-9]{4,}$' "$tmpdir/numbers" || true)"

if [[ "$count" -ne "$workers" || "$unique" -ne "$workers" || "$invalid" -ne 0 ]]; then
  echo "Document number concurrency failed: expected $workers unique quote numbers; got $count rows, $unique unique, $invalid invalid." >&2
  sort "$tmpdir/numbers" >&2
  exit 1
fi

echo "PASS: $workers concurrent quote number allocations were unique and correctly formatted."
