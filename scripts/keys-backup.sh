#!/usr/bin/env bash
# Collects this server's KEY FILES into ONE encrypted file for the owner's OFFLINE backup.
# Never upload the result anywhere (not GitHub, not Claude, not a chat). Download it, store it offline, delete it here.
#
#   curl -fsSLo /root/keys-backup.sh https://raw.githubusercontent.com/VickyPulsican/vickypulsican-site/main/scripts/keys-backup.sh
#   sudo bash /root/keys-backup.sh
#
# It asks for a password twice (AES-256). Without that password the file is useless, so keep the password offline too.
# Restore on a new server:
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in keys-<host>-<date>.tar.gz.enc | tar -xzvf - -C /restore
set -u
[ -t 0 ] || { echo "Run it as a file (sudo bash /root/keys-backup.sh), not through a pipe: it must ask for a password."; exit 1; }
NAME="${1:-$(hostname)}"; D=$(date -u +%F)
OUT="/root/keys-$NAME-$D.tar.gz.enc"
LIST=$(mktemp)

{
  # Cosmos/CometBFT validators and nodes: consensus key, node key, sign state, keyrings (also nodes kept under /var/lib)
  find /root /home /data /opt /var/lib -maxdepth 4 -type f \( -path '*/config/priv_validator_key.json' -o -path '*/config/node_key.json' -o -path '*/data/priv_validator_state.json' \) 2>/dev/null
  find /root /home /data /opt /var/lib -maxdepth 3 -type d -name 'keyring-*' 2>/dev/null
  # Qubit (post-quantum chain, not Cosmos): validator key + validator set, and any --key-file named in its service
  ls -d /etc/qubit 2>/dev/null
  systemctl show -p ExecStart --value qubit-node 2>/dev/null | grep -oE -- '--key-file[= ][^ ;]+' | awk -F'[= ]' '{print $2}'
  # Redbelly governor keys
  ls -d /etc/redbelly/.privatekey /etc/redbelly/.identitykey 2>/dev/null
  # Gno secrets + old Gno key backups (small files only)
  find /opt/gno /root -maxdepth 3 -type d -name secrets 2>/dev/null
  find /root -maxdepth 3 -path '/root/gno-*backup*/*' -type f -size -5M 2>/dev/null
  # GenLayer keystore + env, Humanode keys
  find /opt/genlayer /root /data -maxdepth 7 \( -type d -iname '*keystore*' -o -name secret_ed25519 \) -not -path '*/node_modules/*' -not -path '/root/go/*' 2>/dev/null
  # env files and bot scripts (they hold Telegram tokens / passwords)
  ls -d /etc/*.env /root/*.env /root/.*.env /root/*/.env 2>/dev/null
  ls -d /root/*.sh /root/*/*.sh /root/*.py /root/tenderduty/config.yml 2>/dev/null
} | grep -vE '/(go|genesis-crypto[^/]*|optbot)/' | sort -u > "$LIST"

[ -s "$LIST" ] || { echo "No key files found."; rm -f "$LIST"; exit 1; }
size=$(tar -czf - -T "$LIST" 2>/dev/null | wc -c)
[ "$size" -gt 300000000 ] && { echo "Too big ($size bytes), check the list:"; cat "$LIST"; rm -f "$LIST"; exit 1; }

echo "=== Files going into the encrypted backup ($NAME):"; sed 's/^/  /' "$LIST"; echo
echo "Choose a strong password (write it down OFFLINE; without it the backup cannot be opened)."
tar -czf - -T "$LIST" 2>/dev/null | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -out "$OUT" || { echo "encryption failed"; rm -f "$OUT" "$LIST"; exit 1; }
chmod 600 "$OUT"
echo
echo "Test (asks the password, lists the files, extracts nothing):"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$OUT" | tar -tzf - | tail -3 && echo "  ...decrypt OK"
rm -f "$LIST"
echo
echo "Backup: $OUT ($(du -h "$OUT" | cut -f1))"
echo "1) Download it with WinSCP to an OFFLINE place (USB / encrypted drive). Never upload it anywhere."
echo "2) Then delete it here:  shred -u $OUT"
