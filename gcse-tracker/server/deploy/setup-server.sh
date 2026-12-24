#!/usr/bin/env bash
# Turns a fresh Ubuntu or Debian server into an always-on GCSE paper tracker at your own domain.
#
#   sudo bash setup-server.sh yourdomain.co.uk                         first time
#   sudo bash setup-server.sh yourdomain.co.uk --import tracker-data.tgz   ...and bring your laptop's accounts and papers
#
# It installs Node.js and Caddy (which gets a free HTTPS certificate for your domain), runs the
# tracker as its own locked-down user that restarts by itself, adds 1 GB of swap on small servers,
# takes a daily backup, and installs Claude Code for the owner's Claude features.
# Safe to run again: it updates what's there and keeps your data.
set -euo pipefail

REPO="${REPO:-https://github.com/ata-crtl/my-first-game-.git}"
BRANCH="${BRANCH:-claude/cool-wozniak-czpbi9}"
HOME_DIR=/srv/tracker
APP="$HOME_DIR/app"
SRV="$APP/gcse-tracker/server"
DATA="$HOME_DIR/data"
PORT=8787

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
as_tracker() { sudo -u tracker -H "$@"; }

DOMAIN="${1:-}"; IMPORT=""
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --import) IMPORT="${2:-}"; shift 2 || die "--import needs a file" ;;
    *) die "Unknown option: $1" ;;
  esac
done
[ "$(id -u)" = 0 ] || die "Run it with sudo:  sudo bash $0 yourdomain.co.uk"
[[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "Give your domain in lower case, e.g.  sudo bash $0 mytracker.co.uk"
if [ -n "$IMPORT" ]; then IMPORT="$(readlink -f "$IMPORT")"; [ -f "$IMPORT" ] || die "Can't find $IMPORT"; fi
. /etc/os-release
case "${ID:-}" in ubuntu|debian) ;; *) die "This script is for Ubuntu or Debian (this is ${PRETTY_NAME:-unknown})." ;; esac

say "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl git ca-certificates gnupg tar caddy unattended-upgrades sudo
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  say "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
echo "Node.js $(node -v), Caddy $(caddy version | cut -d' ' -f1)"

if [ "$(swapon --noheadings | wc -l)" = 0 ] && [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 2000000 ]; then
  say "Adding 1 GB of swap (this server has little memory)"
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Setting up the tracker user and code"
id tracker >/dev/null 2>&1 || useradd --system --create-home --home-dir "$HOME_DIR" --shell /bin/bash tracker
chmod 750 "$HOME_DIR"
if [ -d "$APP/.git" ]; then
  as_tracker git -C "$APP" fetch -q --depth 1 origin "$BRANCH"
  as_tracker git -C "$APP" checkout -q -B "$BRANCH" FETCH_HEAD
else
  as_tracker git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$APP"
fi
as_tracker bash -c "cd '$SRV' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"
install -d -o tracker -g tracker -m 700 "$DATA" "$HOME_DIR/backups"

if [ -n "$IMPORT" ]; then
  say "Importing accounts and papers from $IMPORT"
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  tar -xzf "$IMPORT" -C "$TMP" --no-same-owner --no-same-permissions
  SRC="$TMP/data"; [ -d "$SRC" ] || SRC="$TMP"
  [ -f "$SRC/users.json" ] || die "That file doesn't look like a tracker data folder (no users.json in it)."
  systemctl stop gcse-tracker 2>/dev/null || true
  if [ -n "$(ls -A "$DATA")" ]; then mv "$DATA" "$DATA.before-import-$(date +%Y%m%d-%H%M%S)"; install -d -o tracker -g tracker -m 700 "$DATA"; fi
  cp -a "$SRC/." "$DATA/"
  rm -rf "$DATA/claude-work"
  chown -R tracker:tracker "$DATA"; chmod -R go-rwx "$DATA"
  echo "Imported $(node -p "require('$DATA/users.json').list.length") account(s)."
