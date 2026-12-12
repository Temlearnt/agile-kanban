'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { useHydrated, useHydratedReducedMotion } from '../hooks/useHydratedReducedMotion';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  ExternalLink,
  GitBranch,
  HardDrive,
  Layers3,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useLanguage, type Lang } from '../lib/i18n';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';
import { FlowBoardIcon } from './Logo';
import { PWAInstallButton } from './PWAInstallButton';
import { DownloadLocalModal } from './DownloadLocalModal';

type StageMode = 'board' | 'cli' | 'roles';
type CliCommand = 'pull' | 'context' | 'push';
type RoleKey = 'owner_manager' | 'developer' | 'qa_security' | 'devops_pm' | 'stakeholder';

interface PreviewCard {
  id: string;
  key: string;
  title: Record<Lang, string>;
  priority: Record<Lang, string>;
  visibility: 'Internal' | 'Shared';
  column: number;
}

const INITIAL_PREVIEW_CARDS: PreviewCard[] = [
  {
    id: 'card-1',
    key: 'FB-104',
    title: {
      id: 'Sinkronisasi token sesi CLI ke Better Auth',
      en: 'Sync CLI session token with Better Auth',
    },
    priority: { id: 'Tinggi', en: 'High' },
    visibility: 'Internal',
    column: 1,
  },
  {
    id: 'card-2',
    key: 'FB-108',
    title: {
      id: 'Validasi batas WIP pada perpindahan kolom',
      en: 'Validate WIP limits on column transitions',
    },
    priority: { id: 'Sedang', en: 'Medium' },
    visibility: 'Internal',
    column: 0,
  },
  {
    id: 'card-3',
    key: 'FB-112',
    title: {
      id: 'Ringkasan progres rilis untuk klien',
      en: 'Release progress summary for clients',
    },
    priority: { id: 'Sedang', en: 'Medium' },
    visibility: 'Shared',
    column: 2,
  },
  {
    id: 'card-4',
    key: 'FB-099',
    title: {
      id: 'Skema PostgreSQL riwayat revisi item',
      en: 'PostgreSQL schema for item revision history',
    },
    priority: { id: 'Rendah', en: 'Low' },
    visibility: 'Internal',
    column: 3,
  },
];

