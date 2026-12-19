#!/usr/bin/env bash
# Read-only inventory of one server: nodes, versions, key settings, ports, web domains,
# certificates, firewall, cron jobs, disk. Changes nothing.
# Secrets are never printed: bot scripts and .env files are listed by name only, and anything
# that looks like a token, password or private key is masked.
#
#   curl -s https://raw.githubusercontent.com/VickyPulsican/vickypulsican-site/main/scripts/infra-report.sh | sudo bash
#
# Output is shown and also saved to /root/infra-report-<hostname>-<date>.md
set -u
export LC_ALL=C
OUT="/root/infra-report-$(hostname)-$(date -u +%F).md"

mask() {
  sed -E \
    -e 's/[0-9]{8,10}:[A-Za-z0-9_-]{30,}/***TG_TOKEN***/g' \
    -e 's/((token|secret|passw(or)?d|api[_-]?key|private[_-]?key|mnemonic)[A-Za-z_]*[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\1***/Ig' \
    -e 's/\b[0-9a-fA-F]{64}\b/***HEX64***/g'
}
sec() { printf '\n## %s\n\n' "$1"; }
code() { echo '```'; cat; echo '```'; }

report() {
echo "# Infra report: $(hostname)"
echo
echo "Generated $(date -u '+%F %T UTC') by infra-report.sh (read-only)"

sec "System"
{
  echo "hostname : $(hostname)  ($(hostname -f 2>/dev/null))"
  echo "public ip: $(curl -s4 -m 5 ifconfig.me 2>/dev/null || echo '?')"
  echo "os       : $(. /etc/os-release 2>/dev/null; echo "$PRETTY_NAME") · kernel $(uname -r) (installed: $(ls -1 /boot/vmlinuz-* 2>/dev/null | sed 's#.*/vmlinuz-##' | sort -V | tail -1))"
  echo "uptime   : $(uptime -p)"
  echo "cpu/ram  : $(nproc) cores · $(free -h | awk '/Mem/{print $2" RAM, "$3" used"}')"
  [ -f /var/run/reboot-required ] && echo "NOTE     : reboot required"
} | code
df -h -x tmpfs -x devtmpfs -x overlay -x squashfs | awk 'NR==1||$2~/[GT]$/' | code

sec "Running services (non-system)"
systemctl list-units --type=service --state=running --no-legend 2>/dev/null | awk '{print $1}' \
 | grep -vE '^(systemd|dbus|ssh|cron|rsyslog|polkit|getty|serial|snapd|multipathd|udisks|unattended|networkd|ModemManager|packagekit|irqbalance|qemu|user@|fwupd|upower|thermald|chrony|atd|lvm|accounts|setvl|sysstat|apport|containerd|xe-linux|systemd-)' \
 | while read -r u; do
     ex=$(systemctl show -p ExecStart --value "$u" 2>/dev/null | sed -E 's/.*path=([^ ;]+).*argv\[\]=([^;]*);.*/\2/' | head -c 220)
     lim=$(systemctl show -p CPUQuotaPerSecUSec,Nice,User,WorkingDirectory "$u" 2>/dev/null | grep -vE '=$|=infinity$|Nice=0$' | tr '\n' ' ')
     echo "- \`$u\` · $ex · $lim"
   done | mask

sec "Blockchain nodes (homes with config/config.toml)"
# map: resolved home -> "service binary" (from running services' ExecStart --home)
declare -A SVC BIN
while read -r u; do
  argv=$(systemctl show -p ExecStart --value "$u" 2>/dev/null | sed -nE 's/.*argv\[\]=([^;]*);.*/\1/p')
  hh=$(echo "$argv" | grep -oE -- '--home[= ][^ ]+' | head -1 | sed -E 's/--home[= ]//')
  [ -n "$hh" ] || continue
  r=$(readlink -f "$hh"); SVC[$r]="${SVC[$r]:-}$u "; BIN[$r]=$(echo "$argv" | awk '{print $1}')
done < <(systemctl list-units --type=service --state=running --no-legend 2>/dev/null | awk '{print $1}')
homes=$( { printf '%s\n' "${!SVC[@]}"; for d in /root/.[a-z]* /data/*; do [ -f "$d/config/config.toml" ] && readlink -f "$d"; done; } | sort -u)
for h in $homes; do
  [ -f "$h/config/config.toml" ] || continue
  svc="${SVC[$h]:-not running}"; bin="${BIN[$h]:-}"
  c="$h/config/config.toml"; a="$h/config/app.toml"
  chain=$(grep -m1 -oE '"chain_id": *"[^"]*"' "$h/config/genesis.json" 2>/dev/null | cut -d'"' -f4)
  echo "### $h"
  {
    echo "service     : ${svc}  binary: ${bin:-?}"
    [ -n "$bin" ] && [ -x "$bin" ] && echo "version     : $(timeout 10 "$bin" version 2>&1 | head -1)"
    echo "chain-id    : ${chain:-?}   moniker: $(grep -m1 '^moniker' "$c" | cut -d'"' -f2)"
    echo "p2p / rpc   : $(awk '/^\[p2p\]/{s=1} s&&/^laddr/{print $3; exit}' "$c") / $(awk '/^\[rpc\]/{s=1} s&&/^laddr/{print $3; exit}' "$c")"
    echo "peers       : $(grep -m1 '^persistent_peers' "$c" | tr ',' '\n' | grep -c @) persistent · indexer $(grep -m1 '^indexer' "$c" | cut -d'"' -f2) · double_sign_check $(grep -m1 '^double_sign_check_height' "$c" | awk '{print $3}')"
    if [ -f "$a" ]; then
      echo "gas         : $(grep -m1 '^minimum-gas-prices' "$a" | cut -d'"' -f2)"
      echo "pruning     : $(grep -m1 '^pruning ' "$a" | cut -d'"' -f2) keep $(grep -m1 '^pruning-keep-recent' "$a" | cut -d'"' -f2) interval $(grep -m1 '^pruning-interval' "$a" | cut -d'"' -f2)"
      echo "snapshots   : interval $(awk '/^\[state-sync\]/{s=1} s&&/^snapshot-interval/{print $3; exit}' "$a") keep $(awk '/^\[state-sync\]/{s=1} s&&/^snapshot-keep-recent/{print $3; exit}' "$a")"
      for s in api grpc json-rpc; do
        awk -v S="[$s]" '$0==S{f=1;next} /^\[/{f=0} f&&/^(enable|address|ws-address)[[:space:]]*=/{printf "%s ", $0}' "$a" | sed "s/^/$s: /"; echo
      done | grep -v "^$" | sed 's/^/            /'
    fi
    echo "validator   : $( [ -s "$h/config/priv_validator_key.json" ] && echo 'priv_validator_key.json present (key NOT shown)' || echo 'no key file')"
    echo "data size   : $(timeout 120 du -sh "$h/data" 2>/dev/null | cut -f1)  ($(df -h "$h" | awk 'NR==2{print $6}'))"
  } | code
done

sec "Listening ports"
ss -ltnpH 2>/dev/null | awk '{split($6,p,"\""); print p[2], $4}' | sort -k1,1 -k2,2V | uniq | code

sec "Docker"
(docker ps --format '{{.Names}} · {{.Image}} · {{.Ports}}' 2>/dev/null || echo "no docker") | code

sec "Web server sites (enabled)"
for f in /etc/apache2/sites-enabled/*.conf /etc/nginx/sites-enabled/*; do
  [ -f "$f" ] || continue
  echo "- \`$(basename "$f")\`: $(grep -hoE '^\s*(ServerName|ServerAlias|server_name)\s+.*' "$f" | awk '{$1=""; print}' | tr -s ' \n' ' ' | sed 's/;//g') → $(grep -hoE '(ProxyPass|proxy_pass)\s+\S+\s*\S*|DocumentRoot\s+\S+|root\s+\S+' "$f" | grep -v ProxyPassReverse | awk '{print $NF}' | sort -u | tr '\n' ' ')"
done
[ -d /etc/apache2/mods-enabled ] && echo "- apache modules: $(ls /etc/apache2/mods-enabled/ | grep -E 'evasive|ratelimit|qos|headers|http2' | sed 's/\..*//' | sort -u | tr '\n' ' ')"

sec "SSL certificates"
certbot certificates 2>/dev/null | grep -E 'Certificate Name|Identifiers|Domains|Expiry' | sed 's/^ *//' | code

sec "Firewall"
(ufw status verbose 2>/dev/null | grep -vE '^$' || echo "ufw not installed") | code

sec "Cron jobs"
{ echo "# root crontab"; crontab -l 2>/dev/null | grep -vE '^\s*(#|$)';
  for f in /etc/cron.d/*; do echo "# $f"; grep -vE '^\s*(#|$)|^(SHELL|PATH|MAILTO)=' "$f"; done; } 2>/dev/null | mask | code

sec "Scripts and env files in /root (names only, contents never read)"
{ ls -1 /root/*.sh /root/*/*.sh 2>/dev/null; ls -1a /root/.env* /root/*.env /root/*/.env /root/*/*.env 2>/dev/null | sed 's/$/   (env, not shown)/'; } | code

sec "SSH keys in /root/.ssh (public fingerprints only; GitHub deploy keys)"
{ for f in /root/.ssh/*.pub; do [ -f "$f" ] && printf '%s  %s\n' "$(basename "$f")" "$(ssh-keygen -lf "$f" 2>/dev/null)"; done
  echo "# GitHub hosts this VPS can push/pull with SSH (from ~/.ssh/config)"; grep -iE '^\s*(Host|IdentityFile) ' /root/.ssh/config 2>/dev/null; } | code
}

report 2>/dev/null | tee "$OUT"
echo
echo "Saved to $OUT"
