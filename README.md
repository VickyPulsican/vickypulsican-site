# Vicky_Pulsican website

Website of **Vicky_Pulsican** — independent validator and public infrastructure.
Live: https://vickypulsican.com

## How it works
```
GitHub (this repo)  ──►  server pulls every 5 min  ──►  website updates
```
- **`data.json`** — all website content: networks, links, stake buttons, endpoints, peers.
  Change something here, commit, and the site updates by itself within ~5 minutes.
- **`index.html`** — design only (layout, colours, scripts). Rarely needs editing.
- **`avatar-intro.webm` / `.mp4`** — animated intro shown once per visit.
- **`scripts/`** — server tools (not published to the website).

## Common edits (all in `data.json`)
| Want to… | Edit |
|---|---|
| Add a project | add a block to `networks` (copy an existing one) |
| Change a stake link | `stake` of that network (`""` = no link yet, `"none"` = no delegation) |
| Social links | `links` → `web`, `x`, `telegram` |
| Endpoints / peers | `chains` → that chain → `endpoints`, `backup`, `peers` |

If `data.json` is broken (invalid JSON), the server refuses to publish it and keeps the last good version.

## Server setup (new or moved server)
```bash
git clone https://github.com/VickyPulsican/vickypulsican-site.git /opt/vickypulsican-site
sudo bash /opt/vickypulsican-site/scripts/setup.sh
```
Options: `DOMAIN=`, `WEB_DIR=`, `REPO_DIR=` (see the top of `scripts/setup.sh`).
Moving to another server = run the two lines above there, then point the domain's DNS to the new IP.

Log: `/var/log/vickypulsican-site.log` · Force an update now: `sudo update-site.sh --force`

## Rules
- Never commit keys, mnemonics, `priv_validator_key.json`, bot tokens or `.env` files.
- Images that are not in the repo yet (`avatar.png`, `logos/`) stay on the server untouched.
