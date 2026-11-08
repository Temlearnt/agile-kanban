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

### Environment variables

Atur variabel berikut di `.env.local` dan di Vercel Project Settings → Environment Variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
NEXT_PUBLIC_SITE_URL=https://<domain-aplikasi>
```

`NEXT_PUBLIC_SITE_URL` opsional jika memakai domain Vercel default. `SUPABASE_SECRET_KEY` hanya untuk server dan tidak boleh memakai awalan `NEXT_PUBLIC_`. Kode masih menerima nama key lama `NEXT_PUBLIC_SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` selama migrasi.

### Alur undangan

Jika email belum memiliki akun, FlowBoard mengirim undangan Supabase. Penerima membuka tautan, membuat kata sandi, lalu masuk dengan email tersebut; proyek yang mengundang akan muncul di dashboard. Jika email sudah memiliki akun, akses proyek langsung ditambahkan dan penerima dapat membukanya setelah masuk. Atur URL aplikasi di Supabase Authentication → URL Configuration, dan izinkan URL callback `/auth/callback` pada redirect URLs.

Pengguna yang sudah masuk dapat mengirim laporan bug atau saran lewat tombol **Masukan** di kanan bawah. Laporan dan lampiran disimpan privat. Jalankan migrasi terbaru di `supabase/migrations` pada Supabase SQL Editor sebelum memakai fitur ini.
