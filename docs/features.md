# Features guide

## Remote probes (multi-region)
1. **Dashboard â†’ Probes â†’ Add probe**, give it a name and a region label (e.g. *Frankfurt*). Copy the token (shown once).
2. On a server in that region (Node.js 18+, no dependencies):
   ```bash
   curl -fsSLO https://YOUR-HOST/probe.mjs
   HUB_URL=https://YOUR-HOST PROBE_TOKEN=bu_probe_xxx node probe.mjs      # run it with systemd / pm2 / Docker
   ```
3. Edit a monitor (HTTP, TCP, ping or DNS) and tick **Check from all locations**.

How it works: the hub's own check and each probe's result are *votes*. The monitor is **DOWN only if most locations fail**; if a minority fails it is **Degraded** ("Failing from Frankfurt"). Status pages show one chip per region. Probes only test reachability: **headers, basic-auth credentials and request bodies are never sent to probes**. Votes older than 3 intervals (min 3 min) are ignored.

## On-call escalation & acknowledge
**Notifications â†’ Escalation policy**: all enabled channels are alerted immediately; then, if nobody acknowledged the outage after *N* minutes, the next channel is notified (e.g. 10 min â†’ SMS, 30 min â†’ phone call). Alerts include an *Acknowledge* link (set `PUBLIC_URL`), and **Overview â†’ Open alerts** has an *Acknowledge* button. Recovery closes the alert.

## Channels
| Channel | Needs | Behaviour |
|---|---|---|
| Web Push | HTTPS (or localhost) | **Notifications â†’ Push notifications â†’ Enable on this device**; VAPID keys are generated automatically |
| SMS / Voice call (Twilio) | Account SID, Auth Token, from/to numbers | Voice reads the message out loud |
| PagerDuty | Events API v2 routing key | trigger on down, resolve on recovery (dedup key per monitor) |
| Opsgenie | API key (`region`: `us`/`eu`) | create on down, close on recovery |
| GitHub issues | token with *Issues: write*, `owner/repo` | opens an issue on down, comments and closes it on recovery |
| Jira Cloud | domain, account email, API token, project key | creates an issue on down; on recovery comments and moves it to a *Done* status |
| Linear | API key, team key or ID | creates an issue (high priority) on down; on recovery comments and moves it to a *completed* state |

Each channel has its own event filter (down / recovery / SSL). The **Test** button of PagerDuty sends a low-severity event; the GitHub, Jira and Linear tests only check access to the repository, project or team.

## Monitors
- **Multi-step API flow**: JSON list of steps (`url`, `method`, `headers`, `body`, `expectStatus`, `extract`, `assert`). Values extracted with a JSON path are reused as `{{name}}`:
  ```json
  [
    {"name":"login","method":"POST","url":"https://api.example.com/login","headers":{"content-type":"application/json"},"body":"{\"user\":\"demo\",\"pass\":\"demo\"}","extract":{"token":"data.token"}},
    {"name":"profile","url":"https://api.example.com/me","headers":{"authorization":"Bearer {{token}}"},"assert":{"path":"user.name","equals":"demo"}}
  ]
  ```
  This is an HTTP-level scenario (no headless browser).
- **Domain expiry**: RDAP lookup (via rdap.org) â€” the monitor goes DOWN when fewer than *N* days remain (default 30). Use an interval of 24 h.
- **DNS**, **JSON assertions**, **keyword / forbidden keyword**, **slow threshold**, **consecutive failures** â€” see the monitor form.

## Live status pages
Pages subscribe to `/api/public/status/<slug>/stream` (server-sent events). The checked monitor flashes and data refreshes within ~0.5 s. Behind a reverse proxy, disable response buffering for that path (the app sends `X-Accel-Buffering: no`).

## TV mode
**Settings â†’ TV mode â†’ Enable**: a secret read-only wall display at `/tv/<token>` (auto-refresh, problems first, no login needed). Regenerate or disable the link at any time.

## Reports
- **Settings â†’ Reports & branding**: brand name and a PNG/JPEG logo URL (https) appear in the PDF.
- **Download PDF report** or enable the **monthly PDF report** (emailed on the 1st to your email channels). CSV export is still available.

## Automatic backups
Once a day the app writes a consistent SQLite copy to `data/backups/bloume-YYYY-MM-DD.db` and keeps the last 7 (`BACKUP_KEEP_DAYS`, disable with `AUTO_BACKUP=false`). Copy that folder off-site for real disaster recovery.

## AI probable cause
**AI assistant â†’ Probable cause on every outage** (needs a Gemini key). On each outage Gemini correlates the failing monitor with the others and the error type; the result is added to the alert and the status history. The alert waits up to ~12 s for it and is sent without it on failure. **Explain this outage** on a monitor page does it on demand.
