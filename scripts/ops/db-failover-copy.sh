#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${PRIMARY_URL:-}" || -z "${STANDBY_URL:-}" ]]; then
  echo "Usage: PRIMARY_URL=... STANDBY_URL=... $0" >&2
  exit 1
fi

DUMP_FILE="${DUMP_FILE:-db.dump}"

echo "Dumping primary -> $DUMP_FILE"
pg_dump "$PRIMARY_URL" --no-owner --no-privileges --clean --if-exists -Fc -f "$DUMP_FILE"

echo "Restoring $DUMP_FILE -> standby"
pg_restore --no-owner --no-privileges --clean --if-exists -d "$STANDBY_URL" "$DUMP_FILE"

echo "Done."
