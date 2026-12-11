# ImoPanel

**ImoPanel** adalah panel manajemen server VPS mandiri berbasis **Node.js** yang dirancang sebagai alternatif ringan dari Pterodactyl Panel. ImoPanel berjalan langsung di atas Linux tanpa Docker, Wings, maupun database eksternal (MySQL/Redis), sehingga sangat hemat RAM dan CPU untuk VPS spesifikasi kecil hingga menengah.

Panel ini mendukung pengelolaan berbagai layanan dalam satu antarmuka web responsif di HP maupun desktop, mulai dari server game **GTA San Andreas Multiplayer (SA:MP)** hingga **Bot Discord** dan aplikasi **Node.js**.

---

## Perbandingan Singkat

| Aspek | ImoPanel | Pterodactyl Panel |
| :--- | :--- | :--- |
| **Arsitektur** | Node.js murni + Systemd | PHP + Docker + Wings + MySQL + Redis |
| **Kebutuhan RAM Minimal** | 512 MB - 1 GB RAM | Minimal 2 GB - 4 GB RAM |
| **Waktu Instalasi** | 1 - 2 menit (1 perintah) | 15 - 30 menit |
| **Backup & Migrasi** | Per-server ZIP & arsip penuh | Dump database + volume Docker |
| **Dukungan GTA SA:MP** | Otomatis pustaka 32-bit & live log | Perlu konfigurasi container khusus |

## Fitur Utama

* **Monitoring Resource & Kuota (CPU, RAM, Disk):** Pemantauan real-time pemakaian CPU, RAM, penyimpanan Disk, dan Uptime lengkap dengan grafik riwayat serta pembatasan kuota Disk otomatis saat unggah file.
* **Manajemen Multi-Server:** Jalankan banyak server sekaligus (GTA SA:MP 0.3.7 / 0.3DL, Bot Discord, aplikasi Node.js) dengan pengaturan batas Disk (MB), RAM (MB), dan CPU (%).
* **Startup & Penjadwalan Otomatis (Schedules):** Atur perintah startup kustom, opsi Auto-Restart saat server berhenti mendadak, serta jadwal otomatis harian untuk Restart maupun Backup ZIP.
* **Konsol Web Real-Time & Stream Log SA:MP:** Terminal interaktif langsung di browser untuk proses Node.js serta pembacaan `server_log.txt` secara langsung untuk server GTA SA:MP.
* **Manajer File & Ekstraktor Arsip:** Unggah multi-file dengan indikator progres, edit langsung file konfigurasi maupun script (`.cfg`, `.pwn`, `.cs`, `.js`, `.json`, `.ini`, `.env`), serta ekstrak arsip `.zip` dengan indikator status proses.
* **Backup ZIP Per-Server & Sistem:** Buat cadangan arsip `.zip` langsung dari masing-masing server atau cadangan penuh seluruh panel.
* **Koneksi Antar-Server (1 VPS Bridge) Terisolasi:** Komunikasi lokal antar-server dalam satu VPS dengan penyaringan otomatis berdasarkan kepemilikan akun pengguna.
* **Allocation Manager Mandiri (Admin):** Tambah IP dan port tunggal atau rentang port (`7777-7785`), buka firewall UFW otomatis, dan atur port Primary per server.
* **FQDN & Domain Dinamis:** Tautkan domain/subdomain dengan Nginx + SSL HTTPS otomatis, atau gunakan mode `localhost:3050` / IP VPS jika tanpa domain.
* **Privasi & Keamanan Berlapis:** Informasi spesifikasi host VPS khusus Admin, anti brute-force login, rate limiter API, proteksi directory traversal, dan penyembunyian kredensial sensitif.

* **Unduh File, Folder (.zip), & Backup Server:** Unduh file satuan, folder otomatis terkompresi `.zip`, maupun arsip backup penuh langsung dari Manajer File, lengkap dengan pencarian cepat file dan tombol salin log konsol.

---

## Persyaratan Sistem

* **OS:** Ubuntu 20.04 / 22.04 / 24.04 LTS atau Debian 11 / 12 (64-bit)
* **Akses:** Root VPS
* **Spesifikasi Minimal:** 1 vCPU, 1 GB RAM, 10 GB Storage

---

## Instalasi Cepat (1 Perintah)

Jalankan perintah berikut sebagai `root` di terminal VPS baru:

```bash
git clone https://github.com/imobotid/imopanel.git /root/imopanel && bash /root/imopanel/install.sh
```

Selama instalasi berjalan:
1. Skrip otomatis memasang Node.js, pustaka 32-bit untuk SA:MP (`libc6:i386`, `libstdc++6:i386`), serta `cpulimit`.
2. Saat diminta memasukkan **Domain panel**, ketik domain/subdomain yang sudah diarahkan ke IP VPS (Nginx & SSL HTTPS otomatis terpasang), atau tekan **Enter** untuk memakai mode `localhost:3050` / IP VPS.

---

## Akses Login Awal

Buka alamat panel yang muncul di akhir instalasi, lalu masuk dengan akun bawaan:

* **Username:** `admin`
* **Password:** `admin123`

**Penting:** Segera ganti password akun `admin` melalui pengaturan akun setelah berhasil login pertama kali.

---

## Struktur File Proyek

* `server.js` — Inti backend HTTP/API ImoPanel dan pengelola proses server.
* `resource-monitor.js` — Pemantau metrik CPU/RAM/Disk, pembatas kuota penyimpanan, penjadwal otomatis, dan backup per-server.
* `install.sh` — Skrip instalasi otomatis dependensi, layanan `systemd`, Nginx, dan SSL.
* `security-hardening.js` — Modul keamanan (anti brute-force, rate limiter, sanitasi API, proteksi file).
* `allocation-manager.js` — Pengelola alokasi IP, port, dan aturan firewall UFW.
* `fqdn-manager.js` — Pengelola domain dinamis, Nginx reverse proxy, dan sertifikat SSL.
* `samp-log-stream.js` — Pembaca log real-time khusus server GTA SA:MP (`server_log.txt`).
* `pack-release.sh` — Pembuat paket rilis bersih dan arsip backup lengkap.
* `public/` — Antarmuka web responsif ImoPanel.

---

## Pembaruan & Backup

* **Memperbarui file panel di VPS tanpa menghapus data server & akun:**
  ```bash
  cd /root/imopanel && git pull && npm install --omit=dev && systemctl restart imopanel
  ```
* **Membuat Backup Lengkap (Panel + Server + Akun):**
  ```bash
  bash /root/imopanel/pack-release.sh
  ```
  Simpan file `/root/imopanel-backup.zip` ke perangkat pribadi atau cloud. Untuk memulihkan di VPS baru, instal ImoPanel terlebih dahulu lalu ekstrak `imopanel-backup.zip` ke `/root/imopanel` dan jalankan `systemctl restart imopanel`.

---

## Pemecahan Masalah

* **Cek status layanan panel:** `systemctl status imopanel`
* **Lihat log layanan terbaru:** `journalctl -u imopanel -n 30 --no-pager`
* **Restart layanan panel:** `systemctl restart imopanel`

---

## Lisensi

Dirilis di bawah lisensi **MIT** oleh **imobotid**.
