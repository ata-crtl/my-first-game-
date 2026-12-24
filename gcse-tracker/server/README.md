# GCSE paper tracker: self-hosted edition

The same tracker as the claude.ai version, running on your own computer, so friends
can use it without a Claude account. Everyone gets their own login and their own papers.

## What's different from the claude.ai version

- **Logins:** each account's papers, focus time and photos are private to it. Anyone with the
  link can sign up – there's no invite code. Only the very first account, which becomes the
  owner, needs a one-time setup code shown where the tracker was started, so a stranger can't
  claim a brand-new tracker first. The server limits spam and storage: 5 new accounts per
  visitor per hour, 300 accounts (`MAX_ACCOUNTS`), 150 MB of photos and paper files (PDFs up to 25 MB) and 20 MB of papers per
  account, a hidden field that catches simple bots, and no new uploads when the disk is nearly full.
- **Claude features** (Find online, finding grade boundaries, reading photos, Practise and the
  revision plan):
  - **The owner's account** (the first one created) uses **Claude Code** on the computer
    running the tracker, so it runs on the owner's own Claude plan. Nobody else can use it.
  - **Everyone else** adds their own Anthropic API key under **Subjects → Claude features**.
    It's billed per use to their Anthropic account and only used for their account.
  - Without either, those buttons stay hidden and everything else works.
- **Separate data:** papers here are not the same as the ones in your claude.ai tracker. To
  bring yours over, use **Subjects → Backup → Copy backup** in the claude.ai version, then
  **Restore papers** here. Photos don't carry over.
- **Only up while your computer is:** when the computer sleeps or shuts down, the tracker
  is offline for everyone.

## Run it

1. **Node.js 20 or newer** (`node -v`). Ubuntu's and Debian's own `nodejs` package is too old,
   so install Node 22 from NodeSource:

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
   ```

2. **Claude Code**, for the owner's Claude features (skip this to leave them off):

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

   Then run `claude` once, sign in with your Claude account, and type `/exit`.

3. **Start the tracker:**

   ```bash
   cd gcse-tracker/server
   ./start.sh
   ```

   The first start installs the Anthropic SDK. Open http://localhost:8787. The terminal shows
   a one-time **setup code** and whether Claude Code was found. Create your account first, with
   that code: the first account becomes the owner. Nobody else needs a code.

## Share it with friends

```bash
./start.sh --public
```

The first time, this downloads Cloudflare's free tunnel tool into `bin/` (no `sudo` needed).
It then prints a `https://….trycloudflare.com` address: send that to your testers, who can
sign up straight away. The address changes each time you start it. If the tracker is already running in
another terminal, `--public` just adds the link to it.

To install the tunnel tool system-wide instead (Debian/Ubuntu, Intel/AMD; on ARM use
`cloudflared-linux-arm64.deb`):

```bash
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb && sudo dpkg -i cloudflared.deb
```

Friends who want the Claude features get an API key at https://console.anthropic.com (add
some credit under Billing, then create a key under API keys) and paste it into
**Subjects → Claude features**. The key is checked with Anthropic, kept on the tracker's
computer, never shown again in the browser, and can be removed at any time.

## Put it on a free server with your own domain

**Quickest way: Google Cloud Shell.** Open your project on the Google Cloud dashboard, click the
**>_** button at the top (Cloud Shell, already signed in) and run:

```bash
git clone --depth 1 --branch claude/cool-wozniak-czpbi9 https://github.com/ata-crtl/my-first-game-.git
bash my-first-game-/gcse-tracker/server/deploy/gcloud-server.sh create
```

That makes the free server and prints its IP. Point your domain's A record at it, upload
`tracker-data.tgz` to Cloud Shell (⋮ → Upload) if you're bringing your laptop's data, then run
`bash my-first-game-/gcse-tracker/server/deploy/gcloud-server.sh install mytracker.co.uk tracker-data.tgz`
and finally `… gcloud-server.sh claude`. The steps below do the same by hand.

This keeps the tracker online all the time at an address that never changes, such as
`https://mytracker.co.uk`, with your laptop switched off.

1. **Get a server.** Google Cloud's free tier includes one small server. The account needs a
   payment card for verification and an adult account holder. In the Google Cloud console go to
   **Compute Engine → VM instances → Create instance** and choose:
   - Region: `us-central1`, `us-west1` or `us-east1` (the free ones), machine type **e2-micro**
   - Boot disk: **Ubuntu 24.04 LTS** (x86/64), standard persistent disk, 30 GB
   - Firewall: tick **Allow HTTP traffic** and **Allow HTTPS traffic**
   - Networking: make the external IPv4 address **static** (Reserve), so it never changes

   Then set a budget alert under **Billing → Budgets & alerts**, so you hear about any charge.
