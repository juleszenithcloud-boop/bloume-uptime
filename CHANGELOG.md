# Changelog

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
