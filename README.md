# FlowBoard

FlowBoard adalah website Kanban untuk menyusun backlog dan berkolaborasi dalam pengerjaan proyek. Backlog disimpan di Supabase dan dapat disinkronkan dengan folder proyek lokal melalui CLI.

## Gambaran alur kerja

1. Admin membuat proyek dan mengundang anggota menggunakan email.
2. Anggota membuka board sesuai akses yang diberikan.
3. Developer dapat mengubah backlog; Viewer hanya dapat membacanya.
4. Developer dapat menarik backlog ke folder kerja, mengerjakannya dengan AI di VS Code, lalu mengirim pembaruannya kembali melalui CLI.

Website hanya mengelola data backlog. Source code proyek tetap berada di komputer pengguna; CLI hanya menyinkronkan snapshot backlog.

## Komponen utama

- **Website:** Next.js untuk autentikasi, dashboard, board, dan pengelolaan anggota.
- **Backend:** Supabase Auth dan PostgreSQL dengan pembatasan akses berbasis role.
- **CLI:** alat terminal terpisah untuk sinkronisasi backlog dengan folder proyek lokal.
- **Hosting:** website dapat dijalankan lokal atau di-deploy sebagai aplikasi serverless di Vercel.

Arsitektur, dokumentasi CLI, dan konfigurasi email tersedia di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [cli/README.md](cli/README.md), dan [docs/GMAIL-SMTP.md](docs/GMAIL-SMTP.md). Undangan proyek dan pemulihan password dikirim oleh Supabase Auth; setup Gmail SMTP dilakukan di Authentication → SMTP Settings pada Supabase Dashboard.

## Menjalankan lokal

Siapkan konfigurasi Supabase di environment lokal, lalu jalankan:

```sh
npm install
npm run dev
```

Untuk gambaran penggunaan CLI, lihat [cli/README.md](cli/README.md). Konfigurasi database dan environment diperlukan agar login, kolaborasi, dan sinkronisasi dapat digunakan.
