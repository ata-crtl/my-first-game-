#!/usr/bin/env bash
# A read-only summary of the tracker's accounts, for the owner. Run on the server:  sudo bash report.sh
# Shows usernames, roles, dates, counts and storage. Never shows passwords, API keys or anyone's marks.
set -euo pipefail
DATA="${DATA_DIR:-/srv/tracker/data}"
[ -r "$DATA/users.json" ] || { echo "Can't read $DATA/users.json – run it with sudo."; exit 1; }
node - "$DATA" <<'EOF'
const fs = require('fs'), path = require('path'), D = process.argv[2];
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')); } catch { return d; } };
const users = read('users.json', { list: [] }).list, sessions = read('sessions.json', {}), keys = read('keys.json', {}), config = read('config.json', {});
const day = t => t ? new Date(t).toISOString().slice(0, 10) : '–';
// A sign-in lasts 30 days, so the newest session tells you roughly when someone last signed in.
const last = {};
for (const s of Object.values(sessions)) last[s.uid] = Math.max(last[s.uid] || 0, s.exp - 30 * 864e5);
const size = dir => { let n = 0; try { for (const f of fs.readdirSync(dir)) n += fs.statSync(path.join(dir, f)).size; } catch {} return n; };
const mb = n => (n / 1048576).toFixed(1) + ' MB';
console.log(`\nSign-ups: ${config.setupCode ? 'waiting for the owner account (setup code ' + config.setupCode + ')' : 'anyone with the link'}   Accounts: ${users.length}\n`);
console.log('Username'.padEnd(22) + 'Role'.padEnd(8) + 'Joined'.padEnd(12) + 'Last sign-in'.padEnd(14) + 'Papers'.padStart(7) + '  ' + 'Files'.padStart(9) + '  API key');
let totalFiles = 0;
for (const u of users) {
  const docs = read(path.join('docs', u.id + '.json'), {});
  const papers = Object.keys(docs).filter(k => k.includes('/lists/papers/')).length;
  const files = size(path.join(D, 'assets', u.id)); totalFiles += files;
  console.log(u.username.padEnd(22) + u.role.padEnd(8) + day(u.created).padEnd(12) + day(last[u.id]).padEnd(14) + String(papers).padStart(7) + '  ' + mb(files).padStart(9) + '  ' + (keys[u.id] ? 'yes' : (u.role === 'owner' ? 'Claude Code' : 'no')));
}
console.log(`\nPhotos and paper files in total: ${mb(totalFiles)}`);
EOF
echo
df -h "$DATA" | awk 'NR==2 {print "Disk: " $3 " used of " $2 " (" $4 " free)"}'
[ -d /srv/tracker/backups ] && echo "Backups: $(find /srv/tracker/backups -name 'data-*.tar.gz' | wc -l) daily copies in /srv/tracker/backups"
true
