<div align="center">

# Bloume Uptime

**Open-source uptime monitoring and beautiful public status pages.**
Single process · Next.js 15 + SQLite · no Redis, no external worker · English & French

<img src="docs/images/dashboard-overview.png" alt="Bloume Uptime dashboard" width="860">

</div>

## Screenshots

> All screenshots use **simulated data** for a fictional company ("Nimbus"). Regenerate them with `scripts/demo/` (see below).

### Public status pages — 5 templates, 3 themes, 3 layouts
<table>
<tr>
<td width="50%"><img src="docs/images/status-light-cards.png" alt="Light cards status page"><br><sub><b>Light · Cards</b> — scheduled maintenance, incidents, 90-day bars</sub></td>
<td width="50%"><img src="docs/images/status-dark-classic.png" alt="Dark classic status page"><br><sub><b>Dark · Classic</b> — pinned incident timeline</sub></td>
</tr>
<tr>
<td><img src="docs/images/status-midnight-compact.png" alt="Midnight compact status page"><br><sub><b>Midnight · Compact</b> — game servers</sub></td>
<td><img src="docs/images/status-mobile.png" alt="Mobile status page" width="260"><br><sub><b>Mobile</b> — fully responsive</sub></td>
</tr>
</table>

### Dashboard
<table>
<tr>
<td width="50%"><img src="docs/images/monitor-detail.png" alt="Monitor detail"><br><sub>Latency chart, 90-day uptime, p95, status history</sub></td>
<td width="50%"><img src="docs/images/dashboard-monitors.png" alt="Monitors list"><br><sub>Monitors with sparklines, filters, bulk actions</sub></td>
</tr>
<tr>
<td><img src="docs/images/new-monitor-presets.png" alt="Monitor presets"><br><sub>One-click presets: website, Minecraft, SSH, databases, cron heartbeat…</sub></td>
<td><img src="docs/images/status-page-templates.png" alt="Status page templates"><br><sub>Status page templates</sub></td>
</tr>
<tr>
<td><img src="docs/images/dashboard-incidents.png" alt="Incidents"><br><sub>Incidents with timeline updates</sub></td>
<td><img src="docs/images/dashboard-notifications.png" alt="Notifications"><br><sub>Discord, Slack, Telegram, ntfy, email, signed webhooks</sub></td>
</tr>
<tr>
<td><img src="docs/images/dashboard-security.png" alt="Security"><br><sub>2FA, sessions, users & roles, audit log</sub></td>
<td><img src="docs/images/command-palette.png" alt="Command palette"><br><sub>Command palette (Ctrl+K)</sub></td>
</tr>
<tr>
<td><img src="docs/images/ai-assistant.png" alt="AI assistant"><br><sub><b>AI assistant</b> — reorganise names/tags/status pages (preview, then apply) and an SRE-style audit. <i>Gemini output is simulated in this screenshot.</i></sub></td>
<td><img src="docs/images/incident-ai-draft.png" alt="Incident drafted with AI"><br><sub><b>Draft with AI</b> — rough notes in, clean public incident message out (simulated output)</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/images/status-world-map.png" alt="Status page with world map"><br><sub><b>Multi-region</b> — remote probes vote by majority and appear on a world map (simulated demo data).</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/images/dashboard-fr.png" alt="French interface"><br><sub>Fully bilingual: the interface switches between English and French</sub></td>
</tr>
</table>

