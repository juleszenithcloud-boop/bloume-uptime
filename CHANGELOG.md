# Changelog

## 1.14.0

- Accounts: single-use invitation links, editor role (manages monitors, pages, incidents and maintenance, and sees monitor credentials), OpenID Connect sign-in for existing accounts, read-only API keys, audit log filter.
- Operations: daily SQLite backup to S3-compatible storage (see .env.example), script to migrate from SQLite to PostgreSQL (scripts/migrate-to-postgres.mjs).

## 1.13.0

- Analytics page: availability objectives and error budget, MTTR and MTBF, least stable monitors, latency comparison and trend, failure heatmap, custom period, CSV export.

## 1.12.0

- New monitor types: SMTP, IMAP, UDP, WebSocket, gRPC health, PostgreSQL query, Redis, Minecraft and Source player counts, Docker container (mount the Docker socket, or set DOCKER_SOCKET).
- Monitor dependencies, certificate and content change alerts, security header check.
- Uptime Kuma import now converts SMTP and Docker monitors.

## 1.11.0

- New channels: Microsoft Teams, Mattermost, Google Chat, Gotify, Pushover, Matrix; optional access token for ntfy.
- Per-channel rules: monitors, tags, quiet hours, message template.
- On-call rotation, grouping of simultaneous outages, slow-response alert, retries and delivery history.

## 1.10.0

- Status pages: logo and favicon upload, announcement banner, collapsible groups, footer links, choice of public metrics (uptime, bars, response times), share image, duplication.
- Visitors: monthly incident history, a link per incident, language switch, local time zone, subscription to selected services, Atom feed.

## 1.9.0

- Incidents: templates, search, status filter, duration, post-mortem, CSV and Markdown export, linked monitors, preview before publishing, editing of published updates, creation from a failing monitor.
- Maintenance: daily, weekly and monthly repeats, month calendar, email notice to subscribers beforehand, duplication, calendar (iCal) link on status pages.
- PostgreSQL: columns added by new versions are now created on existing databases.

## 1.8.0
- Monitor list: sorting, tag and status filters with counts, bulk test and tagging, CSV export, keyboard shortcuts, quick pause and copy.
- Monitor form: test before saving. Monitor page: open the address, export checks, downtime minutes.

## 1.7.1
- Missing French translations (navigation, monitor presets and detail page, TV mode, settings).
- Patched PostCSS (bundled by Next) through an npm override; `npm audit` reports no vulnerabilities.

## 1.7.0
- **High availability with PostgreSQL** (optional): `DATABASE_URL`, lease-based leader election with failover, `docker-compose.ha.yml`. SQLite stays the default.

## 1.6.0
- **Jira Cloud and Linear** channels: an issue is opened when a monitor goes down and resolved (commented + moved to Done) on recovery.

## 1.5.2
- **World map** of check locations on status pages (dot-matrix SVG, no external data); city presets for probes and the main server.

## 1.5.1
- **Status page design editor** with a live preview: corners, font, header alignment, logo size/shape, background colour, hide title (kept on export/import and AI reorganisation).

## 1.5.0
- **AI probable cause** on every outage (correlates the failing monitor with the rest of the fleet) in alerts and status history, plus an "Explain this outage" button.
- **Live status pages** (server-sent events): checks appear instantly, with a "Live" indicator.
- **Web Push notifications** (PWA service worker, VAPID keys generated automatically).
- **On-call escalation** with acknowledge links and an "Open alerts" panel; new channels: **SMS and voice calls (Twilio)**, **PagerDuty**, **Opsgenie**, **GitHub issues** (opened on down, closed on recovery).
- **Remote probes** (single-file agent `probe.mjs`) with **majority voting** across locations and per-region results on status pages.
- **Multi-step API flows** (login → call → assert, with value extraction) and **domain expiry** monitors (RDAP).
- **PDF SLA reports** with your branding, optional **monthly email**; **TV mode** wall display; **daily automatic DB backups**.
- Deploy files for **Render, Fly.io and Railway**; the Docker image now fixes volume ownership itself.

## 1.4.0
- **AI assistant (Google Gemini)**: bring your own API key (Settings → AI assistant). *Reorganise everything* (clean names, tags, regrouped status pages — reviewed before applying), *Analyse my setup* (SRE-style audit), incident / update drafting from rough notes, optional AI-written subscriber emails and weekly digest.
- Credentials are encrypted at rest (AES-256-GCM, key from `APP_SECRET` or `data/.secret`) and never returned to the browser; prompts never contain credentials, headers, tokens or query strings; model output is validated and previewed before it changes anything.

## 1.3.0
- New monitor checks: **DNS record** (A/AAAA/CNAME/MX/TXT/NS with expected value) and **JSON assertions** (`data.status` = `ok`) on HTTP monitors. Monitor **tags** with search.
- **Password-protected status pages** (JSON, RSS, ICS and badges are protected too), **calendar (ICS) feed** of scheduled maintenance.
- **Uptime Kuma import** (v1 backup `monitorList`) via Settings → Import config.
- Security: viewers can no longer read secrets — DB backup, config export, notification channels, API keys are admin-only; push tokens, basic-auth credentials and headers are hidden from viewers. Viewer UI hides write actions.
- API error messages are translated (FR/EN).

## 1.2.0
- Alerting: per-channel event filters, repeat reminders while down, "N consecutive failures before DOWN", slow threshold ("degraded" status).
- HTTP checks: forbidden keyword, basic auth, accept self-signed certificates, follow-redirect toggle.
- Scheduled maintenance windows (status page notice, checks paused), custom domain per status page.
- Security: TOTP two-factor auth, active sessions list/revoke, audit log, multi-user with admin / viewer roles.
- Email subscriptions to incidents, SLA report (CSV), weekly digest, per-monitor SVG badge, embeddable widget.
- French / English interface. API smoke E2E (`npm run e2e`), Docker image publish workflow.

## 1.1.0
- Status page templates (Classic, SaaS, Game servers, Minimal, Infrastructure), themes (dark/midnight/light), layouts (classic/compact/cards), accent color, footer, custom CSS, RSS feed, auto-refresh.
- Automatic incidents (opt-in), status-change history, maintenance mode per monitor.
- Telegram and ntfy notification channels.
- Export / import configuration, database backup, Prometheus `/api/metrics`, account settings, system info.
- Dashboard: command palette (Ctrl+K), theme switcher, bulk actions, monitor presets, duplicate, latency stats, interactive chart.

## 1.0.0
- Initial release: HTTP/TCP/ping/heartbeat monitors, dashboard, status pages, incidents, notifications.
