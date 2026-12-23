# GCSE paper tracker: self-hosted edition

The same tracker as the claude.ai version, running on your own computer, so friends
can use it without a Claude account. Everyone gets their own login and their own papers.

## What's different from the claude.ai version

- **Logins:** anyone with the invite code can create an account. Each account's papers,
  focus time and photos are private to it.
- **No Claude features yet:** Find online, Practise, the revision plan and finding grade
  boundaries need an Anthropic API key, which is separate from a Claude subscription.
  They're hidden here until one is added.
- **Separate data:** papers here are not the same as the ones in your claude.ai tracker. To
  bring yours over, use **Subjects → Backup → Copy backup** in the claude.ai version, then
  **Restore papers** here. Photos don't carry over.
- **Only up while your computer is:** when the computer sleeps or shuts down, the tracker
  is offline for everyone.

## Run it

Node.js 18 or newer is needed (`node -v`). On Ubuntu 24.04 and Debian 12,
`sudo apt install nodejs` is new enough; on older systems use https://nodejs.org.

```bash
cd gcse-tracker/server
./start.sh
```

Open http://localhost:8787. The terminal shows the **invite code**. The first account
created becomes the owner, so create yours first.

## Share it with friends

Install Cloudflare's free tunnel tool once (Debian/Ubuntu on a 64-bit Intel/AMD laptop):

```bash
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb && sudo dpkg -i cloudflared.deb
```

Then start it with `./start.sh --public` and send friends the `https://….trycloudflare.com`
address it prints, plus the invite code. The address changes each time you start it.

## Settings

Set these before `./start.sh`, e.g. `PORT=9000 ./start.sh`:

- `PORT`: the port (default 8787).
- `INVITE_CODE`: choose the invite code yourself (otherwise one is generated and kept).
- `HOST=0.0.0.0`: also allow other devices on your Wi-Fi to open `http://<this computer's IP>:8787`.
- `DATA_DIR`: where data is kept (default `./data`).

## Look after the data

Everything is in the `data` folder: accounts (passwords are stored hashed), each person's
papers and their photos. Copy that folder to back it up. Stop the tracker before restoring it.
