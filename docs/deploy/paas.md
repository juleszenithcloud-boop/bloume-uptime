# One-click / PaaS deployments (Render, Fly.io, Railway)

Bloume Uptime stores everything in **one SQLite file**, so the platform must give you a **persistent volume** mounted at `/app/data` and run **one instance only**. The container fixes the volume ownership at start-up (`docker-entrypoint.sh`), so root-owned volumes work.

## Render
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://github.com/juleszenithcloud-boop/bloume-uptime)
Use **New → Blueprint** and select this repository (it contains [`render.yaml`](../../render.yaml): Docker runtime, 1 GB disk at `/app/data`, health check `/api/health`). A persistent disk needs a paid instance type. Then open the `onrender.com` URL → **/setup**. Set `PUBLIC_URL` to your final URL.

## Fly.io
```bash
git clone https://github.com/juleszenithcloud-boop/bloume-uptime.git && cd bloume-uptime
fly launch --copy-config --no-deploy      # pick your app name / region
fly volumes create bloume_data --size 1   # same region as the app
fly deploy
```
Keep a single machine (`fly scale count 1`): SQLite cannot be shared between machines. [`fly.toml`](../../fly.toml) is included.

## Railway
1. **New Project → Deploy from GitHub repo** and pick the repository ([`railway.json`](../../railway.json) selects the Dockerfile and the health check).
2. In the service: **Settings → Volumes → Add volume**, mount path `/app/data`.
3. **Variables:** `COOKIE_SECURE=true`, `PUBLIC_URL=https://your-domain`. Generate a domain, open it → **/setup**.

## Not suitable
Platforms without persistent disks for web services (DigitalOcean App Platform, Heroku, Vercel, Netlify, Cloud Run) would lose your data on every deploy or run several instances: use a VPS, Docker, Coolify, Fly.io, Render or Railway instead.

> These recipes follow each platform's documented format but were not run on the platforms themselves.
