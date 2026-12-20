#!/usr/bin/env bash
# Installs the contact form backend on the web server (run as root).
#   bash setup-contact.sh            install / update the service and the Apache rule
# Needs /etc/vp-contact.env with TG_TOKEN=... and TG_CHAT=... (created empty on first run).
set -euo pipefail
REPO_DIR=${REPO_DIR:-/opt/vickypulsican-site}
ENV=/etc/vp-contact.env

install -m 755 "$REPO_DIR/scripts/contact-api.py" /usr/local/bin/vp-contact-api
if [ ! -f "$ENV" ]; then
  printf 'TG_TOKEN=\nTG_CHAT=\n' > "$ENV"
fi
chmod 600 "$ENV"
touch /var/log/vp-contact.log

cat > /etc/systemd/system/vp-contact.service <<'UNIT'
[Unit]
Description=vickypulsican.com contact form (forwards to Telegram)
After=network-online.target
[Service]
EnvironmentFile=/etc/vp-contact.env
ExecStart=/usr/bin/python3 /usr/local/bin/vp-contact-api
Restart=on-failure
RestartSec=5
DynamicUser=no
NoNewPrivileges=yes
ProtectSystem=full
ProtectHome=yes
PrivateTmp=yes
MemoryMax=128M
[Install]
WantedBy=multi-user.target
UNIT

# Apache: forward only POST/GET /api/contact to the local service
cat > /etc/apache2/conf-available/vp-contact.conf <<'CONF'
<Location "/api/contact">
  ProxyPass "http://127.0.0.1:8787/contact"
  ProxyPassReverse "http://127.0.0.1:8787/contact"
  <LimitExcept GET POST>
    Require all denied
  </LimitExcept>
</Location>
CONF
a2enmod -q proxy proxy_http >/dev/null
a2enconf -q vp-contact >/dev/null
apachectl configtest
systemctl reload apache2
systemctl daemon-reload
if grep -q '^TG_TOKEN=.\+' "$ENV" && grep -q '^TG_CHAT=.\+' "$ENV"; then
  systemctl enable --now vp-contact
  systemctl restart vp-contact
  echo "vp-contact running: $(systemctl is-active vp-contact)"
else
  echo "Now put the bot token and chat id in $ENV, then: systemctl enable --now vp-contact"
fi
