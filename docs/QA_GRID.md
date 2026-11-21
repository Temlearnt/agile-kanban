# Mengelola test case

Di **Operasi proyek → QA & test**, grid menampilkan kasus yang boleh Anda lihat. Gunakan pencarian untuk menyaring data dan navigasi halaman untuk dataset besar. Grid menampilkan 50 baris sekaligus.

Pengelola QA dapat menambah baris, menyunting field, lalu menyimpan per baris. Test ID dibuat otomatis. Jika baris diedit bersamaan, FlowBoard menolak simpanan dengan versi lama agar perubahan baru tidak tertimpa.

Untuk menyalin banyak kasus, tempel header dan baris bertab dari spreadsheet, periksa pratinjau, lalu simpan. Kolom yang dikenali mencakup Requirement, Test ID, Skenario, Precondition, Test Data, Environment, Expected Result, Prioritas, Tipe, Tag, dan Status. ID sumber dipakai untuk mengenali pembaruan impor ulang; Test ID FlowBoard tetap dibuat otomatis. Impor menyediakan pilihan perbarui atau lewati baris duplikat.

Grid dapat diimpor dan diekspor dalam format CSV atau XLSX. Impor spreadsheet membatasi berkas 2 MB dan 100 baris per batch, hanya membaca sheet pertama, serta menolak proyek makro. Parser XLSX dimuat hanya saat diperlukan dari paket resmi SheetJS 0.20.3.
