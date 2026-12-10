#!/usr/bin/env bash
# Daily snapshot of one server into the private repo VickyPulsican/vickypulsican-infra,
# branch snap-<name> (one commit, replaced each time). main is only changed by Claude after review.
#
# One-time setup on each VPS (prints a deploy key to add on GitHub):
#   curl -s https://raw.githubusercontent.com/VickyPulsican/vickypulsican-site/main/scripts/infra-snapshot.sh | sudo bash -s -- setup <vicky|wajahat|rahat|umair>
# Test push after the key is added:
#   sudo /usr/local/bin/infra-snapshot run
set -u
export LC_ALL=C
CONF=/etc/infra-snapshot.conf
KEY=/root/.ssh/infra_snapshot
REPO=git@github.com:VickyPulsican/vickypulsican-infra.git
RAW=https://raw.githubusercontent.com/VickyPulsican/vickypulsican-site/main/scripts
WORK=/root/.infra-snapshot

setup() {
  name="${1:-}"; case "$name" in vicky|wajahat|rahat|umair) ;; *) echo "usage: setup <vicky|wajahat|rahat|umair>"; exit 1;; esac
  command -v git >/dev/null || apt-get install -y git >/dev/null
  echo "NAME=$name" > "$CONF"
  mkdir -p /root/.ssh && chmod 700 /root/.ssh
  [ -f "$KEY" ] || ssh-keygen -q -t ed25519 -N "" -C "infra-snapshot-$name" -f "$KEY"
  ssh-keyscan -t ed25519 github.com 2>/dev/null >> /root/.ssh/known_hosts; sort -u -o /root/.ssh/known_hosts /root/.ssh/known_hosts
  curl -fsSL "$RAW/infra-snapshot.sh" -o /usr/local/bin/infra-snapshot && chmod 700 /usr/local/bin/infra-snapshot
  # daily 08:00 PKT (Claude reviews at 08:15 PKT)
  # 08:00 PKT (UTC+5), converted to this server's own timezone
  h=$(python3 -c 'import time; print((3 + round(-time.timezone/3600)) % 24)' 2>/dev/null || echo 3)
  echo "0 $h * * * root /usr/local/bin/infra-snapshot run >> /var/log/infra-snapshot.log 2>&1" > /etc/cron.d/infra-snapshot
  echo
  echo "=== Add this key on GitHub: vickypulsican-infra > Settings > Deploy keys > Add deploy key"
  echo "=== Title: snapshot-$name   |   tick 'Allow write access'"
  echo
  cat "$KEY.pub"
  echo
  echo "Then test:  sudo /usr/local/bin/infra-snapshot run"
  echo "Daily run:  08:00 PKT (cron /etc/cron.d/infra-snapshot)"
}

run() {
  [ -f "$CONF" ] || { echo "run setup first"; exit 1; }
  . "$CONF"; B="snap-$NAME"; D=$(date -u +%F)
  export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes"
  rm -rf "$WORK"; mkdir -p "$WORK/tree" && cd "$WORK" || exit 1
  # fresh copies of the collectors (read-only, secrets masked)
  curl -fsSL "$RAW/infra-report.sh" -o report.sh && curl -fsSL "$RAW/infra-backup.sh" -o backup.sh || { echo "$D download failed"; exit 1; }
  bash report.sh > /dev/null 2>&1; cp "/root/infra-report-$(hostname)-$D.md" tree/report.md
  rm -f /root/infra-backup-*.tar.gz; bash backup.sh > /dev/null 2>&1
  tar -xzf /root/infra-backup-*.tar.gz -C tree --strip-components=1 && rm -f /root/infra-backup-*.tar.gz /root/infra-report-*.md
  # volatile lines that change every run would make a new commit daily: drop them
  sed -i -E '/^(Generated|uptime|cpu\/ram) /d; s/\(VALID: [0-9]+ days\)//' tree/report.md tree/web/certificates.txt 2>/dev/null
  # last safety net: never push anything that still looks like a token or private key
  if grep -rqE '[0-9]{8,10}:[A-Za-z0-9_-]{30,}|PRIVATE KEY-----|discord(app)?\.com/api/webhooks/[0-9]' tree; then
    echo "$D ABORT: possible secret in snapshot, nothing pushed"; exit 1
  fi
  cd tree && git init -q && git checkout -q -b "$B" && git add -A
  git -c user.name="snapshot-$NAME" -c user.email="snapshot-$NAME@vickypulsican.com" commit -q -m "snapshot $NAME $D"
  # skip the push if nothing changed since the last snapshot
  old=$(git ls-remote "$REPO" "refs/heads/$B" 2>/dev/null | cut -f1)
  if [ -n "$old" ] && git fetch -q --depth 1 "$REPO" "$B" 2>/dev/null && git diff --quiet FETCH_HEAD HEAD; then
    echo "$D no change"; exit 0
  fi
  git push -q -f "$REPO" "$B" && echo "$D pushed $B"
}

case "${1:-}" in setup) shift; setup "$@";; run) run;; *) echo "usage: infra-snapshot setup <name> | run";; esac