const CONTENT = {
  id: {
    nav: {
      features: 'Fitur',
      roles: 'Peran Tim',
      workflow: 'Alur Kerja',
      architecture: 'Arsitektur',
      signin: 'Masuk',
    },
    hero: {
      title: 'Kelola backlog proyek, selaraskan langsung ke folder kode.',
      subtitle:
        'Papan Kanban dengan pembatasan akses per peran dan sinkronisasi snapshot lokal lewat CLI serta ekstensi VS Code. Source code Anda tetap di komputer sendiri.',
      primaryCta: 'Buka Workspace',
      localCta: 'Unduh / Mode Lokal & WiFi',
      secondaryCta: 'Cara kerjanya',
    },
    stage: {
      modes: [
        ['board', 'Papan Kanban'],
        ['cli', 'FlowBoard CLI'],
        ['roles', 'Batas Akses'],
      ] as const,
      projectTitle: 'Proyek Company Profile Web',
      modeDescriptions: {
        board: 'Pilih kartu lalu pindahkan kolom untuk melihat simulasi alur',
        cli: 'Snapshot markdown di folder .flowboard/ tanpa mengunggah kode',
        roles: 'Aturan tampilan item berdasarkan peran anggota',
      },
      moveAction: 'Pindahkan',
      columns: [
        { name: 'Rencana', wipLimit: null },
        { name: 'Dikerjakan', wipLimit: 3 },
        { name: 'Review', wipLimit: 2 },
        { name: 'Selesai', wipLimit: null },
      ],
      priorityPrefix: 'Prioritas',
      emptyColumn: 'Kolom kosong',
      cliCommands: {
        pull: {
          label: 'Tarik snapshot backlog',
          command: 'flowboard pull',
          summary:
            'Mengunduh snapshot backlog terbaru (revision #42) ke folder .flowboard/ tanpa menyentuh source code.',
          fileLabel: '.flowboard/INDEX.md',
          lines: [
            '# Company Profile Web · Snapshot Revision #42',
            'Kolom aktif: Rencana (1) · Dikerjakan (1) · Review (1) · Selesai (1)',
            '',
            '- [FB-104] Sinkronisasi token sesi CLI (Dikerjakan · Tinggi)',
            '- [FB-108] Validasi batas WIP perpindahan kolom (Rencana · Sedang)',
            '- [FB-112] Ringkasan progres rilis klien (Review · Shared)',
          ],
        },
        context: {
          label: 'Buat context pack item',
          command: 'flowboard context FB-104 --budget 4000 --role developer',
          summary:
            'Menyusun context pack khusus satu item sesuai izin akun agar siap dibaca oleh editor VS Code atau asisten kode.',
          fileLabel: '.flowboard/tasks/FB-104.md',
          lines: [
            'key: FB-104 | status: in_progress | priority: high | visibility: internal',
            'acceptance: Token sesi diperiksa server lewat JWKS Neon Auth.',
            'relasi: blocks FB-112 · git branch: feat/fb-104-cli-auth',
            'komentar terakhir (QA): Pastikan error 401 mengarahkan login ulang.',
          ],
        },
        push: {
          label: 'Kirim pembaruan status',
          command: 'flowboard push',
          summary:
            'Memeriksa potensi secret di perubahan lokal, lalu mengirim pembaruan status kartu dengan proteksi konflik revisi.',
          fileLabel: 'Preflight & Sync Result',
          lines: [
            '✓ Preflight secret scan: 0 kebocoran kredensial terdeteksi',
            '✓ Changed items: FB-104 (Dikerjakan ke Review)',
            '✓ Server revision updated: #42 ke #43 (HTTP 200 OK)',
            'Source code lokal tetap berada di komputer Anda.',
          ],
        },
      },
      roleTableHeaders: [
        'Peran Proyek',
        'Item Shared',
        'Item Internal',
        'Item Confidential',
        'Akses CLI',
      ],
      roleTableRows: [
        ['Pemilik / Pengelola', 'Lihat & Ubah', 'Lihat & Ubah', 'Diizinkan', 'Pull & Push'],
        ['Developer', 'Lihat & Ubah', 'Lihat & Ubah', 'Tersembunyi', 'Pull & Push'],
        ['QA', 'Komentar & Verifikasi', 'Komentar & Test Run', 'Tersembunyi', 'Pull Saja'],
        ['Security', 'Lihat & Verifikasi', 'Lihat & Kelola Temuan', 'Diizinkan', 'Pull Saja'],
        ['Stakeholder', 'Lihat & Komentar', 'Tersembunyi', 'Tersembunyi', 'Tidak Ada'],
      ],
    },
    features: {
      title: 'Dirancang untuk tim yang ingin alur rapi tanpa kerumitan berlebih.',
      subtitle:
        'Mulai dari papan Kanban sederhana, lalu aktifkan modul Sprint, QA, rilis, dokumen arsitektur, dan temuan keamanan hanya saat tim Anda membutuhkannya.',
      footnote:
        'Seluruh tampilan web, CLI, dan ekstensi VS Code membaca aturan izin yang sama di sisi server.',
      items: [
        {
          index: '01',
          category: 'Papan & Sinkronisasi',
          title: 'Multi-tampilan Kanban dengan kontrol konflik revisi',
          description:
            'Beralih antara Board, List, Calendar, dan Timeline dalam satu ruang kerja. Setiap penyimpanan memeriksa revisi server dan revisi per item agar pekerjaan tim yang bersamaan tidak saling menimpa.',
          detail: 'Batas WIP per kolom · Board / List / Calendar / Timeline · Konflik HTTP 409',
        },
        {
          index: '02',
          category: 'Editor & Terminal',
          title: 'Context pack terukur untuk VS Code dan asisten kode',
          description:
            'CLI FlowBoard menarik ringkasan proyek dan detail item tertentu ke folder .flowboard/ dengan batas token yang dapat diatur. Kode sumber proyek Anda tidak pernah dikirim ke server.',
          detail: 'flowboard pull · context --budget · preflight secret scan',
        },
        {
          index: '03',
          category: 'Operasi & Keamanan',
          title: 'Sprint, Test Run, Rilis Semantik, dan Temuan Confidential',
          description:
            'Kelola siklus pengujian QA, pencatatan rilis dan environment, timeline insiden, serta laporan kerentanan (CVSS, OWASP, CWE) yang tersembunyi dari peran non-berwenang.',
          detail: 'Separation of Duties verifikasi bug · Isolasi item confidential',
        },
        {
          index: '04',
          category: 'Dokumen & Git',
          title: 'Dokumen Markdown, Diagram, Design Token, dan Webhook Git',
          description:
            'Simpan BRD, SRS, ADR, diagram Mermaid atau PlantUML, token desain, serta hubungkan repositori GitHub dan GitLab agar branch, commit, dan pull request tercatat otomatis di item.',
          detail: 'Versi dokumen · Anotasi frame desain · Deteksi key FB-xxx',
        },
      ],
    },
    roles: {
      title: 'Setiap peran melihat tepat apa yang mereka perlukan.',
      subtitle:
        'Kombinasikan tingkat akses proyek dengan peran fungsional anggota. Pemeriksaan visibilitas dijalankan langsung oleh API sebelum data dikirim.',
      visibilityLabel: 'Visibilitas:',
      cliLabel: 'CLI:',
      profiles: [
        {
          key: 'owner_manager' as RoleKey,
          label: 'Pemilik & Pengelola',
          scope: 'Kontrol penuh proyek',
          visibility: 'Internal · Shared · Confidential',
          cliAccess: 'Pull & Push penuh',
          summary:
            'Mengatur struktur proyek, undangan anggota, kombinasi peran fungsional, integrasi Git, serta persetujuan rilis dan dokumen.',
          capabilities: [
            'Mengelola keanggotaan, undangan email 7 hari, serta alih kepemilikan (khusus Pemilik)',
            'Mengakses seluruh tingkat visibilitas termasuk item confidential',
            'Mengatur workflow kustom, batas WIP kolom, dan repositori GitHub atau GitLab',
          ],
        },
        {
          key: 'developer' as RoleKey,
          label: 'Developer',
          scope: 'Eksekusi backlog & CLI',
          visibility: 'Internal · Shared',
          cliAccess: 'Pull & Push backlog',
          summary:
            'Mengerjakan kartu dari papan web langsung di folder lokal lewat CLI dan ekstensi VS Code tanpa mengunggah source code.',
          capabilities: [
            'Membuat, mengubah, dan memindahkan status kartu serta mengajukan perbaikan bug',
            'Menarik context pack per item (.flowboard/tasks/FB-xxx.md) dan membuat branch dari VS Code',
            'Mendorong pembaruan status ke server dengan pemeriksaan preflight secret',
          ],
        },
        {
          key: 'qa_security' as RoleKey,
          label: 'QA & Security',
          scope: 'Pengujian, verifikasi & temuan',
          visibility: 'QA: Internal/Shared · Security: +Confidential',
          cliAccess: 'Pull read-only',
          summary:
            'Menjaga mutu rilis lewat test plan dan pemisahan tugas verifikasi bug, sekaligus mengisolasi temuan kerentanan sensitif.',
          capabilities: [
            'Menyusun Test Plan, Test Case, dan mencatat hasil Test Run per build di modul Operasi',
            'Memverifikasi atau membuka ulang bug dengan aturan Separation of Duties',
            'Khusus Security: akses temuan confidential, skor CVSS, OWASP/CWE, dan batas SLA remediasi',
          ],
        },
        {
          key: 'devops_pm' as RoleKey,
          label: 'DevOps & PM / PO',
          scope: 'Sprint, rilis & insiden',
          visibility: 'Internal · Shared',
          cliAccess: 'DevOps: Pull/Push · PM/PO: Web & Export',
          summary:
            'Menyelaraskan jadwal sprint, versi rilis semantik, catatan environment, dan dokumentasi kebutuhan produk.',
          capabilities: [
            'PM/PO: mengelola sprint berbobot poin, rilis, workflow kustom, approval dokumen, dan ekspor data',
            'DevOps: mencatat target rilis, URL environment/pipeline, dan timeline insiden operasional',
            'Memantau keterlacakan relasi antaritem dari dokumen kebutuhan hingga tugas eksekusi',
          ],
        },
        {
          key: 'stakeholder' as RoleKey,
          label: 'Stakeholder / Klien',
          scope: 'Visibilitas terbatas & diskusi',
          visibility: 'Hanya item Shared',
          cliAccess: 'Tidak tersedia',
          summary:
            'Memberikan transparansi progres kepada klien atau pihak luar tanpa mengekspos catatan internal tim maupun isu keamanan.',
          capabilities: [
            'Hanya melihat item dengan status visibilitas Shared (disaring ketat di server)',
            'Menulis komentar langsung pada kartu yang dibagikan',
            'Dibatasi permanen dari item Internal, Confidential, maupun perubahan status',
          ],
        },
      ],
    },
    workflow: {
      title: 'Tiga langkah dari perencanaan hingga kode di editor.',
      steps: [
        {
          step: '01',
          command: 'Buat proyek & atur peran',
          title: 'Pisahkan batas akses sejak awal',
          body: 'Pemilik mengundang anggota lewat email dan menentukan tingkat akses (Pengelola, Anggota, atau Stakeholder) beserta peran fungsionalnya.',
        },
        {
          step: '02',
          command: 'Susun backlog & spesifikasi',
          title: 'Rangkai pekerjaan dalam satu sumber',
          body: 'Buat kartu Kanban, tentukan batas WIP, tulis dokumen BRD/ADR, dan tandai item mana yang Internal, Shared, atau Confidential.',
        },
        {
          step: '03',
          command: 'flowboard pull · push',
          title: 'Tuntaskan di editor lokal Anda',
          body: 'Developer menarik context pack ke VS Code, mengerjakan kode secara lokal, lalu mendorong pembaruan status backlog kembali ke papan.',
        },
      ],
    },
    architecture: {
      title: 'Satu jalur API untuk browser, CLI, dan ekstensi VS Code.',
      subtitle:
        'Website Next.js, Node.js CLI, dan ekstensi VS Code mengakses Route Handlers yang sama. Sesi diverifikasi melalui JWKS Neon Managed Better Auth, sedangkan snapshot papan, dokumen, komentar, dan audit log disimpan di Neon PostgreSQL.',
      tiers: [
        {
          kicker: 'Lapisan Klien',
          title: 'Website Next.js, FlowBoard CLI, dan Ekstensi VS Code',
          desc: 'Menampilkan papan Kanban di browser serta menarik snapshot lokal ke folder .flowboard/',
        },
        {
          kicker: 'Lapisan API & Otorisasi',
          title: 'Next.js Route Handlers & Pemeriksaan Matriks Peran',
          desc: 'Validasi token JWKS, penyaringan visibilitas item, kontrol revisi, dan webhook Git',
        },
        {
          kicker: 'Lapisan Identitas & Data',
          title: 'Neon Managed Better Auth & Neon PostgreSQL',
          desc: 'Menyimpan proyek, item terstruktur, dokumen, test run, lampiran feedback, dan audit log',
        },
      ],
      resources: [
        {
          href: 'https://github.com/Temlearnt/agile-kanban',
          icon: GitBranch,
          title: 'Repository GitHub',
          desc: 'Kode sumber lengkap dan riwayat pembaruan.',
          cta: 'Buka repository',
        },
        {
          href: 'https://github.com/Temlearnt/agile-kanban/blob/main/README.md',
          icon: BookOpen,
          title: 'Panduan Setup',
          desc: 'Langkah instalasi, environment, dan migrasi SQL.',
          cta: 'Baca README',
        },
        {
          href: 'https://github.com/Temlearnt/agile-kanban/blob/main/cli/README.md',
          icon: Code2,
          title: 'Dokumentasi CLI',
          desc: 'Perintah pull, push, watch, dan context pack.',
          cta: 'Baca panduan CLI',
        },
        {
          href: '/docs',
          icon: BookOpen,
          title: 'Pusat Dokumentasi',
          desc: 'Panduan lengkap Mode Lokal, CLI Ubuntu, Ops & QA, dan .kanban/.',
          cta: 'Buka dokumentasi',
        },
      ],
    },
    closing: {
      title: 'Mulai kelola backlog proyek dari satu tempat.',
      subtitle:
        'Buat proyek pertama dengan akun Anda, atau masuk memakai email yang telah menerima tautan undangan dari pemilik proyek.',
      cta: 'Masuk ke FlowBoard',
      faqs: [
        {
          q: 'Apa perbedaan FlowBoard dengan aplikasi Kanban lain?',
          a: 'FlowBoard menggabungkan papan Kanban, pembatasan visibilitas tiga lapis (internal, shared, confidential), modul QA/Security, dan CLI lokal agar backlog langsung tersedia sebagai konteks di VS Code.',
        },
        {
          q: 'Apakah source code proyek ikut dikirim ke server?',
          a: 'Tidak. Server hanya menyimpan metadata backlog, dokumen, komentar, dan riwayat revisi. Seluruh source code tetap berada di komputer lokal Anda.',
        },
        {
          q: 'Bagaimana cara menyambungkan backlog ke VS Code?',
          a: 'Jalankan flowboard login, flowboard link <project-key>, dan flowboard pull di root folder proyek, lalu buka panel FlowBoard: Tugas Saya di ekstensi VS Code.',
        },
        {
          q: 'Bagaimana perlindungan akses untuk klien atau pihak eksternal?',
          a: 'Gunakan tingkat akses Stakeholder. Server menyaring respons sehingga mereka hanya melihat serta mengomentari item berstatus Shared.',
        },
      ],
    },
    footer: {
      tagline: '© 2026 Putu Sutha Satyawan · FlowBoard · Lisensi MIT',
      signin: 'Masuk',
    },
  },
  en: {
    nav: {
      features: 'Features',
      roles: 'Team Roles',
      workflow: 'Workflow',
      architecture: 'Architecture',
      signin: 'Sign in',
    },
    hero: {
      title: 'Organize project backlogs, synced straight to your codebase.',
      subtitle:
        'A Kanban workspace with role-scoped item visibility and local snapshot sync via CLI and VS Code extension. Your source code never leaves your machine.',
      primaryCta: 'Open Workspace',
      localCta: 'Download / Local & WiFi',
      secondaryCta: 'How it works',
    },
    stage: {
      modes: [
        ['board', 'Kanban Board'],
        ['cli', 'FlowBoard CLI'],
        ['roles', 'Access Matrix'],
      ] as const,
      projectTitle: 'Company Profile Web Project',
      modeDescriptions: {
        board: 'Select a card and move it across columns to preview the workflow',
        cli: 'Local markdown snapshots inside .flowboard/ without uploading source code',
        roles: 'Server-enforced item visibility rules per team role',
      },
      moveAction: 'Move',
      columns: [
        { name: 'Planned', wipLimit: null },
        { name: 'In Progress', wipLimit: 3 },
        { name: 'Review', wipLimit: 2 },
        { name: 'Done', wipLimit: null },
      ],
      priorityPrefix: 'Priority',
      emptyColumn: 'Empty column',
      cliCommands: {
        pull: {
          label: 'Pull backlog snapshot',
          command: 'flowboard pull',
          summary:
            'Downloads the latest backlog snapshot (revision #42) into .flowboard/ without touching your source code.',
          fileLabel: '.flowboard/INDEX.md',
          lines: [
            '# Company Profile Web · Snapshot Revision #42',
            'Active columns: Planned (1) · In Progress (1) · Review (1) · Done (1)',
            '',
            '- [FB-104] Sync CLI session token with Better Auth (In Progress · High)',
            '- [FB-108] Validate WIP limits on column transitions (Planned · Medium)',
            '- [FB-112] Release progress summary for clients (Review · Shared)',
          ],
        },
        context: {
          label: 'Build item context pack',
          command: 'flowboard context FB-104 --budget 4000 --role developer',
          summary:
            'Generates a token-budgeted context pack for a single item based on your permissions, ready for VS Code or coding assistants.',
          fileLabel: '.flowboard/tasks/FB-104.md',
          lines: [
            'key: FB-104 | status: in_progress | priority: high | visibility: internal',
            'acceptance: Session tokens verified server-side via Neon Auth JWKS.',
            'links: blocks FB-112 · git branch: feat/fb-104-cli-auth',
            'latest comment (QA): Ensure 401 prompts re-authentication cleanly.',
          ],
        },
        push: {
          label: 'Push status updates',
          command: 'flowboard push',
          summary:
            'Scans local edits for accidental secrets, then pushes card updates with revision-conflict protection.',
          fileLabel: 'Preflight & Sync Result',
          lines: [
            '✓ Preflight secret scan: 0 credential leaks detected',
            '✓ Changed items: FB-104 (In Progress to Review)',
            '✓ Server revision updated: #42 to #43 (HTTP 200 OK)',
            'Your local source code remains exclusively on your machine.',
          ],
        },
      },
      roleTableHeaders: [
        'Project Role',
        'Shared Items',
        'Internal Items',
        'Confidential Items',
        'CLI Access',
      ],
      roleTableRows: [
        ['Owner / Manager', 'View & Edit', 'View & Edit', 'Allowed', 'Pull & Push'],
        ['Developer', 'View & Edit', 'View & Edit', 'Hidden', 'Pull & Push'],
        ['QA', 'Comment & Verify', 'Comment & Test Run', 'Hidden', 'Pull Only'],
        ['Security', 'View & Verify', 'View & Manage Findings', 'Allowed', 'Pull Only'],
        ['Stakeholder', 'View & Comment', 'Hidden', 'Hidden', 'None'],
      ],
    },
    features: {
      title: 'Built for teams that want clarity without heavy tool sprawl.',
      subtitle:
        'Start with a focused Kanban board, then enable Sprint, QA, Release, Architecture Docs, and Security modules only when your workflow calls for them.',
      footnote:
        'The web app, CLI, and VS Code extension all enforce the exact same server-side permission rules.',
      items: [
        {
          index: '01',
          category: 'Board & Sync',
          title: 'Multi-view Kanban with revision conflict protection',
          description:
            'Switch between Board, List, Calendar, and Timeline views in one workspace. Every save validates server and per-item revisions so concurrent edits never silently overwrite each other.',
          detail: 'Per-column WIP limits · Board / List / Calendar / Timeline · HTTP 409 conflicts',
        },
        {
          index: '02',
          category: 'Editor & Terminal',
          title: 'Token-budgeted context packs for VS Code and coding tools',
          description:
            'FlowBoard CLI pulls project summaries and individual item context into .flowboard/ with configurable token budgets. Your source code stays strictly local.',
          detail: 'flowboard pull · context --budget · preflight secret scan',
        },
        {
          index: '03',
          category: 'Operations & Security',
          title: 'Sprints, Test Runs, Semantic Releases, and Confidential Findings',
          description:
            'Track QA test plans, semantic release logs, environment links, incident timelines, and vulnerability records (CVSS, OWASP, CWE) isolated from unauthorized roles.',
          detail: 'Separation of Duties on bug verification · Confidential item isolation',
        },
        {
          index: '04',
          category: 'Docs & Git',
          title: 'Markdown Docs, Diagrams, Design Tokens, and Git Webhooks',
          description:
            'Maintain versioned BRD, SRS, and ADR docs, Mermaid or PlantUML diagrams, design tokens, and connect GitHub or GitLab repositories to link branches, commits, and PRs automatically.',
          detail: 'Document versioning · Frame annotations · Automatic FB-xxx key detection',
        },
      ],
    },
    roles: {
      title: 'Every role sees exactly what they need—nothing more.',
      subtitle:
        'Combine a project access level with functional roles. Server-side policies filter every response before data leaves the API.',
      visibilityLabel: 'Visibility:',
      cliLabel: 'CLI:',
      profiles: [
        {
          key: 'owner_manager' as RoleKey,
          label: 'Owner & Manager',
          scope: 'Full project control',
          visibility: 'Internal · Shared · Confidential',
          cliAccess: 'Full Pull & Push',
          summary:
            'Configures project structure, member invitations, functional role combinations, Git integrations, and document or release approvals.',
          capabilities: [
            'Manage memberships, 7-day email invitations, and ownership transfer (Owner only)',
            'Access all visibility tiers including confidential security items',
            'Configure custom workflows, WIP limits, and GitHub or GitLab repositories',
          ],
        },
        {
          key: 'developer' as RoleKey,
          label: 'Developer',
          scope: 'Backlog execution & CLI',
          visibility: 'Internal · Shared',
          cliAccess: 'Pull & Push backlog',
          summary:
            'Works on assigned web backlog cards straight from a local codebase using the CLI and VS Code extension without uploading source files.',
          capabilities: [
            'Create, edit, and transition cards across columns and submit bug fixes',
            'Pull per-item context packs (.flowboard/tasks/FB-xxx.md) and create branches from VS Code',
            'Push status updates back to the board with built-in preflight secret scanning',
          ],
        },
        {
          key: 'qa_security' as RoleKey,
          label: 'QA & Security',
          scope: 'Testing, verification & findings',
          visibility: 'QA: Internal/Shared · Security: +Confidential',
          cliAccess: 'Read-only Pull',
          summary:
            'Safeguards release quality with structured test runs and enforced separation of duties, while isolating sensitive security findings.',
          capabilities: [
            'Author Test Plans, Test Cases, and record build Test Runs in the Operations workspace',
            'Verify or reopen bug fixes with Separation of Duties (cannot verify own submitted fix)',
            'Security role: view confidential items, score CVSS/OWASP/CWE, and track remediation SLAs',
          ],
        },
        {
          key: 'devops_pm' as RoleKey,
          label: 'DevOps & PM / PO',
          scope: 'Sprints, releases & incidents',
          visibility: 'Internal · Shared',
          cliAccess: 'DevOps: Pull/Push · PM/PO: Web & Export',
          summary:
            'Coordinates sprint capacity, semantic release records, environment URLs, and product requirement documents.',
          capabilities: [
            'PM/PO: manage point-weighted sprints, releases, custom workflows, doc approvals, and exports',
            'DevOps: log release targets, environment/pipeline URLs, and operational incident timelines',
            'Trace cross-item dependencies from requirement documents to engineering tasks',
          ],
        },
        {
          key: 'stakeholder' as RoleKey,
          label: 'Stakeholder / Client',
          scope: 'Scoped visibility & feedback',
          visibility: 'Shared items only',
          cliAccess: 'Not available',
          summary:
            'Gives clients and external partners transparent progress updates without exposing internal engineering notes or security reports.',
          capabilities: [
            'View only items explicitly marked with Shared visibility (strictly filtered server-side)',
            'Post comments directly on shared cards',
            'Permanently restricted from Internal items, Confidential items, and status changes',
          ],
        },
      ],
    },
    workflow: {
      title: 'Three steps from planning to code in your editor.',
      steps: [
        {
          step: '01',
          command: 'Create project & set roles',
          title: 'Define boundaries upfront',
          body: 'The owner invites members by email and assigns an access level (Manager, Member, or Stakeholder) alongside functional roles.',
        },
        {
          step: '02',
          command: 'Organize backlog & specs',
          title: 'Keep specs and tasks together',
          body: 'Create Kanban cards, set WIP limits, draft BRD/ADR docs, and mark whether each item is Internal, Shared, or Confidential.',
        },
        {
          step: '03',
          command: 'flowboard pull · push',
          title: 'Build locally in your editor',
          body: 'Developers pull context packs into VS Code, implement changes locally, and push backlog status updates back to the board.',
        },
      ],
    },
    architecture: {
      title: 'One unified API across browser, CLI, and VS Code.',
      subtitle:
        'The Next.js web app, Node.js CLI, and VS Code extension talk to the same Route Handlers. Sessions are verified with Neon Managed Better Auth JWKS while snapshots, docs, comments, and audit logs live in Neon PostgreSQL.',
      tiers: [
        {
          kicker: 'Client Layer',
          title: 'Next.js Web App, FlowBoard CLI, and VS Code Extension',
          desc: 'Renders the interactive Kanban board in browsers and syncs local snapshots into .flowboard/',
        },
        {
          kicker: 'API & Authorization Layer',
          title: 'Next.js Route Handlers & Role Permission Matrix',
          desc: 'Validates JWKS tokens, filters item visibility, enforces revisions, and processes Git webhooks',
        },
        {
          kicker: 'Identity & Data Layer',
          title: 'Neon Managed Better Auth & Neon PostgreSQL',
          desc: 'Stores projects, structured items, versioned docs, test runs, feedback attachments, and audit logs',
        },
      ],
      resources: [
        {
          href: 'https://github.com/Temlearnt/agile-kanban',
          icon: GitBranch,
          title: 'GitHub Repository',
          desc: 'Full source code and commit history.',
          cta: 'Open repository',
        },
        {
          href: 'https://github.com/Temlearnt/agile-kanban/blob/main/README.md',
          icon: BookOpen,
          title: 'Setup Guide',
          desc: 'Installation steps, env vars, and SQL migrations.',
          cta: 'Read README',
        },
        {
          href: 'https://github.com/Temlearnt/agile-kanban/blob/main/cli/README.md',
          icon: Code2,
          title: 'CLI Documentation',
          desc: 'Commands for pull, push, watch, and context packs.',
          cta: 'Read CLI guide',
        },
        {
          href: '/docs',
          icon: BookOpen,
          title: 'Documentation Portal',
          desc: 'Complete guides for Local Mode, Ubuntu CLI, Ops & QA, and .kanban/.',
          cta: 'Open documentation',
        },
      ],
    },
    closing: {
      title: 'Start managing your project backlog in one place.',
      subtitle:
        'Create your first project with an account, or sign in with the email address invited by your project owner.',
      cta: 'Sign in to FlowBoard',
      faqs: [
        {
          q: 'How is FlowBoard different from a standard Kanban tool?',
          a: 'FlowBoard combines Kanban boards, three-tier item visibility (internal, shared, confidential), QA/Security workflows, and a local CLI so backlog context is available right inside VS Code.',
        },
        {
          q: 'Is my project source code uploaded to the server?',
          a: 'No. The server only stores backlog metadata, documents, comments, and revision history. Your source code stays completely on your local machine.',
        },
        {
          q: 'How do I connect a backlog to VS Code?',
          a: 'Run flowboard login, flowboard link <project-key>, and flowboard pull in your project root, then open the FlowBoard: My Tasks panel in the VS Code extension.',
        },
        {
          q: 'How is client or external partner access restricted?',
          a: 'Assign the Stakeholder access level. The server filters every payload so stakeholders can only view and comment on items marked as Shared.',
        },
      ],
    },
    footer: {
      tagline: '© 2026 Putu Sutha Satyawan · FlowBoard · MIT License',
      signin: 'Sign in',
    },
  },
} as const;

