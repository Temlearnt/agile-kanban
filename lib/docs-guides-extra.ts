import type { DocArticle } from './docs-types';

export const PLATFORM_GUIDES_ID: DocArticle[] = [
  {
    id: 'platform-website',
    group: 'platforms',
    title: 'Panduan Platform Website (Cloud Online & Lokal LAN)',
    modeScope: 'both',
    platforms: ['website'],
    roles: ['pm_po', 'developer', 'qa', 'devops', 'security', 'designer_analyst', 'stakeholder'],
    readMinutes: 4,
    summary:
      'Peta lengkap penggunaan antarmuka web FlowBoard di browser Chrome, Firefox, Edge, atau Safari—baik saat terhubung ke Cloud Online maupun Mode Lokal/WiFi LAN.',
    tryHref: '/board',
    tryLabel: 'Buka Aplikasi Web',
    sections: [
      {
        id: 'peta-halaman-web',
        heading: '1. Peta Halaman & Fungsi Utama di Website',
        body: 'Setiap modul web terhubung langsung ke proyek yang aktif di bilah navigasi atas sehingga Anda bisa berpindah tugas tanpa kehilangan konteks:',
        table: {
          headers: ['Halaman Web', 'Rute URL', 'Kegunaan Utama'],
          rows: [
            ['Workspace Hub', '/dashboard', 'Pilih/buat proyek, kelola PAT token CLI, koneksi PostgreSQL/Neon, dan Handover Bundle LAN.'],
            ['Kanban & Gantt Board', '/board', 'Papan drag-and-drop, Swimlanes, Interactive Gantt + Critical Path, List, Calendar, Recycle Bin & Replay.'],
            ['Ops & QA Center', '/operations', 'Sprint & Kapasitas Tim, Traceability, Test Case & Runs, Release Gatekeeper, DORA Metrics, Security SLA & Insiden.'],
            ['Docs, Diagrams & ERD', '/project-content', 'Dokumen specs berversi (BRD/SRS/ADR), Mermaid/RAPTOR, ERD -> SQL, dan Change Impact Simulator.'],
            ['Workflows & Tools', '/project-tools', 'Aturan DoD & Blocked-By gate, Otomasi Trigger -> Action, Design Tokens, Mockup Pins, Git & ChatOps.'],
            ['Portal Intake & UAT', '/intake', 'Formulir pengajuan request publik/stakeholder dan papan pelacakan UAT khusus kartu Shared.'],
            ['Impor CSV/Excel', '/import', 'Impor massal ratusan tugas dari Excel/Sheets langsung menjadi kartu Kanban.'],
            ['Tim & Anggota', '/project-members', 'Kelola peran perangkat WiFi LAN + PIN (Lokal) atau undangan & kepemilikan Cloud (Online).'],
          ],
        },
      },
      {
        id: 'mode-lengket-web',
        heading: '2. Perilaku Mode Online vs Mode Lokal di Browser',
        body: 'Pilihan mode Anda bersifat lengket (tersimpan di `localStorage`) sehingga tidak berubah sendiri saat berpindah antar halaman web:',
        bullets: [
          'Mode Lokal: Data langsung tersimpan di browser / Desktop SSD / server WiFi LAN tanpa wajib login.',
          'Mode Online: Data tersimpan di PostgreSQL / Neon Cloud dan menyinkronkan Git Webhook, Telegram/Slack/Discord ChatOps, serta API Testing Studio.',
          'Conflict Merge Modal: Jika dua orang menyunting board bersamaan (HTTP 409), website menampilkan dialog banding untuk memilih Pertahankan Lokal, Ambil Server, atau Gabungkan Kartu.',
        ],
      },
      {
        id: 'pintasan-keyboard-web',
        heading: '3. Pintasan Keyboard Cepat di Website',
        body: 'Percepat navigasi di browser tanpa sering melepas keyboard:',
        table: {
          headers: ['Pintasan', 'Fungsi di Board / Website'],
          rows: [
            ['Ctrl + K / Cmd + K', 'Buka Command Palette untuk lompat ke kartu, dokumen, Intake Portal, atau modul lain.'],
            ['[ / ] (saat kartu fokus)', 'Geser kartu fokus ke kolom sebelumnya atau kolom berikutnya.'],
            ['Enter (saat kartu fokus)', 'Buka jendela detail kartu (Stopwatch, Checklist, Custom Fields, AI Handoff).'],
            ['Escape', 'Tutup menu filter, notifikasi, atau modal yang sedang terbuka.'],
          ],
        },
      },
    ],
  },
  {
    id: 'platform-desktop-lan',
    group: 'platforms',
    title: 'Panduan Aplikasi Desktop (Rust/Tauri) & Kolaborasi WiFi LAN',
    modeScope: 'both',
    platforms: ['desktop'],
    roles: ['developer', 'devops', 'pm_po', 'stakeholder'],
    readMinutes: 4,
    summary:
      'Jalankan FlowBoard sebagai aplikasi desktop offline berkecepatan tinggi dengan penyimpanan SSD atomik, atau ubah laptop Anda menjadi server Host WiFi LAN tanpa internet.',
    tryHref: '/project-members',
    tryLabel: 'Buka Pengaturan WiFi LAN',
    sections: [
      {
        id: 'arsitektur-desktop',
        heading: '1. Keunggulan Aplikasi Desktop Rust/Tauri',
        body: 'Dibangun dengan Tauri v2 dan backend Rust agar ringan dipakai kerja harian tanpa ketergantungan cloud:',
        bullets: [
          'Penyimpanan SSD Atomik: Penulisan workspace di disk memakai strategi tulis-lalu-ganti (`atomic_write_bytes`) sehingga data proyek tidak mudah korup saat mati listrik.',
          'Tanpa Wajib Login: Buka aplikasi langsung masuk ke papan kerja lokal Anda dalam hitungan detik.',
          'Ekspor & Impor Handover Bundle: Pindahkan seluruh proyek, dokumen specs, test case QA, hingga histori board antar laptop lewat satu file `.json`.',
        ],
        code: {
          label: 'Menjalankan atau Build Aplikasi Desktop dari Repo',
          snippet:
            'npm run desktop:dev     # Mode pengembangan desktop\nnpm run desktop:build   # Bangun installer aplikasi desktop',
        },
      },
      {
        id: 'kolaborasi-host-lan',
        heading: '2. Menjadikan Laptop / Ubuntu PC Sebagai Server WiFi LAN',
        body: 'Satu komputer menjalankan server lokal agar seluruh rekan tim pada jaringan WiFi yang sama bisa membuka board dari browser laptop maupun HP:',
        steps: [
          'Jalankan `npm run start:lan` di komputer Host.',
          'Buka menu Tim & Anggota (`/project-members`) untuk melihat URL IP LAN (mis. `http://192.168.1.15:3000/board?local=1`).',
          'Jika Host memakai Ubuntu Linux dengan firewall aktif, jalankan `sudo ufw allow 3000/tcp`.',
          'Aktifkan PIN Jaringan opsional di Host lalu atur hak akses tiap perangkat bergabung (`admin`, `developer`, atau `viewer`).',
          'Saat laptop Host perlu diganti orang lain, klik Ekspor Handover LAN (`.json`) di modal Mode Lokal lalu Impor di komputer Host baru.',
        ],
      },
    ],
  },
];

