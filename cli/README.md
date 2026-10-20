# FlowBoard CLI

FlowBoard CLI adalah alat terminal untuk menghubungkan backlog di website dengan folder proyek lokal yang dibuka di VS Code.

## Gambaran alur kerja

1. Pengguna masuk dengan akun FlowBoard melalui CLI.
2. Folder proyek lokal ditautkan ke proyek Kanban menggunakan project key.
3. CLI menarik snapshot backlog ke folder tersebut.
4. AI di VS Code dapat membaca snapshot sebagai konteks pengerjaan.
5. Setelah perubahan ditinjau, CLI mengirim backlog yang diperbarui kembali ke website.

CLI hanya menyinkronkan data backlog. File source code proyek tetap lokal dan tidak dikirim ke website.

## Akses dan keamanan

- Admin dan Developer dapat menarik serta mengirim perubahan backlog.
- Viewer hanya dapat menarik dan membaca backlog.
- Login memakai email dan kata sandi FlowBoard melalui domain `https://agilekanban.vercel.app`; URL database dan API key tidak perlu dimasukkan.
- CLI berkomunikasi dengan backend website; service role key tidak diperlukan di CLI.
- File konfigurasi koneksi dan sesi login disimpan lokal di komputer pengguna.

Untuk menjalankan CLI diperlukan Node.js. Detail perintah tersedia dengan menjalankan CLI tanpa argumen.

## Menjalankan dari root folder proyek

Dari folder utama proyek (folder yang berisi `package.json`), gunakan script npm agar tidak perlu menulis path CLI:

```bash
npm run flowboard -- login
npm run flowboard -- link primeteam-wahana-459f7b20
npm run flowboard -- pull
npm run flowboard -- status
npm run flowboard -- push
```

Jalankan `link`, `pull`, `status`, dan `push` dari root folder source code yang ingin ditautkan. File sinkronisasi akan dibuat di folder tersebut.
