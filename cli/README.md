# FlowBoard CLI

FlowBoard CLI adalah alat terminal untuk menghubungkan backlog di website dengan folder proyek lokal yang dibuka di VS Code.

## Gambaran alur kerja

1. Pengguna masuk dengan akun FlowBoard melalui CLI.
2. Folder proyek lokal ditautkan ke proyek Kanban menggunakan project key.
3. CLI menarik snapshot backlog ke folder tersebut.
4. AI di VS Code dapat membaca snapshot sebagai konteks pengerjaan.
5. Setelah perubahan ditinjau, CLI mengirim backlog yang diperbarui kembali ke website.

### Context pack per peran

Jalankan dari folder proyek yang sudah ditautkan:

```bash
npm run flowboard -- init --role developer
npm run flowboard -- pull
npm run flowboard -- context FB-123 --budget 4000 --role qa
npm run flowboard -- context --stats
npm run flowboard -- role qa
npm run flowboard -- doctor
```

`init` membuat `.flowboard/INDEX.md`, brief/glossary lokal, konteks peran, folder task, `.state.json`, serta `AGENTS.md`/`CLAUDE.md` jika file tersebut belum ada. `context` meminta satu item berdasarkan key stabil ke API; server menerapkan permission dan visibility sebelum mengembalikan detail, relasi, dan komentar. Output disimpan satu item pada `.flowboard/tasks/` dan estimasi token memakai pendekatan karakter/4. Isi brief dan konteks peran tetap lokal. Role CLI tidak menambah izin akun.

CLI menyinkronkan data backlog. File source code proyek tetap lokal dan tidak dikirim ke website. Pengecualian yang disengaja: `doc new`/`doc push` dan `diagram new`/`diagram push` dengan `--file <path>` membaca dan mengunggah isi file yang dipilih sebagai konten dokumen atau sumber diagram. Periksa path dan isi file sebelum menjalankan perintah tersebut; jangan menunjuk file source code atau file yang memuat secret.

## Akses dan keamanan

- Admin dan Developer dapat menarik serta mengirim perubahan backlog.
- Viewer hanya dapat menarik dan membaca backlog.
- Login memakai email dan kata sandi FlowBoard melalui domain `https://agilekanban.vercel.app`; URL database dan API key tidak perlu dimasukkan.
- CLI berkomunikasi dengan backend website; service role key tidak diperlukan di CLI.
- File konfigurasi koneksi dan sesi login disimpan lokal di komputer pengguna.
- Context pack hanya meminta metadata backlog item yang diizinkan server; source code tidak dikirim. Saat ini kredensial CLI tetap memakai file lokal `~/.flowboard/auth.json`; integrasi keychain OS dan token CLI project-scoped belum selesai.

Untuk menjalankan CLI diperlukan Node.js. `flowboard` tanpa argumen menampilkan menu login jika belum masuk. Setelah login, menu utama menunjukkan folder aktif dan project yang tertaut, serta menyediakan pilihan untuk melihat project, menautkan project, mengelola project tertaut, logout, atau keluar. Menu project menampilkan revision lokal dan server, lalu menyediakan pull, push, pemantauan revision server setiap 3 detik, dan pergantian project. Tekan Ctrl+C untuk menghentikan pemantauan. Menu interaktif menggunakan warna saat dijalankan di terminal.

Push memakai revision yang terakhir di-pull. Jika pengguna lain lebih dulu push, server menolak push lama dengan konflik revision (HTTP 409); snapshot lokal tetap tersimpan. Periksa status, cadangkan edit lokal bila perlu, lalu pull perubahan server sebelum menggabungkan dan push lagi.

## Membuat file `.exe` Windows

Build lokal memerlukan Node.js 24 dan koneksi internet untuk mengambil tool build:

```bash
cd cli
npm run build:exe
```

File hasil build ada di `cli/dist/flowboard.exe`. Letakkan `.exe` di lokasi yang bisa ditulis oleh akun Windows Anda, lalu jalankan dari terminal di root folder source code:

```powershell
C:\Tools\flowboard.exe login
C:\Tools\flowboard.exe link primeteam-wahana-459f7b20
C:\Tools\flowboard.exe pull
```

Untuk menerbitkan versi agar tersedia di GitHub Releases, naikkan versi CLI di `cli/package.json` dan konstanta versi di `cli/bin/flowboard.mjs` agar sama, lalu dari root repository buat dan push tag, misalnya:

```bash
git tag cli-v0.1.0
git push origin cli-v0.1.0
```

GitHub Actions akan membangun `.exe` dan melampirkannya pada Release. Setelah ada Release, pengguna dapat menjalankan `flowboard.exe update` untuk mengunduh versi terbaru dan mengganti file executable tersebut. Pembaruan memerlukan koneksi internet dan izin menulis di folder tempat `.exe` disimpan.

## Menjalankan dari root folder proyek

Dari folder utama proyek (folder yang berisi `package.json`), gunakan script npm agar tidak perlu menulis path CLI:

```bash
npm run flowboard -- login
npm run flowboard -- link primeteam-wahana-459f7b20
npm run flowboard -- pull
npm run flowboard -- status
npm run flowboard -- push
npm run flowboard
npm run flowboard -- watch
```

Jalankan `link`, `pull`, `status`, dan `push` dari root folder source code yang ingin ditautkan. File sinkronisasi akan dibuat di folder tersebut.
