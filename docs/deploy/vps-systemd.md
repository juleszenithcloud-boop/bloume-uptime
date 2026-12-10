# Deploy on a VPS without Docker (systemd + Nginx / Caddy)

Tested layout: Debian / Ubuntu. Requires **Node.js ≥ 20** (22 recommended) and build tools (`better-sqlite3` is a native module; prebuilt binaries are used when available).

## 1. Install
```bash
sudo apt update && sudo apt install -y git build-essential python3 iputils-ping curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
sudo useradd -r -m -d /opt/bloume-uptime bloume
sudo -u bloume git clone https://github.com/juleszenithcloud-boop/bloume-uptime.git /opt/bloume-uptime/app
cd /opt/bloume-uptime/app
sudo -u bloume npm ci
sudo -u bloume npm run build
```

## 2. systemd service
`/etc/systemd/system/bloume-uptime.service`:
```ini
[Unit]
Description=Bloume Uptime
After=network.target

[Service]
User=bloume
WorkingDirectory=/opt/bloume-uptime/app
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
Environment=COOKIE_SECURE=true
Environment=PUBLIC_URL=https://status.example.com
ExecStart=/usr/bin/node scripts/start.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload && sudo systemctl enable --now bloume-uptime
curl -f http://127.0.0.1:3000/api/health
```

## 3a. Reverse proxy — Caddy (automatic HTTPS)
`/etc/caddy/Caddyfile`:
```
status.example.com {
    reverse_proxy 127.0.0.1:3000
}
```
`sudo systemctl reload caddy`

## 3b. Reverse proxy — Nginx + Let's Encrypt
`/etc/nginx/sites-available/bloume-uptime`:
```nginx
server {
    listen 80;
    server_name status.example.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/bloume-uptime /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d status.example.com
```

## 4. Update
```bash
cd /opt/bloume-uptime/app
sudo -u bloume git pull && sudo -u bloume npm ci && sudo -u bloume npm run build
sudo systemctl restart bloume-uptime
```

## Notes
- Logs: `journalctl -u bloume-uptime -f`.
- Data: `/opt/bloume-uptime/app/data/bloume-uptime.db`.
- Allow ICMP for the service user if ping monitors fail: `sudo sysctl -w net.ipv4.ping_group_range="0 2147483647"`.
