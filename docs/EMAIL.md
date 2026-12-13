# Email autentikasi Neon

Neon Managed Better Auth mengirim email verifikasi dan pemulihan kata sandi. Atur nama aplikasi serta provider email di Neon Console pada **Auth → Configuration**. Neon menyediakan pengiriman bawaan; SMTP khusus dapat diatur pada konfigurasi Auth jika diperlukan.

Tambahkan domain aplikasi ke trusted domains Neon Auth. Untuk pengembangan lokal, gunakan `http://localhost:3000`; untuk produksi, tambahkan domain Vercel atau domain khusus.

Panduan resmi:

- [Managed Better Auth untuk Next.js](https://neon.com/docs/auth/quick-start/nextjs-api-only)
- [Konfigurasi domain](https://neon.com/docs/auth/guides/configure-domains)
- [Kustomisasi email](https://neon.com/docs/auth/guides/customize-emails)

## Undangan proyek & notifikasi FlowBoard

Undangan proyek dan notifikasi email dapat dikirim **gratis lewat SMTP Google (Gmail App Password)** atau lewat **Resend** (jangan gunakan prefix `NEXT_PUBLIC_` untuk kredensial):

### Opsi A — Gratis dengan SMTP Google (Gmail)

1. Aktifkan **Verifikasi 2 Langkah** pada akun Gmail pengirim.
2. Buat **Sandi aplikasi** (App Password) di `https://myaccount.google.com/apppasswords`.
3. Isi variabel environment server berikut:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=emailanda@gmail.com
SMTP_PASS=sandi_aplikasi_16_huruf
FLOWBOARD_EMAIL_FROM=FlowBoard <emailanda@gmail.com>
NEXT_PUBLIC_APP_URL=https://domain-aplikasi.example
```

*(Untuk pengiriman email verifikasi / lupa kata sandi dari Neon Auth, masukkan host, port, username, dan sandi aplikasi yang sama di **Neon Console → Auth → Configuration → Custom SMTP**.)*

### Opsi B — Resend

```env
RESEND_API_KEY=re_...
FLOWBOARD_EMAIL_FROM=FlowBoard <undangan@domain-terverifikasi.example>
NEXT_PUBLIC_APP_URL=https://domain-aplikasi.example
```

Tautan undangan disimpan sebagai hash, hanya berlaku tujuh hari, hanya bisa dipakai sekali, dan email akun penerima harus cocok. Jika provider belum dikonfigurasi atau mengembalikan error, undangan dibatalkan dan API menampilkan pesan konfigurasi; aplikasi tidak mengaktifkan akses secara diam-diam.
