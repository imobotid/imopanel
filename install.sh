#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="/root/imopanel"

# Jika diekstrak langsung di /root atau folder lain, pindahkan rapi ke /root/imopanel
if [ "$SCRIPT_DIR" != "$TARGET_DIR" ]; then
  mkdir -p "$TARGET_DIR"
  for f in server.js package.json package-lock.json install.sh pack-release.sh samp-log-stream.js fqdn-manager.js allocation-manager.js security-hardening.js security-hardening.js public servers data.json fqdn.json allocations.json; do
    if [ -e "$SCRIPT_DIR/$f" ] && [ ! -e "$TARGET_DIR/$f" ]; then
      mv "$SCRIPT_DIR/$f" "$TARGET_DIR/"
    fi
  done
fi

cd "$TARGET_DIR"
mkdir -p "$TARGET_DIR/servers" "$TARGET_DIR/public"

dpkg --add-architecture i386 || true
apt-get update -y
apt-get install -y curl zip unzip libc6:i386 libstdc++6:i386 cpulimit || true

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

npm install --omit=dev
find "$TARGET_DIR/servers" -type f \( -name "samp03svr" -o -name "announce" -o -name "samp-npc" -o -name "*.sh" \) -exec chmod +x {} \; 2>/dev/null || true

NEW_IP=$(curl -4 -s --max-time 3 https://api.ipify.org || hostname -I | awk '{print $1}')

# Jika instalasi baru (belum ada data.json), buat struktur awal & alokasi default untuk VPS baru
if [ ! -f "$TARGET_DIR/data.json" ]; then
  cat << DATA > "$TARGET_DIR/data.json"
{
  "users": [
    {
      "id": "admin",
      "username": "admin",
      "password": "admin123",
      "role": "admin",
      "allowedServers": []
    }
  ],
  "servers": []
}
DATA
  cat << ALLOC > "$TARGET_DIR/allocations.json"
[
  {
    "id": "alloc_7777_init",
    "ip": "${NEW_IP}",
    "port": 7777,
    "alias": "Default SA:MP",
    "serverId": null,
    "isPrimary": false
  },
  {
    "id": "alloc_3060_init",
    "ip": "${NEW_IP}",
    "port": 3060,
    "alias": "Default Node.js / Bot",
    "serverId": null,
    "isPrimary": false
  }
]
ALLOC
else
  # Migrasi VPS: perbarui IP lama ke IP VPS baru di allocations.json & README
  if [ -f "$TARGET_DIR/allocations.json" ]; then
    sed -i -E "s/\"ip\": \"[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+\"/\"ip\": \"${NEW_IP}\"/g" "$TARGET_DIR/allocations.json" 2>/dev/null || true
  fi
  find "$TARGET_DIR/servers" -name "README_SAMP.txt" -exec sed -i "s/[0-9]\+\.[0-9]\+\.[0-9]\+\.[0-9]\+/${NEW_IP}/g" {} \; 2>/dev/null || true
fi

PANEL_DOMAIN=""
if [ -t 0 ]; then
  echo ""
  echo "=== KONFIGURASI DOMAIN / FQDN IMOPANEL ==="
  read -p "Masukkan Domain panel (kosongkan & Enter jika tidak punya domain / pakai localhost): " PANEL_DOMAIN || true
elif [ -e /dev/tty ]; then
  echo "" > /dev/tty
  echo "=== KONFIGURASI DOMAIN / FQDN IMOPANEL ===" > /dev/tty
  read -p "Masukkan Domain panel (kosongkan & Enter jika tidak punya domain / pakai localhost): " PANEL_DOMAIN < /dev/tty || true
fi

PANEL_DOMAIN=$(echo "$PANEL_DOMAIN" | sed -E 's#^https?://##; s#/.*$##; s#:[0-9]+$##' | tr -d ' ')

if [ -n "$PANEL_DOMAIN" ]; then
  cat << JSON > "$TARGET_DIR/fqdn.json"
{
  "domain": "${PANEL_DOMAIN}",
  "protocol": "https",
  "port": 3050,
  "mode": "domain"
}
JSON
  apt-get install -y nginx certbot python3-certbot-nginx || true
  (systemctl is-active --quiet apache2 && systemctl disable --now apache2 || true)
  cat << NGINX > /etc/nginx/sites-available/${PANEL_DOMAIN}
server {
    listen 80;
    server_name ${PANEL_DOMAIN};
    client_max_body_size 500M;

    location / {
        proxy_pass http://127.0.0.1:3050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 86400;
    }
}
NGINX
  ln -sf /etc/nginx/sites-available/${PANEL_DOMAIN} /etc/nginx/sites-enabled/${PANEL_DOMAIN}
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  nginx -t && systemctl enable --now nginx && systemctl reload nginx || true
  certbot --nginx -d ${PANEL_DOMAIN} --non-interactive --agree-tos --register-unsafely-without-email --redirect || true
else
  if [ ! -f "$TARGET_DIR/fqdn.json" ]; then
    cat << JSON > "$TARGET_DIR/fqdn.json"
{
  "domain": "",
  "protocol": "http",
  "port": 3050,
  "mode": "localhost"
}
JSON
  fi
fi

cat << 'SVC' > /etc/systemd/system/imopanel.service
[Unit]
Description=ImoPanel Pterodactyl
After=network.target
[Service]
Type=simple
WorkingDirectory=/root/imopanel
ExecStart=/usr/bin/node /root/imopanel/server.js
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
SVC

systemctl daemon-reload
systemctl enable --now imopanel
systemctl restart imopanel
ufw allow 3050/tcp >/dev/null 2>&1 || true
sleep 2

echo "=========================================="
if [ -n "$PANEL_DOMAIN" ]; then
  echo "IMOPANEL_AKTIF_DI: https://${PANEL_DOMAIN}"
else
  echo "IMOPANEL_AKTIF_DI: http://localhost:3050 (atau http://${NEW_IP}:3050)"
fi
echo "=========================================="
