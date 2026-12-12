# Bloume Uptime documentation

| Guide | When to use it |
|---|---|
| [Docker / Docker Compose](deploy/docker.md) | Any VPS or home server with Docker (also Portainer) |
| [Render / Fly.io / Railway](deploy/paas.md) | One-click / managed platforms with a persistent volume |
| [High availability](deploy/high-availability.md) | PostgreSQL, several instances, failover |
| [Coolify](deploy/coolify.md) | Self-hosted PaaS, one-click redeploys |
| [Pterodactyl](deploy/pterodactyl.md) | Game-hosting panels (egg included) |
| [Plesk](deploy/plesk.md) | Shared / VPS hosting managed with Plesk |
| [VPS without Docker](deploy/vps-systemd.md) | Node.js + systemd + Nginx or Caddy |
| [Domains, HTTPS & reverse proxy](deploy/domains-and-proxy.md) | Custom domain per status page, Cloudflare, cookies |
| [Features guide](features.md) | Probes, escalation, push, Twilio, PagerDuty, flows, TV mode… |
| [Operations](operations.md) | Backups, upgrades, environment variables, troubleshooting |

> **Honest status:** the app itself is covered by unit tests and an end-to-end API test (`npm run e2e`).
> The deployment recipes below follow each platform's documented behaviour but were written without
> access to those platforms, so treat them as a solid starting point and open an issue if a step is off.

Repository: https://github.com/juleszenithcloud-boop/bloume-uptime
