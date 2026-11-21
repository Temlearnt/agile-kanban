# ADR 0001: Rollout Fondasi Fase 1

- Status: diterima
- Tanggal: 2026-11-21

## Konteks

FlowBoard menyimpan board sebagai snapshot JSONB dan CLI lama mengandalkan endpoint tersebut. Fase 1 juga memerlukan model izin baru, undangan, serta revision per item tanpa menghilangkan akses rollback.

## Keputusan

Migration 006 bersifat aditif. Snapshot tetap kompatibel sebagai sumber tulis selama rollout; item terstruktur dimirror dan menyediakan revision untuk penggabungan edit kartu berbeda. Permission catalog dari database menjadi sumber paket izin setelah migration diterapkan, dengan fallback terbatas untuk deployment lama. Undangan menggunakan token acak yang hanya disimpan sebagai SHA-256, kedaluwarsa tujuh hari, dan dikirim melalui Resend. Penerimaan mensyaratkan sesi terautentikasi dengan email yang cocok.

## Konsekuensi

CLI lama tetap memakai snapshot dan konflik pada perubahan kolom/global masih mungkin. Item belum menjadi satu-satunya sumber tulis sampai API web dan CLI dipindahkan bersama. Migration harus diuji pada salinan non-produksi sebelum rollout; tidak ada migration produksi dari workspace ini.
