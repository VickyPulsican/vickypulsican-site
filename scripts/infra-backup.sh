#!/usr/bin/env bash
# Collects the "recipe" of one server into a single .tar.gz: service files, node configs,
# Apache vhosts, cron, bot scripts, docker compose files. Changes nothing on the server.
# NEVER included: private keys, node_key, keyring, wallets, data folders, real .env files
# (only their variable names). Tokens, passwords, webhooks and 64-hex keys are masked.
#
#   curl -s https://raw.githubusercontent.com/VickyPulsican/vickypulsican-site/main/scripts/infra-backup.sh | sudo bash
#
# Result: /root/infra-backup-<hostname>-<date>.tar.gz  (send this file for review before it goes to GitHub)
set -u
export LC_ALL=C
H=$(hostname); D=$(date -u +%F)
B="/root/infra-backup-$H-$D"; rm -rf "$B"; mkdir -p "$B"/{systemd,nodes,web,cron,scripts,env,docker,system}

mask() {
  sed -E \
    -e 's/[0-9]{8,10}:[A-Za-z0-9_-]{30,}/***TG_TOKEN***/g' \
    -e 's#https://(discord(app)?\.com)/api/webhooks/[^"'"'"'[:space:]]+#https://\1/api/webhooks/***#g' \
    -e 's/((token|secret|passw(or)?d|pass|api[_-]?key|apikey|private[_-]?key|mnemonic)[A-Za-z_]*[[:space:]]*[=:][[:space:]]*)("[^"$[:space:]]{6,}"|'"'"'[^'"'"'$[:space:]]{6,}'"'"'|[^"'"'"'$(?{[:space:]-][^[:space:]]{5,})/\1"***"/Ig' \
    -e 's/(--(keyring-)?pass(word)?[= ])[^[:space:]]+/\1***/Ig' \
    -e '/[Ss][Hh][Aa]|checksum|COMMIT/!s/\b[0-9a-fA-F]{64}\b/***HEX64***/g'
}
# copy one text file, masked; skip binaries, anything holding a PEM private key, files > 300 KB
cpm() {
  local src="$1" dst="$2"
  [ -f "$src" ] || return 0
  echo "$src" | grep -qiE 'wallet|airdrop|claim|optbot|mnemonic|seed|keystore' && { echo "skipped (wallet/personal, not infra): $src" >> "$B/SKIPPED.txt"; return 0; }
  [ "$(stat -c %s "$src")" -gt 307200 ] && { echo "skipped (too big): $src" >> "$B/SKIPPED.txt"; return 0; }
  grep -Iq . "$src" 2>/dev/null || { echo "skipped (binary): $src" >> "$B/SKIPPED.txt"; return 0; }
  grep -q 'PRIVATE KEY-----' "$src" && { echo "skipped (private key inside): $src" >> "$B/SKIPPED.txt"; return 0; }
  mkdir -p "$(dirname "$dst")"; mask < "$src" > "$dst"
}
SYS='^(systemd|dbus|ssh|cron|rsyslog|polkit|getty|serial|snapd|multipathd|udisks|unattended|networkd|ModemManager|packagekit|irqbalance|qemu|user@|fwupd|upower|thermald|chrony|atd|lvm|accounts|setvl|sysstat|apport|containerd|xe-linux|systemd-)'