## Features
- **Monitors:** HTTP(S) (method, headers, expected status, keyword, SSL expiry < 14d alert, timeout, retries), TCP port, Ping (ICMP with TCP fallback in containers), Heartbeat/Push.
- **Dashboard:** live KPIs, monitor CRUD, pause/resume, "Test now", latency charts (24h/7d/30d), uptime (24h/7d/30d/90d), error log.
- **Status pages:** multiple pages by slug (`/status/<slug>`), logo, groups, ordering, home-page option, 90-day bar with tooltips, latency sparkline, incident history.
- **Incidents:** minor / major / critical / maintenance, timeline Investigating → Identified → Monitoring → Resolved.
- **Notifications:** Discord (embeds), Slack, HMAC-signed JSON webhook, SMTP email, test button.
- **Security:** bcrypt passwords, HttpOnly + SameSite=Lax sessions, hashed API keys (`bu_live_…`), setup page auto-disabled.
- **Status page templates:** 5 presets, dark/midnight/light themes, classic/compact/cards layouts, accent color, footer, custom CSS, RSS feed.
- **Automation:** optional automatic incidents, per-monitor maintenance mode, status-change history.
- **Notifications:** also Telegram and ntfy.
- **Ops:** command palette (Ctrl+K), config export/import, DB backup, Prometheus metrics (`/api/metrics`), password/email change.
- **Reliability:** consecutive-failure threshold, slow ("degraded") threshold, repeat alerts, per-channel event filters, scheduled maintenance windows.
- **HTTP extras:** forbidden keyword, basic auth, self-signed certificates, redirect control.
- **Security:** TOTP 2FA, session management, audit log, admin / viewer roles.
- **Visitors:** email subscriptions to incidents (uses your first email channel's SMTP), RSS, per-monitor badge, embeddable widget.
- **More checks:** DNS records, JSON path assertions, tags. **Private status pages** (password), maintenance calendar (ICS), Uptime Kuma import.
- **AI assistant (optional, bring your own Gemini key):** reorganises monitors and status pages, audits your setup, drafts incident updates and polishes subscriber emails.
- **Incident response:** AI probable cause on each outage, on-call escalation with acknowledge links, Web Push, SMS / voice (Twilio), PagerDuty, Opsgenie, GitHub issues, Jira, Linear.
- **High availability (optional):** run several instances on PostgreSQL with automatic failover — [guide](docs/deploy/high-availability.md).
- **Live & multi-region:** status pages update in real time (SSE); optional remote probes vote by majority and show per-region results.
- **More monitors:** multi-step API flows, domain expiry (RDAP), DNS, JSON assertions. **TV mode** wall display, PDF SLA reports (monthly email), daily DB backups.
- **Reports:** SLA CSV, weekly email digest.
- **Custom domain:** point a domain to the app and set it on a status page (the `/` route serves that page for that host).
- **i18n:** English and French (auto-detected, switch in the sidebar).
- Configurable retention with daily aggregation (`daily_stats`).

## Deploy
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://github.com/juleszenithcloud-boop/bloume-uptime) &nbsp; Fly.io · Railway · Docker · Coolify · Pterodactyl · Plesk · VPS

Step-by-step guides: **[Render / Fly.io / Railway](docs/deploy/paas.md)** · **[Docker](docs/deploy/docker.md)** · **[Coolify](docs/deploy/coolify.md)** · **[Pterodactyl](docs/deploy/pterodactyl.md)** · **[Plesk](docs/deploy/plesk.md)** · **[VPS (systemd + Nginx/Caddy)](docs/deploy/vps-systemd.md)** · [Domains & HTTPS](docs/deploy/domains-and-proxy.md) · [Operations](docs/operations.md)

## Run locally
```bash
npm install
npm run build && npm start      # or: npm run dev
```
Open http://localhost:3000 — you are redirected to `/setup` to create the admin account.

## Docker / Coolify
```bash
docker compose up -d --build
```
Data persists in `./data` (mounted at `/app/data`). On Coolify, create a Docker Compose app from this repo and keep the volume. The `NET_RAW` capability enables real ICMP ping; without it the TCP fallback is used.

## Pterodactyl
Import `deploy/pterodactyl-egg.json`. The egg installs Node.js deps, builds, and starts on `{{SERVER_PORT}}` (`SERVER_PORT` is read automatically).

## Environment variables
| Variable | Default | Description |
|---|---|---|
| `PORT` / `SERVER_PORT` | `3000` | HTTP port (PORT wins) |
| `DATABASE_PATH` | `./data/bloume-uptime.db` | SQLite file |
| `DATA_RETENTION_DAYS` | `90` | History retention |
| `COOKIE_SECURE` | `false` | Secure flag on session cookie (set `true` behind HTTPS) |

## API
Admin endpoints accept a session cookie or `Authorization: Bearer bu_live_…`.
- `GET|POST /api/monitors`, `GET|PATCH|DELETE /api/monitors/:id`, `POST /api/monitors/:id/test`
- `GET|POST /api/status-pages`, `GET|PUT|DELETE /api/status-pages/:id`
- `GET|POST /api/incidents`, `PATCH|DELETE /api/incidents/:id`
- `GET|POST /api/notifications`, `PATCH|DELETE /api/notifications/:id`, `POST /api/notifications/:id/test`
- `GET|POST /api/api-keys`, `DELETE /api/api-keys/:id`
- Heartbeat: `GET|POST /api/push/:token` (`?status=down&msg=…` to report failure)
- `GET /api/export`, `POST /api/import`, `GET /api/backup`, `GET /api/metrics` (Prometheus), `GET|PUT /api/settings`, `GET /api/system`
- `GET|POST /api/maintenance`, `DELETE /api/maintenance/:id`, `GET /api/reports/sla?month=YYYY-MM`, `GET|POST /api/users`, `GET /api/audit`, `GET|DELETE /api/sessions`
- Public: `GET /api/public/status/:slug/ics` (maintenance calendar), `POST /api/public/unlock`, `GET /api/public/badge/monitor/:id` (SVG), `GET /api/public/widget/:slug` (JS), `POST /api/public/subscribe`, `GET /api/public/status/:slug/feed` (RSS), `GET /api/public/status/:slug`, `GET /api/public/badge/:slug` (SVG), `GET /api/health`

Webhook signature: header `X-Bloume-Signature: sha256=<hex HMAC-SHA256 of body>`.

## Development
`npm test` (Vitest), `npx tsc --noEmit`, `npm run build`, `npm run e2e` (boots a server on a temp DB and runs the user journey).

### Embed the widget
```html
<div id="bloume-status"></div>
<script src="https://YOUR-HOST/api/public/widget/SLUG" async></script>
```

### Email subscriptions
Set `PUBLIC_URL` and add an Email (SMTP) notification channel; subscribers receive incident updates through it. MIT licensed.

Details and how-tos for the newer features: **[docs/features.md](docs/features.md)**.

## AI assistant (Google Gemini)
Optional. Open **Dashboard → AI assistant**, paste your Gemini API key (from Google AI Studio) and pick a model (default `gemini-2.5-flash`).

| Tool | What it does | Applies changes? |
|---|---|---|
| Reorganise everything | Cleans monitor names, adds tags, regroups status pages, writes descriptions | Only after you review and click *Apply* |
| Analyse my setup | SRE-style audit: flapping monitors, missing alerts, risky intervals, coverage gaps | No (read-only report) |
| Draft with AI (Incidents) | Turns rough notes into a title, impact and public message; drafts follow-up updates | Fills the form; you publish |
| AI-written emails | Subscriber incident emails and the weekly digest are phrased by Gemini | Automatic when enabled; falls back to plain text on error |

**Privacy & safety**
- The key is encrypted at rest (AES-256-GCM) with `APP_SECRET`, or an auto-generated `data/.secret`; it is never sent back to the browser. If you restore a backup on another host without that secret, enter the key again.
- When a tool runs, monitor names, hosts / URLs (credentials and query strings removed), tags, uptime stats and incident text are sent to Google's Gemini API. Passwords, headers, tokens and channel configs are never sent. Nothing is sent unless you click a tool or enable *AI-written emails*.
- Model output is validated (known ids only, size limits, enums) and AI emails are plain text with links stripped. Monitor names and error messages are treated as untrusted data in the prompts.

## Regenerate the screenshots
The demo database is filled with simulated data (fictional company, fake endpoints):
```bash
npm i --no-save puppeteer-core
# 1) create the schema once, then stop the app
DATABASE_PATH=./demo.db PORT=3200 npm start      # open /api/health, then Ctrl+C
# 2) seed + run with the scheduler disabled so seeded statuses stay
DATABASE_PATH=./demo.db node scripts/demo/seed-demo.mjs
DATABASE_PATH=./demo.db PORT=3200 BU_DISABLE_ENGINE=true npm start
# 3) capture (point CHROME to a Chrome/Chromium binary)
BASE=http://localhost:3200 CHROME=/usr/bin/google-chrome node scripts/demo/screenshots.mjs
# AI screenshots (Gemini is mocked in the browser, no API key needed)
BASE=http://localhost:3200 CHROME=/usr/bin/google-chrome node scripts/demo/screenshots-ai.mjs
```
Demo login: `demo@nimbus.dev` / `demo-password-123` (only exists in the demo database).
