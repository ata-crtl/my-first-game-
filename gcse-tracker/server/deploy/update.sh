#!/usr/bin/env bash
# Updates the tracker on the server to the latest version and restarts it. Run:  sudo bash update.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it with sudo:  sudo bash $0"; exit 1; }
APP=/srv/tracker/app; BRANCH="$(sudo -u tracker -H git -C "$APP" rev-parse --abbrev-ref HEAD)"
sudo -u tracker -H git -C "$APP" fetch -q --depth 1 origin "$BRANCH"
sudo -u tracker -H git -C "$APP" checkout -q -B "$BRANCH" FETCH_HEAD
sudo -u tracker -H bash -c "cd '$APP/gcse-tracker/server' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"
systemctl restart gcse-tracker
sleep 2
curl -fsS http://127.0.0.1:8787/api/health >/dev/null && echo "Updated to $(sudo -u tracker -H git -C "$APP" log -1 --format='%h %s')" || echo "Not answering yet; see: sudo journalctl -u gcse-tracker -n 50"
