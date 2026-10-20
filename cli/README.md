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
- Sinkronisasi menggunakan akun Supabase pengguna; service role key tidak diperlukan di CLI.
- File konfigurasi koneksi dan sesi login disimpan lokal di komputer pengguna.

Untuk menjalankan CLI diperlukan Node.js dan konfigurasi Supabase yang sama dengan website FlowBoard.