export const ROLE_GUIDES_ID: DocArticle[] = [
  {
    id: 'role-pm-po',
    group: 'roles',
    title: 'Panduan Peran: PM & Product Owner',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['pm_po'],
    readMinutes: 4,
    summary:
      'Alur kerja lengkap PM/PO untuk merencanakan roadmap, menjaga keseimbangan beban kerja tim, mengevaluasi kesiapan rilis lintas tim, hingga mengumpulkan umpan balik stakeholder.',
    tryHref: '/operations',
    tryLabel: 'Buka Ops & QA',
    sections: [
      {
        id: 'alur-harian-pm',
        heading: '1. Alur Kerja Harian & Mingguan PM / PO',
        body: 'Fokus utama PM/PO adalah visibilitas roadmap, kejelasan prioritas, dan kelancaran rilis tanpa bottleneck:',
        steps: [
          'Mulai di Board -> ubah tampilan ke Timeline (Gantt Chart), aktifkan sorotan Critical Path untuk memantau rantai tugas yang paling memengaruhi tanggal rilis, lalu tandai tanggal penting sebagai Milestone (◆).',
          'Pakai fitur Swimlanes (kelompokkan per Penanggung Jawab atau Modul/Epic) di papan Kanban saat daily standup agar sumbatan kerja terlihat per orang.',
          'Buka Ops & QA -> tab Perencanaan untuk memeriksa Sprint Velocity, Cumulative Flow, serta grafik Kapasitas Beban Kerja (otomatis menandai anggota yang overload di atas kapasitas mingguan).',
          'Gunakan Portal Intake & UAT (`/intake`) untuk membagikan tautan formulir pengajuan request dan memantau status kartu `Shared` bersama klien/stakeholder.',
          'Sebelum menentukan tanggal rilis, periksa panel Cross-Role Release Gatekeeper (`GO`, `CAUTION`, atau `NO-GO`), lalu klik Cetak Laporan / Save PDF untuk dibagikan ke manajemen.',
        ],
      },
      {
        id: 'cli-pm-po',
        heading: '2. Perintah CLI Cepat untuk PM / PO',
        body: 'Jika Anda ingin mengecek progres proyek cepat dari terminal:',
        code: {
          label: 'Alur Terminal PM / Product Owner',
          snippet:
            'flowboard role pm_po\nflowboard stat\nflowboard ls modules\nflowboard ls cols\nflowboard task new "Checkout Diskon Lebaran" --type feature --priority high --column backlog\nflowboard release ls',
        },
      },
    ],
  },
  {
    id: 'role-developer',
    group: 'roles',
    title: 'Panduan Peran: Developer & AI Coding Agent',
    modeScope: 'both',
    platforms: ['website', 'cli', 'desktop'],
    roles: ['developer'],
    readMinutes: 5,
    summary:
      'Panduan praktis Engineer dari mengambil task, menjalankan stopwatch worklog, menganalisis dampak skema DB, membuat branch Git & prompt AI handoff, sampai verifikasi pra-push.',
    tryHref: '/board',
    tryLabel: 'Buka Board Tugas',
    sections: [
      {
        id: 'alur-developer-web',
        heading: '1. Alur Eksekusi Tugas di Website',
        body: 'FlowBoard meminimalkan klik berulang agar developer tetap fokus menulis kode:',
        steps: [
          'Buka kartu di `/board` -> klik Stopwatch Worklog untuk mencatat jam kerja nyata per sesi beserta catatan singkat (`timeEntries[]`).',
          'Pecah subtugas di Checklist lengkap dengan penanggung jawab, prioritas, dan tenggat per subtugas.',
          'Klik Salin Branch Git untuk menyalin nama branch standar `feat/<id>-<slug>`, atau klik Copy AI Task Handoff untuk menyalin konteks spesifikasi, checklist, serta blocker siap tempel ke editor AI.',
          'Sebelum mengubah tabel di ERD (`/project-content`), jalankan Change Impact / Blast Radius Simulator untuk mengetahui kartu Kanban, test case QA, dan endpoint API mana saja yang ikut terdampak.',
          'Pada Mode Online, tulis ID item (misal `FB-123`) di nama branch atau pesan commit GitHub/GitLab agar tautan commit/PR otomatis menempel di kartu.',
        ],
      },
      {
        id: 'alur-developer-cli',
        heading: '2. Alur Terminal Ubuntu & Penjagaan `.kanban/`',
        body: 'Gunakan perintah CLI agar edit status dan penyiapan konteks untuk AI coding assistant tetap aman dari konflik revisi:',
        code: {
          label: 'Alur Developer di Ubuntu / VS Code Terminal',
          snippet:
            'flowboard role developer\nflowboard pull\nflowboard ls -s todo -l\nflowboard cat PP-001\nflowboard handoff PP-001 --out HANDOFF.md\n# ... kerjakan kode & ubah status ...\nflowboard mv PP-001 review --local\nflowboard verify PP-001\nflowboard push',
        },
        tip: {
          tone: 'info',
          text: 'Jangan pernah mengedit `baseBoard`, `revision`, atau `id` kartu secara manual di `.kanban/backlog.json`. AI coding assistant Anda juga otomatis mendapat aturan ini dari `.kanban/AI_CONTEXT.md`.',
        },
      },
    ],
  },
  {
    id: 'role-qa',
    group: 'roles',
    title: 'Panduan Peran: QA / Tester',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['qa'],
    readMinutes: 4,
    summary:
      'Cara tim QA menyusun Test Case, mengeksekusi Test Run per build, mengeskalasi bug otomatis ke papan Kanban, menjaga DoD & Separation of Duties, serta menjalankan QA suite di CLI.',
    tryHref: '/operations',
    tryLabel: 'Buka Modul QA',
    sections: [
      {
        id: 'alur-qa-web',
        heading: '1. Alur Pengujian & Eskalasi Bug',
        body: 'Pastikan setiap build teruji rapi dan terhubung ke item backlog:',
        steps: [
          'Buka Ops & QA -> tab Kualitas & Test Cases untuk membuat skenario uji (mendukung tempel massal dari Excel/CSV).',
          'Buat Test Run untuk versi build tertentu, tandai hasil setiap skenario (`Pass`, `Fail`, `Blocked`), lalu tekan Eskalasi Bug pada skenario gagal untuk otomatis membuat kartu Bug tertaut di `/board`.',
          'Gunakan Matriks Keterlacakan (Traceability) untuk memastikan 100% spesifikasi penting sudah memiliki kartu task dan test case pendukung.',
          'Di Workflows & Rules (`/project-tools`), aktifkan gerbang Definition of Done (DoD checklist) dan `require_qa_pass` agar kartu dengan bug terbuka tidak bisa masuk ke Done sebelum diverifikasi ulang oleh QA.',
        ],
      },
      {
        id: 'cli-qa',
        heading: '2. Automasi Uji QA dari Terminal / CI',
        body: 'Tim QA dapat memvalidasi kesiapan kartu dan mengeksekusi koleksi API Test Studio lewat CLI:',
        code: {
          label: 'Perintah Harian QA',
          snippet:
            'flowboard role qa\nflowboard ls -s review -l\nflowboard verify PP-037 --strict   # Gagal jika checklist DoD / blocker belum tuntas\nflowboard qa ls\nflowboard qa run                   # Exit code 1 jika ada assertion API gagal\nflowboard task comment PP-037 "Verified OK di staging"',
        },
      },
    ],
  },
  {
    id: 'role-devops-sre',
    group: 'roles',
    title: 'Panduan Peran: DevOps / SRE',
    modeScope: 'both',
    platforms: ['website', 'cli', 'desktop'],
    roles: ['devops'],
    readMinutes: 5,
    summary:
      'Kelola rilis semantik, status environment Staging/Production, metrik DORA, penanganan insiden beserta Post-Mortem Markdown otomatis, firewall WiFi LAN Ubuntu, dan CLI ala Linux.',
    tryHref: '/operations',
    tryLabel: 'Buka Ops & Rilis',
    sections: [
      {
        id: 'alur-devops-web',
        heading: '1. Gerbang Rilis, DORA Metrics & Insiden di Web',
        body: 'Pantau kesehatan deployment dan respons insiden produksi dalam satu tempat:',
        bullets: [
          'Cross-Role Release Gatekeeper: Sebelum deploy ke production, cek apakah ada Insiden aktif, Bug Kritis QA, atau pelanggaran SLA Security yang membuat status berlabel `NO-GO`.',
          'DORA Metrics: Memantau Deployment Frequency, Lead Time for Changes, MTTR (Mean Time To Recovery), dan Change Failure Rate secara otomatis dari histori deploy & insiden.',
          'Post-Mortem Insiden 1-Klik: Setelah insiden ditutup, klik Generate Post-Mortem di Ops & QA untuk mendapatkan dokumen Markdown berisi kronologi timeline dan perhitungan menit MTTR otomatis.',
        ],
      },
      {
        id: 'cli-devops-ubuntu',
        heading: '2. Perintah Ubuntu Linux & Pipeline CI/CD untuk DevOps',
        body: 'FlowBoard CLI menyediakan perintah bergaya Linux serta otentikasi `FLOWBOARD_TOKEN` (PAT) untuk skrip CI/CD Ubuntu:',
        code: {
          label: 'Alur DevOps & CI/CD Ubuntu',
          snippet:
            'export FLOWBOARD_TOKEN="fb_pat_xxxxxxxxxxxxxxxxx"\nflowboard role devops\nflowboard stat\nflowboard ps\nflowboard deploy production 1.4.2 --status succeeded -c $(git rev-parse --short HEAD)\nflowboard tail -n 30 -f            # Live streaming audit log setiap 3 detik\nflowboard incident open "Redis timeout" --severity critical -e production\nflowboard incident close INC-7',
        },
        tip: {
          tone: 'warn',
          text: 'Untuk setup server LAN atau PostgreSQL mandiri di Ubuntu 22.04/24.04, buka port 3000 di `ufw` (`sudo ufw allow 3000/tcp`) dan pastikan connection string PostgreSQL lokal dites lewat Workspace -> Pengaturan Database.',
        },
      },
    ],
  },
  {
    id: 'role-security',
    group: 'roles',
    title: 'Panduan Peran: Security / AppSec',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['security'],
    readMinutes: 4,
    summary:
      'Isolasi item sensitif dengan visibilitas Confidential & Blur Lock, kelola temuan keamanan berbasis SLA Countdown, jaga kepatuhan Release Gatekeeper, dan scan secret sebelum push.',
    tryHref: '/operations',
    tryLabel: 'Buka Tab Security',
    sections: [
      {
        id: 'isolasi-dan-sla',
        heading: '1. Perlindungan Data Confidential & SLA Remediasi',
        body: 'FlowBoard memisahkan temuan kerentanan dari backlog umum agar aman saat berbagi layar maupun diakses anggota non-security:',
        bullets: [
          'Visibilitas Confidential & Blur Lock: Kartu bertanda `confidential` otomatis disaring oleh API agar tidak muncul untuk Viewer maupun Developer biasa, serta diburamkan di Board Mode Lokal sampai kunci passphrase dibuka.',
          'Security SLA Countdown: Setiap temuan keamanan (dengan skor CVSS & kategori OWASP/CWE) otomatis menghitung tenggat perbaikan: Critical 7 hari, High 14 hari, Medium 30 hari, Low 60 hari.',
          'Blocker Otomatis di Release Gatekeeper: Temuan yang melewati SLA langsung menahan keputusan rilis menjadi `NO-GO`.',
        ],
      },
      {
        id: 'cli-security',
        heading: '2. Audit Log & Anti-Secret Preflight di CLI',
        body: 'Gunakan CLI untuk mencegah kredensial atau token masuk ke `.kanban/backlog.json` serta mengaudit aktivitas proyek:',
        code: {
          label: 'Perintah Audit & Validasi Security',
          snippet:
            'flowboard role security\nflowboard validate --json          # Tolak API key/token/private key di backlog.json\nflowboard grep "CVSS"              # Cari kartu bertopik keamanan di backlog\nflowboard tail -n 50               # Pantau 50 aktivitas audit terbaru\nflowboard audit --limit 100 --json > audit-log.json',
        },
      },
    ],
  },
  {
    id: 'role-designer-analyst',
    group: 'roles',
    title: 'Panduan Peran: UI/UX Designer & Business Analyst',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['designer_analyst'],
    readMinutes: 4,
    summary:
      'Susun dokumen spesifikasi berversi + Line Diff, diagram alur Mermaid/RAPTOR, Change Impact Simulator, kelola Design Tokens (WCAG AA), dan sinkronkan persetujuan mockup ke Gatekeeper.',
    tryHref: '/project-content',
    tryLabel: 'Buka Docs & Diagrams',
    sections: [
      {
        id: 'alur-designer-analyst',
        heading: '1. Dari Spesifikasi & Mockup Hingga Siap Bangun',
        body: 'Pastikan tim engineering membangun fitur sesuai spesifikasi bisnis dan standar antarmuka terbaru:',
        steps: [
          'Tulis dokumen BRD, SRS, atau ADR di `/project-content` lengkap dengan Riwayat Versi (Line Diff) dan klik Jadikan Kartu Board untuk langsung memecah paragraf menjadi task Kanban.',
          'Gunakan tab Diagram untuk menggambar alur Mermaid, PlantUML, atau RAPTOR, dan jalankan Change Impact Simulator di bawah editor untuk mengecek kartu serta test case yang ikut berubah.',
          'Di `/project-tools` -> Design System, simpan token warna/tipografi/spasi, verifikasi kontras WCAG AA, ekspor CSS/Tailwind variables, dan pasang pin komentar langsung pada mockup frame.',
          'Tandai status ulasan mockup (`Approved` atau `Changes Requested`). Status `Changes Requested` otomatis terbaca oleh Release Gatekeeper agar desain yang belum final tidak lolos rilis.',
        ],
      },
      {
        id: 'cli-designer-analyst',
        heading: '2. Dorong Dokumen & Diagram Langsung via Stdin CLI',
        body: 'Designer dan Analyst dapat memperbarui dokumen Markdown atau diagram Mermaid dari file lokal:',
        code: {
          label: 'Contoh Pipe Stdin ke FlowBoard CLI',
          snippet:
            'flowboard role analyst\ncat docs/srs-qris.md | flowboard doc push DOC-1 -\ncat diagrams/checkout-flow.mmd | flowboard diagram push DIAG-1 -\nflowboard ls -m "UI" -l',
        },
      },
    ],
  },
  {
    id: 'role-stakeholder',
    group: 'roles',
    title: 'Panduan Peran: Stakeholder, Klien & Viewer',
    modeScope: 'both',
    platforms: ['website', 'desktop'],
    roles: ['stakeholder'],
    readMinutes: 3,
    summary:
      'Panduan ringkas bagi klien, manajer eksternal, atau stakeholder untuk mengajukan permintaan baru, memantau progres UAT kartu Shared, dan memberi komentar secara aman.',
    tryHref: '/intake',
    tryLabel: 'Buka Portal Intake & UAT',
    sections: [
      {
        id: 'alur-stakeholder',
        heading: '1. Mengajukan Permintaan & Melacak Progres UAT (`/intake`)',
        body: 'Stakeholder tidak perlu repot mempelajari papan teknis developer—cukup gunakan Portal Intake & UAT:',
        steps: [
          'Buka tautan `/intake` yang dibagikan oleh PM/Admin proyek (bekerja di Mode Lokal WiFi LAN maupun Mode Online).',
          'Isi judul permintaan/temuan UAT, kategori (Permintaan Fitur, Bug/Kendala, atau Tugas), prioritas, dan deskripsi singkat lalu kirim.',
          'Sistem langsung membuat kartu berstatus `Shared` di papan tim dan menampilkan status terbarunya di kolom Pelacakan UAT di sisi kanan halaman.',
        ],
        tip: {
          tone: 'info',
          text: 'Demi keamanan perusahaan, Stakeholder/Viewer hanya bisa melihat dan mengomentari kartu bertanda `Shared`. Item `Internal` developer dan temuan keamanan `Confidential` otomatis disembunyikan.',
        },
      },
    ],
  },
];

