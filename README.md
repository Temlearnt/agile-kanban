# FlowBoard

FlowBoard adalah website Kanban untuk menyusun backlog dan berkolaborasi dalam pengerjaan proyek. Neon menangani autentikasi dan menyimpan data aplikasi. Backlog dapat disinkronkan dengan folder proyek lokal melalui CLI.


## Gambaran alur kerja

1. Admin membuat proyek dan memberi akses anggota berdasarkan email.
2. Anggota mendaftar atau masuk dengan email yang diberi akses.
3. Developer dapat mengubah backlog; Viewer hanya dapat membacanya.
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
```

`NEXT_PUBLIC_NEON_URL` dipakai Neon SDK untuk Auth dan Data API. `DATABASE_URL` dipakai server untuk query PostgreSQL langsung dan tidak boleh diekspos ke browser. Tambahkan domain deployment ke trusted domains Neon Auth.

Jalankan [migrations/001_flowboard.sql](migrations/001_flowboard.sql) di Neon SQL Editor, lalu jalankan:

```sh
npm install
npm run dev
```

Laporan feedback dan lampirannya disimpan di Neon PostgreSQL. Lampiran dibatasi 3 MB.

## Akun dan migrasi

Akun email/password perlu dibuat ulang melalui halaman daftar Neon Auth karena hash kata sandi dari sistem sebelumnya tidak dapat digunakan Neon Auth. Data proyek lama memerlukan pemetaan ID pemilik ke ID akun Neon setelah akun baru dibuat. Lihat [arsitektur](docs/ARCHITECTURE.md) dan [panduan autentikasi Neon](https://neon.com/docs/auth/quick-start/nextjs-api-only).

Email anggota yang diberi akses bisa digunakan untuk mendaftar atau masuk. Aplikasi belum mengirim email undangan proyek secara otomatis; pemilik perlu membagikan email akun yang harus digunakan.

Untuk gambaran penggunaan CLI, lihat [cli/README.md](cli/README.md).
