# FlowBoard for VS Code

Ekstensi ringan yang memakai FlowBoard CLI sebagai jalur autentikasi dan API. Source code editor tidak dikirim ke server.

## Pemakaian

1. Pasang FlowBoard CLI dan jalankan `flowboard login`, `flowboard link <project>`, lalu `flowboard init --role developer` di workspace.
2. Buka folder itu di VS Code dan buka panel **FlowBoard: Tugas Saya**. Panel menampilkan file konteks item yang sudah diminta, tanpa mengunduh backlog penuh.
3. Jalankan perintah melalui Command Palette: **FlowBoard: Buka Konteks Item**, **Buat Branch dari Item**, **Pull Konteks**, atau **Push Perubahan**.

## Development

Buka folder ini sebagai extension development host melalui `code --extensionDevelopmentPath=.`. CLI harus tersedia pada PATH; ubah `flowboard.cliPath` jika executable berada di lokasi berbeda.

Saat ini ekstensi tidak menampilkan status PR secara langsung; metadata PR tersedia melalui web FlowBoard dan integrasi Git yang sudah dikonfigurasi.
