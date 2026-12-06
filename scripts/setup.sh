#!/usr/bin/env bash
# One-time setup on a fresh (or existing) Ubuntu server.
# Usage:  sudo bash setup.sh                 (defaults below)
#         sudo DOMAIN=example.com WEB_DIR=/var/www/site bash setup.sh
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/VickyPulsican/vickypulsican-site.git}"
REPO_DIR="${REPO_DIR:-/opt/vickypulsican-site}"
WEB_DIR="${WEB_DIR:-/var/www/gl1infra}"
DOMAIN="${DOMAIN:-vickypulsican.com}"
MAKE_VHOST="${MAKE_VHOST:-auto}"     # auto = only if no vhost serves $WEB_DIR yet

apt-get update -qq
apt-get install -y -qq git rsync python3 apache2 >/dev/null

# 0. one-time rename from the old "vickdator" names (safe to re-run)
[ -f /etc/cron.d/vickdator-site ] && rm -f /etc/cron.d/vickdator-site
[ -d /opt/vickdator-site ]   && [ ! -e "$REPO_DIR" ]                && mv /opt/vickdator-site "$REPO_DIR"
[ -d /opt/vickdator-guides ] && [ ! -e /opt/vickypulsican-guides ]  && mv /opt/vickdator-guides /opt/vickypulsican-guides
[ -f /var/log/vickdator-site.log ] && [ ! -e /var/log/vickypulsican-site.log ] && mv /var/log/vickdator-site.log /var/log/vickypulsican-site.log
[ -d "$REPO_DIR/.git" ] && git -C "$REPO_DIR" remote set-url origin "$REPO_URL"

# 1. code
if [ -d "$REPO_DIR/.git" ]; then
  git -C "$REPO_DIR" fetch -q origin main && git -C "$REPO_DIR" reset -q --hard origin/main
else
  git clone -q "$REPO_URL" "$REPO_DIR"
fi
mkdir -p "$WEB_DIR"

# 2. web server (skipped when a vhost already serves WEB_DIR, e.g. the current server)
if [ "$MAKE_VHOST" = "yes" ] || { [ "$MAKE_VHOST" = "auto" ] && ! grep -RqsE "DocumentRoot[[:space:]]+\"?$WEB_DIR/?\"?[[:space:]]*$" /etc/apache2/sites-enabled/; }; then
  cat > /etc/apache2/sites-available/vickypulsican-site.conf <<VH
<VirtualHost *:80>
    ServerName $DOMAIN
    ServerAlias www.$DOMAIN
    DocumentRoot $WEB_DIR
    <Directory $WEB_DIR>
        Options -Indexes
        Require all granted
    </Directory>
</VirtualHost>
VH
  a2ensite -q vickypulsican-site.conf
  apache2ctl configtest && systemctl reload apache2
  echo "Vhost created. For HTTPS run: certbot --apache -d $DOMAIN -d www.$DOMAIN"
else
  echo "Existing vhost already serves $WEB_DIR, left unchanged."
fi

# 3. first publish + auto-update every 5 minutes
install -m 755 "$REPO_DIR/scripts/update-site.sh" /usr/local/bin/update-site.sh
REPO_DIR="$REPO_DIR" WEB_DIR="$WEB_DIR" /usr/local/bin/update-site.sh --force
cat > /etc/cron.d/vickypulsican-site <<CR
*/5 * * * * root REPO_DIR=$REPO_DIR WEB_DIR=$WEB_DIR /usr/local/bin/update-site.sh >/dev/null 2>&1
CR
chmod 644 /etc/cron.d/vickypulsican-site

echo "Done. Website auto-updates from GitHub every 5 minutes. Log: /var/log/vickypulsican-site.log"