2. **Get a domain** (about £5–10 a year) from Cloudflare, Namecheap or Porkbun. In its DNS
   settings add an **A record**: name `@`, value = the server's external IP. On Cloudflare, set
   it to **DNS only** (grey cloud).
3. **Bring your laptop's accounts and papers** (optional). Stop the tracker on the laptop
   (Ctrl+C), then run:

   ```bash
   tar -czf ~/tracker-data.tgz -C ~/my-first-game-/gcse-tracker/server data
   ```

   Open the server's **SSH** window from the console, and upload `tracker-data.tgz` with its
   **Upload file** button.
4. **Set it up.** In the server's SSH window (use your own domain):

   ```bash
   git clone --depth 1 --branch claude/cool-wozniak-czpbi9 https://github.com/ata-crtl/my-first-game-.git
   sudo bash my-first-game-/gcse-tracker/server/deploy/setup-server.sh mytracker.co.uk --import ~/tracker-data.tgz
   ```

   Leave out `--import …` to start with no accounts. The script installs everything, keeps the
   tracker running (restarting it after crashes and reboots), gets an HTTPS certificate once the
   domain points at the server, takes a daily backup and prints your address (and, with no accounts yet, the one-time setup
   code for your owner account).
5. **Turn on your Claude features**, once: run `sudo -u tracker -H /srv/tracker/.local/bin/claude`,
   sign in with your Claude account, then type `/exit`.

After that, stop sharing from the laptop, so there's only one copy of everyone's papers. To
update the server to the latest version later:

```bash
sudo bash /srv/tracker/app/gcse-tracker/server/deploy/update.sh
```

## How Claude is used

- **Owner, Claude Code:** each request runs `claude -p` in an empty folder with no tools
  except web search (and only for the features that search), no MCP servers and nothing saved
  between runs. Up to two run at once; each stops after 4 minutes. Usage counts towards your
  Claude plan's limits.
- **API keys:** requests use the official Anthropic SDK with Claude Opus 5.6
  (`claude-opus-5-6`) at medium effort, Anthropic's web search tool where needed, and
  automatic fallback to another model if a request is declined. Opus 5.6 needs an Anthropic
  account with standard (30-day) data retention, which personal accounts have.
- Each account can make 40 Claude requests an hour, one at a time.

## Settings

Set these before `./start.sh`, e.g. `PORT=9000 ./start.sh`:

- `PORT`: the port (default 8787).
- `OWNER_SETUP_CODE`: choose the one-time setup code for the first account yourself (otherwise one
  is generated and shown when the tracker starts).
- `HOST=0.0.0.0`: also allow other devices on your Wi-Fi to open `http://<this computer's IP>:8787`.
- `DATA_DIR`: where data is kept (default `./data`).
- `CLAUDE_BIN`: the path to `claude`, if it isn't found automatically.
- `CLAUDE_CODE_MODEL`: a model for the owner's Claude Code requests (default: Claude Code's own).
- `CLAUDE_API_MODEL`: the model for API-key requests (default `claude-opus-5-6`).

## Look after the data

Everything is in the `data` folder: accounts (passwords are stored hashed), each person's
papers and photos, and friends' API keys (`keys.json`, readable only by your user). Copy
that folder to back it up, and keep the copy private because of the keys. Stop the tracker
before restoring it.

## Passwords

- **Changing yours:** anyone signed in can change their password under **Subjects → Your
  account → Change password**. It keeps you signed in there and signs you out everywhere else.
- **Forgotten passwords** (yours or a friend's) are reset by whoever runs the server. There is
  no reset on the website, so nobody else can take over an account that way. The command gives
  the account a new temporary password, shown only to you, and signs it out on every device.
  Sign in with it (or send it to your friend), then change it as above.
  - On the free server, from Google Cloud Shell:
    `bash my-first-game-/gcse-tracker/server/deploy/gcloud-server.sh reset-password USERNAME`
    (the tracker stops for a few seconds). `… gcloud-server.sh report` lists the usernames.
  - On a laptop: stop the tracker (Ctrl+C), run `node server.js --reset-password USERNAME`
    in this folder, then `./start.sh` again.