# 1. systemd services (non-system, running or enabled)
units=$( { systemctl list-units --type=service --state=running --no-legend; systemctl list-unit-files --type=service --state=enabled --no-legend; } 2>/dev/null | awk '{print $1}' | grep -vE "$SYS" | sort -u)
for u in $units; do
  f=$(systemctl show -p FragmentPath --value "$u" 2>/dev/null)
  case "$f" in /etc/systemd/system/*|/lib/systemd/system/*|/usr/lib/systemd/system/*) ;; *) continue;; esac
  [ "${f#/etc/}" = "$f" ] && ! grep -qE '/root|/opt|/home|/usr/local' "$f" && continue   # skip distro packages
  systemctl cat "$u" 2>/dev/null | mask > "$B/systemd/$u"
done

# 2. node configs (config.toml, app.toml, client.toml) — keys, data, wallets never copied
homes=$( { for u in $units; do systemctl show -p ExecStart --value "$u" 2>/dev/null | grep -oE -- '--(home|data-dir)[= ][^ ;]+' | sed -E 's/--(home|data-dir)[= ]//'; done
           for d in /root/.[a-z]* /data/*; do [ -f "$d/config/config.toml" ] && echo "$d"; done; } | xargs -r -n1 readlink -f 2>/dev/null | sort -u)
for h in $homes; do
  [ -f "$h/config/config.toml" ] || continue
  n=$(basename "$h" | sed 's/^\.//'); dst="$B/nodes/$n"; mkdir -p "$dst"
  for c in config.toml app.toml client.toml; do cpm "$h/config/$c" "$dst/$c"; done
  [ -f "$h/config/genesis.json" ] && sha256sum "$h/config/genesis.json" | awk '{print $1"  genesis.json"}' > "$dst/genesis.sha256"
  { echo "home: $h"; echo "symlink: $(readlink "$h" 2>/dev/null)"; ls -la "$h/config" | awk '{print $NF}' | grep -vE '^\.|^$'; } > "$dst/README.txt"
  [ -d "$h/cosmovisor" ] && find "$h/cosmovisor" -maxdepth 3 -type f -name '*d' -o -maxdepth 3 -type l 2>/dev/null >> "$dst/README.txt"
done
# Redbelly and other /opt apps: config files only
for f in /opt/*/*.yaml /opt/*/*.yml /opt/*/*.toml /opt/*/*.json /etc/redbelly/*.yaml /etc/redbelly/*.yml /etc/redbelly/*.json; do
  [ -f "$f" ] && case "$f" in *key*|*wallet*|*keystore*) ;; *) cpm "$f" "$B/nodes/opt${f#/opt}";; esac
done 2>/dev/null

# 3. web server
for f in /etc/apache2/sites-enabled/* /etc/nginx/sites-enabled/*; do [ -e "$f" ] && cpm "$(readlink -f "$f")" "$B/web/$(basename "$(dirname "$(dirname "$f")")")/sites/$(basename "$f")"; done
[ -d /etc/apache2 ] && { ls /etc/apache2/mods-enabled/ | sed 's/\..*//' | sort -u > "$B/web/apache2/mods-enabled.txt"
  for f in /etc/apache2/conf-enabled/*.conf; do r=$(readlink -f "$f")
    [ -f "$r" ] && ! dpkg -S "$r" >/dev/null 2>&1 && cpm "$r" "$B/web/apache2/conf/$(basename "$f")"; done
  cpm /etc/apache2/ports.conf "$B/web/apache2/conf/ports.conf"
  cpm /etc/apache2/mods-enabled/evasive.conf "$B/web/apache2/conf/evasive.conf"; }
for f in /etc/letsencrypt/renewal-hooks/*/*; do [ -f "$f" ] && cpm "$f" "$B/web/renewal-hooks/$(basename "$(dirname "$f")")/$(basename "$f")"; done
certbot certificates 2>/dev/null | grep -E 'Certificate Name|Identifiers|Domains|Expiry' | sed 's/^ *//' > "$B/web/certificates.txt"

