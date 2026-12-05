#!/usr/bin/env bash
# One-time setup on a fresh (or existing) Ubuntu server.
# Usage:  sudo bash setup.sh                 (defaults below)
#         sudo DOMAIN=example.com WEB_DIR=/var/www/site bash setup.sh
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/VickyPulsican/vickdator-site.git}"
REPO_DIR="${REPO_DIR:-/opt/vickdator-site}"
WEB_DIR="${WEB_DIR:-/var/www/gl1infra}"
DOMAIN="${DOMAIN:-gl1infra.online}"
MAKE_VHOST="${MAKE_VHOST:-auto}"     # auto = only if no vhost serves $WEB_DIR yet

apt-get update -qq
apt-get install -y -qq git rsync python3 apache2 >/dev/null

# 1. code
if [ -d "$REPO_DIR/.git" ]; then
  git -C "$REPO_DIR" fetch -q origin main && git -C "$REPO_DIR" reset -q --hard origin/main
else
  git clone -q "$REPO_URL" "$REPO_DIR"
fi
mkdir -p "$WEB_DIR"

# 2. web server (skipped when a vhost already serves WEB_DIR, e.g. the current server)
if [ "$MAKE_VHOST" = "yes" ] || { [ "$MAKE_VHOST" = "auto" ] && ! grep -RqsE "DocumentRoot[[:space:]]+\"?$WEB_DIR/?\"?[[:space:]]*$" /etc/apache2/sites-enabled/; }; then
  cat > /etc/apache2/sites-available/vickdator-site.conf <<VH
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
  a2ensite -q vickdator-site.conf
  apache2ctl configtest && systemctl reload apache2
  echo "Vhost created. For HTTPS run: certbot --apache -d $DOMAIN -d www.$DOMAIN"
else
  echo "Existing vhost already serves $WEB_DIR, left unchanged."
fi

# 3. first publish + auto-update every 5 minutes
install -m 755 "$REPO_DIR/scripts/update-site.sh" /usr/local/bin/update-site.sh
REPO_DIR="$REPO_DIR" WEB_DIR="$WEB_DIR" /usr/local/bin/update-site.sh --force
cat > /etc/cron.d/vickdator-site <<CR
*/5 * * * * root REPO_DIR=$REPO_DIR WEB_DIR=$WEB_DIR /usr/local/bin/update-site.sh >/dev/null 2>&1
CR
chmod 644 /etc/cron.d/vickdator-site

echo "Done. Website auto-updates from GitHub every 5 minutes. Log: /var/log/vickdator-site.log"
