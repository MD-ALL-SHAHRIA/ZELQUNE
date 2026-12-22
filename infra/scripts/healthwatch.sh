#!/bin/sh
# Server watchdog, every 5 minutes from cron (docs/deploy.md, "Monitoring"):
#   */5 * * * * /srv/zelqune/infra/scripts/healthwatch.sh >> /srv/zelqune/infra/monitoring/health.log 2>&1
# Checks free RAM, swap, CPU load, disk, every container (running, healthy, OOM-killed) and the age
# of the last backup. A container that stays unhealthy for two runs in a row is restarted (Docker
# itself only restarts containers that exit). Problems are logged and, when ALERT_WEBHOOK_URL is
# set in infra/.env.production, posted there once when they start and once when they clear
# (Discord, Slack or ntfy webhook). Every run appends one line of numbers to stats.csv for trends.
set -u
cd "$(dirname "$0")/.."
ENV_FILE=.env.production
COMPOSE="docker compose -f docker-compose.prod.yml --env-file $ENV_FILE"
STATE=monitoring
mkdir -p "$STATE"

setting() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-; }
WEBHOOK="$(setting ALERT_WEBHOOK_URL)"
MIN_FREE_MB="${MIN_FREE_MB:-300}"
MAX_SWAP_MB="${MAX_SWAP_MB:-1024}"
MAX_DISK_PCT="${MAX_DISK_PCT:-80}"
MAX_BACKUP_AGE_H="${MAX_BACKUP_AGE_H:-26}"
NOW="$(date '+%Y-%m-%d %H:%M:%S')"
problems=""
add() { problems="${problems}- $1
"; }

# --- server ---
mem_avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
swap_used=$(awk '/SwapTotal/ {t=$2} /SwapFree/ {f=$2} END {print int((t-f)/1024)}' /proc/meminfo)
load5=$(cut -d' ' -f2 /proc/loadavg)
cpus=$(nproc)
disk_pct=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
[ "$mem_avail" -lt "$MIN_FREE_MB" ] && add "RAM low: ${mem_avail} MB available"
[ "$swap_used" -gt "$MAX_SWAP_MB" ] && add "Swap in use: ${swap_used} MB (RAM is short)"
awk -v l="$load5" -v c="$cpus" 'BEGIN {exit !(l > 2*c)}' && add "CPU overloaded: 5-min load $load5 on $cpus vCPU"
[ "$disk_pct" -gt "$MAX_DISK_PCT" ] && add "Disk ${disk_pct}% full"

# --- containers ---
for svc in $($COMPOSE config --services); do
  id=$($COMPOSE ps -q "$svc" 2>/dev/null)
  if [ -z "$id" ]; then add "$svc: not running"; continue; fi
  status=$(docker inspect -f '{{.State.Status}}' "$id")
  health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")
  oom=$(docker inspect -f '{{.State.OOMKilled}}' "$id")
  restarts=$(docker inspect -f '{{.RestartCount}}' "$id")
  last=$(cat "$STATE/restarts-$svc" 2>/dev/null || echo "$restarts")
  echo "$restarts" > "$STATE/restarts-$svc"
  [ "$status" != running ] && add "$svc: $status"
  # Docker keeps OOMKilled set until the container restarts: report each container instance once.
  if [ "$oom" = true ] && [ "$(cat "$STATE/oom-$svc" 2>/dev/null)" != "$id" ]; then
    add "$svc: a process was killed for using too much memory (container limit reached)"
    echo "$id" > "$STATE/oom-$svc"
  fi
  [ "$restarts" -gt "$last" ] && add "$svc: restarted $((restarts - last))x since the last check"
  if [ "$health" = unhealthy ]; then
    if [ -f "$STATE/unhealthy-$svc" ]; then
      add "$svc: unhealthy twice in a row, restarted"
      docker restart "$id" > /dev/null
      rm -f "$STATE/unhealthy-$svc"
    else
      touch "$STATE/unhealthy-$svc"
      add "$svc: unhealthy"
    fi
  else
    rm -f "$STATE/unhealthy-$svc"
  fi
done

# --- backups ---
latest=$(ls -t backups/db-*.dump 2>/dev/null | head -1)
if [ -z "$latest" ]; then
  add "No database backup found in infra/backups"
else
  age_h=$(( ($(date +%s) - $(stat -c %Y "$latest")) / 3600 ))
  [ "$age_h" -gt "$MAX_BACKUP_AGE_H" ] && add "Last database backup is ${age_h} h old ($latest)"
fi

# --- record + alert on change ---
[ -f "$STATE/stats.csv" ] || echo "time,ram_avail_mb,swap_used_mb,load5,disk_pct" > "$STATE/stats.csv"
echo "$NOW,$mem_avail,$swap_used,$load5,$disk_pct" >> "$STATE/stats.csv"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}}' > "$STATE/containers-latest.txt" 2>/dev/null

send() {
  [ -n "$WEBHOOK" ] || return 0
  msg=$(printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | awk '{printf "%s\\n", $0}')
  curl -fsS -m 10 -H 'Content-Type: application/json' \
    -d "{\"content\":\"$msg\",\"text\":\"$msg\"}" "$WEBHOOK" > /dev/null || echo "$NOW alert delivery failed"
}
problems=$(printf '%s' "$problems" | sort)
[ -n "$problems" ] && problems="$problems
"
before=$(cat "$STATE/last-problems" 2>/dev/null)
if [ -n "$problems" ]; then
  printf '%s PROBLEMS\n%s' "$NOW" "$problems"
  [ "$problems" != "$before" ] && send "Zelqune server ($(hostname)) needs attention:
$problems"
  printf '%s' "$problems" > "$STATE/last-problems"
else
  echo "$NOW ok ram=${mem_avail}MB swap=${swap_used}MB load5=$load5 disk=${disk_pct}%"
  [ -n "$before" ] && send "Zelqune server ($(hostname)): all clear again."
  rm -f "$STATE/last-problems"
fi
