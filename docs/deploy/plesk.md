# Deploy on Plesk

Two ways. **Docker** is the most reliable; the Node.js extension works if your Plesk provides it.

## Option A — Docker extension (recommended)

Requirements: Plesk Obsidian with the **Docker** extension installed (VPS / dedicated server).

1. SSH to the server, build the image once:
   ```bash
   git clone https://github.com/juleszenithcloud-boop/bloume-uptime.git /opt/bloume-uptime
   cd /opt/bloume-uptime && docker build -t bloume-uptime .
   mkdir -p /opt/bloume-data && chown -R 1000:1000 /opt/bloume-data
   ```
2. Plesk → **Docker** → *Images* → find `bloume-uptime` → **Run**.
3. Container settings:
   - **Port mapping:** *Automatic* → note the host port, or set manual `3000 → 3000` bound to `127.0.0.1`.
   - **Volume mapping:** `/opt/bloume-data` → `/app/data`.
   - **Environment variables:** `COOKIE_SECURE=true`, `PUBLIC_URL=https://status.example.com`.
   - **Restart policy:** *Always*.
4. **Domains → your domain → Docker Proxy Rules** → *Add Rule*: URL `/` → container `bloume-uptime`, port `3000`.
5. **Domains → your domain → SSL/TLS Certificates** → *Let's Encrypt* → issue, tick *Redirect from HTTP to HTTPS*.
6. Open the domain → **/setup**.

## Option B — Node.js extension

1. Domains → your domain → **Node.js**. Enable it and choose **Node.js 22** (or the newest ≥ 20).
2. Upload / clone the project into the domain's *Application Root* (Git extension: repository `https://github.com/juleszenithcloud-boop/bloume-uptime.git`, branch `main`).
3. In the Node.js panel set:
   - *Application mode:* `production`
   - *Application startup file:* `scripts/start.mjs`
   - *Custom environment variables:* `COOKIE_SECURE=true`, `PUBLIC_URL=https://your.domain`
4. Click **NPM install**, then run the build from *Run script* (`build`) or SSH: `npm run build`.
5. Click **Restart App**.

> The app must listen on the port given by `PORT` (the start script handles `PORT` and `SERVER_PORT`). If your Plesk runs apps through Passenger and the app does not answer, use Option A or the [systemd + Nginx guide](vps-systemd.md) and add an *Apache & nginx → Additional nginx directives* proxy:
> ```nginx
> location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header X-Forwarded-Proto $scheme; }
> ```

## Notes
- SQLite file lives in `data/` — include it in your Plesk backups (*Tools & Settings → Backup Manager*) or use the in-app backup.
- Shared hosting without shell/Node.js access cannot run the app: use a VPS.
