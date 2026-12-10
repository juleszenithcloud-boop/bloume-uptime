# Deploy on Pterodactyl

The repository ships an egg: [`deploy/pterodactyl-egg.json`](../../deploy/pterodactyl-egg.json) (format `PTDL_v2`).

## 1. Import the egg (admin)
1. Admin area → **Nests** → pick (or create) a nest, e.g. *Software*.
2. **Import Egg** → upload `pterodactyl-egg.json` → associate it with the nest.

## 2. Create the server
1. **Servers → Create New**.
2. Choose the *Bloume Uptime* egg. Docker image: `Node.js 22`.
3. Allocate **one port** (the primary allocation). The app listens on `{{SERVER_PORT}}` automatically.
4. Resources: 512 MB RAM and 1 GB disk are plenty for dozens of monitors.
5. Egg variables:

   | Variable | Default | Meaning |
   |---|---|---|
   | `REPO_URL` | `https://github.com/juleszenithcloud-boop/bloume-uptime.git` | Where to clone from (use your fork if you have one) |
   | `DATA_RETENTION_DAYS` | `90` | History kept |
   | `COOKIE_SECURE` | `false` | Set `true` if you serve it through HTTPS |

6. Create. The install script clones the repository, runs `npm ci` and `npm run build` (takes a few minutes).

## 3. Start
Press **Start**. The console shows `monitor engine started` when ready. Open `http://NODE_IP:PORT` → **/setup**.

## HTTPS
Panels don't terminate TLS for your allocation. Point a reverse proxy (Nginx, Caddy, Cloudflare Tunnel) at `NODE_IP:PORT` — see [Domains](domains-and-proxy.md) — then set `COOKIE_SECURE=true`.

## Updating
Stop the server → **Settings → Reinstall Server** (the data folder `data/` is kept because the install script only runs `git pull`). Or open the file manager, run `git pull` through the console if your egg allows it, then restart.

## Notes
- Ping monitors use the container's `ping` binary when present, else a TCP fallback (set a port on the monitor).
- Back up `data/bloume-uptime.db` from the file manager or *Settings → Download DB backup* inside the app.
- If the install fails on a very old panel/Wings, make sure the install container image can reach GitHub and npm.
