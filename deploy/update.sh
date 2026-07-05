#!/usr/bin/env bash
# Run on webhost as a user with write access to /var/www/shadowrun-dice-roller
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/shadowrun-dice-roller}"
REPO="${REPO:-https://github.com/monobrau/shadowrun-dice-roller.git}"

if [[ -d "$APP_DIR/.git" ]]; then
    git -C "$APP_DIR" pull --ff-only origin main
else
    sudo mkdir -p "$(dirname "$APP_DIR")"
    sudo git clone "$REPO" "$APP_DIR"
    sudo chown -R "$USER:$USER" "$APP_DIR"
fi

echo "Deployed to $APP_DIR"
curl -sf -o /dev/null "http://127.0.0.1:8080/" && echo "Health check: OK (8080)" || echo "Health check: FAILED — is nginx running?"
