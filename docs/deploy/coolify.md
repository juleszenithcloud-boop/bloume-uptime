# Deploy on Coolify

Coolify builds the repository's `Dockerfile` and handles HTTPS for you.

1. **+ New Resource → Public Repository** (or *Private Repository (GitHub App)* if you forked it).
2. Repository URL: `https://github.com/juleszenithcloud-boop/bloume-uptime` — branch `main`.
3. **Build Pack:** *Dockerfile*. (You can also pick *Docker Compose*; the file is at the repo root.)
4. **Ports Exposes:** `3000`.
5. **Domains:** enter your domain, e.g. `https://status.example.com`. Coolify issues the certificate automatically.
6. **Persistent Storage** (important — otherwise data is lost on redeploy):
   - Add a volume mounted at `/app/data`.
   - If you use a bind mount instead, make it writable by uid 1000: `chown -R 1000:1000 /path`.
7. **Environment Variables:**

   | Name | Value |
   |---|---|
   | `COOKIE_SECURE` | `true` |
   | `PUBLIC_URL` | `https://status.example.com` |
   | `DATA_RETENTION_DAYS` | `90` (optional) |

8. **Health check** (optional, Coolify reads the Dockerfile one): path `/api/health`, port `3000`.
9. Click **Deploy**, open the domain → **/setup**.

## Automatic redeploys
Enable *Automatic Deployment* in the resource settings and add the webhook Coolify shows to your GitHub repository (*Settings → Webhooks*), or use the GitHub App integration.

## Custom domain for a status page
Add a second domain to the same resource in Coolify, then set it in the status page editor (*Custom domain*). See [Domains](domains-and-proxy.md).

## Troubleshooting
- *"Bad Gateway"*: the port must be `3000` and the container healthy (check the *Logs* tab).
- *Login loops over HTTPS*: set `COOKIE_SECURE=true`; make sure Coolify's proxy forwards the `Host` header (default).
- *Data reset after redeploy*: you forgot the persistent storage for `/app/data`.
