# High availability (PostgreSQL)

By default Bloume Uptime runs as **one process with SQLite** — keep it unless you need failover. With `DATABASE_URL` set to PostgreSQL, **several instances** can share one database.

## How it works
- One instance is the **leader** (lease in the database, renewed every 5 s, expires after 20 s). Only the leader runs checks, escalations, digests and housekeeping.
- Every instance serves the dashboard, API, status pages, heartbeats and probe reports.
- If the leader dies, a follower takes over in about **20–30 s**. Checks are paused during that gap.
- `GET /api/health` returns `database`, `instance` and `leader`.
- Live status pages poll the database every 2 s (on SQLite they are pushed from memory).
- Settings changed on one instance reach the others within ~5 s.

## Quick start (Docker Compose)
```bash
export APP_SECRET=$(openssl rand -hex 32)
export POSTGRES_PASSWORD=$(openssl rand -hex 16)
docker compose -f docker-compose.ha.yml up -d --build
```
Open `http://<host>:3000/setup`. Keep both values somewhere safe (for example in a `.env` file next to the compose file): losing `APP_SECRET` makes stored keys unreadable.

On a single host this protects against an application crash or restart, **not** against losing the host. For that, run instances on separate machines against a managed/replicated PostgreSQL and put your load balancer in front.

## Your own infrastructure
| Variable | Note |
|---|---|
| `DATABASE_URL` | `postgres://user:pass@host:5432/db` (add `?sslmode=require` for managed databases) |
| `APP_SECRET` | **Required, identical on all instances** (encrypts the Gemini and push keys) |
| `PG_POOL_MAX` | Connections per instance (default 10) |

The schema is created automatically; instances wait up to a minute for the database at start-up. Keep server clocks synchronised (NTP): the lease relies on them.

## Differences from SQLite mode
- No automatic daily backup and no database download: use `pg_dump` or your provider's backups.
- Login and AI rate limits are counted per instance.
- **There is no automatic SQLite → PostgreSQL migration.** Use *Settings → Export* and *Import* to move monitors and status pages; history, users and notification channels are not carried over.

## Testing
`npm run build && npm run test:ha` starts two instances against one PostgreSQL and checks leader election, failover, shared sessions and live updates. CI runs it against a real PostgreSQL server.