/** Concept 1 (Capabilities): Stacked 3D Desk Card Unfold */
function StackedDeskCard({
  children,
  index,
}: {
  children: React.ReactNode;
  index: number;
}) {
  const hydrated = useHydrated();
  const prefersReducedMotion = useHydratedReducedMotion();
  const motionActive = hydrated && !prefersReducedMotion;
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 0.96', 'start 0.42'],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 150, damping: 24 });
  const rotateX = useTransform(smooth, [0, 1], [16, 0]);
  const rotateZ = useTransform(smooth, [0, 1], [index % 2 === 0 ? -1.4 : 1.4, 0]);
  const scale = useTransform(smooth, [0, 1], [0.92, 1]);
  const y = useTransform(smooth, [0, 1], [36, 0]);
  const opacity = useTransform(smooth, [0, 1], [0.45, 1]);

  return (
    <div ref={ref} className="perspective-deep relative">
      <motion.div
        style={
          motionActive
            ? { rotateX, rotateZ, scale, y, opacity, transformStyle: 'preserve-3d' }
            : undefined
        }
      >
        {children}
      </motion.div>
    </div>
  );
}

/** Concept 3 (Workflow): Cascading 3D Page Flip */
function CascadingFlipStep({
  children,
  index,
}: {
  children: React.ReactNode;
  index: number;
}) {
  const hydrated = useHydrated();
  const prefersReducedMotion = useHydratedReducedMotion();
  const motionActive = hydrated && !prefersReducedMotion;
  const ref = useRef<HTMLDivElement>(null);
  const startThreshold = Math.min(0.98, 0.96 - index * 0.03);
  const endThreshold = Math.max(0.32, 0.46 - index * 0.05);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: [`start ${startThreshold}`, `start ${endThreshold}`],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 170, damping: 25 });
  const rotateY = useTransform(smooth, [0, 1], [index === 0 ? -18 : index === 2 ? 18 : 0, 0]);
  const rotateX = useTransform(smooth, [0, 1], [index === 1 ? 20 : 12, 0]);
  const y = useTransform(smooth, [0, 1], [28 + index * 10, 0]);
  const scale = useTransform(smooth, [0, 1], [0.92, 1]);
  const opacity = useTransform(smooth, [0, 1], [0.35, 1]);

  return (
    <div ref={ref} className="perspective-container relative">
      <motion.div
        style={
          motionActive
            ? { rotateX, rotateY, y, scale, opacity, transformStyle: 'preserve-3d' }
            : undefined
        }
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

export function LandingPageClient() {
  const { lang, setLang } = useLanguage();
  const t = CONTENT[lang];
  const hydrated = useHydrated();
  const prefersReducedMotion = useHydratedReducedMotion();
  const motionActive = hydrated && !prefersReducedMotion;
  const heroStageRef = useRef<HTMLDivElement>(null);
  const roleSectionRef = useRef<HTMLDivElement>(null);
  const archSectionRef = useRef<HTMLDivElement>(null);
  const closingSectionRef = useRef<HTMLDivElement>(null);

  const [stageMode, setStageMode] = useState<StageMode>('board');
  const [cards, setCards] = useState<PreviewCard[]>(INITIAL_PREVIEW_CARDS);
  const [selectedCardId, setSelectedCardId] = useState<string>('card-1');
  const [cliCommand, setCliCommand] = useState<CliCommand>('pull');
  const [activeRole, setActiveRole] = useState<RoleKey>('developer');

  // Hero Stage: Scroll-driven 3D recession when scrolling down past Hero
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroStageRef,
    offset: ['start 0.25', 'end start'],
  });
  const smoothHeroScroll = useSpring(heroScrollProgress, { stiffness: 140, damping: 26 });
  const heroScrollRotateX = useTransform(smoothHeroScroll, [0, 1], [0, -11]);
  const heroScrollScale = useTransform(smoothHeroScroll, [0, 1], [1, 0.93]);
  const heroScrollY = useTransform(smoothHeroScroll, [0, 1], [0, -22]);

  // Pointer-driven subtle 3D stage tilt
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 180, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-4.5, 4.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [3.5, -3.5]);

  // Concept 2 (Roles Section): Opposing 3D Gate Swing
  const { scrollYProgress: roleScrollProgress } = useScroll({
    target: roleSectionRef,
    offset: ['start 0.92', 'start 0.35'],
  });
  const smoothRoleScroll = useSpring(roleScrollProgress, { stiffness: 145, damping: 24 });
  const roleLeftRotateY = useTransform(smoothRoleScroll, [0, 1], [14, 0]);
  const roleLeftX = useTransform(smoothRoleScroll, [0, 1], [-24, 0]);
  const roleRightRotateY = useTransform(smoothRoleScroll, [0, 1], [-14, 0]);
  const roleRightX = useTransform(smoothRoleScroll, [0, 1], [24, 0]);
  const roleOpacity = useTransform(smoothRoleScroll, [0, 1], [0.4, 1]);

  // Concept 4 (Architecture Section): Isometric 3-Tier Depth Elevation
  const { scrollYProgress: archScrollProgress } = useScroll({
    target: archSectionRef,
    offset: ['start 0.95', 'start 0.32'],
  });
  const smoothArchScroll = useSpring(archScrollProgress, { stiffness: 135, damping: 24 });
  const archFrameRotateX = useTransform(smoothArchScroll, [0, 1], [18, 0]);
  const archFrameRotateY = useTransform(smoothArchScroll, [0, 1], [-8, 0]);
  const archTier1Y = useTransform(smoothArchScroll, [0, 1], [48, 0]);
  const archTier2Y = useTransform(smoothArchScroll, [0, 1], [28, 0]);
  const archTier3Y = useTransform(smoothArchScroll, [0, 1], [12, 0]);
  const archOpacity = useTransform(smoothArchScroll, [0, 1], [0.45, 1]);

  // Concept 5 (Closing & FAQ): Gentle Horizon Settle
  const { scrollYProgress: closingScrollProgress } = useScroll({
    target: closingSectionRef,
    offset: ['start 0.95', 'start 0.5'],
  });
  const smoothClosing = useSpring(closingScrollProgress, { stiffness: 150, damping: 26 });
  const closingRotateX = useTransform(smoothClosing, [0, 1], [8, 0]);
  const closingY = useTransform(smoothClosing, [0, 1], [26, 0]);
  const closingOpacity = useTransform(smoothClosing, [0, 1], [0.5, 1]);

  const handleStageMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const resetStageTilt = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const advanceSelectedCard = () => {
    setCards((current) =>
      current.map((card) =>
        card.id === selectedCardId
          ? { ...card, column: (card.column + 1) % t.stage.columns.length }
          : card
      )
    );
  };

  const selectedCard = cards.find((c) => c.id === selectedCardId) || cards[0];
  const currentRoleProfile =
    t.roles.profiles.find((role) => role.key === activeRole) || t.roles.profiles[0];
  const [isDownloadLocalOpen, setIsDownloadLocalOpen] = useState(false);

  return (
    <MotionConfig reducedMotion={motionActive ? 'never' : 'always'}>
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/95">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <FlowBoardIcon size={28} />
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              flowboard
            </span>
          </Link>

          <nav
            aria-label={lang === 'id' ? 'Navigasi utama' : 'Primary navigation'}
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            <a
              href="#fitur"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              {t.nav.features}
            </a>
            <a
              href="#peran"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              {t.nav.roles}
            </a>
            <a
              href="#alur-kerja"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              {t.nav.workflow}
            </a>
            <a
              href="#dokumentasi"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              {t.nav.architecture}
            </a>
            <Link
              href="/docs"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
            >
              {lang === 'id' ? 'Panduan' : 'Docs'}
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <PWAInstallButton lang={lang} compact />
            <ThemeToggle lang={lang} />
            <LanguageToggle lang={lang} onChange={setLang} />
            <Link
              href="/login"
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              {t.nav.signin}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section + Interactive 3D Workspace Stage */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white px-6 pb-20 pt-14 sm:pt-20 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mx-auto max-w-[1160px]">
          <motion.div
            initial={false}
            animate={motionActive ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl text-center"
          >
            <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-slate-900 text-balance dark:text-white">
              {t.hero.title}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {t.hero.subtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
              >
                {t.hero.primaryCta}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setIsDownloadLocalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-500"
              >
                <HardDrive className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>{t.hero.localCta}</span>
              </button>
              <a
                href="#alur-kerja"
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {t.hero.secondaryCta}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </motion.div>

          {/* Interactive 3D Workspace Stage */}
          <div ref={heroStageRef} className="relative mt-12">
            <div className="mx-auto mb-5 flex w-fit flex-wrap items-center justify-center gap-1 rounded-xl border border-slate-200 bg-[#F8F9FB] p-1 dark:border-slate-700 dark:bg-slate-900">
              {t.stage.modes.map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStageMode(mode)}
                  aria-pressed={stageMode === mode}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    stageMode === mode
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              onMouseMove={handleStageMove}
              onMouseLeave={resetStageTilt}
              className="perspective-deep mx-auto max-w-[1060px]"
            >
              <motion.div
                style={
                  motionActive
                    ? {
                        rotateX: heroScrollRotateX,
                        scale: heroScrollScale,
                        y: heroScrollY,
                        transformStyle: 'preserve-3d',
                      }
                    : undefined
                }
              >
                <motion.div
                  style={
                    motionActive
                      ? { rotateX, rotateY, transformStyle: 'preserve-3d' }
                      : undefined
                  }
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FB] p-4 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.16)] sm:p-6 dark:border-slate-800 dark:bg-[#0B0F19]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400">
                        {stageMode === 'board' && <Layers3 className="h-4 w-4" />}
                        {stageMode === 'cli' && <Terminal className="h-4 w-4" />}
                        {stageMode === 'roles' && <ShieldCheck className="h-4 w-4" />}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.stage.projectTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.stage.modeDescriptions[stageMode]}
                        </p>
                      </div>
                    </div>

                    {stageMode === 'board' && (
                      <button
                        type="button"
                        onClick={advanceSelectedCard}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-500"
                      >
                        {t.stage.moveAction} {selectedCard.key}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="perspective-container mt-5 min-h-[296px]">
                    <AnimatePresence mode="wait" initial={false}>
                      {stageMode === 'board' && (
                        <motion.div
                          key={`stage-board-${lang}`}
                          initial={
                            motionActive
                              ? { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                              : false
                          }
                          animate={
                            motionActive
                              ? { opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }
                              : undefined
                          }
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                        >
                          {t.stage.columns.map((col, colIndex) => {
                            const colCards = cards.filter((c) => c.column === colIndex);
                            return (
                              <div
                                key={col.name}
                                className="flex min-h-[244px] flex-col rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                                  <span>{col.name}</span>
                                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                    {colCards.length}
                                    {col.wipLimit !== null ? `/${col.wipLimit}` : ''}
                                  </span>
                                </div>

                                <div className="mt-3 flex flex-1 flex-col gap-2.5">
                                  {colCards.map((card) => {
                                    const isSelected = card.id === selectedCardId;
                                    return (
                                      <motion.button
                                        key={card.id}
                                        layoutId={motionActive ? `hero-card-${card.id}` : undefined}
                                        type="button"
                                        onClick={() => setSelectedCardId(card.id)}
                                        whileHover={
                                          motionActive
                                            ? { y: -2, scale: 1.01 }
                                            : undefined
                                        }
                                        transition={{
                                          type: 'spring',
                                          stiffness: 340,
                                          damping: 26,
                                        }}
                                        className={`w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                          isSelected
                                            ? 'border-indigo-500 bg-indigo-50/35 shadow-sm dark:bg-indigo-950/40'
                                            : 'border-slate-200 bg-[#FAFBFD] hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'
                                        }`}
                                      >
                                        <span className="flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                          <span>{card.key}</span>
                                          <span>{card.visibility}</span>
                                        </span>
                                        <span className="mt-1.5 block text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
                                          {card.title[lang]}
                                        </span>
                                        <span className="mt-2 block text-[11px] text-slate-500 dark:text-slate-400">
                                          {t.stage.priorityPrefix} {card.priority[lang]}
                                        </span>
                                      </motion.button>
                                    );
                                  })}
                                  {colCards.length === 0 && (
                                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                                      {t.stage.emptyColumn}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </motion.div>
                      )}

                      {stageMode === 'cli' && (
                        <motion.div
                          key={`stage-cli-${lang}`}
                          initial={
                            motionActive
                              ? { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                              : false
                          }
                          animate={
                            motionActive
                              ? { opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }
                              : undefined
                          }
                          exit={
                            motionActive
                              ? { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                              : { opacity: 0 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d grid gap-4 lg:grid-cols-[260px_1fr]"
                        >
                          <div className="flex flex-col gap-2">
                            {(['pull', 'context', 'push'] as const).map((cmd) => (
                              <button
                                key={cmd}
                                type="button"
                                onClick={() => setCliCommand(cmd)}
                                className={`min-h-[44px] rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                  cliCommand === cmd
                                    ? 'border-indigo-500 bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                                    : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-900'
                                }`}
                              >
                                <span className="block font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                                  $ flowboard {cmd}
                                </span>
                                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                                  {t.stage.cliCommands[cmd].label}
                                </span>
                              </button>
                            ))}
                          </div>

                          <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-slate-100">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                              <span className="font-mono text-xs text-indigo-300">
                                $ {t.stage.cliCommands[cliCommand].command}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {t.stage.cliCommands[cliCommand].fileLabel}
                              </span>
                            </div>
                            <p className="mt-3 text-xs leading-relaxed text-slate-300">
                              {t.stage.cliCommands[cliCommand].summary}
                            </p>
                            <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/90 p-4 font-mono text-xs leading-relaxed text-slate-200">
                              {t.stage.cliCommands[cliCommand].lines.join('\n')}
                            </pre>
                          </div>
                        </motion.div>
                      )}

                      {stageMode === 'roles' && (
                        <motion.div
                          key={`stage-roles-${lang}`}
                          initial={
                            motionActive
                              ? { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                              : false
                          }
                          animate={
                            motionActive
                              ? { opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }
                              : undefined
                          }
                          exit={
                            motionActive
                              ? { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                              : { opacity: 0 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]"
                        >
                          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                              <tr>
                                {t.stage.roleTableHeaders.map((header) => (
                                  <th
                                    key={header}
                                    className="border-b border-slate-200 px-4 py-3 font-semibold dark:border-slate-800"
                                  >
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {t.stage.roleTableRows.map((row) => (
                                <tr key={row[0]}>
                                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                                    {row[0]}
                                  </td>
                                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{row[1]}</td>
                                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{row[2]}</td>
                                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{row[3]}</td>
                                  <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">
                                    {row[4]}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1 (#fitur): Sticky Editorial Split + Concept 1 (3D Stacked Desk Card Unfold) */}
      <section id="fitur" className="px-6 py-24">
        <div className="mx-auto grid max-w-[1160px] gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div className="lg:sticky lg:top-24">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance dark:text-white">
              {t.features.title}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {t.features.subtitle}
            </p>
            <div className="mt-6 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {t.features.footnote}
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {t.features.items.map((item, idx) => (
              <StackedDeskCard key={item.index} index={idx}>
                <article className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-indigo-700 dark:text-indigo-400">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {item.index}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                  <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">{item.detail}</p>
                </article>
              </StackedDeskCard>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2 (#peran): Concept 2 (Opposing 3D Gate Swing) */}
      <section
        id="peran"
        className="overflow-hidden border-y border-slate-200/80 bg-[#F1F4F9] px-6 py-24 dark:border-slate-800 dark:bg-[#0D1322]"
      >
        <div ref={roleSectionRef} className="perspective-deep relative mx-auto max-w-[1160px]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance dark:text-white">
              {t.roles.title}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {t.roles.subtitle}
            </p>
          </div>

          <div className="mt-10 grid items-start gap-6 lg:grid-cols-[0.88fr_1.32fr]">
            <motion.div
              style={
                motionActive
                  ? {
                      rotateY: roleLeftRotateY,
                      x: roleLeftX,
                      opacity: roleOpacity,
                      transformStyle: 'preserve-3d',
                    }
                  : undefined
              }
              className="flex flex-col gap-2"
            >
              {t.roles.profiles.map((role) => {
                const isActive = role.key === activeRole;
                return (
                  <button
                    key={role.key}
                    type="button"
                    onClick={() => setActiveRole(role.key)}
                    aria-pressed={isActive}
                    className={`flex min-h-[56px] w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isActive
                        ? 'border-indigo-500 bg-white text-slate-900 shadow-xs dark:bg-[#111827] dark:text-white'
                        : 'border-slate-200/80 bg-white/60 text-slate-700 hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-[#111827]'
                    }`}
                  >
                    <span className="block">
                      <span className="block text-sm font-semibold">{role.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{role.scope}</span>
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        isActive ? 'translate-x-0.5 text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })}
            </motion.div>

            <motion.div
              style={
                motionActive
                  ? {
                      rotateY: roleRightRotateY,
                      x: roleRightX,
                      opacity: roleOpacity,
                      transformStyle: 'preserve-3d',
                    }
                  : undefined
              }
              className="perspective-container"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${currentRoleProfile.key}-${lang}`}
                  initial={
                    motionActive
                      ? { opacity: 0, rotateY: 10, scale: 0.98 }
                      : false
                  }
                  animate={
                    motionActive ? { opacity: 1, rotateY: 0, scale: 1 } : undefined
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, rotateY: -10, scale: 0.98 }
                  }
                  transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                  className="backface-hidden rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                      {currentRoleProfile.scope}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.roles.visibilityLabel} {currentRoleProfile.visibility}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.roles.cliLabel} {currentRoleProfile.cliAccess}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-2xl font-semibold text-slate-900 dark:text-white">
                    {currentRoleProfile.label}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {currentRoleProfile.summary}
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                    {currentRoleProfile.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        <Check className="mt-1 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 3 (#alur-kerja): Concept 3 (Cascading 3D Page Flip per Step) */}
      <section id="alur-kerja" className="bg-white px-6 py-24 dark:bg-[#111827]">
        <div className="mx-auto max-w-[1160px]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance dark:text-white">
              {t.workflow.title}
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {t.workflow.steps.map((item, idx) => (
              <CascadingFlipStep key={item.step} index={idx}>
                <div className="flex h-full flex-col justify-between border-t border-slate-200 pt-6 dark:border-slate-800">
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {item.step}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.command}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.body}
                    </p>
                  </div>
                </div>
              </CascadingFlipStep>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4 (#dokumentasi): Concept 4 (Isometric 3-Tier Depth Elevation) */}
      <section
        id="dokumentasi"
        className="overflow-hidden border-y border-slate-800 bg-slate-900 px-6 py-24 text-slate-100"
      >
        <div ref={archSectionRef} className="perspective-deep relative mx-auto max-w-[1160px]">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl text-balance">
                {t.architecture.title}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                {t.architecture.subtitle}
              </p>
              <p className="mt-5 text-xs text-slate-400">
                Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Neon Auth · Neon PostgreSQL · Node.js CLI
              </p>
            </div>

            <motion.div
              style={
                motionActive
                  ? {
                      rotateX: archFrameRotateX,
                      rotateY: archFrameRotateY,
                      opacity: archOpacity,
                      transformStyle: 'preserve-3d',
                    }
                  : undefined
              }
              className="flex flex-col gap-3"
            >
              <motion.div
                style={motionActive ? { y: archTier1Y } : undefined}
                className="rounded-xl border border-slate-700/80 bg-slate-800/80 p-5"
              >
                <p className="text-xs font-semibold text-indigo-300">
                  {t.architecture.tiers[0].kicker}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {t.architecture.tiers[0].title}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {t.architecture.tiers[0].desc}
                </p>
              </motion.div>

              <motion.div
                style={motionActive ? { y: archTier2Y } : undefined}
                className="rounded-xl border border-indigo-500/40 bg-indigo-950/60 p-5"
              >
                <p className="text-xs font-semibold text-indigo-300">
                  {t.architecture.tiers[1].kicker}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {t.architecture.tiers[1].title}
                </p>
                <p className="mt-1 text-xs text-indigo-200/80">
                  {t.architecture.tiers[1].desc}
                </p>
              </motion.div>

              <motion.div
                style={motionActive ? { y: archTier3Y } : undefined}
                className="rounded-xl border border-slate-800 bg-slate-950 p-5"
              >
                <p className="text-xs font-semibold text-slate-400">
                  {t.architecture.tiers[2].kicker}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {t.architecture.tiers[2].title}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {t.architecture.tiers[2].desc}
                </p>
              </motion.div>
            </motion.div>
          </div>

          <div className="mt-14 grid gap-6 border-t border-slate-800 pt-10 sm:grid-cols-2 lg:grid-cols-4">
            {t.architecture.resources.map((resource) => {
              const Icon = resource.icon;
              const isExternal = resource.href.startsWith('http');
              const cardContent = (
                <>
                  <Icon className="h-4 w-4 text-indigo-400" />
                  <h3 className="mt-3 text-sm font-semibold text-white">
                    {resource.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {resource.desc}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 group-hover:text-indigo-200">
                    {resource.cta}
                    {isExternal ? <ExternalLink className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                  </span>
                </>
              );
              return isExternal ? (
                <a
                  key={resource.title}
                  href={resource.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group block rounded-lg p-2 transition-colors hover:bg-slate-800/60"
                >
                  {cardContent}
                </a>
              ) : (
                <Link
                  key={resource.title}
                  href={resource.href}
                  className="group block rounded-lg p-2 transition-colors hover:bg-slate-800/60"
                >
                  {cardContent}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 5: Concept 5 (Gentle Horizon Settle) — Editorial FAQ + Natural Closing CTA */}
      <section className="bg-white px-6 py-24 dark:bg-[#111827]">
        <div ref={closingSectionRef} className="perspective-deep relative mx-auto max-w-[1160px]">
          <motion.div
            style={
              motionActive
                ? {
                    rotateX: closingRotateX,
                    y: closingY,
                    opacity: closingOpacity,
                    transformStyle: 'preserve-3d',
                  }
                : undefined
            }
            className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-start"
          >
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 text-balance dark:text-white">
                {t.closing.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {t.closing.subtitle}
              </p>
              <div className="mt-6">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                >
                  {t.closing.cta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {t.closing.faqs.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900 dark:text-white">
                    <span>{item.q}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2.5 pr-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-[#F8F9FB] px-6 py-7 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B0F19] dark:text-slate-400">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-slate-800 dark:text-white">
            <FlowBoardIcon size={22} />
            <span className="font-display font-semibold">flowboard</span>
          </Link>
          <span data-allow-copy="true">{t.footer.tagline}</span>
          <div className="flex items-center gap-5">
            <a
              href="https://github.com/Temlearnt"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              @Temlearnt
            </a>
            <a
              href="https://github.com/Temlearnt/agile-kanban/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              MIT License
            </a>
            <a
              href="https://github.com/Temlearnt/agile-kanban"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              GitHub
            </a>
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white">
              {t.footer.signin}
            </Link>
          </div>
        </div>
      </footer>

      <DownloadLocalModal
        isOpen={isDownloadLocalOpen}
        onClose={() => setIsDownloadLocalOpen(false)}
        lang={lang}
      />
    </div>
    </MotionConfig>
  );
}
