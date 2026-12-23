# GCSE paper tracker: self-hosted edition

The same tracker as the claude.ai version, running on your own computer, so friends
can use it without a Claude account. Everyone gets their own login and their own papers.

## What's different from the claude.ai version

- **Logins:** anyone with the invite code can create an account. Each account's papers,
  focus time and photos are private to it.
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
   the **invite code** and whether Claude Code was found. Create your account first: the
   first account becomes the owner.

## Share it with friends

```bash
./start.sh --public
```

The first time, this downloads Cloudflare's free tunnel tool into `bin/` (no `sudo` needed).
It then prints a `https://….trycloudflare.com` address: send that and the invite code to your
testers. The address changes each time you start it. If the tracker is already running in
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
- `INVITE_CODE`: choose the invite code yourself (otherwise one is generated and kept).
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
