#!/usr/bin/env bash
# Gives a tracker account a new temporary password and signs it out on every device.
# Run on the server:  sudo bash reset-password.sh USERNAME
# (or from Google Cloud Shell:  bash gcloud-server.sh reset-password USERNAME)
# The tracker is stopped for a few seconds while the password is changed.
set -euo pipefail
main() {
  [ "$(id -u)" = 0 ] || { echo "Run it with sudo:  sudo bash $0 USERNAME"; exit 1; }
  local name="${1:-}"
  [[ "$name" =~ ^[A-Za-z0-9_.-]{3,32}$ ]] || { echo "Say which account:  sudo bash $0 USERNAME"; exit 1; }
  local srv=/srv/tracker/app/gcse-tracker/server
  systemctl stop gcse-tracker
  trap 'systemctl start gcse-tracker' EXIT
  sudo -u tracker -H env NODE_ENV=production PORT=8787 HOST=127.0.0.1 DATA_DIR=/srv/tracker/data \
    bash -c 'cd "$1" && node server.js --reset-password "$2"' _ "$srv" "$name"
}
main "$@"
