# Deploy with Docker

Bloume Uptime is a **single container** (Next.js + SQLite). No Redis, no worker.

## Option A — Docker Compose (recommended)

```bash
git clone https://github.com/juleszenithcloud-boop/bloume-uptime.git
cd bloume-uptime
mkdir -p data && sudo chown -R 1000:1000 data   # the container runs as the non-root "node" user (uid 1000)
docker compose up -d --build
```

Open `http://SERVER_IP:3000` → you are redirected to **/setup** to create the admin account.

Useful variables (put them in a `.env` file next to `docker-compose.yml`):

```env
PORT=3000                 # host port
DATA_RETENTION_DAYS=90
COOKIE_SECURE=true        # when served over HTTPS
PUBLIC_URL=https://status.example.com
```

## Option B — plain `docker run`

```bash
docker build -t bloume-uptime .
docker run -d --name bloume-uptime --restart unless-stopped \
  -p 3000:3000 -v bloume-data:/app/data --cap-add NET_RAW \
  -e COOKIE_SECURE=true -e PUBLIC_URL=https://status.example.com \
  bloume-uptime
```

A **named volume** (`bloume-data`) avoids the uid/permission issue of bind mounts.

## Option C — Portainer

*Stacks → Add stack → Repository*, repository URL `https://github.com/juleszenithcloud-boop/bloume-uptime`, compose path `docker-compose.yml`, then deploy.
Set the variables above under *Environment variables*.

## Notes

- **Ping monitors:** real ICMP needs the `NET_RAW` capability (already in the compose file). Without it the app falls back to a TCP connect on the port you set (or 443/80).
- **Health check:** the image checks `/api/health` every 30 s.
- **Data:** everything is in `/app/data/bloume-uptime.db` (SQLite, WAL mode). See [Operations](../operations.md) for backups.
- **HTTPS:** put a reverse proxy in front — see [Domains, HTTPS & reverse proxy](domains-and-proxy.md).
- **Update:** `git pull && docker compose up -d --build`.
