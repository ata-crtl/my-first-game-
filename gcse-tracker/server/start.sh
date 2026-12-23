#!/usr/bin/env bash
# Starts the self-hosted GCSE paper tracker on this computer.
#   ./start.sh            open it on this computer at http://localhost:8787
#   ./start.sh --public   also share it over the internet with a free Cloudflare quick tunnel
# Stop it with Ctrl+C. Everyone's papers are kept in ./data (back that folder up).
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Node.js 20 or newer is needed. See README.md."; exit 1; fi
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then echo "Node.js 20 or newer is needed (this computer has $(node -v)). See README.md."; exit 1; fi
if [ ! -d node_modules/@anthropic-ai/sdk ]; then echo "First run: installing the Anthropic SDK…"; npm install --omit=dev --no-audit --no-fund; fi
export PORT="${PORT:-8787}"
node server.js &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null || true' EXIT INT TERM
if [ "${1:-}" = "--public" ]; then
  if ! command -v cloudflared >/dev/null; then echo "To share it publicly, install cloudflared first (see README.md). Running on this computer only."; wait "$SERVER"; exit; fi
  sleep 1
  echo "Opening a public tunnel. Look for the https://….trycloudflare.com address below and send it to your friends."
  cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:${PORT}"
else
  wait "$SERVER"
fi