export const PLATFORM_GUIDES_EN: DocArticle[] = [
  {
    id: 'platform-website',
    group: 'platforms',
    title: 'Website Platform Guide (Cloud Online & Local LAN)',
    modeScope: 'both',
    platforms: ['website'],
    roles: ['pm_po', 'developer', 'qa', 'devops', 'security', 'designer_analyst', 'stakeholder'],
    readMinutes: 4,
    summary:
      'Complete map of the FlowBoard browser application across Cloud Online Mode and Local/WiFi LAN Mode.',
    tryHref: '/board',
    tryLabel: 'Open Web App',
    sections: [
      {
        id: 'peta-halaman-web',
        heading: '1. Web Module Directory',
        body: 'Every web route shares your active project selector so you can move seamlessly across planning, execution, docs, and release verification:',
        table: {
          headers: ['Web Module', 'Route', 'Primary Purpose'],
          rows: [
            ['Workspace Hub', '/dashboard', 'Create/select projects, manage CLI PAT tokens, Postgres/Neon connections, and LAN handover bundles.'],
            ['Kanban & Gantt Board', '/board', 'Drag-and-drop Kanban, Swimlanes, Interactive Gantt + Critical Path, List, Calendar, Recycle Bin & Replay.'],
            ['Ops & QA Center', '/operations', 'Sprints & Team Capacity, Traceability, Test Cases/Runs, Release Gatekeeper, DORA Metrics, Security SLA & Incidents.'],
            ['Docs, Diagrams & ERD', '/project-content', 'Versioned specs (BRD/SRS/ADR), Mermaid/RAPTOR diagrams, ERD -> SQL builder, and Change Impact Simulator.'],
            ['Workflows & Tools', '/project-tools', 'DoD & Blocked-By workflow gates, Trigger -> Action rules, Design Tokens, Mockup Pins, Git & ChatOps.'],
            ['Intake & UAT Portal', '/intake', 'Public/stakeholder intake form and live tracker restricted to Shared visibility cards.'],
            ['CSV/Excel Import', '/import', 'Bulk-import spreadsheet backlogs into Kanban cards in seconds.'],
            ['Team & Members', '/project-members', 'Manage WiFi LAN device roles + PIN (Local) or cloud invites & ownership transfers (Online).'],
          ],
        },
      },
      {
        id: 'mode-lengket-web',
        heading: '2. Sticky Mode Persistence & Conflict Resolution',
        body: 'Your Online/Local choice persists across browser navigation until explicitly switched:',
        bullets: [
          'Local Mode: Persists directly in browser storage, Rust Desktop SSD, or LAN host server without mandatory login.',
          'Online Mode: Syncs via PostgreSQL / Neon Cloud and activates Git Webhooks, ChatOps, and API Testing Studio.',
          'Conflict Merge Modal (HTTP 409): Resolves concurrent board edits with Keep Mine, Take Server, or Combine Cards.',
        ],
      },
      {
        id: 'pintasan-keyboard-web',
        heading: '3. Keyboard Shortcuts',
        body: 'Navigate faster across the board without leaving the keyboard:',
        table: {
          headers: ['Shortcut', 'Action'],
          rows: [
            ['Ctrl + K / Cmd + K', 'Open Command Palette to jump to any card, doc, Intake Portal, or module.'],
            ['[ / ] (focused card)', 'Move focused card to previous or next workflow column.'],
            ['Enter (focused card)', 'Open card modal (Worklog Stopwatch, Checklist, Custom Fields, AI Handoff).'],
            ['Escape', 'Dismiss active menus, filters, or open modals.'],
          ],
        },
      },
    ],
  },
  {
    id: 'platform-desktop-lan',
    group: 'platforms',
    title: 'Desktop App (Rust/Tauri) & WiFi LAN Guide',
    modeScope: 'both',
    platforms: ['desktop'],
    roles: ['developer', 'devops', 'pm_po', 'stakeholder'],
    readMinutes: 4,
    summary:
      'Use FlowBoard as a fast offline Rust/Tauri desktop application with atomic SSD storage, or host a zero-internet WiFi LAN workspace for your local team.',
    tryHref: '/project-members',
    tryLabel: 'Open WiFi LAN Settings',
    sections: [
      {
        id: 'arsitektur-desktop',
        heading: '1. Rust/Tauri v2 Desktop App Highlights',
        body: 'Built with a lightweight Rust core so local workspaces launch instantly with zero cloud dependencies:',
        bullets: [
          'Atomic Disk Persistence: Uses write-and-swap semantics (`atomic_write_bytes`) on SSD storage to prevent workspace corruption.',
          'Instant Offline Boot: Opens directly into your projects without account prompts.',
          '1-Click Handover Bundle: Export and import entire projects, docs, QA suites, and board history across laptops in one `.json` file.',
        ],
        code: {
          label: 'Run or Build Desktop App from Source',
          snippet:
            'npm run desktop:dev     # Launch desktop development shell\nnpm run desktop:build   # Build native installer bundle',
        },
      },
      {
        id: 'kolaborasi-host-lan',
        heading: '2. Hosting a WiFi LAN Session',
        body: 'Run one Host computer so teammates on laptops or phones on the same WiFi join in any browser:',
        steps: [
          'Start the LAN server on the Host machine (`npm run start:lan`).',
          'Open Team & Members (`/project-members`) to copy the LAN IP URL (e.g., `http://192.168.1.15:3000/board?local=1`).',
          'On Ubuntu Hosts with `ufw`, allow TCP port 3000 (`sudo ufw allow 3000/tcp`).',
          'Optionally enforce a Network PIN and assign `admin`, `developer`, or `viewer` roles per connected device.',
          'When handing off Host duties, export the LAN Handover Bundle (`.json`) in the Local Mode modal and import it on the new Host laptop.',
        ],
      },
    ],
  },
];

