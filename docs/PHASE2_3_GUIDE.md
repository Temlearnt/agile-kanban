# Panduan fitur Phase 2 dan 3

## Board

Pilih Board, List, Kalender, atau Timeline dari navigasi board. Semua tampilan memakai pencarian dan filter prioritas/epic yang sama. Kalender mengelompokkan item menurut tanggal target. Timeline sederhana menampilkan rentang tanggal dibuat sampai target.

## Operasi

Halaman Operasi proyek menyediakan sprint, progress berbobot estimasi, test plan/case/run/result, rilis, environment, temuan Security, mitigasi, dan timeline insiden. Akses tiap aksi diperiksa server berdasarkan izin proyek. Rilis hanya dicatat; deployment tidak dijalankan.

## Alat proyek

Halaman Workflow dan desain menyediakan:

- Design tokens per proyek dalam kategori warna, tipografi, spasi, komponen, dan tautan.
- Anotasi pada koordinat relatif 0–1 dan resolusi anotasi. Masukkan ID tautan desain serta ID item.
- Filter pribadi/bersama berbentuk JSON dengan properti `search`, `priority`, atau `status`; filter yang disimpan dapat dipilih di board dan berlaku pada semua tampilan.
- Definisi workflow dan status berurutan.

Workflow tersimpan sebagai definisi. Mesin transisi board lama masih memakai kolom snapshot sampai migrasi aturan transisi yang aman tersedia.

## Impor CSV Jira/Linear

Ekspor issue sebagai CSV dari Jira, Linear, atau spreadsheet, lalu pilih **Impor dari CSV** di board. File diproses di browser, maksimal 2 MB dan 100 item. Kolom judul yang dikenali: `Summary`, `Title`, `Issue Title`, atau `Name`; deskripsi, prioritas, labels, dan tanggal ISO juga dibaca jika tersedia. Item memakai izin/API FlowBoard yang sama. Impor tidak menautkan ID eksternal dan tidak menyinkronkan perubahan berikutnya.

## PWA

FlowBoard dapat dipasang dari browser yang mendukung PWA. Saat offline, aplikasi menampilkan halaman offline dan tidak menyimpan data proyek atau respons API di cache.

## VS Code

Folder `vscode-extension/` berisi ekstensi development. Pasang CLI, jalankan `flowboard login`, `flowboard link <project>`, dan `flowboard init --role developer`, lalu buka Command Palette. Ekstensi menampilkan konteks item yang sudah diminta dan menjalankan pull/push melalui CLI.
