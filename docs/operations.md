# Operations

## Environment variables
| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port (takes precedence) |
| `SERVER_PORT` | – | Used when `PORT` is unset (Pterodactyl) |
| `HOSTNAME` | `0.0.0.0` | Bind address (`127.0.0.1` behind a local proxy) |
| `DATABASE_PATH` | `./data/bloume-uptime.db` | SQLite file |
| `DATA_RETENTION_DAYS` | `90` | Raw checks and daily stats older than this are deleted |
| `COOKIE_SECURE` | `false` | `true` when served over HTTPS |
| `BU_DISABLE_ENGINE` | `false` | `true` stops the check scheduler (demo data / read-only copies) |
| `APP_SECRET` | auto (`data/.secret`) | Secret used to encrypt stored credentials (Gemini key). Set it explicitly for multi-instance / stateless deployments |
| `AUTO_BACKUP` | `true` | `false` disables the daily SQLite copy in `data/backups/` |
| `BACKUP_KEEP_DAYS` | `7` | Number of daily backups kept |
| `PUBLIC_URL` | `http://localhost:3000` | Used in subscriber emails |

## Backups
- In the app: **Settings → Data → Download DB backup** (consistent SQLite snapshot) and **Export config (JSON)** (monitors + status pages, no secrets).
- On disk: copy `data/bloume-uptime.db` (stop the app first, or copy together with the `-wal` and `-shm` files).
- Restore: stop the app, replace the file, start the app.
- Migrating config to a new instance: **Import config** on the new instance.

## Updating
Pull the new code / image and restart. Schema changes are applied automatically at startup (additive migrations).

## Email (incident subscribers, digest, alerts)
Add a **Notifications → Email (SMTP)** channel (host, port, user, password, from, to). The first enabled email channel is used to mail subscribers and the weekly digest. Port 465 uses TLS directly; port 587 uses STARTTLS.

## Monitoring the monitor
- `GET /api/health` → `{"status":"ok"}` (use it for uptime checks or Docker health checks).
- `GET /api/metrics` with an API key → Prometheus metrics.
- Heartbeat monitors can watch your own cron jobs: `curl -fsS https://host/api/push/TOKEN`.

## Troubleshooting
| Symptom | Fix |
|---|---|
| Redirected to `/setup` again | The database file is new/empty: check the volume / `DATABASE_PATH` |
| Cannot stay logged in | `COOKIE_SECURE=true` while using plain HTTP (or the reverse) |
| `EACCES` on `/app/data` | `chown -R 1000:1000 data` (Docker bind mounts) |
| Ping always down in a container | Add `--cap-add NET_RAW`, or set a TCP port on the monitor |
| `better-sqlite3` build errors | Install `build-essential python3`, use Node 20/22 |
| Rate limited at login | 8 attempts per minute per IP; wait one minute |