export const ROLE_GUIDES_EN: DocArticle[] = [
  {
    id: 'role-pm-po',
    group: 'roles',
    title: 'Role Guide: PM & Product Owner',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['pm_po'],
    readMinutes: 4,
    summary:
      'End-to-end PM/PO workflow covering Gantt Critical Path roadmaps, team capacity balance, Cross-Role Release Gatekeeper reviews, stakeholder UAT intake, and executive PDF reports.',
    tryHref: '/operations',
    tryLabel: 'Open Ops & QA',
    sections: [
      {
        id: 'alur-harian-pm',
        heading: '1. Daily & Sprint PM / PO Workflow',
        body: 'Keep roadmap timelines, team workload, and release readiness aligned in one view:',
        steps: [
          'On `/board`, switch to Timeline (Gantt Chart), toggle Critical Path highlighting, and mark key delivery targets as Milestones (◆).',
          'Switch Kanban Swimlanes by Assignee or Epic/Module during standups to spot stalled owners or blocked epics immediately.',
          'Open Ops & QA -> Planning to inspect Sprint Velocity, Cumulative Flow, and Team Weekly Capacity bars (flagging overloaded members above 100%).',
          'Share the `/intake` portal link so external stakeholders submit requests and monitor Shared UAT progress without touching internal tasks.',
          'Review the Cross-Role Release Gatekeeper (`GO`, `CAUTION`, or `NO-GO`) before sign-off and print/save a clean executive PDF report.',
        ],
      },
      {
        id: 'cli-pm-po',
        heading: '2. Quick PM / PO Terminal Commands',
        body: 'Inspect backlog metrics or create items directly from the terminal:',
        code: {
          label: 'PM / Product Owner Terminal Flow',
          snippet:
            'flowboard role pm_po\nflowboard stat\nflowboard ls modules\nflowboard ls cols\nflowboard task new "Seasonal Promo Checkout" --type feature --priority high --column backlog\nflowboard release ls',
        },
      },
    ],
  },
  {
    id: 'role-developer',
    group: 'roles',
    title: 'Role Guide: Developer & AI Coding Agent',
    modeScope: 'both',
    platforms: ['website', 'cli', 'desktop'],
    roles: ['developer'],
    readMinutes: 5,
    summary:
      'Practical engineering workflow from picking cards, tracking stopwatch sessions, simulating schema blast radius, generating AI handoff prompts, to running pre-push CLI verification.',
    tryHref: '/board',
    tryLabel: 'Open Task Board',
    sections: [
      {
        id: 'alur-developer-web',
        heading: '1. Card Execution & Schema Safety on Web',
        body: 'Designed to keep engineers shipping with minimal manual overhead:',
        steps: [
          'Open a card in `/board` -> run the Worklog Stopwatch and save structured `timeEntries[]` with optional session notes.',
          'Break implementation steps into checklist subtasks with individual owners, priorities, and due dates.',
          'Click Copy Git Branch for a standardized `feat/<id>-<slug>` branch, or Copy AI Task Handoff to grab a complete prompt with specs, checklist, and blockers.',
          'Before altering tables in `/project-content`, run the Change Impact / Blast Radius Simulator to see every impacted Kanban card, QA test case, and API endpoint.',
          'In Online Mode, mention `FB-123` in branch names or commit messages to auto-link GitHub/GitLab commits and PRs.',
        ],
      },
      {
        id: 'alur-developer-cli',
        heading: '2. Ubuntu CLI & `.kanban/` Safe Sync Flow',
        body: 'Keep `.kanban/backlog.json` valid and conflict-free while working alongside AI coding assistants:',
        code: {
          label: 'Developer Ubuntu / VS Code Flow',
          snippet:
            'flowboard role developer\nflowboard pull\nflowboard ls -s todo -l\nflowboard cat PP-001\nflowboard handoff PP-001 --out HANDOFF.md\n# ... implement changes ...\nflowboard mv PP-001 review --local\nflowboard verify PP-001\nflowboard push',
        },
        tip: {
          tone: 'info',
          text: 'Never edit `baseBoard`, `revision`, or existing card `id` fields manually inside `.kanban/backlog.json`. AI assistants automatically receive these guardrails in `.kanban/AI_CONTEXT.md`.',
        },
      },
    ],
  },
  {
    id: 'role-qa',
    group: 'roles',
    title: 'Role Guide: QA / Tester',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['qa'],
    readMinutes: 4,
    summary:
      'Author and import Test Cases, record build Test Runs, escalate failed tests directly into Kanban Bugs, enforce DoD gates, and automate QA checks via CLI.',
    tryHref: '/operations',
    tryLabel: 'Open QA Center',
    sections: [
      {
        id: 'alur-qa-web',
        heading: '1. Test Execution & One-Click Bug Escalation',
        body: 'Bridge regression runs directly to engineering fixes:',
        steps: [
          'Open Ops & QA -> QA Test Cases to create scenarios or paste rows in bulk from Excel/CSV.',
          'Create a Test Run for your target build, mark Pass/Fail/Blocked outcomes, and click Escalate Bug on failures to auto-generate a linked Kanban Bug card.',
          'Inspect the Traceability Matrix to confirm Requirement -> Card -> QA coverage before sign-off.',
          'Enable DoD checklist gates and `require_qa_pass` in Workflows & Rules (`/project-tools`) so cards with unverified bugs cannot jump into Done.',
        ],
      },
      {
        id: 'cli-qa',
        heading: '2. Automated QA Verification in Terminal / CI',
        body: 'Run API regression suites and card readiness verification directly from Ubuntu CLI:',
        code: {
          label: 'Daily QA Commands',
          snippet:
            'flowboard role qa\nflowboard ls -s review -l\nflowboard verify PP-037 --strict   # Fails if DoD checklist or blockers remain open\nflowboard qa ls\nflowboard qa run                   # Exits non-zero if any API assertion fails\nflowboard task comment PP-037 "Verified on staging"',
        },
      },
    ],
  },
  {
    id: 'role-devops-sre',
    group: 'roles',
    title: 'Role Guide: DevOps / SRE',
    modeScope: 'both',
    platforms: ['website', 'cli', 'desktop'],
    roles: ['devops'],
    readMinutes: 5,
    summary:
      'Manage semantic releases, environment deployments, DORA metrics, incident timelines with 1-click Post-Mortems, Ubuntu firewall rules, and Linux-native CLI pipelines.',
    tryHref: '/operations',
    tryLabel: 'Open Ops & Releases',
    sections: [
      {
        id: 'alur-devops-web',
        heading: '1. Release Gatekeeper, DORA Metrics & Post-Mortems',
        body: 'Coordinate deployments and incident response across roles:',
        bullets: [
          'Cross-Role Release Gatekeeper: Verify zero active production incidents, zero breached security SLAs, and clean QA checks before promoting to production.',
          'DORA Metrics: Track Deployment Frequency, Lead Time for Changes, MTTR, and Change Failure Rate from real deploy and incident records.',
          '1-Click Incident Post-Mortem: Export a pre-filled Markdown report containing chronological timeline events and automatic MTTR calculation.',
        ],
      },
      {
        id: 'cli-devops-ubuntu',
        heading: '2. Ubuntu Linux CLI & CI/CD Deploy Automation',
        body: 'Authenticate headless Ubuntu runners with `FLOWBOARD_TOKEN` (PAT) and run Linux-style commands:',
        code: {
          label: 'DevOps & CI/CD Ubuntu Flow',
          snippet:
            'export FLOWBOARD_TOKEN="fb_pat_xxxxxxxxxxxxxxxxx"\nflowboard role devops\nflowboard stat\nflowboard ps\nflowboard deploy production 1.4.2 --status succeeded -c $(git rev-parse --short HEAD)\nflowboard tail -n 30 -f            # Live-tail project audit log every 3s\nflowboard incident open "Redis timeout" --severity critical -e production\nflowboard incident close INC-7',
        },
        tip: {
          tone: 'warn',
          text: 'For Ubuntu LAN or self-hosted PostgreSQL setups, allow port 3000 (`sudo ufw allow 3000/tcp`) and verify your Postgres URL inside Workspace -> Database Settings.',
        },
      },
    ],
  },
  {
    id: 'role-security',
    group: 'roles',
    title: 'Role Guide: Security / AppSec',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['security'],
    readMinutes: 4,
    summary:
      'Isolate sensitive vulnerabilities with Confidential visibility and screen-share Blur Lock, enforce SLA countdowns, block overdue releases, and scan backlogs for leaked secrets.',
    tryHref: '/operations',
    tryLabel: 'Open Security Tab',
    sections: [
      {
        id: 'isolasi-dan-sla',
        heading: '1. Confidential Isolation & SLA Countdown Windows',
        body: 'Keep vulnerability findings protected while holding release timelines accountable:',
        bullets: [
          'Confidential Visibility & Blur Lock: `confidential` cards are filtered out server-side for Viewers/standard Developers and blurred on Local boards until unlocked via passphrase.',
          'Security SLA Countdowns: Automatic remediation deadlines by severity (Critical 7d, High 14d, Medium 30d, Low 60d) scored against CVSS & OWASP/CWE.',
          'Gatekeeper Enforcement: Breached security SLAs automatically trigger a `NO-GO` blocker on the Release Gatekeeper.',
        ],
      },
      {
        id: 'cli-security',
        heading: '2. Secret Scanning & Audit Log Exports',
        body: 'Prevent secrets from entering `.kanban/backlog.json` and monitor audit logs via CLI:',
        code: {
          label: 'Security CLI Verification & Audit',
          snippet:
            'flowboard role security\nflowboard validate --json          # Rejects API keys/tokens/secrets in backlog.json\nflowboard grep "CVSS"              # Search security-tagged cards\nflowboard tail -n 50               # Inspect latest 50 audit events\nflowboard audit --limit 100 --json > audit-log.json',
        },
      },
    ],
  },
  {
    id: 'role-designer-analyst',
    group: 'roles',
    title: 'Role Guide: UI/UX Designer & Business Analyst',
    modeScope: 'both',
    platforms: ['website', 'cli'],
    roles: ['designer_analyst'],
    readMinutes: 4,
    summary:
      'Write versioned BRD/SRS/ADR specs with Line Diffs, draw Mermaid/RAPTOR diagrams, run Blast Radius checks, manage Design Tokens (WCAG AA), and link mockup sign-offs to releases.',
    tryHref: '/project-content',
    tryLabel: 'Open Docs & Diagrams',
    sections: [
      {
        id: 'alur-designer-analyst',
        heading: '1. From Specs & Mockups to Engineering Execution',
        body: 'Keep product requirements, architecture diagrams, and design QA tightly synchronized:',
        steps: [
          'Author BRD, SRS, or ADR docs in `/project-content` with version Line Diffs and click Convert to Board Card to turn spec items directly into Kanban tasks.',
          'Create Mermaid, PlantUML, or RAPTOR diagrams and use the Change Impact Simulator below the editor to spot affected cards and QA cases before changes ship.',
          'Manage colors, spacing, WCAG AA contrast checks, CSS/Tailwind exports, and visual mockup frame review pins inside `/project-tools` -> Design System.',
          'Mark mockup reviews as `Approved` or `Changes Requested`—any `Changes Requested` design flags the Release Gatekeeper.',
        ],
      },
      {
        id: 'cli-designer-analyst',
        heading: '2. Push Specs & Diagrams via CLI Stdin',
        body: 'Update Markdown specs or diagram files straight from your terminal:',
        code: {
          label: 'CLI Stdin Pipe Workflow',
          snippet:
            'flowboard role analyst\ncat docs/srs-qris.md | flowboard doc push DOC-1 -\ncat diagrams/checkout-flow.mmd | flowboard diagram push DIAG-1 -\nflowboard ls -m "UI" -l',
        },
      },
    ],
  },
  {
    id: 'role-stakeholder',
    group: 'roles',
    title: 'Role Guide: Stakeholder, Client & Viewer',
    modeScope: 'both',
    platforms: ['website', 'desktop'],
    roles: ['stakeholder'],
    readMinutes: 3,
    summary:
      'Simple non-technical guide for clients, stakeholders, and viewers to submit requests, track Shared UAT cards, and leave comments without exposing internal engineering data.',
    tryHref: '/intake',
    tryLabel: 'Open Intake & UAT Portal',
    sections: [
      {
        id: 'alur-stakeholder',
        heading: '1. Submitting Requests & Tracking UAT (`/intake`)',
        body: 'Stakeholders do not need to navigate developer columns—use the dedicated Intake & UAT Portal:',
        steps: [
          'Open `/intake` shared by your PM/Admin (works in both Local WiFi LAN Mode and Online Cloud Mode).',
          'Submit feature requests, UAT feedback, or bug reports with priority and description.',
          'Track live progress of every `Shared` card directly in the UAT Tracker panel on the right.',
        ],
        tip: {
          tone: 'info',
          text: 'For security isolation, Stakeholder/Viewer access only reveals `Shared` cards; `Internal` tasks and `Confidential` security items remain hidden.',
        },
      },
    ],
  },
];
