# ImoPanel

Panel manajemen server VPS ringan berbasis Node.js (tanpa Docker) dengan antarmuka modern terinspirasi Pterodactyl untuk mengelola server game (SA:MP), bot Discord/Node.js, dan aplikasi web.

## Fitur Lengkap

* **Manajemen Daya & Konsol Real-Time:** Start, Stop, Restart, Kill proses dengan penangkapan output `stdout`/`stderr` dan log server langsung di kotak terminal scrollable dilengkapi tombol **Salin Log**.
* **Manajer File Bergaya Pterodactyl (Menu Titik Tiga `⋮`):**
  * **Edit File:** Editor kode langsung di browser untuk `.cfg`, `.pwn`, `.cs`, `.js`, `.json`, `.ini`, dan lainnya.
  * **Rename & Duplicate:** Ubah nama atau gandakan file/folder dengan cepat.
  * **Archive & Unarchive (.zip):** Kompres file/folder menjadi `.zip` atau ekstrak arsip `.zip` dengan indikator loading.
  * **Download File, Folder (.zip), & Backup Server:** Unduh file satuan, folder otomatis terkompresi `.zip`, atau seluruh backup server langsung ke perangkat.
  * **Pencarian Cepat File:** Filter instan file dan folder di dalam direktori aktif.
* **Monitoring Resource & Kuota Disk:** Grafik pemakaian CPU, RAM, latensi koneksi, serta batas kuota penyimpanan per server.
* **Isolasi Multi-User & Jaringan Port:** Sinkronisasi otomatis port Primary Allocation ke firewall UFW, environment `PORT`, `server.cfg`, `.env`, dan `config.json`, serta isolasi daftar server per akun user.
* **Auto-Backup & Penjadwalan (Schedules):** Jadwal restart/stop otomatis berbasis cron dan pencadangan berkala.

## Instalasi & Pembaruan

```bash
git clone [https://github.com/imobotid/imopanel.git](https://github.com/imobotid/imopanel.git) /root/imopanel
cd /root/imopanel && npm install --omit=dev && node server.js
```

Untuk memperbarui instalasi yang sudah terhubung Git:

```bash
cd /root/imopanel && git pull && npm install --omit=dev && systemctl restart imopanel
```
