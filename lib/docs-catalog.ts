export type DocModeScope = 'both' | 'online';

export type DocGroupId = 'getting-started' | 'modules' | 'integrations';

export interface DocSection {
  id: string;
  heading: string;
  body: string;
  steps?: string[];
  bullets?: string[];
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
    searchPlaceholder: 'Cari modul, cara pakai, atau topik…',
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
    menuTitle: 'Daftar Modul',
    groups: {
      'getting-started': 'Dasar & Setup',
      modules: 'Modul Kerja',
      integrations: 'Kolaborasi & CLI',
    },
    articles: [
      {
        id: 'getting-started',
        group: 'getting-started',
        title: 'Mulai Cepat & Pilihan Mode',
        modeScope: 'both',
        summary:
          'FlowBoard bisa dipakai langsung tanpa login di perangkat Anda (Mode Lokal & WiFi LAN) atau memakai akun cloud & PostgreSQL (Mode Online).',
        tryHref: '/board',
        tryLabel: 'Coba Board Sekarang',
        sections: [
          {
            id: 'perbedaan-mode',
            heading: 'Pilih Mode Sesuai Kebutuhan',
            body: 'Di pojok kanan atas bilah navigasi selalu ada saklar Lokal / Online. Menu yang butuh server eksternal (Git Webhook, ChatOps, Undangan Email, API Tester) otomatis disembunyikan saat Mode Lokal agar tampilan tetap bersih dan bebas error.',
            bullets: [
              'Mode Lokal: Data tersimpan di browser/aplikasi desktop dan disinkronkan ke perangkat lain dalam satu WiFi yang sama.',
              'Mode Online: Login memakai akun email, undang anggota via email, pakai webhook Git, ChatOps Telegram/Discord/Slack, serta simpan data ke Neon/PostgreSQL.',
            ],
          },
          {
            id: 'langkah-pertama',
            heading: 'Cara Mulai Dalam 1 Menit',
            body: 'Anda bisa langsung mencoba seluruh modul utama secara lokal tanpa mendaftar akun.',
            steps: [
              'Buka halaman Workspace atau langsung klik tombol Mulai Mode Lokal di halaman login.',
              'Pilih atau buat proyek pertama Anda, lalu klik Buka Board.',
              'Gunakan menu bar atas untuk berpindah antar modul: Board, Ops & QA, Dokumen, Diagram & Skema, Alur & Aturan, dan Tim WiFi.',
            ],
            tip: {
              tone: 'info',
              text: 'Semua perubahan di Mode Lokal otomatis tersimpan setiap kali Anda menambah atau mengubah data, dan bisa diekspor ke Mode Online kapan saja.',
            },
          },
        ],
      },
      {
        id: 'local-online-db',
        group: 'getting-started',
        title: 'Mode Lokal & Koneksi Database Sendiri',
        modeScope: 'both',
        summary:
          'Hubungkan Mode Lokal ke browser, server WiFi kantor, PostgreSQL lokal komputer Anda, atau database Neon milik Anda sendiri.',
        tryHref: '/dashboard',
        tryLabel: 'Buka Pengaturan Koneksi',
        sections: [
          {
            id: 'opsi-penyimpanan',
            heading: 'Tiga Pilihan Penyimpanan Data',
            body: 'Klik indikator status Lokal / Online di kanan atas untuk membuka panel Mode Koneksi dan Database.',
            bullets: [
              'Browser & Server WiFi Lokal: Tidak butuh instalasi database tambahan; langsung jalan untuk kerja sendiri atau tim satu WiFi.',
              'PostgreSQL Lokal Sendiri: Masukkan URL koneksi Postgres di komputer Anda (misal postgresql://user:pass@localhost:5432/flowboard).',
              'Database Neon Sendiri: Tempel Connection String dari dashboard Neon Anda agar data lokal tetap tersimpan di cloud database pribadi Anda.',
            ],
          },
          {
            id: 'cara-konek-db',
            heading: 'Cara Menghubungkan PostgreSQL / Neon Sendiri',
            body: 'Anda tidak perlu mengubah kode atau file environment manual—cukup tempel connection string melalui UI.',
            steps: [
              'Klik badge Lokal / Online di bar atas, lalu pilih tab Pengaturan Database.',
              'Tempel URL PostgreSQL lokal atau URL Neon Anda pada kolom Database URL.',
              'Klik Tes & Simpan Koneksi. Sistem akan memverifikasi koneksi, membuat tabel yang dibutuhkan otomatis, dan menyinkronkan proyek Anda.',
            ],
            code: {
              label: 'Contoh format Connection String',
              snippet: 'postgresql://neondb_owner:PASSWORD@ep-nama-db.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
            },
            tip: {
              tone: 'warn',
              text: 'Password pada connection string disamarkan saat ditampilkan ulang dan disimpan terisolasi di konfigurasi lokal server.',
            },
          },
        ],
      },
      {
        id: 'lan-roles',
        group: 'getting-started',
        title: 'Kolaborasi WiFi LAN & Hak Akses Peran',
        modeScope: 'both',
        summary:
          'Undang rekan kerja satu WiFi cukup dengan membagikan alamat IP lokal, atur PIN opsional, dan tentukan peran Admin, Developer, atau Viewer.',
        tryHref: '/project-members',
        tryLabel: 'Buka Pengaturan Tim WiFi',
        sections: [
          {
            id: 'cara-gabung-wifi',
            heading: 'Cara Rekan Tim Gabung Lewat WiFi yang Sama',
            body: 'Komputer utama bertindak sebagai host. Perangkat lain di WiFi yang sama (laptop maupun HP) cukup membuka browser tanpa perlu login akun cloud.',
            steps: [
              'Di komputer Host, buka menu Tim WiFi untuk melihat alamat jaringan WiFi (contoh: http://192.168.1.15:3000/board?local=1).',
              'Salin alamat tersebut dan bagikan ke rekan kerja yang terhubung ke WiFi yang sama.',
              'Saat rekan membuka alamat tersebut, perangkat mereka otomatis terdaftar di daftar Perangkat Terhubung.',
              'Jika Host mengaktifkan PIN Jaringan, rekan cukup memasukkan PIN satu kali saat masuk.',
            ],
          },
          {
            id: 'hak-akses-peran',
            heading: 'Pembagian Peran: Admin, Developer & Viewer',
            body: 'Host dapat mengubah peran setiap perangkat secara langsung dari halaman Tim WiFi.',
            bullets: [
              'Admin (Host): Kontrol penuh—bisa mengubah board, mengatur PIN jaringan, mengganti peran perangkat lain, dan menghapus perangkat.',
              'Developer: Bisa membuat, mengedit, memindahkan kartu, menyusun dokumen, diagram, sprint, dan test case QA.',
              'Viewer: Hanya bisa melihat seluruh modul (Board, Dokumen, Diagram, QA) tanpa izin mengubah atau menghapus data.',
            ],
          },
        ],
      },
      {
        id: 'board-views',
        group: 'modules',
        title: 'Papan Kanban, List, Calendar & Timeline',
        modeScope: 'both',
        summary:
          'Kelola alur pekerjaan harian dengan 4 mode tampilan yang membaca sumber data yang sama: Kanban drag-and-drop, List, Calendar, dan Timeline.',
        tryHref: '/board',
        tryLabel: 'Buka Papan Kanban',
        sections: [
          {
            id: 'cara-pakai-board',
            heading: 'Mengelola Kolom & Kartu Tugas',
            body: 'Setiap kartu menyimpan deskripsi Markdown, checklist subtugas, prioritas, label, deadline, penanggung jawab, serta komentar.',
            steps: [
              'Klik + Tambah Kartu di bawah kolom mana saja untuk membuat tugas baru, atau tarik-lepas kartu ke kolom lain untuk memperbarui progres.',
              'Klik sebuah kartu untuk membuka detail: tambahkan checklist, tautkan ke Sprint/Epic, atau tempel cuplikan kode Markdown.',
              'Gunakan tab List, Calendar, atau Timeline di kiri atas papan untuk melihat jadwal deadline atau mengurutkan banyak kartu sekaligus.',
            ],
          },
          {
            id: 'command-filter',
            heading: 'Pencarian Cepat & Filter Board',
            body: 'Tekan Ctrl+K (atau Cmd+K di Mac) kapan saja untuk melompat antar modul atau mencari kartu, dokumen, diagram, dan test case.',
            tip: {
              tone: 'info',
              text: 'Batas WIP (Work In Progress) pada setiap kolom membantu mencegah terlalu banyak tugas menumpuk di status In Progress.',
            },
          },
        ],
      },
      {
        id: 'ops-qa',
        group: 'modules',
        title: 'Ops & QA (Sprint, Test Case, Rilis & Security)',
        modeScope: 'both',
        summary:
          'Pusat kendali delivery: rencanakan Sprint, jalankan Test Case & bug escalation, pantau rilis versi, dan catat temuan keamanan maupun insiden.',
        tryHref: '/operations',
        tryLabel: 'Buka Ops & QA',
        sections: [
          {
            id: 'tab-perencanaan',
            heading: '1. Sprint & Backlog',
            body: 'Kelompokkan kartu board ke dalam Sprint aktif lengkap dengan tanggal mulai/selesai dan target poin, lalu pantau matriks keterlacakan (Requirement -> Card -> QA).',
            steps: [
              'Buka Ops & QA lalu pilih tab Sprints & Backlog.',
              'Buat Sprint baru dan atur statusnya menjadi Active.',
              'Klik Tambah Kartu ke Sprint untuk mengaitkan tugas Kanban agar progres Sprint terhitung otomatis.',
            ],
          },
          {
            id: 'tab-qa',
            heading: '2. Manajemen Test Case & Test Run',
            body: 'Susun skenario uji secara terstruktur, impor massal dari spreadsheet, eksekusi Pass/Fail per item, dan eskalasi kegagalan menjadi kartu Bug di board.',
            steps: [
              'Pilih tab QA & Kualitas -> sub-tab Test Case atau Eksekusi Run.',
              'Tambahkan kasus uji satu per satu atau tempel baris langsung dari Excel lewat Impor Massal.',
              'Saat Test Run menemukan hasil Fail, klik Eskalasi Bug agar kartu perbaikan langsung muncul di papan Kanban.',
            ],
            tip: {
              tone: 'info',
              text: 'Di Mode Online tersedia sub-tab API Tester untuk mengirim request HTTP dan Webhook CI/CD eksternal. Di Mode Lokal, fitur khusus cloud tersebut otomatis disembunyikan.',
            },
          },
          {
            id: 'tab-rilis-security',
            heading: '3. Rilis, Environment & Security',
            body: 'Catat versi rilis aplikasi (Major.Minor.Patch), status environment (Staging / Production), sign-off UAT, serta log temuan keamanan & insiden.',
          },
        ],
      },
      {
        id: 'docs-diagrams',
        group: 'modules',
        title: 'Dokumen Specs, Diagram Alur & Skema ERD',
        modeScope: 'both',
        summary:
          'Tulis dokumen spesifikasi (BRD/SRS/ADR/Runbook), buat flowchart & diagram Mermaid/RAPTOR, serta rancang skema tabel database dengan ekspor SQL.',
        tryHref: '/project-content',
        tryLabel: 'Buka Dokumen & Diagram',
        sections: [
          {
            id: 'dokumen-specs',
            heading: 'Dokumen Spesifikasi, Riwayat Versi & Komentar',
            body: 'Semua anggota bisa menulis dokumen teknis maupun non-teknis dengan riwayat revisi, pembanding perubahan baris (Diff), dan komentar review.',
            steps: [
              'Buka menu Dokumen lalu klik + Dokumen Baru dan pilih jenisnya (BRD, SRS, ADR, atau Runbook).',
              'Setelah menyimpan editan, klik Riwayat Versi untuk melihat perubahan baris per baris (Line Diff).',
              'Pilih teks atau bagian tertentu untuk menambahkan Komentar Review, atau klik Jadikan Kartu Board untuk mengubah poin spesifikasi langsung menjadi tugas.',
            ],
          },
          {
            id: 'diagram-dan-erd',
            heading: 'Diagram Alur & Skema Database (ERD)',
            body: 'Pindah ke menu Diagram & Skema pada navigasi atas untuk membuat diagram visual dan tabel database.',
            bullets: [
              'Diagram Visual / Mermaid / PlantUML: Susun flowchart proses bisnis atau arsitektur sistem dengan pratinjau langsung.',
              'Skema Database (ERD): Tambahkan tabel, kolom, tipe data, primary key, dan relasi antar tabel, lalu salin skrip SQL DDL-nya secara instan.',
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
          'Sesuaikan tahapan alur kerja, buat aturan otomasi Trigger -> Action, simpan filter board favorit, dan kelola token warna/spasi Design System.',
        tryHref: '/project-tools',
        tryLabel: 'Buka Alur & Aturan',
        sections: [
          {
            id: 'workflows-automations',
            heading: 'Visual Workflow, Feature Tree & Aturan Otomasi',
            body: 'Atur aturan kerja tanpa menulis kode agar seluruh tim konsisten saat memindahkan tugas.',
            steps: [
              'Di tab Workflow & Pohon Fitur, lihat struktur Epic -> Tugas -> Subtugas dan definisikan Definition of Done (DoD) per tahap.',
              'Di tab Aturan Otomasi, buat rule misalnya: Saat kartu pindah ke kolom Done -> beri label Selesai atau catat aktivitas.',
              'Di tab Filter Board Tersimpan, simpan kombinasi filter prioritas/label yang sering Anda pakai agar bisa diaktifkan satu klik di papan.',
            ],
          },
          {
            id: 'design-system',
            heading: 'Design Tokens & Anotasi Mockup Frame',
            body: 'Di bagian Design System, tim UI/UX dan Frontend dapat menyimpan daftar token warna, ukuran spasi, mengekspor variabel CSS, dan menempel pin komentar review langsung pada frame gambar desain.',
          },
        ],
      },
      {
        id: 'import-csv',
        group: 'modules',
        title: 'Impor Tugas dari CSV / Excel',
        modeScope: 'both',
        summary:
          'Pindahkan daftar tugas yang sudah ada di spreadsheet CSV/Excel langsung menjadi kartu di papan Kanban dalam hitungan detik.',
        tryHref: '/import',
        tryLabel: 'Buka Impor CSV',
        sections: [
          {
            id: 'cara-impor',
            heading: 'Langkah Impor Data CSV',
            body: 'Anda bisa mengunggah file .csv atau menempel teks CSV langsung dari Excel / Google Sheets.',
            steps: [
              'Buka menu Impor CSV dari dropdown proyek atau sidebar Workspace.',
              'Unggah file .csv Anda (baris pertama berisi header seperti title, description, priority, epic).',
              'Petakan kolom CSV ke kolom papan FlowBoard, lalu klik Mulai Impor. Seluruh kartu langsung muncul di Board (baik di Mode Lokal maupun Online).',
            ],
          },
        ],
      },
      {
        id: 'online-integrations',
        group: 'integrations',
        title: 'Fitur Khusus Mode Online',
        modeScope: 'online',
        summary:
          'Fitur yang terhubung ke layanan eksternal internet—otomatis hanya tampil saat Anda berada di Mode Online.',
        tryHref: '/dashboard',
        tryLabel: 'Kelola Workspace Online',
        sections: [
          {
            id: 'daftar-fitur-online',
            heading: 'Apa Saja yang Khusus di Mode Online?',
            body: 'Agar pengguna Mode Lokal tidak menemui error jaringan eksternal, empat integrasi cloud berikut hanya muncul di Mode Online:',
            bullets: [
              'Undangan Email & Transfer Kepemilikan (di menu Anggota): Kirim undangan akun, resend/cabut undangan, atau serahkan hak pemilik proyek ke anggota lain.',
              'Git & Webhooks (di menu Dokumen & Git): Hubungkan webhook GitHub/GitLab agar commit dan Pull Request muncul otomatis pada kartu.',
              'Notifikasi & ChatOps (di menu Alur & Aturan): Kirim pemberitahuan otomatis ke Telegram, Discord, atau Slack saat kartu berubah atau rilis dilakukan.',
              'API Testing Studio & CI/CD Webhook (di menu Ops & QA): Kirim permintaan uji endpoint REST dan pemicu runner QA via Personal Access Token (PAT).',
            ],
            tip: {
              tone: 'warn',
              text: 'Jika salah satu fitur ini tidak muncul di menu atas, periksa saklar mode di pojok kanan atas—kemungkinan Anda sedang berada di Mode Lokal.',
            },
          },
        ],
      },
      {
        id: 'cli-vscode',
        group: 'integrations',
        title: 'CLI Headless, Ekstensi VS Code & Resolusi Konflik',
        modeScope: 'both',
        summary:
          'Kelola papan dan status kartu lewat terminal CLI atau editor VS Code, serta pahami cara sistem menangani konflik edit bersamaan.',
        tryHref: '/dashboard',
        tryLabel: 'Lihat Token & Info CLI',
        sections: [
          {
            id: 'perintah-cli',
            heading: 'Perintah Utama FlowBoard CLI',
            body: 'Developer dapat melakukan pull, push, mengubah kolom kartu, atau membaca ringkasan backlog langsung dari terminal atau AI coding agent.',
            code: {
              label: 'Contoh penggunaan CLI (Mode Lokal maupun Online)',
              snippet:
                'flowboard status --project PRJ-01\nflowboard card create --title "Perbaiki validasi login" --priority high\nflowboard sync pull --out .flowboard-snapshot.json',
            },
            bullets: [
              'Board & Card CRUD: Tambah, ubah status kolom, filter prioritas, dan kelola checklist langsung lewat perintah JSON/tabel.',
              'Sync Pull & Push: Tarik snapshot proyek untuk dibaca lokal atau dorong pembaruan status dari VS Code.',
              'Akses Token PAT (Mode Online): Gunakan scoped Personal Access Token dari menu Workspace -> Keamanan & API untuk autentikasi aman di CI/CD.',
            ],
          },
          {
            id: 'penyelesaian-konflik',
            heading: 'Alur Jika Terjadi Konflik Edit Bersamaan',
            body: 'FlowBoard melindungi data Anda dengan nomor revisi (Optimistic Locking) saat dua anggota mengedit proyek yang sama pada waktu bersamaan—baik lewat WiFi LAN maupun Mode Online.',
            steps: [
              'Setiap snapshot proyek menyimpan nomor revisi berurutan (revision).',
              'Jika Perangkat A dan Perangkat B mengedit versi yang sama lalu Perangkat A menyimpan duluan, nomor revisi di server bertambah.',
              'Saat Perangkat B menekan Simpan, server mendeteksi revisi lama (HTTP 409 Conflict) dan menolak penimpaan buta agar pekerjaan Perangkat A tidak hilang.',
              'Perangkat B cukup menekan Muat Ulang / Tarik Data Terbaru untuk melihat perubahan Perangkat A, lalu menyimpan editannya kembali di atas revisi terbaru.',
            ],
            tip: {
              tone: 'info',
              text: 'Untuk skenario coding yang butuh branch, Pull Request, dan merge terpisah, gunakan webhook GitHub/GitLab (Mode Online) agar status PR terhubung langsung ke kartu Kanban.',
            },
          },
        ],
      },
    ],
  },
  en: {
    brandTag: 'Documentation',
    searchPlaceholder: 'Search modules, guides, or topics…',
    noSearchResults: 'No documentation topics match your search.',
    workspaceLink: 'Workspace',
    boardLink: 'Open Board',
    onThisPage: 'On This Page',
    previousLabel: 'Previous',
    nextLabel: 'Next',
    copyLabel: 'Copy',
    copiedLabel: 'Copied',
    scopeBoth: 'Available in Local & Online Mode',
    scopeOnline: 'Online Mode Only (Automatically hidden in Local Mode)',
    howToTitle: 'How to Use',
    menuTitle: 'Modules',
    groups: {
      'getting-started': 'Getting Started',
      modules: 'Core Modules',
      integrations: 'Collaboration & CLI',
    },
    articles: [
      {
        id: 'getting-started',
        group: 'getting-started',
        title: 'Quick Start & Mode Selection',
        modeScope: 'both',
        summary:
          'Use FlowBoard right away on your device with zero login (Local & WiFi LAN Mode), or connect cloud accounts and PostgreSQL (Online Mode).',
        tryHref: '/board',
        tryLabel: 'Open Board',
        sections: [
          {
            id: 'perbedaan-mode',
            heading: 'Pick the Right Mode',
            body: 'The Local / Online switcher sits in the top-right bar. Cloud-only features (Git Webhooks, ChatOps, Email Invites, API Tester) stay hidden while in Local Mode so every visible button works reliably.',
            bullets: [
              'Local Mode: Stores data directly in your browser/desktop app and syncs with devices on the same WiFi network.',
              'Online Mode: Sign in with your account, invite teammates by email, wire GitHub/GitLab webhooks, send ChatOps alerts, and persist to Neon/PostgreSQL.',
            ],
          },
          {
            id: 'langkah-pertama',
            heading: 'Start in 1 Minute',
            body: 'You can test every core module locally without registering an account.',
            steps: [
              'Open Workspace or click Start in Local Mode from the login screen.',
              'Select or create your first project, then click Open Board.',
              'Use the top navigation bar to switch cleanly across Board, Ops & QA, Docs, Diagrams & DB, Workflows & Rules, and WiFi Team.',
            ],
            tip: {
              tone: 'info',
              text: 'Every local change saves automatically and can be pushed or synced to an Online database whenever you switch modes.',
            },
          },
        ],
      },
      {
        id: 'local-online-db',
        group: 'getting-started',
        title: 'Local Mode & Custom Database / Neon',
        modeScope: 'both',
        summary:
          'Connect Local Mode to browser/WiFi storage, your own local PostgreSQL server, or your own Neon cloud database URL.',
        tryHref: '/dashboard',
        tryLabel: 'Open Connection Settings',
        sections: [
          {
            id: 'opsi-penyimpanan',
            heading: 'Three Storage Options',
            body: 'Click the Local / Online badge in the top bar to open Connection Mode & Database Settings.',
            bullets: [
              'Browser & Local WiFi Server: Zero setup required—works instantly solo or across a local WiFi team.',
              'Self-Hosted Local PostgreSQL: Enter your local Postgres URL (for example postgresql://user:pass@localhost:5432/flowboard).',
              'Bring Your Own Neon Database: Paste your Neon Connection String so local work backs up directly into your private Postgres instance.',
            ],
          },
          {
            id: 'cara-konek-db',
            heading: 'How to Connect Your Own PostgreSQL or Neon',
            body: 'No manual code or config file edits are required—paste your connection URL directly in the UI.',
            steps: [
              'Click the Local / Online indicator in the header and switch to Database Settings.',
              'Paste your PostgreSQL or Neon connection string into the Database URL field.',
              'Click Test & Save Connection. FlowBoard validates the database, prepares required tables, and syncs your workspace.',
            ],
            code: {
              label: 'Sample Connection String',
              snippet: 'postgresql://neondb_owner:PASSWORD@ep-your-db.us-east-2.aws.neon.tech/neondb?sslmode=require',
            },
            tip: {
              tone: 'warn',
              text: 'Database passwords are always masked when displayed back and stored strictly inside local server config.',
            },
          },
        ],
      },
      {
        id: 'lan-roles',
        group: 'getting-started',
        title: 'WiFi LAN Collaboration & Roles',
        modeScope: 'both',
        summary:
          'Collaborate over the same WiFi by sharing your local network link, securing entry with an optional PIN, and assigning Admin, Developer, or Viewer roles.',
        tryHref: '/project-members',
        tryLabel: 'Open WiFi Team Manager',
        sections: [
          {
            id: 'cara-gabung-wifi',
            heading: 'How Teammates Join on the Same WiFi',
            body: 'Your main machine acts as the Host. Other laptops or phones on the same WiFi simply open the link in any browser—no cloud account required.',
            steps: [
              'On the Host computer, open WiFi Team to view the live network address (e.g. http://192.168.1.15:3000/board?local=1).',
              'Share that link with teammates connected to the same WiFi network.',
              'When they open the URL, their device appears automatically under Connected Devices.',
              'If a Join PIN is enabled, teammates enter it once to unlock their session.',
            ],
          },
          {
            id: 'hak-akses-peran',
            heading: 'Permissions by Role: Admin, Developer & Viewer',
            body: 'The Host (Admin) can update any connected device role directly inside WiFi Team.',
            bullets: [
              'Admin (Host): Full access—edit board items, set network PINs, change peer roles, and disconnect devices.',
              'Developer: Create, edit, and move cards, author docs, draw diagrams, plan sprints, and run QA test cases.',
              'Viewer: Read-only access across all modules without accidental edits.',
            ],
          },
        ],
      },
      {
        id: 'board-views',
        group: 'modules',
        title: 'Kanban Board, List, Calendar & Timeline',
        modeScope: 'both',
        summary:
          'Manage daily execution across 4 synchronized views over one shared dataset: drag-and-drop Kanban, List, Calendar, and Timeline.',
        tryHref: '/board',
        tryLabel: 'Open Board',
        sections: [
          {
            id: 'cara-pakai-board',
            heading: 'Working with Columns & Cards',
            body: 'Each card holds Markdown notes, subtasks, priority, labels, due dates, assignees, and comments.',
            steps: [
              'Click + Add Card at the bottom of any column, or drag cards across columns to update workflow stage.',
              'Click any card to edit checklists, link it to a Sprint or Epic, or paste Markdown code snippets.',
              'Switch between Board, List, Calendar, and Timeline tabs at the top-left of the board to inspect schedules.',
            ],
          },
          {
            id: 'command-filter',
            heading: 'Quick Search & Saved Filters',
            body: 'Press Ctrl+K (or Cmd+K on Mac) anywhere to search across cards, specs, diagrams, and QA cases or jump between modules.',
            tip: {
              tone: 'info',
              text: 'Column WIP limits highlight bottlenecks when too many cards pile up in active columns.',
            },
          },
        ],
      },
      {
        id: 'ops-qa',
        group: 'modules',
        title: 'Ops & QA (Sprints, Test Cases, Releases & Security)',
        modeScope: 'both',
        summary:
          'Coordinate delivery from planning to verification: manage Sprints, run structured QA Test Cases, track version releases, and log security/incidents.',
        tryHref: '/operations',
        tryLabel: 'Open Ops & QA',
        sections: [
          {
            id: 'tab-perencanaan',
            heading: '1. Sprints & Backlog Traceability',
            body: 'Group board cards into timed Sprints and inspect Requirement-to-QA traceability.',
            steps: [
              'Open Ops & QA and stay on the Sprints & Backlog tab.',
              'Create a Sprint and mark it Active.',
              'Link board cards into the Sprint so completion metrics update automatically.',
            ],
          },
          {
            id: 'tab-qa',
            heading: '2. QA Test Cases & Test Runs',
            body: 'Create test cases, bulk-paste rows from Excel/CSV, execute Pass/Fail runs, and escalate failures straight into Board Bug cards.',
            steps: [
              'Switch to QA & Quality -> Test Cases or Test Runs.',
              'Add cases inline or use Bulk Import to paste spreadsheet rows.',
              'Click Escalate Bug on a failed test run to create a tracked bug card directly on the board.',
            ],
            tip: {
              tone: 'info',
              text: 'In Online Mode an additional API Testing Studio sub-tab lets you probe REST endpoints and wire CI/CD webhooks. In Local Mode those cloud-only tools are hidden.',
            },
          },
          {
            id: 'tab-rilis-security',
            heading: '3. Releases, Environments & Security',
            body: 'Track Semantic Release versions, Staging/Production environment health, UAT sign-offs, security findings, and incident timelines.',
          },
        ],
      },
      {
        id: 'docs-diagrams',
        group: 'modules',
        title: 'Spec Docs, Flow Diagrams & DB Schema (ERD)',
        modeScope: 'both',
        summary:
          'Write structured specs (BRD/SRS/ADR/Runbooks), sketch Mermaid/RAPTOR flow diagrams, and design relational database schemas with instant SQL DDL.',
        tryHref: '/project-content',
        tryLabel: 'Open Docs & Diagrams',
        sections: [
          {
            id: 'dokumen-specs',
            heading: 'Spec Documents, Version Diff & Review Comments',
            body: 'Keep engineering and product documentation side by side with version history, line-by-line diffs, and review threads.',
            steps: [
              'Open Docs, click + New Document, and select a category (BRD, SRS, ADR, or Runbook).',
              'Open Version History after edits to inspect a line-by-line diff across revisions.',
              'Post review comments or click Convert to Board Card to turn a spec bullet straight into an actionable task.',
            ],
          },
          {
            id: 'diagram-dan-erd',
            heading: 'Flow Diagrams & ERD Schema Builder',
            body: 'Use the Diagrams & DB dropdown in the top bar to switch directly between Flow Diagrams and ERD Database Schemas.',
            bullets: [
              'Flow & Architecture Diagrams: Build Mermaid, PlantUML, or visual RAPTOR flowcharts with live preview.',
              'Database Schema (ERD): Define tables, columns, keys, and relationships and copy clean PostgreSQL DDL.',
            ],
          },
        ],
      },
      {
        id: 'workflows-rules',
        group: 'modules',
        title: 'Workflows, Automations, Filters & Design Tokens',
        modeScope: 'both',
        summary:
          'Define stage guardrails, no-code Trigger -> Action automations, reusable board filters, and shareable CSS Design System tokens.',
        tryHref: '/project-tools',
        tryLabel: 'Open Workflows & Rules',
        sections: [
          {
            id: 'workflows-automations',
            heading: 'Visual Workflows, Feature Tree & Automation Rules',
            body: 'Standardize how cards move across columns without writing custom scripts.',
            steps: [
              'Inspect the Feature Tree (Epic -> Task -> Subtask) and Definition of Done per stage inside Workflows & Tree.',
              'Create no-code Trigger -> Action rules in Automations (for example, auto-tag or log an event when a card enters Done).',
              'Save frequent priority/tag queries inside Saved Filters for one-click access on the Board.',
            ],
          },
          {
            id: 'design-system',
            heading: 'Design Tokens & Frame Annotations',
            body: 'Store design system colors and spacing tokens with CSS export, and drop review pins onto UI mockup frames inside the Design System tab.',
          },
        ],
      },
      {
        id: 'import-csv',
        group: 'modules',
        title: 'Import Tasks from CSV / Excel',
        modeScope: 'both',
        summary:
          'Bulk import existing tasks from spreadsheets directly into your Kanban columns in seconds.',
        tryHref: '/import',
        tryLabel: 'Open CSV Import',
        sections: [
          {
            id: 'cara-impor',
            heading: 'How to Import a CSV File',
            body: 'Upload a .csv file or paste comma-separated rows exported from Excel or Google Sheets.',
            steps: [
              'Open Import CSV from the top bar.',
              'Select or paste your CSV (row 1 headers such as title, description, priority, epic).',
              'Map columns to target board columns and click Import. Cards appear on the board right away in both Local and Online Mode.',
            ],
          },
        ],
      },
      {
        id: 'online-integrations',
        group: 'integrations',
        title: 'Online-Only Features',
        modeScope: 'online',
        summary:
          'External cloud integrations that are automatically hidden in Local Mode and revealed whenever Online Mode is active.',
        tryHref: '/dashboard',
        tryLabel: 'Open Online Workspace',
        sections: [
          {
            id: 'daftar-fitur-online',
            heading: 'Features Exclusive to Online Mode',
            body: 'To keep Local Mode offline-clean and error-free, these four cloud-dependent modules appear only in Online Mode:',
            bullets: [
              'Email Invites & Ownership Transfer (Members): Invite cloud accounts by email, resend/revoke invites, or transfer project ownership.',
              'Git & Webhooks (Docs & Git): Connect GitHub/GitLab webhooks to link commits and Pull Requests automatically onto cards.',
              'Notifications & ChatOps (Workflows & Rules): Dispatch automated updates to Telegram, Discord, or Slack channels.',
              'API Testing Studio & CI/CD Webhooks (Ops & QA): Run HTTP API checks and integrate external QA pipelines via Personal Access Tokens.',
            ],
            tip: {
              tone: 'warn',
              text: 'If you do not see these tabs in the top bar, check the connection switch in the top-right—you are currently in Local Mode.',
            },
          },
        ],
      },
      {
        id: 'cli-vscode',
        group: 'integrations',
        title: 'Headless CLI, VS Code & Conflict Resolution',
        modeScope: 'both',
        summary:
          'Control boards from the terminal or VS Code, and understand how FlowBoard prevents accidental overwrites during concurrent edits.',
        tryHref: '/dashboard',
        tryLabel: 'Open CLI & Security',
        sections: [
          {
            id: 'perintah-cli',
            heading: 'Common FlowBoard CLI Commands',
            body: 'Developers can inspect backlog status, create cards, and sync JSON snapshots from any terminal or editor extension.',
            code: {
              label: 'Sample CLI commands',
              snippet:
                'flowboard status --project PRJ-01\nflowboard card create --title "Fix login validation" --priority high\nflowboard sync pull --out .flowboard-snapshot.json',
            },
            bullets: [
              'Board & Card CRUD: Create cards, shift columns, filter priorities, and toggle subtasks cleanly.',
              'Sync Pull & Push: Pull local project snapshots or push status updates straight from VS Code.',
              'Scoped PATs (Online Mode): Generate Personal Access Tokens inside Workspace -> Security & API for CI/CD authentication.',
            ],
          },
          {
            id: 'penyelesaian-konflik',
            heading: 'How Concurrent Edit Conflicts Are Handled',
            body: 'FlowBoard protects project snapshots using Optimistic Locking (a sequential revision number) across both WiFi LAN and Online cloud saves.',
            steps: [
              'Every workspace snapshot carries a sequential revision counter.',
              'If Device A and Device B open revision 4, and Device A saves first, the host advances to revision 5.',
              'When Device B tries to save stale revision 4, the server returns HTTP 409 Conflict instead of silently overwriting Device A.',
              'Device B reloads the latest revision 5 snapshot and replays its edit cleanly on top.',
            ],
            tip: {
              tone: 'info',
              text: 'For code changes requiring Git branches, Pull Requests, and line-level merges, pair Online Mode with GitHub/GitLab webhooks to link PR status to Kanban cards.',
            },
          },
        ],
      },
    ],
  },
};
