#!/usr/bin/env bash
# Updates the tracker on the server to the latest version and restarts it. Run:  sudo bash update.sh
# Everything is inside main(), so bash has read the whole script before git replaces this file.
set -euo pipefail
main() {
  [ "$(id -u)" = 0 ] || { echo "Run it with sudo:  sudo bash $0"; exit 1; }
  local app=/srv/tracker/app branch
  branch="$(sudo -u tracker -H git -C "$app" rev-parse --abbrev-ref HEAD)"
  sudo -u tracker -H git -C "$app" fetch -q --depth 1 origin "$branch"
  sudo -u tracker -H git -C "$app" checkout -q -B "$branch" FETCH_HEAD
  sudo -u tracker -H bash -c "cd '$app/gcse-tracker/server' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"
  systemctl restart gcse-tracker
  for _ in $(seq 1 60); do
    if curl -fsS http://127.0.0.1:8787/api/health >/dev/null 2>&1; then
      echo "Updated and running: $(sudo -u tracker -H git -C "$app" log -1 --format='%h %s')"
      return 0
    fi
    sleep 1
  done
  echo "The tracker didn't start within a minute. Its last log lines:"
  journalctl -u gcse-tracker -n 30 --no-pager || true
  return 1
}
main "$@"