# 3b. files Apache vhosts Include (e.g. gl1-cors.conf)
for f in /etc/apache2/sites-enabled/*; do grep -hoE '^\s*Include(Optional)?\s+\S+' "$(readlink -f "$f")" 2>/dev/null | awk '{print $2}'; done | sort -u | while read -r inc; do
  for g in $inc; do [ -f "$g" ] && cpm "$g" "$B/web/apache2/conf/$(basename "$g")"; done
done

# 3c. app configs outside node homes: GenLayer, Humanode start command, TenderDuty and other docker-mounted configs
for f in /opt/genlayer/*/configs/node/*.yaml /opt/genlayer/*/configs/node/*.yml; do [ -f "$f" ] && cpm "$f" "$B/nodes/opt${f#/opt}"; done
for f in /root/.humanode_cmd /root/.humanode_cwd; do [ -f "$f" ] && cpm "$f" "$B/nodes/humanode/$(basename "$f" | sed 's/^\.//')"; done
mkdir -p "$B/nodes/humanode"; pgrep -af 'humanode-peer' 2>/dev/null | grep -v pgrep | head -1 | cut -d' ' -f2- | mask > "$B/nodes/humanode/running-cmdline.txt" 2>/dev/null
[ -s "$B/nodes/humanode/running-cmdline.txt" ] || rm -f "$B/nodes/humanode/running-cmdline.txt"
if command -v docker >/dev/null && docker ps -aq >/dev/null 2>&1; then
  for c in $(docker ps -aq); do
    docker inspect -f '{{range .Mounts}}{{.Source}}{{"\n"}}{{end}}' "$c" 2>/dev/null | while read -r m; do
      case "$m" in /root/*|/opt/*) [ -f "$m" ] && case "$m" in *.yml|*.yaml|*.toml|*.json|*.river|*.conf) cpm "$m" "$B/docker/mounts$m";; esac;; esac
    done
  done
fi
find "$B/nodes" -type d -empty -delete 2>/dev/null; mkdir -p "$B/nodes"

# 4. cron + logrotate
crontab -l 2>/dev/null | mask > "$B/cron/root.crontab"
for f in /etc/cron.d/*; do [ -f "$f" ] && ! dpkg -S "$f" >/dev/null 2>&1 && cpm "$f" "$B/cron/cron.d/$(basename "$f")"; done
for f in /etc/logrotate.d/*; do [ -f "$f" ] && ! dpkg -S "$f" >/dev/null 2>&1 && cpm "$f" "$B/cron/logrotate.d/$(basename "$f")"; done

# 5. scripts: /root (2 levels), /usr/local/bin, and anything cron or services call
{ find /root -maxdepth 2 \( -path /root/go -o -path '/root/.*' \) -prune -o -type f \( -name '*.sh' -o -name '*.py' -o -name '*.js' \) -print 2>/dev/null
  for f in /usr/local/bin/*; do [ -f "$f" ] && head -1 "$f" | grep -qE '^#!.*(ba)?sh' && echo "$f"; done
  cat "$B/cron/root.crontab" "$B"/cron/cron.d/* "$B"/systemd/* 2>/dev/null | grep -oE '/(root|opt|usr/local)/[^ ;"'"'"'>]+\.(sh|py|js)' ; } | sort -u | while read -r f; do
  cpm "$f" "$B/scripts$f"
done

# 6. env files -> .env.example (variable NAMES only, values never copied)
{ ls /etc/*.env 2>/dev/null; find /root /opt -maxdepth 3 \( -path /root/go -o -name data -o -name node_modules \) -prune -o -type f \( -name '.env' -o -name '*.env' -o -name '.env.*' \) -print 2>/dev/null; } | while read -r f; do
  d="$B/env$f.example"; mkdir -p "$(dirname "$d")"
  grep -E '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$f" | sed -E 's/=.*/=/' > "$d"
done

# 7. docker (compose files + run settings, masked)
if command -v docker >/dev/null && docker ps -aq >/dev/null 2>&1; then
  docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}' > "$B/docker/containers.txt"
  for c in $(docker ps -aq); do
    wd=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$c" 2>/dev/null)
    [ -n "$wd" ] && for f in "$wd"/*.yml "$wd"/*.yaml "$wd"/*.toml; do cpm "$f" "$B/docker$f"; done
    docker inspect -f '{{.Name}} image={{.Config.Image}} restart={{.HostConfig.RestartPolicy.Name}} mounts={{range .Mounts}}{{.Source}}:{{.Destination}} {{end}}' "$c" >> "$B/docker/run-settings.txt"
  done
fi

# 8. system facts useful for a rebuild
{ echo "host: $H  date: $D"; . /etc/os-release; echo "os: $PRETTY_NAME  kernel: $(uname -r)"; echo; lsblk -o NAME,SIZE,TYPE,MOUNTPOINT; echo; cat /etc/fstab | grep -vE '^#|^$'; } > "$B/system/disks.txt" 2>/dev/null
ufw status numbered > "$B/system/ufw.txt" 2>/dev/null
for b in $(ls /root/go/bin 2>/dev/null); do echo "$b: $(timeout 10 /root/go/bin/$b version 2>&1 | head -1)"; done > "$B/system/binaries.txt"
command -v go >/dev/null && go version >> "$B/system/binaries.txt"

# safety: final check, remove anything that still looks like a key file
find "$B" -type f \( -name '*priv_validator*' -o -name 'node_key.json' -o -name '*.pem' -o -name '*keyring*' -o -name '*.key' \) -delete
left=$(grep -rlE '[0-9]{8,10}:[A-Za-z0-9_-]{30,}|PRIVATE KEY-----' "$B" 2>/dev/null)
[ -n "$left" ] && { echo "WARNING: possible secret still in: $left"; }

tar -czf "$B.tar.gz" -C /root "$(basename "$B")" && rm -rf "$B"
echo
echo "Done. Files collected:"; tar -tzf "$B.tar.gz" | grep -v '/$' | sed "s#^$(basename "$B")/#  #"
tar -xzOf "$B.tar.gz" "$(basename "$B")/SKIPPED.txt" 2>/dev/null | sed 's/^/  /'
echo
echo "Backup: $B.tar.gz ($(du -h "$B.tar.gz" | cut -f1))"
echo "Download it (e.g. scp root@$(curl -s4 -m5 ifconfig.me):$B.tar.gz .) and send it to Claude for review. Nothing is pushed to GitHub from here."
