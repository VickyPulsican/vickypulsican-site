#!/usr/bin/env bash
# Pulls the latest website from GitHub and publishes it.
# Runs from cron every 5 minutes (installed by setup.sh).
# Safe: if data.json is broken, nothing is published.
set -euo pipefail

REPO_DIR="${REPO_DIR:-/opt/vickypulsican-site}"
WEB_DIR="${WEB_DIR:-/var/www/gl1infra}"
LOG="${LOG:-/var/log/vickypulsican-site.log}"

cd "$REPO_DIR"
old=$(git rev-parse HEAD)
git fetch -q origin main
new=$(git rev-parse origin/main)

FORCE="${1:-}"
publish_site() {
  git reset -q --hard origin/main

  # validate before publishing
  if ! python3 -c 'import json,sys; json.load(open(sys.argv[1]))' data.json 2>>"$LOG"; then
    echo "$(date -u +%FT%TZ) data.json invalid at $new, NOT published" >> "$LOG"
    git reset -q --hard "$old"
    return 1
  fi

  # publish (no --delete: server-only files such as logos stay untouched)
  rsync -a --exclude '.git' --exclude 'scripts/' --exclude 'README.md' --exclude '.gitignore' \
        "$REPO_DIR"/ "$WEB_DIR"/
  find "$WEB_DIR" -maxdepth 2 -type f -not -path "$WEB_DIR/guides/*" -exec chmod 644 {} +
  # cache-busting: browsers fetch the new CSS after every publish
  sed -i -E "s#(assets/site\.css|assets/js/[a-z0-9-]+\.js)(\?v=[^\"]*)?\"#\1?v=${new:0:7}\"#g" "$WEB_DIR"/*.html 2>/dev/null || true
  echo "$(date -u +%FT%TZ) published $old -> $new" >> "$LOG"
}

status=0
if [ "$old" != "$new" ] || [ "$FORCE" = "--force" ]; then
  publish_site || status=1
fi

# node guides from their own GitHub repos (checked every run)
REPO_DIR="$REPO_DIR" WEB_DIR="$WEB_DIR" LOG="$LOG" \
  python3 "$REPO_DIR/scripts/sync-guides.py" $FORCE || status=1

# keep the installed copy of this script current (takes effect on the next run)
if [ -w /usr/local/bin ] && ! cmp -s "$REPO_DIR/scripts/update-site.sh" /usr/local/bin/update-site.sh; then
  install -m 755 "$REPO_DIR/scripts/update-site.sh" /usr/local/bin/update-site.sh
fi

exit $status
