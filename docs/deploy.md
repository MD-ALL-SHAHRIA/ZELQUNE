# Deploying Zelqune to the VPS

One server runs everything with Docker. Only Caddy is open to the internet (ports 80 and 443);
it gets free HTTPS certificates by itself. Files: `infra/docker-compose.prod.yml`,
`infra/caddy/Caddyfile`, `infra/.env.production.example`, `infra/scripts/` (backup, restore,
restore test, health watchdog).

| Address | What |
|---|---|
| `https://zelqune.com` | Storefront (`www.` redirects here) |
| `https://admin.zelqune.com` | Dashboard |
| `https://api.zelqune.com` | API (gateway) |
| `https://media.zelqune.com` | Product photos (when `STORAGE_DRIVER=local`) |

## 1. Server (once)
Ubuntu 24.04, **4 GB RAM minimum** (2 vCPU, e.g. Azure B2als_v2), 8 GB when orders are steady.
The 4 GB sizing is measured, see [Memory on a 4 GB server](#memory-on-a-4-gb-server). Log in as
root, then:

```sh
apt update && apt upgrade -y
apt install -y docker.io docker-compose-v2 git ufw unattended-upgrades rclone
# Firewall: SSH and web only. Docker-published ports are only Caddy's 80/443.
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw --force enable
adduser --disabled-password deploy && usermod -aG docker deploy
# 2 GB swap: a safety net so a short memory spike slows the server instead of killing a process.
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo 'vm.swappiness=10' > /etc/sysctl.d/99-zelqune.conf && sysctl --system
```
Use SSH keys, not passwords (`PasswordAuthentication no` in `/etc/ssh/sshd_config`).

## 2. DNS (Cloudflare)
Add five **A records** with the server's IP: `@`, `www`, `admin`, `api`, `media`.
Set each to **DNS only (grey cloud)** so Caddy can get its certificates. When the site works over
HTTPS, switch them to Proxied (orange) and set up caching as in [Cloudflare](#cloudflare).

## 3. Code and settings
```sh
su - deploy
git clone https://github.com/MD-ALL-SHAHRIA/ZELQUNE.git /srv/zelqune && cd /srv/zelqune
node infra/scripts/dev-keys.mjs --prod   # creates infra/.env.production with fresh secrets
nano infra/.env.production               # fill the rest: Turnstile keys, owner, bKash/Nagad, email
```
(No Node on the server? Run the key script on your Mac and copy the file over with `scp`.)
Never commit `infra/.env.production`; keep a copy in a password manager. The Mac that builds the
images (step 4) needs the same file, because the storefront bakes its public settings in at build.

## 4. Build on your Mac, start on the server
**Never build on a 4 GB server**: building the images needs 2–3 GB of RAM on top of the running
site. Build on your Mac for the server's processor and send the finished images over SSH:

```sh
# On the Mac, in the repo, with the production infra/.env.production in place:
export RELEASE=$(git rev-parse --short HEAD)
DOCKER_DEFAULT_PLATFORM=linux/amd64 docker compose -f infra/docker-compose.prod.yml \
  --env-file infra/.env.production build
docker save zelqune-backend:$RELEASE zelqune-frontend:$RELEASE zelqune-dashboard:$RELEASE \
  | gzip | ssh deploy@SERVER 'gunzip | docker load'
```
Then on the server (the first time, create the backup and monitoring folders before starting, or
Docker creates `infra/backups` as root when Postgres mounts it and the nightly backup cannot write):
```sh
cd /srv/zelqune && git pull
mkdir -p infra/backups infra/monitoring
export RELEASE=<the same commit>
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production up -d --no-build
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production ps   # all healthy
```
Each service applies its own database migrations at start. Create the owner account once:
```sh
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production \
  run --rm --no-deps --entrypoint node identity-service dist/apps/identity-service/main.js seed
```
Then remove `OWNER_PASSWORD` from `.env.production` (the account exists).

**One-off commands always use `run --rm`, never `exec`**: `exec` starts a second Node process
inside a running service, under that service's memory cap, and the kernel kills it (tested:
the owner seed via `exec` was killed at the 192 MB cap). `run --rm` gives it its own container.

## 5. Backups
```sh
crontab -e   # as deploy, add:
30 3 * * * /srv/zelqune/infra/scripts/backup.sh >> /srv/zelqune/infra/backups/backup.log 2>&1
0 4 * * 0  /srv/zelqune/infra/scripts/restore-test.sh >> /srv/zelqune/infra/backups/restore-test.log 2>&1
```
- **Nightly** (`backup.sh`): database dump + product photos, kept 14 days in `infra/backups/`.
- **Off the server**: a backup on the same disk dies with the server. Set `BACKUP_REMOTE` in
  `.env.production` to an rclone remote (`rclone config`; e.g. a Cloudflare R2 bucket, free up to
  10 GB, needs the owner's sign-up) and every nightly backup is copied there too. Until then, copy
  the folder to your Mac regularly: `scp -r deploy@SERVER:/srv/zelqune/infra/backups .`
- **Weekly proof** (`restore-test.sh`): restores the newest dump into a throwaway Postgres
  container with no network (the live database is not touched) and checks that every live table
  is there. A failure is written to the log and reported by the watchdog.

**Restore** (stops every app, restores, starts them again):
```sh
infra/scripts/restore.sh infra/backups/db-YYYYMMDD-HHMMSS.dump
```
Tested with a seeded database of 2.3 GB (20,000 orders, 2 million analytics events, 71 tables):
backup 77 s (823 MB dump); restore test 68 s (5.06 million rows); full restore after deleting
300 orders: 101 s, every order back, all 15 containers healthy 133 s after starting.

## 6. Update and roll back
Build and send the new images from the Mac as in step 4, then on the server:
```sh
git pull && export RELEASE=<new commit>
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production up -d --no-build
```
Roll back: `export RELEASE=<previous tag>` (see `docker images`) and run the same `up -d
--no-build`. Migrations are additive (new columns are nullable), so older code runs on a newer
database. Downtime per update is a few seconds per container. Remove images older than the last
two releases now and then (`docker image prune`), so the disk does not fill.

## 7. Check after every deploy
- `https://zelqune.com/en`, `https://admin.zelqune.com`, `https://api.zelqune.com/health` load
  with a padlock.
- `https://api.zelqune.com/docs` returns 404 (API docs are off in production).
- Place a test COD order, see it in the dashboard, cancel it.
- `docker compose ... logs --tail 50 gateway` shows no errors.
- Caching: `curl -sI https://admin.zelqune.com/login | grep -i cache-control` says `no-store`;
  `curl -sI 'https://zelqune.com/_next/image?url=%2Fimages%2Fhero%2Fmoon-v2.webp&w=640&q=75'`
  says `public, max-age=2592000` and, behind Cloudflare, `cf-cache-status: HIT` on the second try.

## Memory on a 4 GB server
Measured with the production images, all 15 containers running, on a database seeded with a busy
year (2.3 GB: 20,000 orders, 45,000 order lines, 8,000 customers, 2 million analytics events),
under mixed load (storefront pages, photo resizing, public API, admin reports):

| | Idle | Peak under load | Cap (`mem_limit`) |
|---|---|---|---|
| 8 services | 55–110 MB each | 83–136 MB each | 192 MB each (Node heap 128 MB) |
| Gateway | 45 MB | 70 MB | 256 MB (heap 160 MB) |
| Storefront | 45 MB | 367 MB resizing 731 photo sizes, 40 at a time | 768 MB (heap 384 MB) |
| Dashboard | 30 MB | 55 MB | 192 MB (heap 128 MB) |
| Postgres | 55 MB | 594 MB, of which 48 MB its own and the rest reusable disk cache | 640 MB |
| RabbitMQ | 120 MB | 196 MB | 384 MB (memory alarm at 256 MB) |
| Redis | 4 MB | 7 MB | 96 MB (`maxmemory` 48 MB) |
| Caddy | — | 59 MB | 128 MB |
| **All** | **≈ 0.9 GB** | **≈ 2.0 GB** | |

Ubuntu and Docker add about 0.4 GB, so a busy 4 GB server stays near 2.4 GB with room to spare.
The storefront's figure was corrected on 2026-12-22: in production a crawler asking for many sizes of
20+ megapixel stock photos ran it past its cap 9 times in two days. Photos are now at most 2048 px at
the source and resized one thread at a time (frontend/next.config.ts); keep both when adding photos.
Postgres used at most 26 of its 100 connections (8 services × a pool of up to 10).

**When something runs out of memory**, only that container is affected:
- Every container has a hard cap. A leak or spike stops at its own cap; the kernel kills that
  container's process, `restart: unless-stopped` brings it back, and nothing else notices
  (tested: a runaway process in the analytics container was killed at 192 MB; no other container
  restarted).
- Node's heap cap sits below the container cap, so V8 collects garbage harder before the kernel
  has to step in. Photo resizing uses memory outside the heap, hence the storefront's larger cap.
- App containers get no swap (fail fast and restart); the stateful ones may swap a little.
- If the whole server ever ran short, `oom_score_adj` makes the kernel pick a stateless app first
  (+300) and spare Postgres (−800), RabbitMQ, Redis and Caddy (−500). The 2 GB swap file gives
  room before that happens.
- A container that stays unhealthy is restarted by the watchdog (Docker itself only restarts
  containers that exit), and every kill or restart is reported (see [Monitoring](#monitoring)).

On an 8 GB server, raise the caps with the `MEM_*`, `HEAP_*_MB` and `PG_*` settings in
`.env.production` (defaults are in the compose file); nothing else changes.

## Cloudflare
After HTTPS works with grey clouds (step 2):
1. Turn on the proxy (orange cloud) for all five records.
2. **SSL/TLS → Overview: Full (strict)**. Caddy's certificates stay valid behind Cloudflare.
3. Cloudflare is now a second proxy hop: set `TRUST_PROXY: '2'` for the gateway in the compose
   file (client IPs drive rate limits) and restart it.
4. **Caching → Configuration**: caching level Standard, browser cache TTL "Respect existing
   headers". Never turn on "Cache Everything" for the storefront or admin pages.
5. **Caching → Cache Rules** (free plan):
   - *Resized photos*: hostname equals `zelqune.com` and URI path starts with `/_next/image` →
     Eligible for cache, edge TTL "Use cache-control header". Each photo is then resized once and
     served from Cloudflare afterwards (Cloudflare does not cache URLs without a file extension by
     default). The storefront sends only WebP, so one cached copy suits every browser.
   - *Never cache private hosts*: hostname is in `admin.zelqune.com`, `api.zelqune.com` →
     Bypass cache.

What the server sends (checked through Caddy): every admin page and every API answer except the
public catalog says `no-store`. That includes `/v1/admin/orders.csv`, which the gateway sends with
no cache header at all, and which Cloudflare would otherwise cache by its `.csv` extension. Hashed
build files (`/_next/static/*`) are `immutable`, resized photos `public, max-age=2592000`, the
public catalog API `public, max-age=30`, and uploaded photos on `media.` a year (`immutable`).

## Monitoring
- **Watchdog** (`infra/scripts/healthwatch.sh`, every 5 minutes):
  ```sh
  */5 * * * * /srv/zelqune/infra/scripts/healthwatch.sh >> /srv/zelqune/infra/monitoring/health.log 2>&1
  ```
  Checks free RAM (< 300 MB), swap in use (> 1 GB), CPU load (5-minute load above 2 × vCPUs),
  disk (> 80 %), every container (running, healthy, killed for memory, restarted) and the age of
  the last backup (> 26 h). It restarts a container that is unhealthy on two runs in a row. It
  posts each new problem, and the all-clear, to `ALERT_WEBHOOK_URL` (a Discord or Slack webhook,
  or an ntfy topic URL) when that is set, and appends one line of numbers to
  `infra/monitoring/stats.csv` for trends (`containers-latest.txt` holds the last per-container
  snapshot). Tested: it found an unhealthy service, restarted it on the next run, reported a
  memory kill once (not on every run), and delivered both alerts to a test webhook.
- **CPU credits**: B-series VMs run on credits. In the Azure portal, add metric alerts on the VM
  for "CPU Credits Remaining" below 30 and "Percentage CPU" above 80 % for 15 minutes (pennies a
  month, needs the owner's approval).
- **Uptime from outside** (free, needs your sign-up): UptimeRobot or Better Stack checking
  `https://zelqune.com/en` and `https://api.zelqune.com/health` every 5 minutes.
- **Errors**: container logs are JSON and rotated (5 × 20 MB per container). Sentry's free plan
  can be added later (needs approval).

## Known limits (follow-ups)
- The admin dashboard's visitor counts use `count(DISTINCT session_id)` over the analytics events
  of the period. On 2 million events in one month it took 12 s and hit the gateway's 5 s timeout
  (Postgres memory was not the cause: 16× more `work_mem` did not help). A small shop's month is
  far below that; an index on `occurred_at` and a daily summary table will fix it before it
  matters.
- A query keeps running after the gateway gives up on it (RPC timeout). A per-role
  `statement_timeout` would stop such leftovers from holding a service's connections.
