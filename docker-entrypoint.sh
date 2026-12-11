#!/bin/sh
# Fix ownership of the data volume (Render/Fly/bind mounts are often root-owned), then drop privileges.
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p /app/data && chown -R node:node /app/data 2>/dev/null || true
  if command -v su-exec >/dev/null 2>&1; then exec su-exec node "$@"; fi
fi
exec "$@"
