# Akun dan akses proyek

## Peran akun

FlowBoard menggunakan dua peran akun:

- **User** adalah peran default untuk semua pendaftaran. User tidak memperoleh akses proyek dari peran akunnya; hak akses berasal dari kepemilikan atau keanggotaan proyek.
- **Superadmin** mengelola sistem. Akun ini tidak dapat dipilih saat daftar. Akses Superadmin ke proyek lain dicatat pada audit log, dan item confidential tetap tersembunyi.

## Keanggotaan proyek

Pemilik disimpan pada `flowboard_projects.owner_id`; proyek selalu memiliki satu Pemilik. Anggota memiliki satu tingkat akses (`manager`, `member`, atau `stakeholder`) dan dapat memiliki beberapa peran fungsional (`developer`, `qa`, `devops`, `designer`, `analyst`, `security`, `pm_po`). Izin efektif merupakan gabungan paket tingkat akses dan peran fungsional, dengan aturan Stakeholder yang membatasi akses hanya pada item shared dan komentar.

Endpoint server memeriksa hak akses. Jangan mengandalkan status tombol atau role yang dikirim browser sebagai otorisasi.

## Migrasi dan kompatibilitas

Migrations 001–005 tetap menjadi skema legacy. Migration 006 menambahkan model akun/izin baru, tingkat akses anggota, invitations, item terstruktur dan storage bug multi-laporan, audit/activity, workflow, dokumen, diagram, design link, Git metadata, notifikasi, serta token CLI. Migration 006 mengimpor kartu dan laporan bug dari snapshot; sumber legacy tidak dihapus.

Uji migration 006 pada salinan database dengan 001–005 sudah diterapkan. Verifikasi jumlah item dan bug hasil impor, lalu jalankan ulang migration untuk memastikan jumlah data tidak bertambah. Jangan menjalankannya terhadap production sebagai bagian dari pekerjaan ini. Lihat [rencana Fase 1](PHASE1_REVIEW.md).

Superadmin dapat ditentukan lewat `FLOWBOARD_SUPERADMIN_EMAILS` (server-only). Jangan memakai prefix `NEXT_PUBLIC_`. Jika menetapkan lewat SQL, perbarui tabel legacy dan v2, kemudian pastikan akses sudah diuji:

```sql
UPDATE flowboard_user_roles SET role = 'superadmin', updated_at = now()
WHERE lower(email) = lower('admin@example.com');

UPDATE flowboard_accounts SET role = 'superadmin', updated_at = now()
WHERE lower(email) = lower('admin@example.com');
```
