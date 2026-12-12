export type DocModeScope = 'both' | 'online';

export type DocGroupId = 'getting-started' | 'modules' | 'integrations';

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocSection {
  id: string;
  heading: string;
  body: string;
  steps?: string[];
  bullets?: string[];
  table?: DocTable;
  tip?: {
    tone: 'info' | 'warn';
    text: string;
  };
  code?: {
    label: string;
    snippet: string;
  };
}

export interface DocArticle {
  id: string;
  group: DocGroupId;
  title: string;
  modeScope: DocModeScope;
  summary: string;
  tryHref?: string;
  tryLabel?: string;
  sections: DocSection[];
}

export interface DocsTranslation {
  brandTag: string;
  searchPlaceholder: string;
  noSearchResults: string;
  workspaceLink: string;
  boardLink: string;
  onThisPage: string;
  previousLabel: string;
  nextLabel: string;
  copyLabel: string;
  copiedLabel: string;
  scopeBoth: string;
  scopeOnline: string;
  howToTitle: string;
  menuTitle: string;
  groups: Record<DocGroupId, string>;
  articles: DocArticle[];
}

export const DOCS_CONTENT: Record<'id' | 'en', DocsTranslation> = {
  id: {
    brandTag: 'Dokumentasi',
    searchPlaceholder: 'Cari modul, perintah Ubuntu, .kanban, atau solusi error…',
    noSearchResults: 'Tidak ada topik yang cocok dengan pencarian Anda.',
    workspaceLink: 'Workspace',
    boardLink: 'Buka Board',
    onThisPage: 'Di Halaman Ini',
    previousLabel: 'Sebelumnya',
    nextLabel: 'Berikutnya',
    copyLabel: 'Salin',
    copiedLabel: 'Tersalin',
    scopeBoth: 'Tersedia di Mode Lokal & Online',
    scopeOnline: 'Khusus Mode Online (Menu ini otomatis disembunyikan saat Mode Lokal)',
    howToTitle: 'Cara Menggunakan',
    menuTitle: 'Daftar Topik',
    groups: {
      'getting-started': 'Dasar & Setup',
      modules: 'Modul Kerja',
      integrations: 'Ubuntu CLI, .kanban/ & Bantuan',
    },
    articles: [
      {
        id: 'getting-started',
        group: 'getting-started',
        title: 'Mulai Cepat & Pilihan Mode',
        modeScope: 'both',
        summary:
          'Pahami perbedaan Mode Lokal (Offline/WiFi LAN) dengan Mode Online (Cloud & Tim), serta cara memulai proyek pertama Anda dalam 2 menit.',
        tryHref: '/board',
        tryLabel: 'Coba Board Sekarang',
        sections: [
          {
            id: 'perbedaan-mode',
            heading: 'Perbandingan Mode Lokal vs Mode Online',
            body: 'FlowBoard mengingat pilihan mode Anda di browser (tidak berpindah sendiri saat pindah halaman). Anda cukup memilih sekali lewat saklar Lokal / Online di pojok kanan atas.',
            table: {
              headers: ['Aspek', 'Mode Lokal (Offline / WiFi LAN)', 'Mode Online (Cloud)'],
              rows: [
                ['Login Akun', 'Tidak wajib (langsung pakai)', 'Wajib login email & password'],
                ['Tempat Simpan', 'Browser, Desktop Rust SSD, atau Server LAN', 'PostgreSQL / Neon Cloud & Sync antar perangkat'],
                ['Kolaborasi', '1 WiFi yang sama lewat IP lokal host', 'Lintas internet dengan akun & token PAT'],
                ['Menu Khusus Cloud', 'Otomatis disembunyikan agar bebas error', 'Aktif (Git Webhook, ChatOps, API Studio, Undangan)'],
              ],
            },
          },
          {
            id: 'langkah-pertama',
            heading: 'Langkah Pertama Dalam 2 Menit',
            body: 'Ikuti urutan singkat ini untuk mulai menyusun pekerjaan tim Anda tanpa konfigurasi rumit:',
            steps: [
              'Pilih mode di pojok kanan atas: klik Mode Lokal untuk langsung mencoba tanpa login, atau Mode Online lalu masuk dengan akun Anda.',
              'Buka Workspace -> buat proyek baru (misalnya "Website Perusahaan" atau "Primepay"), lalu buka papan Kanban.',
              'Tambahkan kolom atau atur batas WIP sesuai alur tim (mis. Backlog -> To Do -> In Progress -> Review -> Done).',
              'Klik + Tambah Kartu untuk membuat tugas pertama, isi prioritas, penanggung jawab (PIC), dan checklist subtugas.',
            ],
            tip: {
              tone: 'info',
              text: 'Saat Anda berpindah dari Mode Lokal ke Mode Online (atau sebaliknya), proyek Anda tetap aman dan mode aktif tersimpan permanen di browser sampai Anda mengubahnya lagi.',
            },
          },
          {
            id: 'navigasi-utama',
            heading: 'Peta Menu Utama FlowBoard',
            body: 'Semua modul terhubung ke proyek aktif yang sama melalui menu bar atas:',
            bullets: [
              'Board: Papan Kanban drag-and-drop, Swimlane grouping, Interactive Gantt Chart + Critical Path, List, Calendar, Recycle Bin & History Time-Travel.',
              'Ops & QA: Sprint, Analitik Flow & Kapasitas Tim, Cross-Role Release Gatekeeper, DORA Metrics, Security SLA Countdown, Post-Mortem Generator & Cetak Laporan PDF.',
              'Dokumen & Diagram: BRD/SRS/ADR berversi, Diagram Mermaid/RAPTOR, ERD -> SQL, serta Change Impact / Blast Radius Simulator.',
              'Alur & Aturan: Kolom workflow & gerbang dependensi (Blocked-By & DoD Gate), otomasi Trigger -> Action, serta token Design System.',
              'Intake & UAT (/intake): Formulir pengajuan request publik/stakeholder dan papan tracking UAT khusus item bervisibilitas Shared.',
              'Tim & Anggota: Kelola peran perangkat WiFi LAN + 1-Klik Ekspor/Impor Handover Host LAN (Mode Lokal) atau anggota proyek cloud (Mode Online).',
            ],
          },
        ],
      },
      {
        id: 'local-online-db',
        group: 'getting-started',
        title: 'Penyimpanan Data, PostgreSQL Ubuntu & Neon',
        modeScope: 'both',
        summary:
          'Pilih tempat penyimpanan yang paling pas: langsung di browser/SSD tanpa setup, PostgreSQL lokal di Ubuntu, atau database Neon cloud milik Anda sendiri.',
        tryHref: '/dashboard',
        tryLabel: 'Buka Pengaturan Koneksi',
        sections: [
          {
            id: 'opsi-penyimpanan',
            heading: 'Empat Opsi Penyimpanan yang Tersedia',
            body: 'Klik indikator status Lokal / Online di bar atas untuk berpindah mode atau mengatur database pribadi.',
            table: {
              headers: ['Opsi', 'Cocok Untuk', 'Kebutuhan Setup'],
              rows: [
                ['Browser / Local Storage', 'Kerja solo cepat atau uji coba', 'Nol instalasi'],
                ['Rust Desktop / Server WiFi LAN', 'Tim satu kantor / satu WiFi offline', 'Jalankan npm run start:lan'],
                ['PostgreSQL Lokal (Ubuntu)', 'Server internal / data penuh di komputer sendiri', 'Tempel URL postgresql://localhost:5432/...'],
                ['Neon Cloud Pribadi', 'Backup cloud terpisah milik Anda', 'Tempel Connection String Neon'],
              ],
            },
          },
          {
            id: 'postgres-ubuntu',
            heading: 'Cara Setup PostgreSQL Lokal di Ubuntu',
            body: 'Jika Anda ingin menjalankan FlowBoard dengan database PostgreSQL sendiri di Ubuntu 22.04/24.04, jalankan perintah ini di terminal:',
            code: {
              label: 'Terminal Ubuntu (PostgreSQL Lokal)',
              snippet:
                'sudo apt update && sudo apt install -y postgresql postgresql-contrib\nsudo -u postgres psql -c "CREATE USER flowboard WITH PASSWORD \'rahasia123\';"\nsudo -u postgres psql -c "CREATE DATABASE flowboard OWNER flowboard;"',
            },
            steps: [
              'Setelah database dibuat, buka Workspace -> Pengaturan Database di FlowBoard.',
              'Tempel URL koneksi: postgresql://flowboard:rahasia123@localhost:5432/flowboard',
              'Klik Tes & Simpan Koneksi. FlowBoard otomatis membuat tabel yang diperlukan dan menyinkronkan proyek Anda.',
            ],
            tip: {
              tone: 'warn',
              text: 'Password pada connection string disamarkan saat ditampilkan kembali di antarmuka dan disimpan terisolasi di konfigurasi server lokal.',
            },
          },
          {
            id: 'ekspor-cadangan',
            heading: 'Cadangkan & Serah Terima Host LAN (1-Klik Handover Bundle)',
            body: 'Anda selalu memiliki kendali penuh atas data proyek. Di dialog Mode Lokal / Unduh, gunakan Ekspor Handover LAN (.json) untuk membungkus proyek, dokumen, QA, dan riwayat board sekaligus, lalu Impor di laptop rekan saat Host utama berpindah atau sebagai cadangan penuh.',
          },
        ],
      },
      {
        id: 'lan-roles',
        group: 'getting-started',
        title: 'Kolaborasi WiFi LAN, Hak Akses & Matriks Peran',
        modeScope: 'both',
        summary:
          'Undang tim satu WiFi lewat alamat IP lokal, atur PIN keamanan opsional, dan pahami batas akses setiap peran maupun tingkat visibilitas kartu.',
        tryHref: '/project-members',
        tryLabel: 'Buka Pengaturan Tim',
        sections: [
          {
            id: 'cara-gabung-wifi',
            heading: 'Cara Rekan Satu WiFi Gabung (Termasuk Host Ubuntu)',
            body: 'Satu komputer bertindak sebagai Host. Perangkat lain di WiFi yang sama (laptop Ubuntu/Windows/Mac maupun HP) langsung membuka browser tanpa perlu login akun cloud.',
            steps: [
              'Di komputer Host, jalankan server LAN (`npm run start:lan`) lalu buka menu Tim WiFi untuk melihat alamat IP lokal (contoh: http://192.168.1.15:3000/board?local=1).',
              'Jika komputer Host memakai Ubuntu dengan firewall `ufw`, izinkan port 3000 terlebih dahulu agar perangkat lain bisa terhubung (lihat perintah di bawah).',
              'Bagikan alamat IP lokal tersebut ke rekan tim. Perangkat yang bergabung akan muncul otomatis di daftar Perangkat Terhubung.',
              'Host dapat mengaktifkan PIN Jaringan dan mengatur apakah tiap perangkat berperan sebagai Admin, Developer, atau Viewer.',
            ],
            code: {
              label: 'Izinkan port LAN di Ubuntu (jika ufw aktif)',
              snippet: 'sudo ufw allow 3000/tcp\nsudo ufw status',
            },
          },
          {
            id: 'matriks-peran',
            heading: 'Matriks Hak Akses Peran & Visibilitas Kartu',
            body: 'FlowBoard memisahkan izin tindakan dan tiga tingkat visibilitas kartu (Internal, Shared, Confidential) langsung di server API maupun Mode Lokal:',
            table: {
              headers: ['Peran', 'Kartu Shared', 'Kartu Internal', 'Kartu Confidential', 'Hak Edit & CLI'],
              rows: [
                ['Owner / Admin', 'Lihat & Ubah', 'Lihat & Ubah', 'Lihat & Kelola', 'Penuh (Pull & Push)'],
                ['Developer', 'Lihat & Ubah', 'Lihat & Ubah', 'Tersembunyi', 'Board & CLI Pull/Push'],
                ['QA / Tester', 'Verifikasi & Komentar', 'Test Run & Eskalasi Bug', 'Tersembunyi', 'QA Run + Verifikasi'],
                ['DevOps / SRE', 'Lihat & Ubah', 'Deploy, Env, Rilis & Insiden', 'Tersembunyi', 'CLI Ops & Audit Tail'],
                ['Security', 'Lihat & Verifikasi', 'Kelola Temuan & Audit', 'Diizinkan', 'Audit + Scan Secret'],
                ['Viewer / Stakeholder', 'Lihat & Komentar', 'Tersembunyi', 'Tersembunyi', 'Baca saja (tanpa edit)'],
              ],
            },
            tip: {
              tone: 'info',
              text: 'Kartu bertanda Confidential otomatis disaring oleh API sehingga tidak pernah terkirim ke Stakeholder, Developer biasa, maupun context pack yang tidak berwenang.',
            },
          },
        ],
      },
      {
        id: 'board-views',
        group: 'modules',
        title: 'Papan Kanban, List, Calendar & Timeline',
        modeScope: 'both',
        summary:
          'Kelola tugas harian lewat 4 sudut pandang berbeda dari satu sumber data yang sama: Kanban drag-and-drop, List cepat, Calendar deadline, dan Timeline proyek.',
        tryHref: '/board',
        tryLabel: 'Buka Papan Kanban',
        sections: [
          {
            id: 'empat-tampilan',
            heading: 'Empat Mode Tampilan Board',
            body: 'Pilih tab tampilan di bagian atas papan sesuai pekerjaan yang sedang dilakukan:',
            bullets: [
              'Kanban Board + Swimlanes: Tarik dan lepas kartu antar kolom status dengan batas WIP, ditambah pengelompokan Swimlane per Penanggung Jawab (Assignee), Modul/Epic, atau Prioritas.',
              'Interactive Gantt Chart: Zoom Day / Week / Month / Quarter, sorotan Critical Path otomatis, panah dependensi `blockedBy`, penanda Milestone (◆), serta seret batang jadwal langsung untuk menggeser atau mengubah durasi tanggal.',
              'List & Calendar View: Tabel ringkas untuk memfilter prioritas/modul, serta kalender bulanan dengan indikator deadline mendekat atau terlambat.',
            ],
          },
          {
            id: 'power-tools-board',
            heading: 'Power Tools: Bulk Edit, Recycle Bin, Time-Travel & Conflict Merge',
            body: 'Bilik kontrol di atas papan memudahkan kolaborasi tim besar tanpa takut data hilang:',
            bullets: [
              'Bulk Multi-Select Bar: Centang beberapa kartu sekaligus untuk memindahkan kolom, mengubah prioritas, atau menghapus massal dalam 1 klik.',
              'Soft-Delete Recycle Bin & Undo Toast: Kartu yang dihapus masuk ke Recycle Bin (bisa dipulihkan kapan saja) lengkap dengan notifikasi Undo cepat selama 8 detik.',
              'History Time-Travel Replay: Putar ulang linimasa riwayat perpindahan kartu dan tinjau kondisi board pada tanggal lampau.',
              'Conflict Merge Modal (HTTP 409): Jika dua orang mengedit board bersamaan, modal resolusi muncul dengan opsi Pertahankan Lokal, Ambil Versi Server, atau Gabungkan Kartu.',
              'Confidential Blur & Upcoming Alert: Kartu Confidential diburamkan saat share-screen sampai dibuka manual, plus banner notifikasi tugas jatuh tempo H-1 / terlambat.',
            ],
          },
          {
            id: 'isi-kartu',
            heading: 'Detail Kartu: Stopwatch Worklog, Custom Fields, Recurrence & AI Handoff',
            body: 'Klik kartu mana saja untuk mengelola seluruh eksekusi harian di satu modal:',
            steps: [
              'Stopwatch Worklog Terstruktur: Jalankan timer waktu kerja langsung pada kartu dan simpan sesi lengkap dengan catatan ke daftar `timeEntries[]`.',
              'Subtask Checklist Kaya Metadata: Tiap item checklist dapat diberi penanggung jawab (assignee), prioritas, dan tanggal tenggat masing-masing.',
              'Project Custom Fields, Milestone & Tugas Berulang: Isi field kustom proyek (mis. Sprint Points, Cost Center), tandai sebagai Milestone ◆, atau atur perulangan otomatis (Harian / Mingguan / Bulanan) ketika selesai.',
              '1-Klik AI Task Handoff & Salin Branch Git: Salin prompt spesifikasi lengkap kartu + checklist + blocker serta nama branch `feat/<id>-<slug>` untuk ditempel ke editor AI atau terminal.',
              'Tekan Ctrl+K (atau Cmd+K di Mac) kapan saja untuk melompat ke kartu, dokumen, Intake Portal, atau modul lain.',
            ],
            tip: {
              tone: 'info',
              text: 'Aktifkan WIP Limit di kolom "In Progress" serta aturan `blockedBy` pada kartu untuk mencegah tugas dikerjakan sebelum prasyaratnya selesai.',
            },
          },
        ],
      },
      {
        id: 'ops-qa',
        group: 'modules',
        title: 'Ops & QA (Sprint, Test Case, Rilis & Insiden)',
        modeScope: 'both',
        summary:
          'Hubungkan eksekusi pengembangan dengan kualitas rilis: rencanakan Sprint, jalankan Test Run, eskalasi bug otomatis, catat deploy environment, dan tangani insiden.',
        tryHref: '/operations',
        tryLabel: 'Buka Ops & QA',
        sections: [
          {
            id: 'tab-perencanaan',
            heading: '1. Sprint, Analitik Flow & Kapasitas Beban Kerja Tim',
            body: 'Selain menyusun Sprint dan Matriks Keterlacakan, tab Perencanaan menampilkan dasbor analitik aliran kerja yang diperbarui otomatis:',
            steps: [
              'Buka Ops & QA -> tab Perencanaan untuk melihat metrik Velocity, distribusi aliran kolom (Cumulative Flow), rata-rata Cycle Time & Lead Time, serta persentase progres modul.',
              'Periksa grafik Beban Kerja Anggota Tim (Team Capacity) untuk mendeteksi anggota yang melebihi kapasitas jam kerja mingguan sebelum Sprint dimulai.',
              'Kelompokkan kartu board ke dalam Sprint aktif dan periksa Matriks Keterlacakan (Requirement -> Card -> QA Case) sebelum rilis.',
            ],
          },
          {
            id: 'tab-qa',
            heading: '2. Test Case, Eksekusi Run & Eskalasi Bug',
            body: 'Tim QA dapat menyusun skenario uji terstruktur, melakukan eksekusi per build, dan membuat kartu bug dalam satu klik jika ditemukan kegagalan.',
            steps: [
              'Buka tab QA & Kualitas -> sub-tab Test Case untuk menulis langkah uji, data input, dan hasil yang diharapkan (atau tempel massal dari Excel).',
              'Masuk ke Eksekusi Run, pilih versi build, lalu tandai tiap kasus uji sebagai Pass atau Fail.',
              'Untuk hasil Fail, klik Eskalasi Bug agar kartu Bug otomatis terbuat di papan Kanban lengkap dengan referensi skenario gagalnya.',
            ],
            tip: {
              tone: 'info',
              text: 'FlowBoard mendukung aturan Separation of Duties dan gerbang DoD: bug yang diperbaiki Developer diverifikasi QA sebelum dipindahkan ke Done.',
            },
          },
          {
            id: 'tab-rilis-security',
            heading: '3. Cross-Role Release Gatekeeper, DORA Metrics, SLA Security & Post-Mortem',
            body: 'DevOps, QA, Security, dan PM kini memiliki sistem keputusan rilis terpadu beserta fitur cetak laporan eksekutif:',
            bullets: [
              'Cross-Role Release Go/No-Go Gatekeeper: Mengagregasi status Bug Kritis/High (QA), SLA Temuan Security, Insiden Produksi & Environment (DevOps), serta Review Desain & Blocker untuk memberikan keputusan GO, CAUTION, atau NO-GO secara objektif.',
              'DORA Metrics: Memantau Deployment Frequency, Lead Time for Changes, MTTR (Mean Time To Recovery), dan Change Failure Rate.',
              'Security SLA Countdown & Post-Mortem Generator: Menghitung mundur batas perbaikan temuan keamanan (Critical 7 hari, High 14 hari, Medium 30 hari, Low 60 hari) serta membuat draf Markdown Post-Mortem insiden + MTTR otomatis dalam 1 klik.',
              'Cetak / Simpan Laporan PDF: Gunakan tombol Cetak Laporan di Ops & QA untuk menghasilkan ringkasan rilis bersih siap cetak tanpa menu sidebar.',
            ],
          },
        ],
      },
      {
        id: 'docs-diagrams',
        group: 'modules',
        title: 'Dokumen Specs, Diagram Alur & Skema ERD',
        modeScope: 'both',
        summary:
          'Tulis dokumen spesifikasi (BRD/SRS/ADR/Runbook) dengan riwayat versi, gambar diagram alur Mermaid/RAPTOR, dan rancang skema database lengkap dengan ekspor SQL.',
        tryHref: '/project-content',
        tryLabel: 'Buka Dokumen & Diagram',
        sections: [
          {
            id: 'dokumen-specs',
            heading: 'Dokumen Spesifikasi, Diff Versi & Konversi ke Kartu',
            body: 'Simpan seluruh catatan teknis dan kebutuhan produk di satu tempat dengan riwayat perubahan yang rapi.',
            steps: [
              'Buka menu Dokumen lalu klik + Dokumen Baru dan pilih kategori (BRD, SRS, ADR, atau Runbook).',
              'Setiap kali Anda menyimpan revisi baru, gunakan Riwayat Versi untuk membandingkan perubahan baris demi baris (Line Diff).',
              'Tambahkan Komentar Review pada bagian tertentu, atau klik Jadikan Kartu Board untuk mengubah poin spesifikasi langsung menjadi task Kanban.',
            ],
          },
          {
            id: 'diagram-dan-erd',
            heading: 'Diagram Alur, Skema Database (ERD) & Change Impact Simulator',
            body: 'Pindah ke tab Diagram & Skema pada menu navigasi atas untuk membuat visualisasi sistem sekaligus menganalisis dampak perubahan:',
            bullets: [
              'Diagram Mermaid / PlantUML / RAPTOR: Tulis kode diagram atau susun alur proses bisnis dengan pratinjau visual instan (juga bisa di-push via stdin di Ubuntu CLI).',
              'Skema Database (ERD): Rancang tabel, kolom, tipe data, primary key, dan relasi foreign key, lalu salin skrip SQL DDL (PostgreSQL) siap pakai.',
              'Change Impact / Blast Radius Simulator: Di bawah editor Dokumen Specs maupun Skema ERD, simulator otomatis memindai kata kunci/tabel yang diubah lalu mendaftar seluruh Kartu Kanban, Test Case QA, dan Endpoint API yang terdampak.',
            ],
          },
        ],
      },
      {
        id: 'workflows-rules',
        group: 'modules',
        title: 'Alur Kerja, Otomasi, Filter & Design Tokens',
        modeScope: 'both',
        summary:
          'Kustomisasi tahapan kolom workflow, buat aturan otomasi Trigger -> Action tanpa coding, simpan filter favorit, dan kelola token warna/spasi Design System.',
        tryHref: '/project-tools',
        tryLabel: 'Buka Alur & Aturan',
        sections: [
          {
            id: 'workflows-automations',
            heading: 'Workflow Kustom, Pohon Fitur & Otomasi',
            body: 'Jaga konsistensi tim dengan aturan otomatis dan struktur hierarki fitur:',
            steps: [
              'Di tab Workflow & Pohon Fitur, atur daftar tahapan kerja serta Definition of Done (DoD) — aktifkan Enforce Blockers (`blockedBy`) agar kartu terblokir atau checklist DoD belum selesai otomatis tertahan sebelum pindah ke Done/Review.',
              'Di tab Aturan Otomasi, buat aturan Trigger -> Action, misalnya: "Saat kartu pindah ke Review -> tambah label Perlu QA".',
              'Di tab Filter Tersimpan & Portal Intake (/intake), simpan filter favorit atau bagikan link Formulir Intake & Pelacakan UAT eksternal agar stakeholder dapat mengirim permintaan tanpa melihat data internal.',
            ],
          },
          {
            id: 'design-system',
            heading: 'Design Tokens & Anotasi Mockup Frame',
            body: 'Tim UI/UX dan Frontend dapat menyimpan token warna, tipografi, dan spasi di satu tempat, memeriksa rasio kontras WCAG AA, mengekspor variabel CSS/Tailwind, serta menempel pin komentar review langsung di atas gambar mockup desain.',
          },
        ],
      },
      {
        id: 'import-csv',
        group: 'modules',
        title: 'Impor & Ekspor Tugas (CSV / Excel)',
        modeScope: 'both',
        summary:
          'Pindahkan ratusan daftar tugas yang sudah ada di Excel atau Google Sheets ke papan FlowBoard dalam hitungan detik.',
        tryHref: '/import',
        tryLabel: 'Buka Impor CSV',
        sections: [
          {
            id: 'format-kolom-csv',
            heading: 'Kolom CSV yang Didukung',
            body: 'Pastikan baris pertama file `.csv` atau teks tabel Anda menggunakan nama header yang jelas agar pemetaan otomatis berjalan mulus:',
            table: {
              headers: ['Header CSV', 'Wajib?', 'Contoh Isi'],
              rows: [
                ['title', 'Ya', 'Integrasi webhook pembayaran QRIS'],
                ['description', 'Tidak', 'Validasi signature SHA-512 & simpan log'],
                ['columnId / status', 'Tidak (default backlog)', 'todo, in_progress, review, done'],
                ['priority', 'Tidak', 'urgent, high, medium, low, none'],
                ['epic / module', 'Tidak', 'Payment Gateway'],
                ['assignee', 'Tidak', 'Putu'],
                ['labels', 'Tidak', 'API, backend (pisahkan koma)'],
                ['dueDate', 'Tidak', '2026-12-20 (format YYYY-MM-DD)'],
              ],
            },
          },
          {
            id: 'cara-impor',
            heading: 'Langkah Impor Data CSV',
            body: 'Proses impor tersedia penuh baik di Mode Lokal maupun Mode Online:',
            steps: [
              'Buka menu Impor CSV dari menu Workspace atau bilah navigasi.',
              'Unggah file `.csv` atau tempel langsung data baris dari Excel/Google Sheets.',
              'Periksa pratinjau pemetaan kolom ke field kartu FlowBoard, lalu klik Mulai Impor.',
              'Semua kartu langsung masuk ke papan Kanban sesuai kolom statusnya masing-masing.',
            ],
          },
        ],
      },
      {
        id: 'online-integrations',
        group: 'integrations',
        title: 'Fitur Khusus Mode Online (Git, ChatOps & API)',
        modeScope: 'online',
        summary:
          'Integrasi cloud eksternal yang aktif saat Mode Online digunakan: Webhook GitHub/GitLab, notifikasi Telegram/Discord/Slack, serta API Testing Studio.',
        tryHref: '/dashboard',
        tryLabel: 'Kelola Workspace Online',
        sections: [
          {
            id: 'daftar-fitur-online',
            heading: 'Empat Integrasi Khusus Mode Online',
            body: 'Agar pengguna Mode Lokal tidak menemui error jaringan, fitur yang memerlukan koneksi internet server hanya ditampilkan ketika Mode Online aktif:',
            bullets: [
              'Anggota & Kepemilikan Cloud (menu Anggota): Undang anggota proyek lewat akun cloud, atur peran, atau transfer kepemilikan proyek.',
              'Git & Webhooks (menu Dokumen & Git): Hubungkan webhook GitHub, GitLab, atau Bitbucket. Cukup tulis kode kartu seperti FB-123 di nama branch atau pesan commit agar PR/commit tertaut otomatis.',
              'Notifikasi & ChatOps (menu Alur & Aturan): Kirim pemberitahuan otomatis ke channel Telegram, Discord, atau Slack ketika kartu berpindah kolom atau rilis baru dicatat.',
              'API Testing Studio & CI/CD Webhook (menu Ops & QA): Simpan koleksi request HTTP, ekstrak token respons, jalankan assertion otomatis, dan panggil dari pipeline Ubuntu CI/CD memakai Personal Access Token (PAT).',
            ],
            tip: {
              tone: 'warn',
              text: 'Jika menu integrasi cloud tidak terlihat di bilah atas, cek saklar mode di pojok kanan atas—kemungkinan browser Anda sedang menggunakan Mode Lokal.',
            },
          },
        ],
      },
      {
        id: 'cli-vscode',
        group: 'integrations',
        title: 'CLI Ubuntu Linux, Mode Peran (man) & VS Code',
        modeScope: 'both',
        summary:
          'Pasang FlowBoard CLI di Ubuntu Linux, pakai perintah bergaya Linux (`ls`, `cat`, `grep`, `mv`, `ps`, `stat`, `tail -f`, `deploy`, `validate`), dan buka panduan khusus peran dengan `flowboard man`.',
        tryHref: '/dashboard',
        tryLabel: 'Buat Token PAT & Info CLI',
        sections: [
          {
            id: 'install-ubuntu',
            heading: '1. Instalasi & Autocomplete di Ubuntu Linux',
            body: 'FlowBoard CLI dirancang nyaman untuk terminal Bash/Zsh di Ubuntu (22.04 / 24.04+) serta VS Code Integrated Terminal tanpa pernah mengunggah source code Anda.',
            code: {
              label: 'Terminal Ubuntu (Instalasi & Autocomplete Bash)',
              snippet:
                'sudo apt update && sudo apt install -y nodejs npm jq\nsudo npm install --global ./cli\nflowboard completion bash >> ~/.bashrc && source ~/.bashrc\nflowboard --version',
            },
            steps: [
              'Jika memakai binary siap pakai tanpa Node.js, unduh `flowboard-ubuntu-x64` dari GitHub Releases, beri izin eksekusi (`chmod +x`), lalu pindahkan ke `/usr/local/bin/flowboard`.',
              'Masuk ke folder proyek Anda, lalu jalankan `flowboard login` (atau set `export FLOWBOARD_TOKEN=fb_pat_...` di CI/CD).',
              'Tautkan folder proyek dengan `flowboard link <project-key>`, pilih peran Anda (`flowboard role devops`), lalu jalankan `flowboard pull`.',
            ],
          },
          {
            id: 'perintah-linux',
            heading: '2. Daftar Perintah Bergaya Linux yang Paling Sering Dipakai',
            body: 'Setiap perintah mendukung flag singkat (`-s`, `-p`, `-m`, `-a`, `-l`, `-q`, `-f`, `-n`) serta output `--json` / `-o json` untuk diproses dengan `jq` atau skrip Bash:',
            table: {
              headers: ['Perintah', 'Fungsi & Contoh Ubuntu'],
              rows: [
                ['ls [target]', 'Daftar kartu (`flowboard ls -s todo -l`), `ls cols`, `ls modules`, `ls envs`, `ls projects`. Tambah `-q` untuk output ID saja.'],
                ['cat <ID>', 'Tampilkan detail kartu lengkap (`flowboard cat PP-001` atau `flowboard cat PP-001 --json | jq .card.checklist`).'],
                ['handoff <ID>', 'Buat prompt AI Coding Task Handoff + saran branch Git (`flowboard handoff PP-001 --out PROMPT.md`).'],
                ['verify [ID]', 'Verifikasi pre-push: cek schema, zero-secret, kelengkapan checklist DoD, status `blockedBy`, dan `git diff --stat` (`--strict`).'],
                ['grep "<kata>"', 'Cari kartu pada backlog lokal (`flowboard grep "Midtrans" -s todo`, `-c` untuk hitung jumlah).'],
                ['mv <ID> <kolom>', 'Pindah kolom di `.kanban/backlog.json` (`flowboard mv PP-001 review --local`) atau langsung ke server (`flowboard mv PP-001 review`).'],
                ['stat', 'Cek status ringkas: project, peran aktif, revision lokal vs server, jumlah perubahan diff, & kesiapan `.kanban/*.md`.'],
                ['ps', 'Lihat task yang sedang aktif (`in_progress` / `review`), status environment deploy, dan insiden terbaru.'],
                ['tail -n 20 [-f]', 'Pantau audit log proyek; gunakan `-f` untuk live streaming setiap 3 detik seperti `tail -f /var/log/...`.'],
                ['deploy <env> <ver>', 'Catat deploy dari skrip CI/CD Ubuntu: `flowboard deploy production 1.4.2 -s succeeded -c $(git rev-parse --short HEAD)`.'],
                ['validate | check', 'Validasi struktur `backlog.json`, `columnId` valid, ID unik, dan scan anti-secret sebelum push (exit code 1 jika ada error).'],
                ['guide', 'Buat atau segarkan `.kanban/README.md` dan `.kanban/AI_CONTEXT.md` secara offline.'],
              ],
            },
          },
          {
            id: 'mode-peran-man',
            heading: '3. CLI Nyaman Per Peran (`role` & `man`)',
            body: 'Setiap peran memiliki alur kerja harian berbeda. Atur peran sekali dengan `flowboard role <peran>`, lalu jalankan `flowboard man` kapan saja untuk melihat cheat-sheet sesuai peran:',
            table: {
              headers: ['Peran (Alias)', 'Fokus Perintah Harian'],
              rows: [
                ['devops (ops, sre)', 'stat, ps, env ls, deploy, tail -f, incident open/close'],
                ['developer (dev)', 'pull, ls -s todo -l, cat, grep, context --budget, mv, validate, push'],
                ['qa (tester)', 'ls -s review -l, cat, qa ls, qa run, task comment, mv done'],
                ['security (sec)', 'validate, tail -n 50, grep "security", audit --json'],
                ['pm_po (pm, po)', 'stat, ls modules, ls cols, task new, doc search, release ls'],
                ['designer (ui, ux)', 'ls -m "UI", cat, cat flow.mmd | diagram push <ID> -'],
                ['analyst (ba)', 'pull, cat spec.md | doc push <ID> -, doc search, grep'],
              ],
            },
            code: {
              label: 'Contoh Alur DevOps & Pipe Stdin di Ubuntu',
              snippet:
                'flowboard role devops && flowboard man devops\nflowboard ls -s in_progress -q | xargs -I{} flowboard cat {}\ncat docs/deploy-notes.md | flowboard doc push DOC-1 -',
            },
          },
        ],
      },
      {
        id: 'kanban-folder-ai',
        group: 'integrations',
        title: 'Panduan Folder .kanban/, backlog.json & Konteks AI',
        modeScope: 'both',
        summary:
          'Kenali fungsi tiap file di folder `.kanban/` (`project.json`, `backlog.json`, `README.md`, `AI_CONTEXT.md`), cara membaca JSON dengan benar, serta batas aman saat mengubahnya manual atau lewat AI.',
        tryHref: '/dashboard',
        tryLabel: 'Buka Pengaturan Proyek',
        sections: [
          {
            id: 'isi-folder-kanban',
            heading: '1. Isi Folder `.kanban/` yang Dibuat Otomatis',
            body: 'Setiap kali Anda menjalankan `flowboard link`, `pull`, `push`, `mv --local`, `role`, `init`, atau `guide`, CLI membuat dan memperbarui 4 file di dalam folder `.kanban/`:',
            table: {
              headers: ['File di .kanban/', 'Kegunaan', 'Boleh Diedit Manual / AI?'],
              rows: [
                ['project.json', 'Menyimpan key dan nama proyek yang tertaut dengan folder kode ini.', 'JANGAN — ubah hanya lewat `flowboard link <key>`.'],
                ['backlog.json', 'Menyimpan snapshot `baseBoard` (arsip pembanding) dan `board` (data kerja).', 'TERBATAS — hanya isi di dalam object `board`.'],
                ['README.md', 'Konteks proyek aktif: daftar kolom/WIP, modul, PIC, cara baca JSON, & aturan edit.', 'Otomatis diperbarui oleh CLI (jangan perlu edit manual).'],
                ['AI_CONTEXT.md', 'Instruksi padat & guardrail hak edit khusus untuk AI coding assistant (VS Code, Cursor, Claude, Copilot).', 'Otomatis diperbarui oleh CLI.'],
              ],
            },
          },
          {
            id: 'cara-baca-backlog-json',
            heading: '2. Cara Membaca `backlog.json` (untuk Manusia & AI)',
            body: 'File `.kanban/backlog.json` berisi dua salinan board agar CLI bisa menghitung diff sebelum push. Jangan tertukar saat membacanya:',
            steps: [
              'Untuk melihat daftar tugas terkini, SELALU baca `board.columns` dan `board.cards`.',
              'JANGAN membaca `baseBoard` — field tersebut adalah arsip snapshot terakhir dari server yang dipakai `flowboard diff` sebagai pembanding.',
              'Cocokkan `card.columnId` dengan `board.columns[*].id` untuk mengetahui posisi kolom kartu (misal `todo`, `in_progress`, `review`, `done`).',
              'Tips hemat token untuk AI: jalankan `flowboard ls -l` atau `flowboard cat <CARD-ID>` daripada membaca seluruh file JSON berukuran besar sekaligus.',
            ],
          },
          {
            id: 'aturan-ubah-backlog',
            heading: '3. Apa yang BOLEH & DILARANG Diubah di `backlog.json`',
            body: 'Menjaga batas ini mencegah error saat pertama kali push maupun konflik revisi di server:',
            bullets: [
              'BOLEH diubah: `board.cards[*].columnId` (harus memakai ID kolom valid di `board.columns`), `title`, `description`, `priority`, `workType`, `epic`/`module`, `assignee`, `labels`, `checklist`, `startDate`, `dueDate`, `blockedBy`, `isMilestone`, `recurrence`, `customFields`.',
              'BOLEH ditambah: Kartu baru di `board.cards[]` (wajib memiliki `id` unik baru dan `columnId` yang valid), atau modul/label baru di `board.modules` & `board.labels`.',
              'DILARANG diubah: `format`, `project`, `revision`, `pulledAt`, `pushedAt`, dan `baseBoard` di level root.',
              'DILARANG diubah: `id` kartu yang sudah ada (mengubah ID akan dianggap menghapus kartu lama dan memutus komentar/histori).',
              'DILARANG disimpan: Jangan menaruh password, API key, token, `.env`, atau source code sensitif ke dalam `backlog.json`. Jalankan `flowboard verify <CARD-ID>` sebelum push.',
            ],
            code: {
              label: 'Urutan Wajib Setelah Mengubah .kanban/backlog.json',
              snippet:
                '# Cara paling aman tanpa sentuh JSON mentah:\nflowboard mv PP-001 review --local\n\n# Setelah edit manual atau oleh AI, wajib validasi dulu:\nflowboard validate\nflowboard diff\nflowboard push',
            },
            tip: {
              tone: 'warn',
              text: 'Format ringkas (misalnya `assignee: "Putu"`, `labels: ["API"]`, `module: "Payment"`) tetap didukung dan otomatis dinormalisasi saat push, namun `flowboard validate` akan memberi peringatan ramah bila ditemukan.',
            },
          },
        ],
      },
      {
        id: 'troubleshooting',
        group: 'integrations',
        title: 'Mengatasi Masalah (Troubleshooting & FAQ)',
        modeScope: 'both',
        summary:
          'Solusi cepat untuk kendala yang paling sering ditemui: konflik revisi saat push, error saat membuka board hasil push CLI, mode lokal/online tertukar, hingga akses WiFi LAN di Ubuntu.',
        tryHref: '/docs?topic=cli-vscode',
        tryLabel: 'Lihat Panduan CLI',
        sections: [
          {
            id: 'konflik-revisi',
            heading: '1. Push Ditolak dengan Error "Konflik revision (HTTP 409)"',
            body: 'Artinya rekan tim lain sudah lebih dulu menyimpan perubahan baru di website/CLI sementara `.kanban/backlog.json` Anda masih memakai nomor revisi lama.',
            steps: [
              'Tenang — file lokal Anda tetap aman dan tidak ditimpa.',
              'Jalankan `flowboard stat` dan `flowboard diff` untuk melihat daftar kartu yang baru Anda ubah secara lokal.',
              'Salin/cadangkan `.kanban/backlog.json` ke file sementara (`cp .kanban/backlog.json /tmp/backlog-cadangan.json`).',
              'Tarik versi server terbaru dengan `flowboard pull --force`, terapkan ulang perubahan Anda di atasnya (atau pakai `flowboard mv ... --local`), lalu jalankan `flowboard validate && flowboard push`.',
            ],
          },
          {
            id: 'error-backlog-push',
            heading: '2. Muncul Error di Board Website Setelah Push Pertama `backlog.json`',
            body: 'Jika Anda atau AI membuat `backlog.json` secara manual, sering kali ada field opsional seperti `labels`, `checklist`, `assignee`, atau `columnId` yang hilang atau formatnya ringkas.',
            bullets: [
              'Selalu jalankan `flowboard validate` sebelum `flowboard push` untuk memastikan semua `columnId` terdaftar di `board.columns` dan tidak ada duplikat `id` kartu.',
              'FlowBoard web & API kini otomatis menormalisasi format ringkas (`assignee` teks, `labels` string array, `module`, dan `checklist` kosong) saat dibaca maupun disimpan.',
            ],
          },
          {
            id: 'mode-online-lokal-tertukar',
            heading: '3. Mode Online/Lokal Terasa Berpindah Sendiri atau Fitur Tidak Muncul',
            body: 'FlowBoard menyimpan mode pilihan Anda (Online atau Lokal) secara persisten di browser sehingga tidak akan berubah sendiri selama Anda tidak menekan tombol saklarnya.',
            bullets: [
              'Jika tautan dibuka dengan parameter `?local=1` (misal dari bookmark LAN lama), halaman masuk ke Mode Lokal; hapus `?local=1` atau klik saklar Mode Online di pojok kanan atas untuk kembali ke Cloud.',
              'Fitur seperti Git Webhook, ChatOps, dan API Tester sengaja disembunyikan pada Mode Lokal agar tidak terjadi error jaringan.',
            ],
          },
          {
            id: 'lan-ubuntu-terblokir',
            heading: '4. Rekan Satu WiFi Tidak Bisa Membuka Alamat IP LAN Host Ubuntu',
            body: 'Biasanya firewall `ufw` di Ubuntu memblokir koneksi masuk pada port 3000 atau perangkat tidak berada pada subnet WiFi yang sama.',
            code: {
              label: 'Cek port & firewall di Host Ubuntu',
              snippet:
                'sudo ufw allow 3000/tcp\nss -tulpn | grep 3000\nhostname -I',
            },
          },
        ],
      },
    ],
  },
  en: {
    brandTag: 'Documentation',
    searchPlaceholder: 'Search modules, Ubuntu CLI, .kanban, or fixes…',
    noSearchResults: 'No documentation topics match your search.',
    workspaceLink: 'Workspace',
    boardLink: 'Open Board',
    onThisPage: 'On This Page',
    previousLabel: 'Previous',
    nextLabel: 'Next',
    copyLabel: 'Copy',
    copiedLabel: 'Copied',
    scopeBoth: 'Available in both Local & Online Mode',
    scopeOnline: 'Online Mode Only (Automatically hidden in Local Mode)',
    howToTitle: 'How to Use',
    menuTitle: 'Topics',
    groups: {
      'getting-started': 'Getting Started & Setup',
      modules: 'Workspace Modules',
      integrations: 'Ubuntu CLI, .kanban/ & Help',
    },
    articles: [
      {
        id: 'getting-started',
        group: 'getting-started',
        title: 'Quick Start & Connection Modes',
        modeScope: 'both',
        summary:
          'Understand Local Mode (Offline / WiFi LAN) vs Online Mode (Cloud & Team), and start your first project cleanly in 2 minutes.',
        tryHref: '/board',
        tryLabel: 'Open Board Now',
        sections: [
          {
            id: 'perbedaan-mode',
            heading: 'Local Mode vs Online Mode Comparison',
            body: 'FlowBoard persists your chosen mode in the browser so it stays sticky across navigation until you explicitly switch it from the top-right toggle.',
            table: {
              headers: ['Dimension', 'Local Mode (Offline / WiFi LAN)', 'Online Mode (Cloud)'],
              rows: [
                ['Account Sign-In', 'Not required (start immediately)', 'Sign in with account credentials'],
                ['Storage Backend', 'Browser, Rust Desktop SSD, or LAN host', 'PostgreSQL / Neon Cloud & multi-device sync'],
                ['Collaboration', 'Same WiFi network via Host LAN IP', 'Across the internet with cloud accounts & PATs'],
                ['Cloud Integrations', 'Automatically hidden to stay error-free', 'Active (Git Webhooks, ChatOps, API Studio)'],
              ],
            },
          },
          {
            id: 'langkah-pertama',
            heading: 'First Project in 2 Minutes',
            body: 'Follow these four quick steps to set up your board without configuration friction:',
            steps: [
              'Choose your mode in the top-right corner: pick Local Mode to try immediately without an account, or Online Mode to sign in.',
              'Open Workspace -> create a project, then click Open Board.',
              'Configure columns and optional WIP limits (e.g. Backlog -> To Do -> In Progress -> Review -> Done).',
              'Click + Add Card to create your first task with priority, assignee, module, and subtask checklist.',
            ],
            tip: {
              tone: 'info',
              text: 'Your active Online or Local mode stays saved across pages and reloads until you explicitly toggle it.',
            },
          },
          {
            id: 'navigasi-utama',
            heading: 'Top Navigation Overview',
            body: 'All workspace modules share the currently selected project:',
            bullets: [
              'Board: Drag-and-drop Kanban, Swimlanes, Interactive Gantt Chart + Critical Path, List, Calendar, Recycle Bin, and History Time-Travel Replay.',
              'Ops & QA: Sprints, Flow & Team Capacity Analytics, Cross-Role Release Gatekeeper, DORA Metrics, Security SLA Countdown, Post-Mortem Generator & PDF Print Report.',
              'Docs & Diagrams: Versioned BRD/SRS/ADR specs, Mermaid/RAPTOR diagrams, ERD-to-SQL builder, and Change Impact / Blast Radius Simulator.',
              'Workflows & Rules: Custom DoD & Blocker workflow gates, Trigger -> Action automations, and Design Tokens.',
              'Intake & UAT (/intake): Public/stakeholder request form and Shared UAT tracking portal.',
              'Team & Members: Manage WiFi LAN device roles + 1-Click LAN Host Handover Bundle (Local Mode) or cloud members (Online Mode).',
            ],
          },
        ],
      },
      {
        id: 'local-online-db',
        group: 'getting-started',
        title: 'Storage Backends, Ubuntu PostgreSQL & Neon',
        modeScope: 'both',
        summary:
          'Choose where boards live: zero-setup browser/SSD storage, self-hosted PostgreSQL on Ubuntu, or your own Neon Serverless database.',
        tryHref: '/dashboard',
        tryLabel: 'Open Connection Settings',
        sections: [
          {
            id: 'opsi-penyimpanan',
            heading: 'Four Available Storage Backends',
            body: 'Click the Local / Online badge in the top bar to switch modes or attach a custom PostgreSQL / Neon database.',
            table: {
              headers: ['Backend', 'Best For', 'Setup Effort'],
              rows: [
                ['Browser Local Storage', 'Fast solo work or quick trials', 'Zero setup'],
                ['Rust Desktop / WiFi LAN Host', 'Offline office teams on the same WiFi', 'Run npm run start:lan'],
                ['Local PostgreSQL (Ubuntu)', 'Self-hosted on-premise database', 'Paste postgresql://localhost:5432/...'],
                ['Personal Neon Database', 'Private cloud Postgres persistence', 'Paste Neon connection string'],
              ],
            },
          },
          {
            id: 'postgres-ubuntu',
            heading: 'Setting Up Local PostgreSQL on Ubuntu',
            body: 'To run FlowBoard against a local PostgreSQL server on Ubuntu 22.04/24.04, create a database and paste its URL in the UI:',
            code: {
              label: 'Ubuntu Terminal (Local PostgreSQL)',
              snippet:
                'sudo apt update && sudo apt install -y postgresql postgresql-contrib\nsudo -u postgres psql -c "CREATE USER flowboard WITH PASSWORD \'secret123\';"\nsudo -u postgres psql -c "CREATE DATABASE flowboard OWNER flowboard;"',
            },
            steps: [
              'Open Workspace -> Database Settings inside FlowBoard.',
              'Paste: postgresql://flowboard:secret123@localhost:5432/flowboard',
              'Click Test & Save Connection. Required tables are created automatically.',
            ],
            tip: {
              tone: 'warn',
              text: 'Connection string passwords are masked on display and stored isolated inside your local server configuration.',
            },
          },
        ],
      },
      {
        id: 'lan-roles',
        group: 'getting-started',
        title: 'WiFi LAN Collaboration & Role Permissions Matrix',
        modeScope: 'both',
        summary:
          'Share an offline board across laptops and phones on the same WiFi, set an optional PIN, and control role & visibility boundaries.',
        tryHref: '/project-members',
        tryLabel: 'Open Team Settings',
        sections: [
          {
            id: 'cara-gabung-wifi',
            heading: 'Joining Over WiFi LAN (Including Ubuntu Hosts)',
            body: 'One computer runs as the Host. Other laptops and phones on the same WiFi open the LAN URL in any browser without needing cloud accounts.',
            steps: [
              'Start the LAN server (`npm run start:lan`) on the Host PC and open WiFi Team to view the LAN URL (e.g. http://192.168.1.15:3000/board?local=1).',
              'On an Ubuntu host with `ufw` enabled, allow port 3000 first so teammates can reach the server.',
              'Share the LAN URL with teammates. Connected devices automatically register in the Connected Devices table.',
              'Optionally set a Network PIN and assign Admin, Developer, or Viewer roles per device.',
            ],
            code: {
              label: 'Allow LAN port 3000 on Ubuntu ufw',
              snippet: 'sudo ufw allow 3000/tcp\nsudo ufw status',
            },
          },
          {
            id: 'matriks-peran',
            heading: 'Role & Card Visibility Access Matrix',
            body: 'FlowBoard enforces permissions and three card visibility tiers (Internal, Shared, Confidential):',
            table: {
              headers: ['Role', 'Shared Cards', 'Internal Cards', 'Confidential Cards', 'CLI Access'],
              rows: [
                ['Owner / Admin', 'View & Edit', 'View & Edit', 'View & Manage', 'Full Pull & Push'],
                ['Developer', 'View & Edit', 'View & Edit', 'Hidden', 'Board & CLI Pull/Push'],
                ['QA / Tester', 'Verify & Comment', 'Test Runs & Escalate Bugs', 'Hidden', 'QA Run + Verification'],
                ['DevOps / SRE', 'View & Edit', 'Deploys, Envs & Incidents', 'Hidden', 'CLI Ops & Audit Tail'],
                ['Security', 'View & Verify', 'Findings & Audit Logs', 'Allowed', 'Audit + Secret Checks'],
                ['Viewer / Stakeholder', 'View & Comment', 'Hidden', 'Hidden', 'Read-only'],
              ],
            },
          },
        ],
      },
      {
        id: 'board-views',
        group: 'modules',
        title: 'Kanban Board, List, Calendar & Timeline',
        modeScope: 'both',
        summary:
          'Manage daily delivery across four synchronized views: Kanban drag-and-drop, List, Calendar, and Timeline.',
        tryHref: '/board',
        tryLabel: 'Open Kanban Board',
        sections: [
          {
            id: 'empat-tampilan',
            heading: 'Four Synchronized Views',
            body: 'Switch views anytime from the top of the board:',
            bullets: [
              'Kanban Board & Swimlanes: Drag and drop cards across status columns with WIP limits and optional Swimlane rows by Assignee, Epic/Module, or Priority.',
              'Interactive Gantt Chart: Day / Week / Month / Quarter zoom, Critical Path highlights, SVG `blockedBy` arrows, Diamond Milestones (◆), plus drag-move and edge-resize dates.',
              'List & Calendar Views: Compact filterable table plus monthly due-date calendar with overdue and upcoming indicators.',
              'Power Tools: Bulk Multi-Select Edit Bar, Soft-Delete Recycle Bin with 8s Undo Toast, History Time-Travel Replay, Confidential Blur lock, and HTTP 409 Conflict Merge resolver.',
            ],
          },
          {
            id: 'isi-kartu',
            heading: 'Card Details: Worklog Stopwatch, Custom Fields, Recurrence & AI Handoff',
            body: 'Click any card to manage execution details inside one modal:',
            steps: [
              'Worklog Stopwatch: Track active work sessions and log structured `timeEntries[]` with optional notes directly on the card.',
              'Checklist Subtask Metadata: Assign an owner, priority, and due date directly per subtask item.',
              'Custom Fields, Milestones & Recurrence: Fill project-level custom fields, mark Release Milestones (◆), or auto-spawn recurring tasks (Daily / Weekly / Monthly).',
              '1-Click AI Task Handoff & Git Branch Copy: Copy a ready-to-paste specification prompt + checklist + blockers and suggested `feat/<id>-<slug>` branch name.',
              'Press Ctrl+K (or Cmd+K) anywhere to jump across cards, docs, Intake Portal (/intake), or modules.',
            ],
            tip: {
              tone: 'info',
              text: 'Combine column WIP limits with Dependency & DoD workflow gates so blocked or incomplete cards cannot slip into Done prematurely.',
            },
          },
        ],
      },
      {
        id: 'ops-qa',
        group: 'modules',
        title: 'Ops & QA (Sprints, Test Runs, Releases & Incidents)',
        modeScope: 'both',
        summary:
          'Plan point-weighted Sprints, execute QA test suites, escalate failures straight into Bug cards, and track deployments and incidents.',
        tryHref: '/operations',
        tryLabel: 'Open Ops & QA',
        sections: [
          {
            id: 'tab-perencanaan',
            heading: '1. Sprints, Flow Analytics & Team Capacity',
            body: 'Plan Sprints alongside real-time Velocity, Cumulative Flow distribution, Cycle/Lead Time metrics, Team Weekly Workload Capacity alerts, and Requirement -> Card -> QA traceability.',
            steps: [
              'Open Ops & QA -> Planning to inspect Velocity, Lead/Cycle Time, and overloaded member capacity bars.',
              'Attach Kanban cards to track Sprint completion automatically.',
              'Mark the Sprint Active during execution and inspect the Traceability Matrix before release.',
            ],
          },
          {
            id: 'tab-qa',
            heading: '2. Test Cases, Test Runs & Bug Escalation',
            body: 'Author structured QA test cases (or bulk-import from spreadsheets), record Pass/Fail runs, and click Escalate Bug on failures to create a linked Kanban Bug card.',
          },
          {
            id: 'tab-rilis-security',
            heading: '3. Cross-Role Release Gatekeeper, DORA Metrics, Security SLA & Post-Mortem',
            body: 'Unite QA, Security, DevOps, and PM sign-off before releasing to production:',
            bullets: [
              'Cross-Role Release Gatekeeper: Automatically evaluates Critical/High Bugs, Security SLA breaches, active Incidents & Environments, Design revisions, and Blockers into a GO, CAUTION, or NO-GO verdict.',
              'DORA Metrics & PDF Print Report: Monitor Deployment Frequency, Lead Time, MTTR, Change Failure Rate, and export clean print-ready release reports.',
              'Security SLA Countdown & 1-Click Post-Mortem: Track remediation countdowns (Critical 7d, High 14d, Medium 30d, Low 60d) and generate Markdown Incident Post-Mortems with automatic MTTR.',
            ],
          },
        ],
      },
      {
        id: 'docs-diagrams',
        group: 'modules',
        title: 'Spec Documents, Flow Diagrams & ERD Schemas',
        modeScope: 'both',
        summary:
          'Author versioned specifications (BRD/SRS/ADR/Runbook), build Mermaid/RAPTOR diagrams, and export PostgreSQL DDL from visual ERD tables.',
        tryHref: '/project-content',
        tryLabel: 'Open Docs & Diagrams',
        sections: [
          {
            id: 'dokumen-specs',
            heading: 'Versioned Specs, Line Diff & Card Conversion',
            body: 'Every document saves revisions with side-by-side diffing, review comments, and one-click conversion into Kanban cards.',
          },
          {
            id: 'diagram-dan-erd',
            heading: 'Flow Diagrams, Visual ERD & Change Impact Simulator',
            body: 'Render Mermaid, PlantUML, or RAPTOR diagrams, design PostgreSQL tables/relations to copy SQL DDL, and run the Change Impact / Blast Radius Simulator below Specs or ERD schemas to see every affected Kanban card, QA test case, and API endpoint.',
          },
        ],
      },
      {
        id: 'workflows-rules',
        group: 'modules',
        title: 'Workflows, Automation Rules, Filters & Design Tokens',
        modeScope: 'both',
        summary:
          'Customize stage rules, enforce Dependency & DoD gates, automate Trigger -> Action updates, share Stakeholder Intake & UAT portals, and manage Design System tokens.',
        tryHref: '/project-tools',
        tryLabel: 'Open Workflows & Rules',
        sections: [
          {
            id: 'workflows-automations',
            heading: 'Feature Tree, DoD & Dependency Gates, Intake & Automations',
            body: 'View Epic -> Task -> Subtask trees, enforce `blockedBy` and checklist DoD rules before cards enter Review/Done, automate Trigger -> Action label/activity updates, and share `/intake` so external stakeholders submit requests and track Shared UAT cards safely.',
          },
          {
            id: 'design-system',
            heading: 'Design Tokens & Mockup Frame Pins',
            body: 'Store color/spacing tokens, verify WCAG AA contrast, export CSS/Tailwind variables, and pin review comments directly onto UI mockup frames.',
          },
        ],
      },
      {
        id: 'import-csv',
        group: 'modules',
        title: 'CSV / Excel Bulk Import & Export',
        modeScope: 'both',
        summary:
          'Turn spreadsheets from Excel or Google Sheets into Kanban cards in seconds in both Local and Online modes.',
        tryHref: '/import',
        tryLabel: 'Open CSV Import',
        sections: [
          {
            id: 'format-kolom-csv',
            heading: 'Supported CSV Headers',
            body: 'Include clear column headers on row 1 so FlowBoard maps fields automatically:',
            table: {
              headers: ['Header', 'Required?', 'Example'],
              rows: [
                ['title', 'Yes', 'Implement QRIS payment webhook'],
                ['description', 'No', 'Verify SHA-512 signature & log event'],
                ['columnId / status', 'No (default backlog)', 'todo, in_progress, review, done'],
                ['priority', 'No', 'urgent, high, medium, low, none'],
                ['epic / module', 'No', 'Payment Gateway'],
                ['assignee', 'No', 'Putu'],
                ['labels', 'No', 'API, backend'],
                ['dueDate', 'No', '2026-12-20'],
              ],
            },
          },
        ],
      },
      {
        id: 'online-integrations',
        group: 'integrations',
        title: 'Features Exclusive to Online Mode',
        modeScope: 'online',
        summary:
          'External cloud integrations that stay hidden in Local Mode and activate automatically when Online Mode is selected.',
        tryHref: '/dashboard',
        tryLabel: 'Open Online Workspace',
        sections: [
          {
            id: 'daftar-fitur-online',
            heading: 'Four Online-Only Cloud Integrations',
            body: 'To keep Local Mode fast and error-free offline, these four cloud integrations appear only in Online Mode:',
            bullets: [
              'Cloud Memberships & Ownership Transfer (Members): Invite cloud accounts and manage ownership.',
              'Git & Webhooks (Docs & Git): Connect GitHub/GitLab webhooks so commits and PRs referencing FB-123 link automatically.',
              'Notifications & ChatOps (Workflows & Rules): Send alerts to Telegram, Discord, or Slack.',
              'API Testing Studio & CI/CD Webhooks (Ops & QA): Run HTTP test collections and trigger runners via Personal Access Tokens.',
            ],
            tip: {
              tone: 'warn',
              text: 'If these tabs are hidden, check the connection switch in the top-right corner—you are currently in Local Mode.',
            },
          },
        ],
      },
      {
        id: 'cli-vscode',
        group: 'integrations',
        title: 'Ubuntu Linux CLI, Role Manuals (man) & VS Code',
        modeScope: 'both',
        summary:
          'Install FlowBoard CLI on Ubuntu Linux, run Linux-style commands (`ls`, `cat`, `grep`, `mv`, `ps`, `stat`, `tail -f`, `deploy`, `validate`), and open tailored playbooks with `flowboard man`.',
        tryHref: '/dashboard',
        tryLabel: 'Open CLI & Security',
        sections: [
          {
            id: 'install-ubuntu',
            heading: '1. Installing on Ubuntu Linux & Enabling Autocomplete',
            body: 'FlowBoard CLI works natively in Ubuntu Bash/Zsh (22.04/24.04+) and VS Code terminals while keeping your source code completely local.',
            code: {
              label: 'Ubuntu Terminal Setup & Bash Autocomplete',
              snippet:
                'sudo apt update && sudo apt install -y nodejs npm jq\nsudo npm install --global ./cli\nflowboard completion bash >> ~/.bashrc && source ~/.bashrc\nflowboard --version',
            },
            steps: [
              'Or download the standalone `flowboard-ubuntu-x64` binary from GitHub Releases, `chmod +x flowboard-ubuntu-x64`, and move it to `/usr/local/bin/flowboard`.',
              'Authenticate with `flowboard login` (or `export FLOWBOARD_TOKEN=fb_pat_...` in CI/CD).',
              'Link your repo folder with `flowboard link <project-key>`, set your role (`flowboard role devops`), and run `flowboard pull`.',
            ],
          },
          {
            id: 'perintah-linux',
            heading: '2. Linux-Style CLI Commands',
            body: 'Supports short flags (`-s`, `-p`, `-m`, `-a`, `-l`, `-q`, `-f`, `-n`) and `--json` / `-o json` for `jq` pipelines:',
            table: {
              headers: ['Command', 'Purpose & Ubuntu Example'],
              rows: [
                ['ls [target]', 'List tasks (`flowboard ls -s todo -l`), `ls cols`, `ls modules`, `ls envs`, `ls projects`. Add `-q` for IDs only.'],
                ['cat <ID>', 'Inspect full card details (`flowboard cat PP-001` or `flowboard cat PP-001 --json | jq .card`).'],
                ['handoff <ID>', 'Generate AI Coding Task Handoff prompt + Git branch slug (`flowboard handoff PP-001 --out PROMPT.md`).'],
                ['verify [ID]', 'Run pre-push verification: schema, zero-secret, DoD checklist, `blockedBy` status, and `git diff --stat` (`--strict`).'],
                ['grep "<pattern>"', 'Search local backlog (`flowboard grep "Midtrans" -s todo`, `-c` to count).'],
                ['mv <ID> <column>', 'Move card locally (`flowboard mv PP-001 review --local`) or directly via server API (`flowboard mv PP-001 review`).'],
                ['stat', 'Show project key, active role, local vs server revision, diff counts, and `.kanban/*.md` status.'],
                ['ps', 'Show active (`in_progress`/`review`) cards, deploy environments, and latest incidents.'],
                ['tail -n 20 [-f]', 'Print audit log events; add `-f` to live-follow every 3 seconds like `tail -f`.'],
                ['deploy <env> <ver>', 'Record CI/CD deployment (`flowboard deploy production 1.4.2 -s succeeded -c $(git rev-parse --short HEAD)`).'],
                ['validate | check', 'Verify JSON schema, valid `columnId`, unique IDs, and zero secrets (exits 1 on failure).'],
                ['guide', 'Create or refresh `.kanban/README.md` and `.kanban/AI_CONTEXT.md` offline.'],
              ],
            },
          },
          {
            id: 'mode-peran-man',
            heading: '3. Role-Tailored Playbooks (`role` & `man`)',
            body: 'Set your role once (`flowboard role <role>`) and run `flowboard man` anytime for a role-specific cheat-sheet:',
            table: {
              headers: ['Role (Aliases)', 'Key Daily Commands'],
              rows: [
                ['devops (ops, sre)', 'stat, ps, env ls, deploy, tail -f, incident open/close'],
                ['developer (dev)', 'pull, ls -s todo -l, cat, grep, context --budget, mv, validate, push'],
                ['qa (tester)', 'ls -s review -l, cat, qa ls, qa run, task comment, mv done'],
                ['security (sec)', 'validate, tail -n 50, grep "security", audit --json'],
                ['pm_po (pm, po)', 'stat, ls modules, ls cols, task new, doc search, release ls'],
                ['designer (ui, ux)', 'ls -m "UI", cat, cat flow.mmd | diagram push <ID> -'],
                ['analyst (ba)', 'pull, cat spec.md | doc push <ID> -, doc search, grep'],
              ],
            },
          },
        ],
      },
      {
        id: 'kanban-folder-ai',
        group: 'integrations',
        title: '.kanban/ Folder Guide, backlog.json & AI Context',
        modeScope: 'both',
        summary:
          'Learn what each file inside `.kanban/` does (`project.json`, `backlog.json`, `README.md`, `AI_CONTEXT.md`), how to read `backlog.json`, and strict rules on what may or must not be edited.',
        tryHref: '/dashboard',
        tryLabel: 'Open Workspace',
        sections: [
          {
            id: 'isi-folder-kanban',
            heading: '1. Files Inside `.kanban/`',
            body: 'Every `link`, `pull`, `push`, `mv --local`, `role`, `init`, or `guide` updates these files inside `.kanban/`:',
            table: {
              headers: ['File', 'Purpose', 'Manual / AI Editing'],
              rows: [
                ['project.json', 'Stores the linked project key and name.', 'DO NOT edit manually — use `flowboard link <key>`.'],
                ['backlog.json', 'Stores `baseBoard` (diff baseline) and `board` (working copy).', 'LIMITED — edit only inside `board`.'],
                ['README.md', 'Live project context, column/WIP table, modules, assignees, JSON guide & edit rules.', 'Auto-generated by CLI.'],
                ['AI_CONTEXT.md', 'Compact schema & edit-permission guardrails for AI coding agents.', 'Auto-generated by CLI.'],
              ],
            },
          },
          {
            id: 'cara-baca-backlog-json',
            heading: '2. How Humans & AI Should Read `backlog.json`',
            body: 'To understand current task statuses without token waste or stale state:',
            steps: [
              'Always read `board.columns` and `board.cards` — NEVER read `baseBoard`, which is only the baseline archive used by `flowboard diff`.',
              'Match `card.columnId` against `board.columns[*].id` to determine each card’s column.',
              'Prefer `flowboard ls -l` and `flowboard cat <CARD-ID>` for compact, token-efficient inspection.',
            ],
          },
          {
            id: 'aturan-ubah-backlog',
            heading: '3. Editable vs Prohibited Fields',
            body: 'Follow these boundaries before running `flowboard push`:',
            bullets: [
              'MAY edit: `board.cards[*]` (`columnId` using valid column IDs, `title`, `description`, `priority`, `workType`, `epic`/`module`, `assignee`, `labels`, `checklist`, `startDate`, `dueDate`, `blockedBy`, `isMilestone`, `recurrence`, `customFields`), adding new cards with unique IDs, or adding `board.modules` / `board.labels`.',
              'MUST NOT edit: `format`, `project`, `revision`, `pulledAt`, `pushedAt`, `baseBoard`, or existing card `id` values.',
              'NEVER store: passwords, tokens, API keys, `.env` contents, or proprietary source code inside `backlog.json`. Run `flowboard verify <CARD-ID>` before pushing.',
            ],
            code: {
              label: 'Safe Update Sequence',
              snippet:
                'flowboard mv PP-001 review --local\nflowboard validate\nflowboard diff\nflowboard push',
            },
          },
        ],
      },
      {
        id: 'troubleshooting',
        group: 'integrations',
        title: 'Troubleshooting & Practical FAQ',
        modeScope: 'both',
        summary:
          'Fast answers for revision conflicts (HTTP 409), first-push validation errors, mode persistence, and Ubuntu WiFi LAN firewall rules.',
        tryHref: '/docs?topic=cli-vscode',
        tryLabel: 'Open Ubuntu CLI Guide',
        sections: [
          {
            id: 'konflik-revisi',
            heading: '1. Push Rejected With Revision Conflict (HTTP 409)',
            body: 'Someone else pushed newer changes while your local `.kanban/backlog.json` was on an older revision.',
            steps: [
              'Your local file remains untouched and safe.',
              'Run `flowboard stat` and `flowboard diff` to inspect your local changes, and back up `.kanban/backlog.json` if needed.',
              'Run `flowboard pull --force`, reapply your edits (or run `flowboard mv ... --local`), then run `flowboard validate && flowboard push`.',
            ],
          },
          {
            id: 'error-backlog-push',
            heading: '2. Board Error After Manual or AI-Edited Push',
            body: 'Run `flowboard validate` before `flowboard push` to catch unknown `columnId` values, duplicate card IDs, or missing required fields. Both the API and web UI also normalize shorthand card fields (`assignee`, `labels`, `module`) automatically.',
          },
          {
            id: 'lan-ubuntu-terblokir',
            heading: '3. Teammates on WiFi Cannot Reach Ubuntu Host',
            body: 'Ensure both devices share the same WiFi subnet and allow TCP port 3000 through Ubuntu firewall (`sudo ufw allow 3000/tcp`).',
          },
        ],
      },
    ],
  },
};
