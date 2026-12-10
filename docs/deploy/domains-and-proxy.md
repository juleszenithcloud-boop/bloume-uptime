# Domains, HTTPS & reverse proxy

## Admin + public pages on one domain
Point a DNS **A/AAAA** (or CNAME) record at your server / platform and terminate TLS in your proxy (Coolify, Caddy, Nginx, Plesk…). Then set:

```env
COOKIE_SECURE=true
PUBLIC_URL=https://status.example.com
```

`COOKIE_SECURE=true` adds the `Secure` flag to the session cookie. Do **not** set it when you browse over plain `http://` — you could not stay logged in.

## A different domain for a status page
1. Add the domain to your proxy/platform and make it reach the app (same upstream as the admin).
2. In **Dashboard → Status pages → Edit**, set **Custom domain** to `status.customer.com`.
3. Visiting `https://status.customer.com/` now shows that page. (`/dashboard` is still reachable on every domain you route to the app — restrict it in your proxy if you want, e.g. allow `/dashboard` and `/api/` only from your own host.)

## Headers your proxy must forward
| Header | Why |
|---|---|
| `Host` | custom-domain routing, same-origin check on admin writes |
| `X-Forwarded-For` | login / subscribe rate limiting uses the client IP |
| `X-Forwarded-Proto` | informational |

## Cloudflare
- Proxy (orange cloud) works; keep SSL mode *Full (strict)*.
- Cloudflare Tunnel: `cloudflared tunnel --url http://localhost:3000`, or map a hostname to `http://localhost:3000` in the Zero Trust dashboard.

## Embedding
```html
<div id="bloume-status"></div>
<script src="https://status.example.com/api/public/widget/SLUG" async></script>
```
Status badge: `https://status.example.com/api/public/badge/SLUG` — per monitor: `/api/public/badge/monitor/MONITOR_ID`.
