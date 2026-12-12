# FlowBoard

FlowBoard adalah website Kanban untuk menyusun backlog dan berkolaborasi dalam pengerjaan proyek. Neon menangani autentikasi dan menyimpan data aplikasi. Backlog dapat disinkronkan dengan folder proyek lokal melalui CLI.


## Gambaran alur kerja

1. User membuat proyek dan otomatis menjadi Pemilik.
2. Anggota mendaftar atau masuk dengan email yang diberi akses.
3. Pemilik mengatur tingkat akses proyek dan peran fungsional anggota.
4. Developer dapat menarik backlog ke folder kerja, mengerjakannya dengan AI di VS Code, lalu mengirim pembaruannya kembali melalui CLI.

Website hanya mengelola data backlog. Source code proyek tetap berada di komputer pengguna; CLI hanya menyinkronkan snapshot backlog.

## Komponen utama

- **Website:** Next.js untuk autentikasi, dashboard, board, dan pengelolaan anggota.
- **Backend:** Neon Managed Better Auth untuk akun dan sesi, Neon PostgreSQL untuk data proyek dan feedback.
- **CLI:** alat terminal terpisah untuk sinkronisasi backlog dengan folder proyek lokal.
- **Hosting:** website dapat dijalankan lokal atau di-deploy sebagai aplikasi serverless di Vercel.

## Menjalankan lokal

Di Neon Console, aktifkan **Managed Better Auth** dan **Data API** pada branch yang digunakan. Salin URL Data API dari halaman Connect, lalu siapkan `.env.local`:

```env
NEXT_PUBLIC_NEON_URL=https://ep-xxxx.neon.build/neondb
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
NEXT_PUBLIC_APP_URL=http://localhost:3000
RESEND_API_KEY=re_...
FLOWBOARD_EMAIL_FROM=FlowBoard <undangan@domain-terverifikasi.example>
```

`NEXT_PUBLIC_NEON_URL` dipakai Neon SDK untuk Auth dan Data API. `DATABASE_URL` dipakai server untuk query PostgreSQL langsung dan tidak boleh diekspos ke browser. Tambahkan domain deployment ke trusted domains Neon Auth.

Untuk instalasi baru, jalankan migration `001` sampai `009` secara berurutan pada database pengembangan atau branch Neon non-produksi. Migration `006` menjadi fondasi tabel dan permission baru; `007`, `008`, dan `009` bergantung pada tabel tersebut dan harus dijalankan setelahnya. Migration bersifat aditif dan tidak menghapus data lama. Sebelum rollout data yang sudah ada, ikuti [rencana rollout Fase 1](docs/PHASE1_REVIEW.md) dan verifikasi pada salinan database. Jangan jalankan migrasi langsung ke database produksi tanpa backup dan prosedur rollout.

Untuk webhook Git per repositori (termasuk Bitbucket), terapkan juga `migrations/016_per_repository_git_webhook_secrets.sql` setelah migration 006 dan 007. Secret kemudian diatur pada masing-masing repositori di halaman Konten Proyek dan harus sama dengan secret di pengaturan webhook provider.

Lampiran kartu baru disimpan di Cloudinary. Isi `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, dan `CLOUDINARY_API_SECRET` dari Cloudinary Console sebagai environment variables server (jangan gunakan prefix `NEXT_PUBLIC_`), lalu terapkan `migrations/017_cloudinary_attachments.sql` setelah migration 011 dan 012. Unggahan baru mendukung file hingga 25 MB; URL unduh bersifat sementara dan hanya dibuat setelah pemeriksaan akses proyek. File lama di S3/R2 tetap dapat dibaca bila konfigurasi S3/R2 lama masih tersedia.

Setelah migration yang diperlukan diterapkan, jalankan:

```sh
npm ci
npm run dev
```

Laporan feedback dan lampirannya disimpan di Neon PostgreSQL. Lampiran dibatasi 3 MB.

## Akun dan migrasi

Akun email/password perlu dibuat ulang melalui halaman daftar Neon Auth karena hash kata sandi dari sistem sebelumnya tidak dapat digunakan Neon Auth. Data proyek lama memerlukan pemetaan ID pemilik ke ID akun Neon setelah akun baru dibuat. Lihat [arsitektur](docs/ARCHITECTURE.md) dan [panduan autentikasi Neon](https://neon.com/docs/auth/quick-start/nextjs-api-only).

Undangan proyek dikirim melalui Resend. Konfigurasikan `RESEND_API_KEY`, `FLOWBOARD_EMAIL_FROM`, dan `NEXT_PUBLIC_APP_URL` seperti dijelaskan pada [panduan email](docs/EMAIL.md). Jangan pernah mengekspos API key ke browser.

Untuk gambaran penggunaan CLI, lihat [cli/README.md](cli/README.md).

## Pembuat, Hak Cipta & Lisensi

- **Pembuat:** Putu Sutha Satyawan ([GitHub @Temlearnt](https://github.com/Temlearnt))
- **Email:** `putusuthasatyawan@gmail.com`
- **Repositori:** [github.com/Temlearnt/agile-kanban](https://github.com/Temlearnt/agile-kanban)
- **Hak Cipta:** `Copyright (c) 2026 Putu Sutha Satyawan`
- **Lisensi:** [MIT License](LICENSE) — penggunaan ulang, modifikasi, maupun distribusi wajib menyertakan pemberitahuan hak cipta dan izin lisensi MIT asli.

## Proteksi Anti-REA (Anti Copy-Paste & Anti Reverse-Engineering)

Aplikasi ini dilindungi tiga lapis arsitektur **Anti-REA** (`antirea`):

1. **L1 — Agent Instruction Barriers:** File `.re-deny`, `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, dan `.cursor/rules/antirea.mdc` melarang agen AI otomatis melakukan *reverse engineering*, *scraping* massal, atau kloning kode tanpa atribusi hak cipta.
2. **L2 — Terminal Shims & Self-Healing Guard:** Skrip `scripts/antirea-guard.mjs` (`npm run antirea:check` / `postinstall` / `prebuild`) menjaga integritas berkas lisensi serta memasang interceptor shim (`rea`, `rea-agents`) di `node_modules/.bin`.
3. **L3 — Build, HTTP & Runtime Hardening:** Source map produksi dinonaktifkan (`productionBrowserSourceMaps: false`), header keamanan HTTP diaktifkan di `next.config.ts`, biner desktop Tauri di-strip (`strip = true`, `lto = true`), dan komponen `AntiReaGuard` membatasi salin-tempel massal serta shortcut inspeksi kasual tanpa mengganggu input form, salinan perintah CLI, atau fungsionalitas papan Kanban.