fi

if [ ! -x "$HOME_DIR/.local/bin/claude" ]; then
  say "Installing Claude Code (for the owner's Claude features)"
  as_tracker bash -c 'curl -fsSL https://claude.ai/install.sh | bash' || echo "Claude Code didn't install. The tracker still works; Claude features stay off until it does (see README)."
fi

say "Running the tracker as a service"
cat > /etc/systemd/system/gcse-tracker.service <<EOF
[Unit]
Description=GCSE paper tracker
After=network-online.target
Wants=network-online.target

[Service]
User=tracker
Group=tracker
WorkingDirectory=$SRV
Environment=NODE_ENV=production PORT=$PORT HOST=127.0.0.1 DATA_DIR=$DATA
EnvironmentFile=-$HOME_DIR/tracker.env
ExecStart=/usr/bin/env node server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=$HOME_DIR
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/gcse-tracker-backup.service <<EOF
[Unit]
Description=Daily backup of the GCSE paper tracker's data

[Service]
Type=oneshot
User=tracker
ExecStart=/bin/sh -c 'tar -czf $HOME_DIR/backups/data-\$\$(date +%%F).tar.gz -C $HOME_DIR --exclude=data/claude-work data && find $HOME_DIR/backups -name "data-*.tar.gz" -mtime +14 -delete'
EOF
cat > /etc/systemd/system/gcse-tracker-backup.timer <<EOF
[Unit]
Description=Back up the GCSE paper tracker every day

[Timer]
OnCalendar=daily
RandomizedDelaySec=1h
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable -q gcse-tracker gcse-tracker-backup.timer
systemctl restart gcse-tracker
systemctl start gcse-tracker-backup.timer

say "Setting up HTTPS for $DOMAIN"
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
	encode gzip
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:$PORT {
		# The tracker counts sign-in attempts per visitor: only Caddy says who the visitor is.
		header_up -CF-Connecting-IP
		header_up X-Forwarded-For {remote_host}
	}
}
EOF
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; die "Caddy didn't accept its settings (above)."; }
systemctl enable -q caddy
systemctl reload caddy 2>/dev/null || systemctl restart caddy

say "Checking"
for _ in $(seq 1 30); do curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 1; done
curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && echo "Tracker: running" || echo "Tracker: NOT answering yet. See:  sudo journalctl -u gcse-tracker -n 50"
MYIP="$(curl -fsS -m 3 -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip 2>/dev/null || true)"
DNSIP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)"
if [ -n "$MYIP" ] && [ "$DNSIP" != "$MYIP" ]; then
  echo "DNS: $DOMAIN points to '${DNSIP:-nothing yet}', but this server is $MYIP."
  echo "     Set an A record for $DOMAIN to $MYIP at your domain registrar. HTTPS starts by itself once it points here."
else
  echo "DNS: $DOMAIN points to ${DNSIP:-?}"
fi
SETUP="$(node -p "require('$DATA/config.json').setupCode || ''" 2>/dev/null || true)"
if [ -n "$SETUP" ]; then ACCOUNTS="Setup code:     $SETUP   (only for your first account, which becomes the owner)"
else ACCOUNTS="Sign-ups:       anyone with the link can make an account – no code needed"; fi

cat <<EOF

────────────────────────────────────────────────────────────
  Your tracker:   https://$DOMAIN
  $ACCOUNTS
  (The first account created becomes the owner. If you imported your laptop's data, you already are.)

  Turn on Claude features for your account, once:
      sudo -u tracker -H $HOME_DIR/.local/bin/claude
    Sign in with your Claude account (open the link it shows, paste the code back), then type /exit.

  Update to the latest version later:
      sudo bash $SRV/deploy/update.sh

  Backups: one a day in $HOME_DIR/backups (kept 14 days).
  Logs:    sudo journalctl -u gcse-tracker -f
────────────────────────────────────────────────────────────
EOF
