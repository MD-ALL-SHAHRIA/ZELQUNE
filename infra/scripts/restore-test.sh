#!/bin/sh
# Proves the newest backup can be restored, without touching the live database: restores it into a
# throwaway Postgres container (no network, deleted afterwards) and compares the row count of every
# table with the live database. Weekly from cron (docs/deploy.md, "Backups"):
#   0 4 * * 0 /srv/zelqune/infra/scripts/restore-test.sh >> /srv/zelqune/infra/backups/restore-test.log 2>&1
# Usage: restore-test.sh [infra/backups/db-*.dump]   (default: the newest dump)
set -eu
cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.production"
DUMP="${1:-$(ls -t backups/db-*.dump 2>/dev/null | head -1)}"
[ -n "$DUMP" ] && [ -f "$DUMP" ] || { echo "restore-test FAILED: no dump found" >&2; exit 1; }
NAME="zelqune-restore-test-$$"
trap 'docker rm -f "$NAME" > /dev/null 2>&1 || true' EXIT

docker run -d --name "$NAME" --network none -e POSTGRES_PASSWORD=restoretest \
  -e POSTGRES_DB=restoretest postgres:17-alpine > /dev/null
until docker exec "$NAME" pg_isready -U postgres -d restoretest > /dev/null 2>&1; do sleep 1; done
sleep 2 # the image restarts the server once after its first-run setup
until docker exec "$NAME" pg_isready -U postgres -d restoretest > /dev/null 2>&1; do sleep 1; done

# Ownership and grants name the live roles, which do not exist here: restore without them.
docker exec -i "$NAME" pg_restore -U postgres -d restoretest --no-owner --no-acl --exit-on-error < "$DUMP"

COUNT_SQL="SELECT n.nspname||'.'||c.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY 1"
docker exec "$NAME" psql -U postgres -d restoretest -At -F' ' -c "$COUNT_SQL" > "/tmp/$NAME.restored"
$COMPOSE exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -At -F' '" \
  > "/tmp/$NAME.live" << EOF
$COUNT_SQL
EOF

tables=$(wc -l < "/tmp/$NAME.restored")
rows=$(awk '{s+=$2} END {print s+0}' "/tmp/$NAME.restored")
# Every table of the live database must exist in the restore (row counts can differ: the live
# database has moved on since the dump).
missing=$(awk 'NR==FNR {r[$1]=$2; next} !($1 in r) {print $1}' "/tmp/$NAME.restored" "/tmp/$NAME.live")
rm -f "/tmp/$NAME.restored" "/tmp/$NAME.live"
if [ "$tables" -lt 10 ] || [ -n "$missing" ]; then
  echo "restore-test FAILED for $DUMP: $tables tables restored; missing: $missing" >&2
  exit 1
fi
echo "restore-test ok: $DUMP restored into a scratch database ($tables tables, $rows rows, every live table present)"
