#!/bin/bash
set -e
cd /root/imopanel

rm -f /root/imopanel-clean.zip /root/imopanel-backup.zip

# 1. Paket Bersih untuk diinstal di VPS orang lain (tanpa data pribadi & tanpa node_modules)
zip -r /root/imopanel-clean.zip . \
  -x "node_modules/*" \
  -x "servers/*" \
  -x "data.json" \
  -x "fqdn.json" \
  -x "allocations.json" \
  -x "*.bak*" \
  -x "*.tmp*" \
  -x "*.log"

# 2. Paket Backup Penuh (termasuk seluruh server GTA SA:MP & Bot Discord kamu)
zip -r /root/imopanel-backup.zip . \
  -x "node_modules/*" \
  -x "**/node_modules/*" \
  -x "*.bak*" \
  -x "*.tmp*"

ls -lh /root/imopanel-clean.zip /root/imopanel-backup.zip
echo "PAKET_ZIP_RAPI_SIAP"
