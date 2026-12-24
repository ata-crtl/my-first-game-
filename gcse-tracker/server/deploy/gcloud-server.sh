#!/usr/bin/env bash
# Sets up the GCSE paper tracker on Google Cloud's free server, from Google Cloud Shell
# (the >_ button at the top of the Google Cloud dashboard, already signed in to your account).
#
#   bash gcloud-server.sh create                                   make the free server; prints its IP
#   bash gcloud-server.sh install mytracker.co.uk [tracker-data.tgz]   install the tracker (after the domain points at the IP)
#   bash gcloud-server.sh claude                                   sign the owner's Claude features in to Claude Code
#   bash gcloud-server.sh update                                   update the tracker to the latest version
#   bash gcloud-server.sh status                                   show the server, its IP and whether the tracker answers
#   bash gcloud-server.sh report                                   list the accounts (no passwords, keys or marks) and storage
#   bash gcloud-server.sh reset-password USERNAME                  give an account a new temporary password (forgotten passwords)
#
# Everything it creates stays inside Google's free tier: one e2-micro server in a free US region,
# a 30 GB standard disk and a static IP while it's attached to that server.
set -euo pipefail

REGION="${REGION:-us-central1}"          # free tier: us-central1, us-west1 or us-east1
ZONE="${ZONE:-${REGION}-a}"
VM="${VM:-tracker-server}"
IP_NAME="${VM}-ip"
TAG="tracker-web"
REPO="${REPO:-https://github.com/ata-crtl/my-first-game-.git}"
BRANCH="${BRANCH:-claude/cool-wozniak-czpbi9}"

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
case "$REGION" in us-central1|us-west1|us-east1) ;; *) die "Only us-central1, us-west1 and us-east1 are in the free tier." ;; esac
command -v gcloud >/dev/null || die "Run this in Google Cloud Shell (the >_ button at the top of the Google Cloud dashboard)."

PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
[ -n "$PROJECT" ] || die "No project chosen. Run:  gcloud config set project YOUR-PROJECT-ID   (the ID is on the dashboard), then try again."
exists() { "$@" >/dev/null 2>&1; }
ip() { gcloud compute addresses describe "$IP_NAME" --region "$REGION" --format='value(address)'; }
on_vm() { gcloud compute ssh "$VM" --zone "$ZONE" --quiet --command "$1"; }

create() {
  say "Project: $PROJECT"
  if [ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)' 2>/dev/null || true)" = "False" ]; then
    die "This project has no billing account linked. On the dashboard: Billing → Link a billing account (the free server still costs £0), then run this again."
  fi
  say "Turning on Compute Engine (can take a minute the first time)"
  gcloud services enable compute.googleapis.com
  say "Reserving a fixed IP address"
  exists gcloud compute addresses describe "$IP_NAME" --region "$REGION" || gcloud compute addresses create "$IP_NAME" --region "$REGION"
  say "Allowing web traffic (ports 80 and 443) to the server"
  exists gcloud compute firewall-rules describe "$TAG" || gcloud compute firewall-rules create "$TAG" --network default --direction INGRESS --allow tcp:80,tcp:443 --target-tags "$TAG" --source-ranges 0.0.0.0/0 --description "GCSE paper tracker: web"
  say "Creating the free server ($VM, e2-micro, Ubuntu 24.04, 30 GB standard disk, $ZONE)"
  if exists gcloud compute instances describe "$VM" --zone "$ZONE"; then echo "Already exists."; else
    gcloud compute instances create "$VM" --zone "$ZONE" --machine-type e2-micro \
      --image-family ubuntu-2404-lts-amd64 --image-project ubuntu-os-cloud \
      --boot-disk-size 30GB --boot-disk-type pd-standard \
      --address "$IP_NAME" --tags "$TAG"
  fi
  cat <<EOF

────────────────────────────────────────────────────────────
  Your server is ready. Its IP address:  $(ip)

  Next: at your domain's DNS settings add an A record:  name @  →  $(ip)
  Then, here in Cloud Shell, install the tracker (use your own domain):
      bash $0 install mytracker.co.uk tracker-data.tgz
  Leave out tracker-data.tgz to start with no accounts.
────────────────────────────────────────────────────────────
EOF
}

install() {
  local domain="${1:-}" data="${2:-}"
  [[ "$domain" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "Give your domain in lower case, e.g.  bash $0 install mytracker.co.uk tracker-data.tgz"
  exists gcloud compute instances describe "$VM" --zone "$ZONE" || die "No server yet. Run:  bash $0 create"
  local want; want="$(ip)"
  local got; got="$(getent ahostsv4 "$domain" 2>/dev/null | awk 'NR==1{print $1}' || true)"
  if [ "$got" != "$want" ]; then
    echo "Note: $domain points to '${got:-nothing yet}', not $want. The tracker installs anyway; HTTPS starts by itself once the A record points here (this can take up to an hour)."
  fi
  local import=""
  if [ -n "$data" ]; then
    [ -f "$data" ] || die "Can't find $data here. Upload it to Cloud Shell first (⋮ menu → Upload), then run this again."
    say "Copying your accounts and papers to the server"
    gcloud compute scp "$data" "$VM:tracker-data.tgz" --zone "$ZONE" --quiet
    import="--import ~/tracker-data.tgz"
  fi
  say "Installing the tracker on the server (a few minutes)"
  on_vm "set -e; if [ -d my-first-game-/.git ]; then git -C my-first-game- pull -q; else git clone -q --depth 1 --branch '$BRANCH' '$REPO' my-first-game-; fi; sudo bash my-first-game-/gcse-tracker/server/deploy/setup-server.sh '$domain' $import"
  cat <<EOF

  Last step, for your Claude features:  bash $0 claude
EOF
}

claude_signin() {
  say "Signing Claude Code in on the server: open the link it shows, sign in with your Claude account, paste the code back, then type /exit"
  gcloud compute ssh "$VM" --zone "$ZONE" -- -t 'sudo -u tracker -H /srv/tracker/.local/bin/claude'
}

case "${1:-}" in
  create) create ;;
  install) shift; install "$@" ;;
  claude) claude_signin ;;
  update) on_vm 'sudo bash /srv/tracker/app/gcse-tracker/server/deploy/update.sh' ;;
  status)
    gcloud compute instances describe "$VM" --zone "$ZONE" --format='value(name,status,machineType.basename())'
    echo "IP: $(ip)"
    on_vm 'systemctl is-active gcse-tracker caddy; curl -fsS http://127.0.0.1:8787/api/health && echo' ;;
  report) on_vm 'sudo bash /srv/tracker/app/gcse-tracker/server/deploy/report.sh' ;;
  reset-password)
    NAME="${2:-}"
    [[ "$NAME" =~ ^[A-Za-z0-9_.-]{3,32}$ ]] || { echo "Say which account:  bash $0 reset-password USERNAME  (the report command lists them)"; exit 1; }
    on_vm "sudo bash /srv/tracker/app/gcse-tracker/server/deploy/reset-password.sh '$NAME'" ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
