#!/usr/bin/env bash
# Starts the self-hosted GCSE paper tracker on this computer.
#   ./start.sh            open it on this computer at http://localhost:8787
#   ./start.sh --public   also share it over the internet with a free Cloudflare quick tunnel
# Stop it with Ctrl+C. Everyone's papers are kept in ./data (back that folder up).
set -euo pipefail
cd "$(dirname "$0")"
export PORT="${PORT:-8787}"
PUBLIC=0; [ "${1:-}" = "--public" ] && PUBLIC=1

running() { curl -fsS --max-time 2 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null | grep -q '"ok":true'; }

get_cloudflared() {
  if command -v cloudflared >/dev/null; then CLOUDFLARED=cloudflared; return; fi
  CLOUDFLARED="$PWD/bin/cloudflared"
  [ -x "$CLOUDFLARED" ] && return
  case "$(uname -m)" in
    x86_64|amd64) ARCH=amd64 ;; aarch64|arm64) ARCH=arm64 ;; armv7l|armv6l) ARCH=arm ;;
    *) echo "Can't fetch cloudflared for this processor ($(uname -m)). Install it yourself: see README.md."; exit 1 ;;
  esac
  echo "Fetching Cloudflare's tunnel tool (one time only)…"
  mkdir -p bin
  curl -fL --progress-bar -o bin/cloudflared.part "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${ARCH}"
  chmod +x bin/cloudflared.part && mv bin/cloudflared.part "$CLOUDFLARED"
}

tunnel() {
  echo
  echo "Opening a public link. In a few seconds a line with https://….trycloudflare.com appears below:"
  echo "send that address to your testers – they can sign up straight away. Ctrl+C closes the link."
  echo
  "$CLOUDFLARED" tunnel --no-autoupdate --url "http://127.0.0.1:${PORT}"
}

if running; then
  if [ "$PUBLIC" = 1 ]; then
    echo "The tracker is already running on port ${PORT} (in another terminal), so this just adds the public link."
    get_cloudflared; tunnel; exit
  fi
  echo "The tracker is already running at http://localhost:${PORT} (in another terminal)."
  echo "To share it publicly, run: ./start.sh --public"
  exit 0
fi

if ! command -v node >/dev/null; then echo "Node.js 20 or newer is needed. See README.md."; exit 1; fi
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then echo "Node.js 20 or newer is needed (this computer has $(node -v)). See README.md."; exit 1; fi
if [ ! -d node_modules/@anthropic-ai/sdk ]; then echo "First run: installing the Anthropic SDK…"; npm ci --omit=dev --no-audit --no-fund; fi
[ "$PUBLIC" = 1 ] && get_cloudflared

node server.js &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null || true' EXIT INT TERM
for _ in $(seq 1 40); do running && break; kill -0 "$SERVER" 2>/dev/null || exit 1; sleep 0.25; done
if [ "$PUBLIC" = 1 ]; then tunnel; else wait "$SERVER"; fi
