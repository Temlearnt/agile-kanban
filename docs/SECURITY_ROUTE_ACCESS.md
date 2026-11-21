# Matriks pemeriksaan akses route tulis

Audit cakupan repository saat Batch 1 audit (2026-11-21). `can()` berarti izin proyek terpusat, sedangkan owner/token/session menunjukkan pembatasan khusus yang bukan izin item.

## Pelacak temuan audit

| ID | Temuan | Batch | Test merah dibuktikan | Diperbaiki | Dilaporkan |
| --- | --- | --- | --- | --- | --- |
| MED-04 | Saved filter tanpa izin proyek | 1 | Ya — `npm test` gagal karena policy gate belum ada | Ya — gate pembaca aktif berlaku pada POST/PATCH; 22 test hijau | Selesai lokal, belum PR |
| HIGH-02 | Status bug dapat diubah lewat update | 1 | Ya — `npm test` gagal karena transisi bersama belum ada | Ya — update menolak status berbeda dan kedua route memakai matriks transisi; 22 test hijau | Selesai lokal, belum PR |
| DOC | Teks deployment/migration/email/CLI tidak konsisten | 1 | Verifikasi string/kode; tidak ada test otomatis awal | Ya — UI, README, email/CLI docs, `.env.example`, dan typecheck diperbarui | Selesai lokal, belum PR |
| CRIT-01 | Metadata item confidential pada Git timeline/notifikasi | 2 | Belum; di luar Batch 1 | Belum | Tertunda sesuai batas batch |
| HIGH-03 | Item dan snapshot tidak atomik | 4 | Belum; di luar Batch 1 | Belum | Tertunda sesuai batas batch |
| MED-05 | Retry/idempotensi webhook dan makna automation toggle | 4 | Belum; di luar Batch 1 | Belum | Tertunda sesuai batas batch |
| HIGH-06 | Build Next.js | 3 | Build error disediakan pemilik; bukan isu Batch 1 | Build telah kembali hijau pada versi terpasang tanpa menaikkan Next | Sudah diverifikasi lokal |
| MED-07 | Secret scan untuk `doc`/`diagram --file` | 6 | Belum; di luar Batch 1 | Belum | Tertunda sesuai batas batch |

| Route | Metode | Pemeriksaan akses tulis |
| --- | --- | --- |
| `/api/account/role` | POST | Sesi terautentikasi; role User default, Superadmin hanya allowlist environment; tidak menerima role dari body. |
| `/api/board` | PUT | Pemilik atau `item.edit`; memeriksa visibility confidential dan revision item/snapshot. |
| `/api/card-bugs` | POST | Sesi + `item.comment`; edit laporan yang sudah ada dibatasi pelapor atau `item.edit`. |
| `/api/card-bugs` | PATCH | `item.comment`, `item.edit`, atau `bug.verify` sesuai aksi; transisi status kini memakai policy bersama. |
| `/api/card-bugs` | DELETE | `item.edit` pada item yang menaungi laporan. |
| `/api/comments` | POST | `item.comment` pada item yang dimaksud. |
| `/api/cli/auth` | POST | Login/password atau refresh token Neon Auth; tidak menulis data proyek. |
| `/api/design-links` | POST/PATCH/DELETE | `item.edit` pada item pemilik tautan. |
| `/api/feedback` | POST | Sesi; feedback melekat pada `user_id` sesi dan bukan proyek. |
| `/api/git` | POST/PATCH/DELETE | `integration.manage` pada proyek. |
| `/api/git/webhook` | POST | HMAC GitHub dan delivery ID; integrasi server-to-server. |
| `/api/invitations/accept` | POST | Sesi, email terverifikasi yang cocok, token hash valid, pending, belum kedaluwarsa. |
| `/api/item-bugs` | POST | `item.comment` pada item. |
| `/api/item-bugs` | PATCH | Aksi comment `item.comment`, submit fix `item.edit`, verify/reopen `bug.verify`; transisi/SoD kini policy bersama. Update metadata menolak perubahan status. |
| `/api/item-bugs` | DELETE | `item.edit` pada item yang menaungi bug. |
| `/api/items` | POST/PATCH | `item.create`/`item.edit`; visibility confidential diperiksa; akses item disaring. |
| `/api/notifications` | PATCH | Sesi dan notifikasi dibatasi ke `user_id` pemanggil. Preferensi proyek saat ini hanya dibatasi oleh identitas pengguna; lihat temuan tambahan. |
| `/api/operations` | POST/PATCH | Izin spesifik: sprint, release, security, incident, test; operasi item juga memeriksa izin item. |
| `/api/project-content` | POST/PATCH | `doc.create`, `doc.approve`, `diagram.edit`, dan izin visibility. |
| `/api/project-members` | POST/DELETE | `members.manage`. |
| `/api/project-tools` | POST/PATCH | Active project reader (`item.view_internal` atau `item.view_shared`) diwajibkan sebelum branch; token/anotasi/workflow menambah capability spesifik; filter hanya dapat diperbarui pemiliknya. |
| `/api/projects` | POST | Sesi terautentikasi; pembuat menjadi pemilik proyek baru. |
| `/api/projects` | PATCH/DELETE | `project.manage`. |
| `/api/projects/transfer` | POST | `project.manage`; target owner harus valid. |

## Temuan yang tidak diubah pada Batch 1

- Git timeline masih perlu audit visibility per item; event confidential tidak boleh tampil kepada anggota tanpa izin. (CRIT-01, Batch 2.)
- Preferensi notifikasi dapat dibuat untuk project key tanpa pemeriksaan keanggotaan project. Data hanya mengatur preferensi milik pengguna tersebut, tetapi keberadaan project preference dapat dipakai sebagai oracle proyek. Perlu keputusan/perbaikan pada audit jalur notifikasi.
- `PATCH /api/items` masih menulis row item sebelum revision snapshot dinyatakan berhasil; integritas atomik masuk Batch 4.
- Endpoint baca notifikasi perlu memastikan payload lama untuk item yang visibility-nya berubah disaring berdasarkan visibility saat ini (Batch 2).
