# Email autentikasi Neon

Neon Managed Better Auth mengirim email verifikasi dan pemulihan kata sandi. Atur nama aplikasi serta provider email di Neon Console pada **Auth → Configuration**. Neon menyediakan pengiriman bawaan; SMTP khusus dapat diatur pada konfigurasi Auth jika diperlukan.

Tambahkan domain aplikasi ke trusted domains Neon Auth. Untuk pengembangan lokal, gunakan `http://localhost:3000`; untuk produksi, tambahkan domain Vercel atau domain khusus.

Panduan resmi:

- [Managed Better Auth untuk Next.js](https://neon.com/docs/auth/quick-start/nextjs-api-only)
- [Konfigurasi domain](https://neon.com/docs/auth/guides/configure-domains)
- [Kustomisasi email](https://neon.com/docs/auth/guides/customize-emails)

## Undangan proyek FlowBoard

Undangan proyek dikirim server melalui Resend. Atur variabel berikut pada environment server (jangan gunakan `NEXT_PUBLIC_` untuk API key):

```env
RESEND_API_KEY=re_...
FLOWBOARD_EMAIL_FROM=FlowBoard <undangan@domain-terverifikasi.example>
NEXT_PUBLIC_APP_URL=https://domain-aplikasi.example
```

Verifikasi domain pengirim di Resend sebelum pengiriman produksi. Tautan undangan disimpan sebagai hash, hanya berlaku tujuh hari, hanya bisa dipakai sekali, dan email akun penerima harus cocok. Jika provider belum dikonfigurasi atau mengembalikan error, undangan dibatalkan dan API menampilkan pesan konfigurasi; aplikasi tidak mengaktifkan akses secara diam-diam.
