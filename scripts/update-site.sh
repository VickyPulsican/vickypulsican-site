#!/usr/bin/env bash
# Pulls the latest website from GitHub and publishes it.
# Runs from cron every 5 minutes (installed by setup.sh).
# Safe: if data.json is broken, nothing is published.
set -euo pipefail

REPO_DIR="${REPO_DIR:-/opt/vickdator-site}"
WEB_DIR="${WEB_DIR:-/var/www/gl1infra}"
LOG="${LOG:-/var/log/vickdator-site.log}"

cd "$REPO_DIR"
old=$(git rev-parse HEAD)
git fetch -q origin main
new=$(git rev-parse origin/main)

if [ "$old" = "$new" ] && [ "${1:-}" != "--force" ]; then
  exit 0                                   # nothing changed
fi

git reset -q --hard origin/main

# validate before publishing
if ! python3 -c 'import json,sys; json.load(open(sys.argv[1]))' data.json 2>>"$LOG"; then
  echo "$(date -u +%FT%TZ) data.json invalid at $new, NOT published" >> "$LOG"
  git reset -q --hard "$old"
  exit 1
fi

# publish (no --delete: server-only files such as logos stay untouched)
rsync -a --exclude '.git' --exclude 'scripts/' --exclude 'README.md' --exclude '.gitignore' \
      "$REPO_DIR"/ "$WEB_DIR"/
find "$WEB_DIR" -type f -exec chmod 644 {} +

echo "$(date -u +%FT%TZ) published $old -> $new" >> "$LOG"
