'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  CircleDashed,
  Clock,
  Copy,
  Database,
  Download,
  FileText,
  FileUp,
  FolderKanban,
  GitMerge,
  Kanban,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  UsersRound,
  X,
  XCircle,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { ThemeToggle } from '../../components/ThemeToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { Modal } from '../../components/Modal';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { DownloadLocalModal } from '../../components/DownloadLocalModal';
import { ConnectionModeControl } from '../../components/ConnectionModeControl';
import { useLanguage } from '../../lib/i18n';
import { ensureLanSessionToken, lanAuthHeaders } from '../../lib/lan-session';
import { isNeonConfigured, neon } from '../../lib/neon';
import {
  cacheCloudProjects,
  createBrowserLocalProject,
  deleteBrowserLocalProject,
  getBrowserLocalProjects,
  hydrateLocalStoreFromDesktop,
  listAllCachedAndLocalProjects,
  searchProjectsLocally,
  shouldUseLocalWorkspace,
  upsertBrowserLocalProject,
  type LocalProjectRecord,
} from '../../lib/local-store';
import type { ProjectTheme } from '../../lib/types';

type ProjectRole = 'superadmin' | 'admin' | 'developer' | 'viewer';

type DashboardCard = {
  id?: string;
  title?: string;
  columnId?: string;
  priority?: string;
  epic?: string;
  archived?: boolean;
  dueDate?: string;
  assignee?: { name?: string; initials?: string };
  checklist?: Array<{ id?: string; text?: string; completed?: boolean }>;
  updatedAt?: string;
};

type DashboardHistory = {
  id?: string;
  cardId?: string;
  cardTitle?: string;
  action?: string;
  fromColumn?: string;
  toColumn?: string;
  userName?: string;
  userRole?: string;
  timestamp?: string;
};

type Project = {
  project_key: string;
  name: string;
  role: ProjectRole;
  data: {
    cards?: DashboardCard[];
    columns?: Array<{ id: string; name?: string; color?: string }>;
    history?: DashboardHistory[];
    theme?: ProjectTheme;
  };
  release_major: number;
  release_minor: number;
  release_patch: number;
  release_revision: number;
  updated_at: string;
};

type WorkspaceNotification = {
  id: number;
  project_key: string;
  item_id: string | null;
  kind: string;
  read_at: string | null;
  created_at: string;
  project_name: string | null;
  item_key: string | null;
  item_title: string | null;
};

type WorkspaceSection = 'overview' | 'tasks' | 'inbox' | 'activity' | 'tools' | 'security';
type RoleFilter = 'all' | 'admin' | 'developer' | 'viewer';
type SortOption = 'updated' | 'name' | 'progress';
type ProjectTemplate = 'blank' | 'scrum_software' | 'qa_regression' | 'product_launch';

type PatTokenRow = {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

type SystemHealthState = {
  databaseReady: boolean;
  allMigrationsReady: boolean;
  migrations: Array<{ migration: string; ready: boolean }>;
  integrations: {
    emailResend: boolean;
    cloudinary: boolean;
    githubWebhook: boolean;
    gitlabWebhook: boolean;
    bitbucketWebhook: boolean;
  };
};

const COPY = {
  id: {
    workspaceBrand: 'Workspace FlowBoard',
    accountLabel: 'Akun aktif',
    groupWorkspace: 'Ruang Kerja',
    groupProject: 'Proyek Aktif',
    groupSupport: 'Alat & Panduan',
    navOverview: 'Ringkasan Proyek',
    navMyTasks: 'Tugas Lintas Proyek',
    navInbox: 'Inbox Notifikasi',
    navActivity: 'Aktivitas Tim',
    navTools: 'CLI, Pintasan & Panduan',
    navSecurity: 'Keamanan, PAT & Sistem',
    navSuperadmin: 'Panel Sistem',
    selectActiveProject: 'Pilih proyek aktif',
    projBoard: 'Papan Kanban',
    projOps: 'Operasi & QA',
    projTools: 'Alur & Aturan',
    projDocs: 'Dokumen & Git',
    projDiagrams: 'Diagram Alur',
    projSchema: 'Skema Database (ERD)',
    projMembers: 'Anggota & Peran',
    projIntake: 'Form Intake & UAT',
    projImport: 'Impor CSV',
    noQuickProjects: 'Buat proyek untuk membuka pintasan modul.',
    scopedHint: 'Menampilkan proyek milik Anda atau yang dibagikan ke email ini.',
    signOut: 'Keluar',
    openMenu: 'Buka navigasi',
    closeMenu: 'Tutup navigasi',
    breadcrumbRoot: 'FlowBoard',
    breadcrumbMap: {
      overview: 'Ringkasan Workspace',
      tasks: 'Tugas Lintas Proyek',
      inbox: 'Inbox Notifikasi',
      activity: 'Aktivitas Tim',
      tools: 'CLI, Pintasan & Panduan',
      security: 'Keamanan, PAT & Sistem',
    },
    pageTitle: 'Ruang kerja Anda',
    pageSubtitle:
      'Pantau seluruh proyek backlog, progres penyelesaian kartu, dan akses cepat ke modul tim.',
    createPlaceholder: 'Nama proyek baru...',
    templateLabel: 'Template proyek',
    templateBlank: 'Template: Board Kosong',
    templateScrum: 'Template: Scrum Software (IT + QA)',
    templateQa: 'Template: QA Regression & UAT',
    templateLaunch: 'Template: Product Launch & BA',
    createButton: 'Buat proyek',
    portfolioHealthy: 'Kesehatan Portofolio: Semua kartu memiliki target yang terkendali — 0 kartu terlambat.',
    portfolioAttention: (count: number) =>
      `Perhatian SLA Portofolio: ${count} kartu melewati tenggat waktu across proyek Anda.`,
    portfolioViewOverdue: 'Tinjau Tugas Aktif',
    kpiProjects: 'Total proyek',
    kpiCards: 'Total kartu',
    kpiActive: 'Kartu berjalan',
    kpiProgress: 'Progres selesai',
    filterAll: 'Semua',
    filterAdmin: 'Admin',
    filterDeveloper: 'Developer',
    filterViewer: 'Viewer',
    searchPlaceholder: 'Cari nama atau key proyek...',
    clearSearch: 'Hapus pencarian',
    sortLabel: 'Urutkan',
    sortUpdated: 'Terbaru diperbarui',
    sortName: 'Nama A–Z',
    sortProgress: 'Progres tertinggi',
    refresh: 'Muat ulang',
    showingCount: (shown: number, total: number) =>
      shown === total ? `${total} proyek` : `${shown} dari ${total} proyek`,
    roleSuperadmin: 'Superadmin',
    roleAdmin: 'Admin',
    roleDeveloper: 'Developer',
    roleViewer: 'Viewer',
    updatedAt: 'Diperbarui',
    releasePrefix: 'Rilis',
    releaseRev: 'revisi',
    releaseDraft: 'Versi awal 1.0.0 · belum deploy',
    cardsLabel: 'kartu',
    doneLabel: 'selesai',
    openBoard: 'Buka papan',
    quickMembers: 'Anggota',
    quickDocs: 'Dokumen',
    quickOps: 'QA & Ops',
    editNameTitle: 'Ubah nama proyek',
    deleteTitle: 'Hapus proyek',
    newNameLabel: 'Nama proyek baru',
    saveName: 'Simpan',
    cancelEdit: 'Batal',
    emptyTitle: 'Belum ada proyek di workspace ini',
    emptyDesc:
      'Buat proyek pertama Anda melalui kolom di atas, atau buka tautan undangan dari pemilik proyek.',
    emptyCta: 'Buat proyek pertama',
    filteredEmptyTitle: 'Tidak ada proyek yang cocok',
    filteredEmptyDesc:
      'Ubah kata kunci pencarian atau pilih filter peran lain untuk menampilkan proyek.',
    resetFilters: 'Reset filter',
    deleteModalTitle: 'Hapus proyek secara permanen?',
    deleteModalDesc: 'Semua kartu, histori, dan keanggotaan pada proyek ini akan dihapus.',
    deleteConfirmText: (name: string) =>
      `Anda akan menghapus proyek "${name}". Tindakan ini tidak dapat dibatalkan.`,
    deleteCancel: 'Batal',
    deleteConfirm: 'Ya, hapus proyek',
    tasksTitle: 'Tugas Lintas Proyek',
    tasksSubtitle:
      'Lihat seluruh kartu aktif atau yang ditugaskan kepada Anda di semua proyek tanpa membuka board satu per satu.',
    tasksScopeMine: 'Ditugaskan ke saya',
    tasksScopeAll: 'Semua tugas aktif',
    tasksFilterProject: 'Semua proyek',
    tasksSearchPlaceholder: 'Cari judul tugas atau epic...',
    tasksOpenBoard: 'Buka di Papan',
    tasksNoDate: 'Tanpa tanggal',
    tasksEmptyMine: 'Belum ada kartu yang di-assign ke nama akun Anda.',
    tasksEmptyAll: 'Belum ada kartu aktif di proyek mana pun.',
    inboxTitle: 'Inbox Notifikasi',
    inboxSubtitle:
      'Mention, penugasan kartu, pembaruan bug, dan aktivitas proyek yang ditujukan ke akun Anda.',
    inboxMarkAll: 'Tandai semua dibaca',
    inboxUnreadOnly: 'Belum dibaca saja',
    inboxEmpty: 'Inbox bersih — belum ada notifikasi baru.',
    inboxMarkRead: 'Tandai dibaca',
    inboxOpenProject: 'Buka papan',
    activityTitle: 'Aktivitas Tim Lintas Proyek',
    activitySubtitle:
      'Jejak terbaru perpindahan kartu, pembaruan status, dan kolaborasi anggota di seluruh workspace.',
    activityEmpty: 'Belum ada riwayat aktivitas di proyek Anda.',
    toolsTitle: 'CLI Developer, Pintasan & Panduan Peran',
    toolsSubtitle:
      'Pusat rujukan cepat untuk tim IT (CLI & VS Code) maupun tim non-IT (PM, BA, QA, Stakeholder).',
    cliCardTitle: 'FlowBoard CLI & Sinkronisasi VS Code',
    cliCardDesc:
      'Tarik dan dorong snapshot papan langsung dari terminal atau ekstensi editor Anda.',
    copyBtn: 'Salin',
    copiedBtn: 'Tersalin',
    shortcutsTitle: 'Pintasan Keyboard di Papan Kanban',
    roleGuideTitle: 'Peta Fitur per Peran Tim',
    roleGuideItems: [
      {
        role: 'Product Manager & Business Analyst',
        desc: 'Susun BRD/User Story di Dokumen, visualisasikan hierarki Epic ke Task di Pohon Fitur, dan pantau progres KPI lintas proyek.',
      },
      {
        role: 'QA Engineer & Tester',
        desc: 'Kelola Test Case terstruktur, impor CSV/XLSX dari Excel, jalankan Test Run, dan verifikasi perbaikan bug langsung di kartu.',
      },
      {
        role: 'Frontend, Backend & DevOps',
        desc: 'Gunakan Lensa Teknis IT + Cmd/Ctrl+K di papan, sinkronkan commit/PR lewat webhook Git, dan catat rilis/environment di Operasi.',
      },
      {
        role: 'Stakeholder & Viewer',
        desc: 'Pantau progres kalender/linimasa dan baca dokumen status "Dibagikan" tanpa khawatir mengubah data tim secara tidak sengaja.',
      },
    ],
    shortcutItems: [
      { keys: 'Ctrl / ⌘ + K', desc: 'Buka Command Palette untuk cari item atau lompat modul' },
      { keys: 'Drag & Drop', desc: 'Pindahkan kartu antar kolom dengan validasi batas WIP otomatis' },
      { keys: 'Esc', desc: 'Tutup modal, drawer histori, atau panel perintah aktif' },
    ],
    errNeon: 'Neon belum dikonfigurasi. Isi NEXT_PUBLIC_NEON_URL.',
    errInvalidServer: (status: number) =>
      `Server mengembalikan respons tidak valid (HTTP ${status}).`,
    errLoadProjects: 'Gagal memuat daftar proyek.',
    errCreateProject: 'Gagal membuat proyek baru.',
    errUpdateName: 'Nama proyek gagal diperbarui.',
    errDeleteProject: 'Proyek gagal dihapus.',
    footerHint: 'Pilih proyek untuk membuka papan Kanban, dokumen, atau pengaturan anggota.',
    omnisearchPh: 'Cari kartu, test case, dokumen BRD, diagram, atau commit di semua proyek…',
    omnisearchSearching: 'Mencari lintas workspace…',
    omnisearchEmpty: 'Tidak ditemukan item yang cocok di semua proyek Anda.',
    omnisearchKind: {
      item: 'Kartu',
      test_case: 'Test Case QA',
      document: 'Dokumen',
      diagram: 'Diagram',
      git: 'Git Event',
    } as Record<string, string>,
    secTitle: 'Keamanan Akun, Token API & Kesehatan Sistem',
    secSubtitle:
      'Kelola Personal Access Token (PAT) dengan scope terbatas untuk CLI/CI-CD, ekspor audit log kepatuhan, dan periksa kesiapan migrasi database.',
    patTitle: 'Personal Access Tokens (Scoped PAT)',
    patDesc: 'Token ini menggantikan sandi akun untuk sinkronisasi CLI, GitHub Actions, atau runner QA API.',
    patNamePh: 'Nama token (mis. CI QA Runner / Laptop Dev)',
    patExpiryLabel: 'Masa berlaku',
    patExpiry30: '30 hari',
    patExpiry90: '90 hari',
    patExpiry365: '365 hari',
    patExpiryNever: 'Tanpa kadaluarsa',
    patCreateBtn: 'Buat PAT Baru',
    patOnceWarning: 'Salin token di bawah ini sekarang — demi keamanan, nilai token penuh hanya ditampilkan sekali ini saja:',
    patRevoke: 'Cabut',
    patRevoked: 'Dicabut',
    patEmpty: 'Belum ada Personal Access Token aktif.',
    patExpires: 'Kadaluarsa',
    patCreated: 'Dibuat',
    auditTitle: 'Ekspor Jejak Audit (Compliance & SOC2)',
    auditDesc: 'Unduh rekaman aktivitas terenkripsi (perubahan peran, rilis, PAT, dan webhook) untuk proyek aktif atau riwayat akun Anda.',
    auditCsvBtn: 'Unduh Audit CSV',
    auditJsonBtn: 'Unduh Audit JSON',
    healthTitle: 'Diagnostik Migrasi & Integrasi Server',
    healthDesc: 'Status tabel Neon PostgreSQL (001–012) dan integrasi environment server secara real-time.',
    healthRefresh: 'Pindai Ulang',
    healthDbOk: 'Database Neon Terhubung',
    healthMigrationsOk: 'Semua migrasi (001–012) siap',
    healthMigrationsPending: 'Ada tabel migrasi yang belum dijalankan',
    healthReady: 'Siap',
    healthNotSet: 'Belum diatur',
    localBadge: 'Mode Lokal',
    installDesktopBtn: 'Desktop & WiFi',
    offlineCacheNotice: 'Menampilkan cache offline workspace karena server tidak terjangkau.',
  },
  en: {
    workspaceBrand: 'FlowBoard Workspace',
    accountLabel: 'Signed-in account',
    groupWorkspace: 'Workspace',
    groupProject: 'Active Project',
    groupSupport: 'Tools & Guides',
    navOverview: 'Project Overview',
    navMyTasks: 'Cross-Project Tasks',
    navInbox: 'Notification Inbox',
    navActivity: 'Team Activity',
    navTools: 'CLI, Shortcuts & Guides',
    navSecurity: 'Security, PAT & System',
    navSuperadmin: 'System Admin',
    selectActiveProject: 'Select active project',
    projBoard: 'Kanban Board',
    projOps: 'Ops & QA',
    projTools: 'Workflows & Rules',
    projDocs: 'Docs & Git',
    projDiagrams: 'Flow Diagrams',
    projSchema: 'DB Schema (ERD)',
    projMembers: 'Members & Roles',
    projIntake: 'Intake & UAT Form',
    projImport: 'Import CSV',
    noQuickProjects: 'Create a project to unlock module shortcuts.',
    scopedHint: 'Shows projects you own or workspaces shared with your email.',
    signOut: 'Sign out',
    openMenu: 'Open navigation',
    closeMenu: 'Close navigation',
    breadcrumbRoot: 'FlowBoard',
    breadcrumbMap: {
      overview: 'Workspace Overview',
      tasks: 'Cross-Project Tasks',
      inbox: 'Notification Inbox',
      activity: 'Team Activity',
      tools: 'CLI, Shortcuts & Guides',
      security: 'Security, PAT & System',
    },
    pageTitle: 'Your workspace',
    pageSubtitle:
      'Monitor project backlogs, completion progress, and jump straight into any team module.',
    createPlaceholder: 'New project name...',
    templateLabel: 'Project template',
    templateBlank: 'Template: Blank Board',
    templateScrum: 'Template: Scrum Software (IT + QA)',
    templateQa: 'Template: QA Regression & UAT',
    templateLaunch: 'Template: Product Launch & BA',
    createButton: 'Create project',
    portfolioHealthy: 'Portfolio Health: All due dates on track — 0 overdue cards across your projects.',
    portfolioAttention: (count: number) =>
      `Portfolio SLA Alert: ${count} cards are past their due date across your projects.`,
    portfolioViewOverdue: 'Review Active Tasks',
    kpiProjects: 'Total projects',
    kpiCards: 'Total cards',
    kpiActive: 'Active cards',
    kpiProgress: 'Completion rate',
    filterAll: 'All',
    filterAdmin: 'Admin',
    filterDeveloper: 'Developer',
    filterViewer: 'Viewer',
    searchPlaceholder: 'Search project name or key...',
    clearSearch: 'Clear search',
    sortLabel: 'Sort',
    sortUpdated: 'Recently updated',
    sortName: 'Name A–Z',
    sortProgress: 'Highest progress',
    refresh: 'Refresh',
    showingCount: (shown: number, total: number) =>
      shown === total ? `${total} projects` : `${shown} of ${total} projects`,
    roleSuperadmin: 'Superadmin',
    roleAdmin: 'Admin',
    roleDeveloper: 'Developer',
    roleViewer: 'Viewer',
    updatedAt: 'Updated',
    releasePrefix: 'Release',
    releaseRev: 'rev',
    releaseDraft: 'Initial v1.0.0 · not deployed',
    cardsLabel: 'cards',
    doneLabel: 'done',
    openBoard: 'Open board',
    quickMembers: 'Members',
    quickDocs: 'Docs',
    quickOps: 'QA & Ops',
    editNameTitle: 'Rename project',
    deleteTitle: 'Delete project',
    newNameLabel: 'New project name',
    saveName: 'Save',
    cancelEdit: 'Cancel',
    emptyTitle: 'No projects in your workspace yet',
    emptyDesc:
      'Create your first project above, or open an invitation link shared by a project owner.',
    emptyCta: 'Create first project',
    filteredEmptyTitle: 'No matching projects found',
    filteredEmptyDesc:
      'Try another search query or clear the active role filter to see your projects.',
    resetFilters: 'Reset filters',
    deleteModalTitle: 'Permanently delete project?',
    deleteModalDesc: 'All cards, activity history, and project memberships will be removed.',
    deleteConfirmText: (name: string) =>
      `You are about to delete "${name}". This action cannot be undone.`,
    deleteCancel: 'Cancel',
    deleteConfirm: 'Delete project',
    tasksTitle: 'Cross-Project Tasks',
    tasksSubtitle:
      'Inspect all active cards or items assigned to you across every project without opening boards one by one.',
    tasksScopeMine: 'Assigned to me',
    tasksScopeAll: 'All active tasks',
    tasksFilterProject: 'All projects',
    tasksSearchPlaceholder: 'Search task title or epic...',
    tasksOpenBoard: 'Open in Board',
    tasksNoDate: 'No date',
    tasksEmptyMine: 'No cards are currently assigned to your account name.',
    tasksEmptyAll: 'No active cards found across your projects yet.',
    inboxTitle: 'Notification Inbox',
    inboxSubtitle:
      'Mentions, card assignments, bug workflow updates, and project alerts across your workspace.',
    inboxMarkAll: 'Mark all read',
    inboxUnreadOnly: 'Unread only',
    inboxEmpty: 'Inbox clear — no notifications yet.',
    inboxMarkRead: 'Mark read',
    inboxOpenProject: 'Open board',
    activityTitle: 'Cross-Project Team Activity',
    activitySubtitle:
      'Recent card moves, creations, and collaboration events aggregated across your workspace.',
    activityEmpty: 'No activity recorded across your projects yet.',
    toolsTitle: 'Developer CLI, Shortcuts & Role Guides',
    toolsSubtitle:
      'Quick reference for engineering teams (CLI & VS Code) and cross-functional roles (PM, BA, QA, Stakeholders).',
    cliCardTitle: 'FlowBoard CLI & VS Code Sync',
    cliCardDesc:
      'Pull and push board snapshots straight from your terminal or editor extension.',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    shortcutsTitle: 'Kanban Board Keyboard Shortcuts',
    roleGuideTitle: 'Role-Based Feature Map',
    roleGuideItems: [
      {
        role: 'Product Manager & Business Analyst',
        desc: 'Author BRDs & User Stories in Docs, browse Epic-to-Task trees in Workflows, and track cross-project KPIs.',
      },
      {
        role: 'QA Engineer & Tester',
        desc: 'Manage structured Test Cases, import CSV/XLSX sheets, execute Test Runs, and verify bug fixes directly on cards.',
      },
      {
        role: 'Frontend, Backend & DevOps',
        desc: 'Use the Engineering IT lens + Cmd/Ctrl+K on boards, link GitHub/GitLab webhooks, and manage releases & environments.',
      },
      {
        role: 'Stakeholder & Viewer',
        desc: 'Track calendar/timeline progress and read shared project documents safely in read-only mode.',
      },
    ],
    shortcutItems: [
      { keys: 'Ctrl / ⌘ + K', desc: 'Open Command Palette to search items or jump to modules' },
      { keys: 'Drag & Drop', desc: 'Move cards across columns with automatic WIP limit checks' },
      { keys: 'Esc', desc: 'Close active modals, drawers, or command palette' },
    ],
    errNeon: 'Neon is not configured. Set NEXT_PUBLIC_NEON_URL.',
    errInvalidServer: (status: number) =>
      `Server returned an invalid response (HTTP ${status}).`,
    errLoadProjects: 'Failed to load projects.',
    errCreateProject: 'Failed to create project.',
    errUpdateName: 'Failed to update project name.',
    errDeleteProject: 'Failed to delete project.',
    footerHint: 'Select a project to open its Kanban board, docs, or team settings.',
    omnisearchPh: 'Search cards, QA test cases, docs, diagrams, or Git commits across all projects…',
    omnisearchSearching: 'Searching workspace…',
    omnisearchEmpty: 'No matching items found across your projects.',
    omnisearchKind: {
      item: 'Card',
      test_case: 'QA Test Case',
      document: 'Document',
      diagram: 'Diagram',
      git: 'Git Event',
    } as Record<string, string>,
    secTitle: 'Account Security, API Tokens & System Health',
    secSubtitle:
      'Issue scoped Personal Access Tokens (PATs) for CLI & CI pipelines, export compliance audit logs, and inspect live server & migration health.',
    patTitle: 'Personal Access Tokens (Scoped PAT)',
    patDesc: 'Use scoped tokens instead of passwords for FlowBoard CLI, CI/CD, and automated QA runners.',
    patNamePh: 'Token label (e.g. QA CI Runner / Dev Laptop)',
    patExpiryLabel: 'Expiration',
    patExpiry30: '30 days',
    patExpiry90: '90 days',
    patExpiry365: '365 days',
    patExpiryNever: 'No expiration',
    patCreateBtn: 'Create PAT',
    patOnceWarning: 'Copy your token below now — for security, the plaintext secret is shown only once:',
    patRevoke: 'Revoke',
    patRevoked: 'Revoked',
    patEmpty: 'No Personal Access Tokens issued yet.',
    patExpires: 'Expires',
    patCreated: 'Created',
    auditTitle: 'Compliance Audit Log Export',
    auditDesc: 'Download immutable audit events (role changes, releases, tokens, and webhooks) for your active project or personal history.',
    auditCsvBtn: 'Export Audit CSV',
    auditJsonBtn: 'Export Audit JSON',
    healthTitle: 'Migration & Integration Diagnostics',
    healthDesc: 'Live Neon PostgreSQL schema readiness (001–012) and configured server integrations.',
    healthRefresh: 'Re-check',
    healthDbOk: 'Neon Database Connected',
    healthMigrationsOk: 'All migrations (001–012) ready',
    healthMigrationsPending: 'Some database migrations are pending',
    healthReady: 'Ready',
    healthNotSet: 'Not set',
    localBadge: 'Local Mode',
    installDesktopBtn: 'Desktop & WiFi',
    offlineCacheNotice: 'Showing offline cached workspace because the server is unreachable.',
  },
} as const;

export default function DashboardPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const createInputRef = useRef<HTMLInputElement>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [email, setEmail] = useState('');
  const [accountRole, setAccountRole] = useState<'superadmin' | 'user'>('user');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [selectedSidebarProject, setSelectedSidebarProject] = useState('');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');

  // Cross-project Tasks state
  const [taskScope, setTaskScope] = useState<'all' | 'mine'>('all');
  const [taskProjectFilter, setTaskProjectFilter] = useState('all');
  const [taskSearch, setTaskSearch] = useState('');

  // Inbox state
  const [inboxUnreadOnly, setInboxUnreadOnly] = useState(false);

  // Tools clipboard feedback
  const [copiedCmd, setCopiedCmd] = useState('');

  // Global cross-project Omnisearch state
  const [omniQuery, setOmniQuery] = useState('');
  const [omniResults, setOmniResults] = useState<
    Array<{
      kind: string;
      id: string;
      projectKey: string;
      projectName: string;
      key?: string;
      title: string;
      subtitle: string;
      href: string;
    }>
  >([]);
  const [omniLoading, setOmniLoading] = useState(false);

  const [editingProjectKey, setEditingProjectKey] = useState<string | null>(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  const [savingProjectKey, setSavingProjectKey] = useState<string | null>(null);
  const [pendingDeleteProject, setPendingDeleteProject] = useState<Project | null>(null);
  const [projectTemplate, setProjectTemplate] = useState<ProjectTemplate>('blank');
  const [tokens, setTokens] = useState<PatTokenRow[]>([]);
  const [tokensLoading, setTokensLoading] = useState(false);
  const [tokenName, setTokenName] = useState('');
  const [tokenScopes, setTokenScopes] = useState<string[]>(['board:read', 'cli:sync']);
  const [tokenExpiryDays, setTokenExpiryDays] = useState('90');
  const [newPlainToken, setNewPlainToken] = useState('');
  const [systemHealth, setSystemHealth] = useState<SystemHealthState | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [exportingAudit, setExportingAudit] = useState<'csv' | 'json' | null>(null);
  const [todayIso, setTodayIso] = useState('');
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [isDownloadLocalOpen, setIsDownloadLocalOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    await hydrateLocalStoreFromDesktop();
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const localActive =
      shouldUseLocalWorkspace(typeof window !== 'undefined' ? window.location.search : '') ||
      !neon ||
      !isNeonConfigured;
    if (!localActive && params?.get('local') === '1' && typeof window !== 'undefined') {
      params.delete('local');
      const cleaned = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}`);
    }

    if (localActive) {
      setIsLocalMode(true);
      let list: Project[] = [];
      try {
        const lanSession = await ensureLanSessionToken();
        setEmail(
          lanSession.me?.displayName
            ? `${lanSession.me.displayName} (${lanSession.me.role})`
            : lang === 'id'
              ? 'lokal@perangkat'
              : 'local@device'
        );
        const res = await fetch('/api/local/workspace', {
          headers: lanAuthHeaders(),
          cache: 'no-store',
        });
        if (res.ok) {
          const body = await res.json();
          if (Array.isArray(body.projects) && body.projects.length > 0) {
            list = body.projects as Project[];
          }
        }
      } catch {
        setEmail(lang === 'id' ? 'lokal@perangkat' : 'local@device');
      }
      if (list.length === 0) {
        list = getBrowserLocalProjects() as unknown as Project[];
      }
      setProjects(list);
      setSelectedSidebarProject((prev) =>
        prev && list.some((p) => p.project_key === prev) ? prev : list[0]?.project_key || ''
      );
      setError('');
      setLoading(false);
      return;
    }

    if (!neon) {
      setError(t.errNeon);
      setLoading(false);
      return;
    }

    try {
      const {
        data: { session },
        error: sessionError,
      } = await neon.auth.getSession();
      if (sessionError || !session) {
        router.replace('/login');
        return;
      }
      setEmail(session.user.email || '');
      localStorage.removeItem('flowboard.pendingRole');
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;

      const [roleRes, projectsRes, notifRes] = await Promise.all([
        fetch('/api/account/role', { headers: { Authorization: authHeader }, cache: 'no-store' }),
        fetch('/api/projects', { headers: { Authorization: authHeader }, cache: 'no-store' }),
        fetch('/api/notifications', { headers: { Authorization: authHeader }, cache: 'no-store' }).catch(
          () => null
        ),
      ]);

      if (roleRes.ok) {
        const roleData = await roleRes.json();
        setAccountRole(roleData.role);
      }

      const result = await projectsRes
        .json()
        .catch(() => ({ error: t.errInvalidServer(projectsRes.status) }));
      if (!projectsRes.ok) {
        setError(result.error || t.errLoadProjects);
      } else {
        const list: Project[] = result.projects || [];
        setProjects(list);
        cacheCloudProjects(list as unknown as LocalProjectRecord[]);
        setSelectedSidebarProject((prev) =>
          prev && list.some((p) => p.project_key === prev)
            ? prev
            : list[0]?.project_key || ''
        );
        setError('');
      }

      if (notifRes && notifRes.ok) {
        const notifBody = await notifRes.json();
        setNotifications(Array.isArray(notifBody.notifications) ? notifBody.notifications : []);
        setUnreadNotifications(Number(notifBody.unread) || 0);
      }
    } catch {
      const cached = listAllCachedAndLocalProjects() as unknown as Project[];
      if (cached.length > 0) {
        setProjects(cached);
        setSelectedSidebarProject((prev) =>
          prev && cached.some((p) => p.project_key === prev) ? prev : cached[0]?.project_key || ''
        );
        setError(t.offlineCacheNotice);
      } else {
        setError(t.errLoadProjects);
      }
    }

    setLoading(false);
  }, [router, t, lang]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTodayIso(new Date().toISOString().slice(0, 10));
      void loadWorkspace();
    }, 0);
    const onModeChange = () => {
      setLoading(true);
      void loadWorkspace();
    };
    window.addEventListener('flowboard:connection-mode-changed', onModeChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('flowboard:connection-mode-changed', onModeChange);
    };
  }, [loadWorkspace]);

  useEffect(() => {
    const q = omniQuery.trim();
    if (q.length < 2) {
      const clearTimer = window.setTimeout(() => {
        setOmniResults([]);
        setOmniLoading(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }
    if (isLocalMode || !neon) {
      const localTimer = window.setTimeout(() => {
        const localHits = searchProjectsLocally(projects as unknown as LocalProjectRecord[], q).map((item) => ({
          ...item,
          href: `${item.href}&local=1`,
        }));
        setOmniResults(localHits);
        setOmniLoading(false);
      }, 80);
      return () => window.clearTimeout(localTimer);
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setOmniLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          headers: { Authorization: `Bearer ${await neon!.auth.getJWTToken(false)}` },
          cache: 'no-store',
        });
        if (res.ok && !cancelled) {
          const body = await res.json();
          setOmniResults(Array.isArray(body.results) ? body.results : []);
        }
      } catch {
        // Fallback to cached local search when offline
        if (!cancelled) {
          setOmniResults(searchProjectsLocally(projects as unknown as LocalProjectRecord[], q));
        }
      } finally {
        if (!cancelled) setOmniLoading(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [omniQuery, isLocalMode, projects]);

  const loadSecurityData = useCallback(async () => {
    if (!neon) return;
    setTokensLoading(true);
    setHealthLoading(true);
    try {
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;
      const [tokRes, healthRes] = await Promise.all([
        fetch('/api/tokens', { headers: { Authorization: authHeader }, cache: 'no-store' }),
        fetch('/api/system-health', { headers: { Authorization: authHeader }, cache: 'no-store' }),
      ]);
      if (tokRes.ok) {
        const tokBody = await tokRes.json();
        setTokens(Array.isArray(tokBody.tokens) ? tokBody.tokens : []);
      }
      if (healthRes.ok) {
        const healthBody = await healthRes.json();
        setSystemHealth(healthBody);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setTokensLoading(false);
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection !== 'security') return;
    const timer = window.setTimeout(() => {
      void loadSecurityData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeSection, loadSecurityData]);

  const createPat = async (event: FormEvent) => {
    event.preventDefault();
    if (!neon || !tokenName.trim() || !tokenScopes.length) return;
    setError('');
    setNewPlainToken('');
    setTokensLoading(true);
    try {
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;
      const res = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader },
        body: JSON.stringify({
          name: tokenName.trim(),
          scopes: tokenScopes,
          expiresDays: tokenExpiryDays === 'never' ? 0 : Number(tokenExpiryDays),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Gagal membuat PAT.');
      setTokenName('');
      if (body.plaintextToken) setNewPlainToken(String(body.plaintextToken));
      await loadSecurityData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat PAT.');
      setTokensLoading(false);
    }
  };

  const revokePat = async (id: string) => {
    if (!neon) return;
    setError('');
    try {
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;
      const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || 'Gagal mencabut token.');
      }
      await loadSecurityData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mencabut token.');
    }
  };

  const downloadAuditExport = async (format: 'csv' | 'json') => {
    if (!neon) return;
    setExportingAudit(format);
    setError('');
    try {
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;
      const projParam = selectedSidebarProject
        ? `&project=${encodeURIComponent(selectedSidebarProject)}`
        : '';
      const res = await fetch(`/api/audit-export?format=${format}${projParam}`, {
        headers: { Authorization: authHeader },
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Gagal mengekspor audit log.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `flowboard-audit-${selectedSidebarProject || 'personal'}.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengekspor audit log.');
    } finally {
      setExportingAudit(null);
    }
  };

  const markNotificationsRead = async (id?: number) => {
    if (!neon) return;
    try {
      const authHeader = `Bearer ${await neon.auth.getJWTToken(false)}`;
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader },
        body: JSON.stringify(id ? { id } : { markAllRead: true }),
      });
      const notifRes = await fetch('/api/notifications', {
        headers: { Authorization: authHeader },
        cache: 'no-store',
      });
      if (notifRes.ok) {
        const body = await notifRes.json();
        setNotifications(Array.isArray(body.notifications) ? body.notifications : []);
        setUnreadNotifications(Number(body.unread) || 0);
      }
    } catch {
      // Ignore transient notification update errors
    }
  };

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError('');
    try {
      if (isLocalMode || !neon) {
        let created: LocalProjectRecord | null = null;
        try {
          const res = await fetch('/api/local/workspace', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
            body: JSON.stringify({ name: name.trim(), template: projectTemplate }),
          });
          if (res.status === 403) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || t.errCreateProject);
          }
          if (res.ok) {
            const body = await res.json();
            created = body.project as LocalProjectRecord;
          }
        } catch (err) {
          if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
            throw err;
          }
        }
        if (!created) {
          created = createBrowserLocalProject(name.trim());
        } else {
          upsertBrowserLocalProject(created);
        }
        router.push(`/board?project=${encodeURIComponent(created.project_key)}&local=1`);
        return;
      }

      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ name, template: projectTemplate }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errCreateProject);
      router.push(`/board?project=${encodeURIComponent(result.project.project_key)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errCreateProject);
    } finally {
      setCreating(false);
    }
  };

  const saveProjectName = async (event: FormEvent, projectKey: string) => {
    event.preventDefault();
    if (!editingProjectName.trim()) return;
    setSavingProjectKey(projectKey);
    setError('');
    try {
      if (isLocalMode || !neon) {
        const cleanName = editingProjectName.trim();
        try {
          const res = await fetch('/api/local/workspace', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
            body: JSON.stringify({ projectKey, name: cleanName }),
          });
          if (res.status === 403) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || t.errUpdateName);
          }
        } catch (err) {
          if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
            throw err;
          }
        }
        setProjects((items) =>
          items.map((item) => {
            if (item.project_key !== projectKey) return item;
            const next = { ...item, name: cleanName, updated_at: new Date().toISOString() };
            upsertBrowserLocalProject(next as unknown as LocalProjectRecord);
            return next;
          })
        );
        setEditingProjectKey(null);
        return;
      }

      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch('/api/projects', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ projectKey, name: editingProjectName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errUpdateName);
      setProjects((items) =>
        items.map((item) =>
          item.project_key === projectKey ? { ...item, name: result.project.name } : item
        )
      );
      setEditingProjectKey(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errUpdateName);
    } finally {
      setSavingProjectKey(null);
    }
  };

  const confirmDeleteProject = async () => {
    if (!pendingDeleteProject) return;
    const target = pendingDeleteProject;
    setSavingProjectKey(target.project_key);
    setError('');
    try {
      if (isLocalMode || !neon) {
        try {
          const res = await fetch('/api/local/workspace', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
            body: JSON.stringify({ projectKey: target.project_key }),
          });
          if (res.status === 403) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || t.errDeleteProject);
          }
        } catch (err) {
          if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
            throw err;
          }
        }
        deleteBrowserLocalProject(target.project_key);
        setProjects((items) => items.filter((item) => item.project_key !== target.project_key));
        setPendingDeleteProject(null);
        return;
      }

      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch('/api/projects', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ projectKey: target.project_key }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errDeleteProject);
      setProjects((items) =>
        items.filter((item) => item.project_key !== target.project_key)
      );
      setPendingDeleteProject(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errDeleteProject);
    } finally {
      setSavingProjectKey(null);
    }
  };

  const logout = async () => {
    await neon?.auth.signOut().catch(() => undefined);
    router.replace('/login');
  };

  const isCardComplete = useCallback((card: { columnId?: string }, project: Project) => {
    const column = project.data?.columns?.find((item) => item.id === card.columnId);
    return /done|complete|selesai/i.test(`${column?.name || ''} ${card.columnId || ''}`);
  }, []);

  const allCards = useMemo(
    () => projects.flatMap((project) => (project.data?.cards || []).filter((c) => !c.archived)),
    [projects]
  );

  const doneCount = useMemo(
    () =>
      projects.reduce(
        (count, project) =>
          count +
          (project.data?.cards || []).filter((card) => !card.archived && isCardComplete(card, project))
            .length,
        0
      ),
    [projects, isCardComplete]
  );

  const activeCount = allCards.length - doneCount;
  const percent = allCards.length ? Math.round((doneCount / allCards.length) * 100) : 0;
  const overdueCount = useMemo(() => {
    if (!todayIso) return 0;
    return projects.reduce(
      (count, project) =>
        count +
        (project.data?.cards || []).filter(
          (card) => !card.archived && !isCardComplete(card, project) && card.dueDate && card.dueDate < todayIso
        ).length,
      0
    );
  }, [projects, isCardComplete, todayIso]);
  const accountHandle = (email.split('@')[0] || 'User').toLowerCase();
  const initials = (email.split('@')[0] || 'FB').slice(0, 2).toUpperCase();
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const roleCounts = useMemo(() => {
    return {
      all: projects.length,
      admin: projects.filter((p) => p.role === 'admin' || p.role === 'superadmin').length,
      developer: projects.filter((p) => p.role === 'developer').length,
      viewer: projects.filter((p) => p.role === 'viewer').length,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((project) => {
      const matchesRole =
        roleFilter === 'all' ||
        (roleFilter === 'admin'
          ? project.role === 'admin' || project.role === 'superadmin'
          : project.role === roleFilter);
      const matchesSearch =
        !q ||
        project.name.toLowerCase().includes(q) ||
        project.project_key.toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name, locale);
      }
      if (sortBy === 'progress') {
        const aCards = (a.data?.cards || []).filter((c) => !c.archived);
        const bCards = (b.data?.cards || []).filter((c) => !c.archived);
        const aRatio = aCards.length
          ? aCards.filter((c) => isCardComplete(c, a)).length / aCards.length
          : 0;
        const bRatio = bCards.length
          ? bCards.filter((c) => isCardComplete(c, b)).length / bCards.length
          : 0;
        return bRatio - aRatio;
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [projects, roleFilter, searchQuery, sortBy, locale, isCardComplete]);

  // Cross-project tasks list
  const crossProjectTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    const items: Array<{
      projectKey: string;
      projectName: string;
      columnName: string;
      columnColor: string;
      card: DashboardCard;
    }> = [];

    for (const proj of projects) {
      if (taskProjectFilter !== 'all' && proj.project_key !== taskProjectFilter) continue;
      const colMap = new Map((proj.data?.columns || []).map((c) => [c.id, c]));
      for (const card of proj.data?.cards || []) {
        if (card.archived || isCardComplete(card, proj)) continue;
        if (taskScope === 'mine') {
          const assigneeName = (card.assignee?.name || '').toLowerCase();
          if (!assigneeName || !assigneeName.includes(accountHandle)) continue;
        }
        if (
          q &&
          !(card.title || '').toLowerCase().includes(q) &&
          !(card.epic || '').toLowerCase().includes(q)
        ) {
          continue;
        }
        const col = colMap.get(card.columnId || '');
        items.push({
          projectKey: proj.project_key,
          projectName: proj.name,
          columnName: col?.name || card.columnId || 'Backlog',
          columnColor: col?.color || '#64748B',
          card,
        });
      }
    }

    const weight: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3, none: 4 };
    return items.sort(
      (a, b) =>
        (weight[a.card.priority || 'medium'] ?? 2) -
        (weight[b.card.priority || 'medium'] ?? 2)
    );
  }, [projects, taskProjectFilter, taskScope, taskSearch, accountHandle, isCardComplete]);

  // Cross-project activity list
  const crossProjectActivity = useMemo(() => {
    const events: Array<{
      projectKey: string;
      projectName: string;
      item: DashboardHistory;
    }> = [];
    for (const proj of projects) {
      for (const entry of proj.data?.history || []) {
        events.push({
          projectKey: proj.project_key,
          projectName: proj.name,
          item: entry,
        });
      }
    }
    return events
      .sort(
        (a, b) =>
          new Date(b.item.timestamp || 0).getTime() -
          new Date(a.item.timestamp || 0).getTime()
      )
      .slice(0, 60);
  }, [projects]);

  const activeProject = useMemo(
    () => projects.find((p) => p.project_key === selectedSidebarProject) || projects[0],
    [projects, selectedSidebarProject]
  );

  const canManageActiveProject =
    activeProject?.role === 'admin' || activeProject?.role === 'superadmin';

  const roleLabel = (role: ProjectRole) => {
    if (role === 'superadmin') return t.roleSuperadmin;
    if (role === 'admin') return t.roleAdmin;
    if (role === 'developer') return t.roleDeveloper;
    return t.roleViewer;
  };

  const copyCommand = (cmd: string) => {
    void navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    window.setTimeout(() => setCopiedCmd(''), 1800);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#111827]">
      <div className="overflow-y-auto">
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5 dark:border-slate-800">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <FlowBoardIcon size={28} />
            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white">
              flowboard
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label={t.closeMenu}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Group 1: Workspace Level Views */}
        <div className="px-3 pt-4">
          <p className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">
            {t.groupWorkspace}
          </p>
          <nav className="space-y-0.5 text-xs">
            {(
              [
                ['overview', t.navOverview, Layers, null],
                ['tasks', t.navMyTasks, CheckSquare, crossProjectTasks.length],
                ['inbox', t.navInbox, Bell, unreadNotifications],
                ['activity', t.navActivity, Clock, null],
              ] as const
            ).map(([key, label, Icon, badge]) => {
              const active = activeSection === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveSection(key);
                    setIsMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                    active
                      ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {badge !== null && badge > 0 && (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        key === 'inbox'
                          ? 'bg-rose-600 text-white'
                          : active
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Group 2: Active Project Module Shortcuts */}
        <div className="mt-5 border-t border-slate-100 px-3 pt-4 dark:border-slate-800">
          <p className="px-3 pb-2 text-[11px] font-semibold text-slate-400">
            {t.groupProject}
          </p>
          {activeProject ? (
            <>
              <div className="px-2 pb-2">
                <select
                  aria-label={t.selectActiveProject}
                  value={activeProject.project_key}
                  onChange={(e) => setSelectedSidebarProject(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {projects.map((p) => (
                    <option key={p.project_key} value={p.project_key}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <nav className="space-y-0.5 text-xs">
                {[
                  {
                    href: `/board?project=${encodeURIComponent(activeProject.project_key)}${isLocalMode ? '&local=1' : ''}`,
                    label: t.projBoard,
                    Icon: Kanban,
                  },
                  {
                    href: `/operations?project=${encodeURIComponent(activeProject.project_key)}`,
                    label: t.projOps,
                    Icon: Layers,
                  },
                  {
                    href: `/project-content?project=${encodeURIComponent(activeProject.project_key)}&tab=document`,
                    label: t.projDocs,
                    Icon: FileText,
                  },
                  {
                    href: `/project-content?project=${encodeURIComponent(activeProject.project_key)}&tab=diagram`,
                    label: t.projDiagrams,
                    Icon: Network,
                  },
                  {
                    href: `/project-content?project=${encodeURIComponent(activeProject.project_key)}&tab=schema`,
                    label: t.projSchema,
                    Icon: Database,
                  },
                  {
                    href: `/project-tools?project=${encodeURIComponent(activeProject.project_key)}`,
                    label: t.projTools,
                    Icon: GitMerge,
                  },
                  ...(canManageActiveProject
                    ? [
                        {
                          href: `/project-members?project=${encodeURIComponent(activeProject.project_key)}`,
                          label: t.projMembers,
                          Icon: UsersRound,
                        },
                      ]
                    : []),
                  {
                    href: `/intake?project=${encodeURIComponent(activeProject.project_key)}${isLocalMode ? '&local=1' : ''}`,
                    label: t.projIntake,
                    Icon: CheckSquare,
                  },
                  {
                    href: `/import?project=${encodeURIComponent(activeProject.project_key)}`,
                    label: t.projImport,
                    Icon: FileUp,
                  },
                ].map(({ href, label, Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setIsMobileNavOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">{label}</span>
                  </Link>
                ))}
              </nav>
            </>
          ) : (
            <p className="px-3 text-xs leading-relaxed text-slate-400">
              {t.noQuickProjects}
            </p>
          )}
        </div>

        {/* Group 3: Support & Admin */}
        <div className="mt-5 border-t border-slate-100 px-3 pt-4 pb-4 dark:border-slate-800">
          <p className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">
            {t.groupSupport}
          </p>
          <nav className="space-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveSection('tools');
                setIsMobileNavOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                activeSection === 'tools'
                  ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <BookOpen
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'tools' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{t.navTools}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('security');
                setIsMobileNavOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                activeSection === 'security'
                  ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <KeyRound
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'security' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{t.navSecurity}</span>
            </button>

            <Link
              href={isLocalMode ? '/docs?local=1' : '/docs'}
              onClick={() => setIsMobileNavOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate">{lang === 'id' ? 'Dokumentasi Modul' : 'Module Docs'}</span>
            </Link>

            {accountRole === 'superadmin' && (
              <Link
                href="/superadmin"
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{t.navSuperadmin}</span>
              </Link>
            )}
          </nav>
          <p className="mt-4 px-3 text-[11px] leading-relaxed text-slate-400">
            {t.scopedHint}
          </p>
        </div>
      </div>

      {/* Signed-in User Footer */}
      <div className="flex items-center justify-between gap-2.5 border-t border-slate-200/80 p-4 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-indigo-600">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {email.split('@')[0] || 'User'}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{t.accountLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label={t.signOut}
          title={t.signOut}
          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <main className="flex min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-[#111827]">
        {sidebarContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsMobileNavOpen(false);
          }}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" aria-hidden="true" />
          <aside className="relative z-10 h-full w-[272px] border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8 dark:border-slate-800 dark:bg-[#111827]/95">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(true)}
              aria-label={t.openMenu}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
              <Link
                href="/"
                className="font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                {t.breadcrumbRoot}
              </Link>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {t.breadcrumbMap[activeSection]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <ConnectionModeControl lang={lang} compact />
            <PWAInstallButton lang={lang} compact />
            <button
              type="button"
              onClick={() => setActiveSection('inbox')}
              aria-label={t.navInbox}
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            <ThemeToggle lang={lang} />
            <LanguageToggle lang={lang} onChange={setLang} />
            {accountRole === 'superadmin' && (
              <Link
                href="/superadmin"
                className="hidden whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-500"
              >
                {t.navSuperadmin}
              </Link>
            )}
            <span className="hidden max-w-48 truncate text-xs text-slate-500 md:inline dark:text-slate-400">
              {email}
            </span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-red-950/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <div className="mx-auto w-full max-w-[1400px] px-5 py-7 sm:px-8 sm:py-8">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{error}</span>
            </div>
          )}

          {/* SECTION 1: OVERVIEW & PROJECTS */}
          {activeSection === 'overview' && (
            <>
              <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
                <div className="max-w-2xl">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance dark:text-white">
                    {t.pageTitle}
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {t.pageSubtitle}
                  </p>
                </div>

                <form
                  onSubmit={createProject}
                  className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto"
                >
                  <input
                    ref={createInputRef}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    maxLength={120}
                    placeholder={t.createPlaceholder}
                    aria-label={t.createPlaceholder}
                    className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 sm:w-52 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/50"
                  />
                  <select
                    aria-label={t.templateLabel}
                    value={projectTemplate}
                    onChange={(e) => setProjectTemplate(e.target.value as ProjectTemplate)}
                    className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="blank">{t.templateBlank}</option>
                    <option value="scrum_software">{t.templateScrum}</option>
                    <option value="qa_regression">{t.templateQa}</option>
                    <option value="product_launch">{t.templateLaunch}</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creating || (!isLocalMode && !isNeonConfigured)}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    {creating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>{t.createButton}</span>
                  </button>
                </form>
              </div>

              {/* Cross-Project Global Omnisearch */}
              <div className="mt-6">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={omniQuery}
                    onChange={(e) => setOmniQuery(e.target.value)}
                    placeholder={t.omnisearchPh}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/50"
                  />
                  {omniQuery && (
                    <button
                      type="button"
                      onClick={() => setOmniQuery('')}
                      aria-label={t.clearSearch}
                      className="absolute right-3 top-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {omniQuery.trim().length >= 2 && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
                    {omniLoading ? (
                      <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t.omnisearchSearching}
                      </p>
                    ) : omniResults.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-400">
                        {t.omnisearchEmpty}
                      </p>
                    ) : (
                      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs dark:divide-slate-800">
                        {omniResults.map((item) => (
                          <li key={`${item.kind}:${item.projectKey}:${item.id}`}>
                            <Link
                              href={item.href}
                              className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {item.key ? (
                                    <span className="mr-1.5 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                                      {item.key}
                                    </span>
                                  ) : null}
                                  {item.title}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.projectName} · {item.subtitle}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {t.omnisearchKind[item.kind] || item.kind}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* 4-Column KPI Strip */}
              <div className="mt-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
                {[
                  { label: t.kpiProjects, value: projects.length, Icon: FolderKanban },
                  { label: t.kpiCards, value: allCards.length, Icon: Layers },
                  { label: t.kpiActive, value: activeCount, Icon: CircleDashed },
                  { label: t.kpiProgress, value: `${percent}%`, Icon: BarChart3 },
                ].map(({ label, value, Icon }) => (
                  <div
                    key={label}
                    className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-2xl font-semibold leading-none tabular-nums text-slate-900 dark:text-white">
                        {value}
                      </p>
                      <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">{label}</p>
                    </div>
                  </div>
                ))}
              </div>

              {projects.length > 0 && (
                <div
                  className={`mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
                    overdueCount > 0
                      ? 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-medium tabular-nums">
                    {overdueCount > 0 ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>{overdueCount > 0 ? t.portfolioAttention(overdueCount) : t.portfolioHealthy}</span>
                  </span>
                  {overdueCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('tasks')}
                      className="font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      {t.portfolioViewOverdue} →
                    </button>
                  )}
                </div>
              )}

              {/* Projects Toolbar */}
              <div
                id="projects"
                className="mt-8 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 xl:flex-row xl:items-center dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <div
                    role="tablist"
                    aria-label={t.navOverview}
                    className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {(
                      [
                        ['all', t.filterAll, roleCounts.all],
                        ['admin', t.filterAdmin, roleCounts.admin],
                        ['developer', t.filterDeveloper, roleCounts.developer],
                        ['viewer', t.filterViewer, roleCounts.viewer],
                      ] as const
                    ).map(([key, label, count]) => {
                      const active = roleFilter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setRoleFilter(key)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {t.showingCount(filteredProjects.length, projects.length)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[210px] flex-1 sm:w-64 sm:flex-initial">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      aria-label={t.searchPlaceholder}
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-8 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label={t.clearSearch}
                        className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <label className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                    <span className="sr-only">{t.sortLabel}</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      aria-label={t.sortLabel}
                      className="bg-transparent text-xs font-medium text-slate-800 outline-none dark:text-slate-200"
                    >
                      <option value="updated">{t.sortUpdated}</option>
                      <option value="name">{t.sortName}</option>
                      <option value="progress">{t.sortProgress}</option>
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      void loadWorkspace();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>{t.refresh}</span>
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {[0, 1, 2].map((skeleton) => (
                    <div
                      key={skeleton}
                      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="h-4 w-28 rounded bg-slate-100 dark:bg-slate-800" />
                        <div className="h-4 w-14 rounded bg-slate-100 dark:bg-slate-800" />
                      </div>
                      <div className="mt-4 h-5 w-48 rounded bg-slate-200/80 dark:bg-slate-800" />
                      <div className="mt-2 h-3.5 w-36 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="mt-6 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
                      <div className="mt-5 flex justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                        <div className="h-4 w-24 rounded bg-slate-100 dark:bg-slate-800" />
                        <div className="h-4 w-20 rounded bg-slate-100 dark:bg-slate-800" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProjects.length > 0 ? (
                <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {filteredProjects.map((project) => {
                    const cards = (project.data?.cards || []).filter((c) => !c.archived);
                    const completed = cards.filter((card) =>
                      isCardComplete(card, project)
                    ).length;
                    const ratio = cards.length
                      ? Math.round((completed / cards.length) * 100)
                      : 0;
                    const canManage =
                      project.role === 'admin' || project.role === 'superadmin';
                    const boardHref = `/board?project=${encodeURIComponent(project.project_key)}${
                      isLocalMode ? '&local=1' : ''
                    }`;
                    const pTheme = project.data?.theme;
                    const accentColor = pTheme?.accentColor || '#5B55EA';

                    return (
                      <article
                        key={project.project_key}
                        className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-indigo-500"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-1"
                          style={{ backgroundColor: accentColor }}
                        />
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {roleLabel(project.role)}
                              </span>
                              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                ·
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {project.project_key}
                              </span>
                            </div>

                            {canManage && (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  disabled={savingProjectKey === project.project_key}
                                  onClick={() => {
                                    setEditingProjectKey(project.project_key);
                                    setEditingProjectName(project.name);
                                    setError('');
                                  }}
                                  title={t.editNameTitle}
                                  aria-label={`${t.editNameTitle} ${project.name}`}
                                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={savingProjectKey === project.project_key}
                                  onClick={() => setPendingDeleteProject(project)}
                                  title={t.deleteTitle}
                                  aria-label={`${t.deleteTitle} ${project.name}`}
                                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {editingProjectKey === project.project_key ? (
                            <form
                              onSubmit={(event) =>
                                void saveProjectName(event, project.project_key)
                              }
                              className="mt-4 flex gap-2"
                            >
                              <input
                                autoFocus
                                required
                                maxLength={120}
                                value={editingProjectName}
                                onChange={(event) =>
                                  setEditingProjectName(event.target.value)
                                }
                                aria-label={t.newNameLabel}
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="submit"
                                disabled={savingProjectKey === project.project_key}
                                title={t.saveName}
                                aria-label={t.saveName}
                                className="rounded-lg bg-indigo-600 px-3 py-2 text-white hover:bg-indigo-700 disabled:opacity-50"
                              >
                                {savingProjectKey === project.project_key ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingProjectKey(null)}
                                title={t.cancelEdit}
                                aria-label={t.cancelEdit}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </form>
                          ) : (
                            <Link
                              href={boardHref}
                              className="mt-3 block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              <h2 className="font-display flex items-center gap-2 truncate text-base font-semibold text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                                {pTheme?.icon && <span className="shrink-0">{pTheme.icon}</span>}
                                <span className="truncate">{project.name}</span>
                              </h2>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span className="tabular-nums">
                                  {t.updatedAt}{' '}
                                  {new Date(project.updated_at).toLocaleDateString(locale)}
                                </span>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {project.release_revision > 0
                                    ? `${t.releasePrefix} v${project.release_major}.${project.release_minor}.${project.release_patch} (${t.releaseRev} ${project.release_revision})`
                                    : t.releaseDraft}
                                </span>
                              </div>

                              <div className="mt-5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                                <span className="tabular-nums">
                                  {cards.length} {t.cardsLabel} · {completed} {t.doneLabel}
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {ratio}%
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                                  style={{ width: `${ratio}%` }}
                                />
                              </div>
                            </Link>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                          <Link
                            href={boardHref}
                            className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                          >
                            <span>{t.openBoard}</span>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </Link>

                          <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                            {canManage && (
                              <Link
                                href={`/project-members?project=${encodeURIComponent(project.project_key)}`}
                                className="inline-flex items-center gap-1 transition-colors hover:text-slate-900 dark:hover:text-white"
                              >
                                <UsersRound className="h-3.5 w-3.5" />
                                <span>{t.quickMembers}</span>
                              </Link>
                            )}
                            <Link
                              href={`/project-content?project=${encodeURIComponent(project.project_key)}`}
                              className="inline-flex items-center gap-1 transition-colors hover:text-slate-900 dark:hover:text-white"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>{t.quickDocs}</span>
                            </Link>
                            <Link
                              href={`/operations?project=${encodeURIComponent(project.project_key)}`}
                              className="transition-colors hover:text-slate-900 dark:hover:text-white"
                            >
                              {t.quickOps}
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : projects.length === 0 ? (
                <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-[#111827]">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <FolderKanban className="h-6 w-6" />
                  </span>
                  <h2 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {t.emptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.emptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => createInputRef.current?.focus()}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.emptyCta}</span>
                  </button>
                </div>
              ) : (
                <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111827]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <Search className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {t.filteredEmptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.filteredEmptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setRoleFilter('all');
                    }}
                    className="mt-5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t.resetFilters}
                  </button>
                </div>
              )}

              <p className="mt-8 text-xs text-slate-500 dark:text-slate-400">{t.footerHint}</p>
            </>
          )}

          {/* SECTION 2: CROSS-PROJECT TASKS */}
          {activeSection === 'tasks' && (
            <section>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {t.tasksTitle}
                  </h1>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                    {t.tasksSubtitle}
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-1 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setTaskScope('all')}
                    className={`rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
                      taskScope === 'all'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {t.tasksScopeAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskScope('mine')}
                    className={`rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
                      taskScope === 'mine'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {t.tasksScopeMine}
                  </button>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder={t.tasksSearchPlaceholder}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <select
                  aria-label={t.tasksFilterProject}
                  value={taskProjectFilter}
                  onChange={(e) => setTaskProjectFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">{t.tasksFilterProject}</option>
                  {projects.map((p) => (
                    <option key={p.project_key} value={p.project_key}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {crossProjectTasks.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
                  {taskScope === 'mine' ? t.tasksEmptyMine : t.tasksEmptyAll}
                </div>
              ) : (
                <ul className="mt-5 space-y-2.5">
                  {crossProjectTasks.map(({ projectKey, projectName, columnName, columnColor, card }, idx) => {
                    const clTotal = card.checklist?.length || 0;
                    const clDone = card.checklist?.filter((c) => c.completed).length || 0;
                    return (
                      <li
                        key={card.id || `${projectKey}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5 transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-indigo-500"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-indigo-600 dark:text-indigo-400">{projectName}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: columnColor }}
                              />
                              {columnName}
                            </span>
                            {card.epic ? (
                              <>
                                <span>·</span>
                                <span>{card.epic}</span>
                              </>
                            ) : null}
                            <span>·</span>
                            <span className="capitalize font-semibold text-slate-700 dark:text-slate-200">
                              {card.priority || 'medium'}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {card.title || 'Untitled card'}
                          </p>
                        </div>

                        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                          {clTotal > 0 && (
                            <span className="font-mono tabular-nums">
                              {clDone}/{clTotal}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {card.dueDate || t.tasksNoDate}
                          </span>
                          {card.assignee?.name && (
                            <span className="hidden sm:inline">{card.assignee.name}</span>
                          )}
                          <Link
                            href={`/board?project=${encodeURIComponent(projectKey)}${isLocalMode ? '&local=1' : ''}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                          >
                            <span>{t.tasksOpenBoard}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* SECTION 3: NOTIFICATION INBOX */}
          {activeSection === 'inbox' && (
            <section>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {t.inboxTitle}
                  </h1>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                    {t.inboxSubtitle}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInboxUnreadOnly((v) => !v)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      inboxUnreadOnly
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {t.inboxUnreadOnly}
                  </button>
                  {unreadNotifications > 0 && (
                    <button
                      type="button"
                      onClick={() => void markNotificationsRead()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>{t.inboxMarkAll}</span>
                    </button>
                  )}
                </div>
              </div>

              {notifications.filter((n) => !inboxUnreadOnly || !n.read_at).length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
                  {t.inboxEmpty}
                </div>
              ) : (
                <ul className="mt-6 space-y-2.5">
                  {notifications
                    .filter((n) => !inboxUnreadOnly || !n.read_at)
                    .map((notification) => (
                      <li
                        key={notification.id}
                        className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white px-5 py-4 dark:bg-[#111827] ${
                          notification.read_at
                            ? 'border-slate-200 opacity-75 dark:border-slate-800'
                            : 'border-indigo-200 dark:border-indigo-700/70'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {notification.project_name || notification.project_key}
                            </span>
                            <span>·</span>
                            <span className="capitalize">
                              {notification.kind.replace(/[._]/g, ' ')}
                            </span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(notification.created_at).toLocaleString(locale)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                            {notification.item_key ? `${notification.item_key} · ` : ''}
                            {notification.item_title || notification.kind}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {!notification.read_at && (
                            <button
                              type="button"
                              onClick={() => void markNotificationsRead(notification.id)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {t.inboxMarkRead}
                            </button>
                          )}
                          <Link
                            href={`/board?project=${encodeURIComponent(notification.project_key)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                          >
                            <span>{t.inboxOpenProject}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          )}

          {/* SECTION 4: TEAM ACTIVITY */}
          {activeSection === 'activity' && (
            <section>
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {t.activityTitle}
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                  {t.activitySubtitle}
                </p>
              </div>

              {crossProjectActivity.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
                  {t.activityEmpty}
                </div>
              ) : (
                <ol className="mt-6 space-y-2.5">
                  {crossProjectActivity.map(({ projectKey, projectName, item }, idx) => (
                    <li
                      key={item.id || `${projectKey}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#111827]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">{projectName}</span>
                          <span>·</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {item.userName || 'Team'}
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {item.timestamp
                              ? new Date(item.timestamp).toLocaleString(locale)
                              : '—'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.action || 'Update'}
                          </span>
                          {item.cardTitle ? ` — ${item.cardTitle}` : ''}
                          {item.fromColumn && item.toColumn
                            ? ` (${item.fromColumn} → ${item.toColumn})`
                            : ''}
                        </p>
                      </div>
                      <Link
                        href={`/board?project=${encodeURIComponent(projectKey)}`}
                        className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {t.openBoard}
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          {/* SECTION 5: CLI, SHORTCUTS & ROLE GUIDES */}
          {activeSection === 'tools' && (
            <section>
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {t.toolsTitle}
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                  {t.toolsSubtitle}
                </p>
              </div>

              <div className="mt-6 grid gap-5 lg:grid-cols-2">
                {/* CLI & VS Code */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.cliCardTitle}
                    </h2>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.cliCardDesc}
                  </p>
                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    <a
                      href="/api/cli/download?os=windows"
                      download="install-flowboard-cli.bat"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{lang === 'id' ? 'Unduh CLI Windows (.bat)' : 'Download Windows CLI (.bat)'}</span>
                    </a>
                    <a
                      href="/api/cli/download?os=ubuntu"
                      download="install-flowboard-cli.sh"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{lang === 'id' ? 'Unduh CLI Ubuntu/Mac (.sh)' : 'Download Ubuntu/Mac CLI (.sh)'}</span>
                    </a>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Installer otomatis membuat folder CLI, mendaftarkan PATH sistem, dan menyimpan URL server Anda.'
                      : 'Installer automatically creates the CLI folder, registers your system PATH, and saves your server URL.'}
                  </p>
                  <div className="mt-4 space-y-2.5">
                    {[
                      'flowboard login',
                      `flowboard link ${activeProject?.project_key || '<project-key>'}`,
                      'flowboard pull',
                    ].map((cmd) => (
                      <div
                        key={cmd}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <code className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">{cmd}</code>
                        <button
                          type="button"
                          onClick={() => copyCommand(cmd)}
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {copiedCmd === cmd ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedCmd === cmd ? t.copiedBtn : t.copyBtn}</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  <h3 className="mt-6 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.shortcutsTitle}
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {t.shortcutItems.map((shortcut) => (
                      <li
                        key={shortcut.keys}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <span className="text-slate-600 dark:text-slate-300">{shortcut.desc}</span>
                        <kbd className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {shortcut.keys}
                        </kbd>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Role-Based Guide */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.roleGuideTitle}
                    </h2>
                  </div>
                  <div className="mt-4 space-y-3">
                    {t.roleGuideItems.map((item) => (
                      <div
                        key={item.role}
                        className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                          {item.role}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {item.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 6: SECURITY, SCOPED PATs, AUDIT EXPORT & SYSTEM HEALTH */}
          {activeSection === 'security' && (
            <section className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {t.secTitle}
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                  {t.secSubtitle}
                </p>
              </div>

              {/* Scoped PAT Manager */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.patTitle}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.patDesc}</p>

                <form onSubmit={createPat} className="mt-4 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      required
                      maxLength={100}
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value)}
                      placeholder={t.patNamePh}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <select
                      aria-label={t.patExpiryLabel}
                      value={tokenExpiryDays}
                      onChange={(e) => setTokenExpiryDays(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="30">{t.patExpiry30}</option>
                      <option value="90">{t.patExpiry90}</option>
                      <option value="365">{t.patExpiry365}</option>
                      <option value="never">{t.patExpiryNever}</option>
                    </select>
                    <button
                      type="submit"
                      disabled={tokensLoading || !tokenScopes.length}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {tokensLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>{t.patCreateBtn}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(['board:read', 'board:write', 'qa:run', 'cli:sync', 'export:audit'] as const).map((scope) => {
                      const active = tokenScopes.includes(scope);
                      return (
                        <button
                          key={scope}
                          type="button"
                          onClick={() =>
                            setTokenScopes((prev) =>
                              prev.includes(scope)
                                ? prev.filter((s) => s !== scope)
                                : [...prev, scope]
                            )
                          }
                          aria-pressed={active}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                          }`}
                        >
                          {scope}
                        </button>
                      );
                    })}
                  </div>
                </form>

                {newPlainToken && (
                  <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
                    <p className="font-semibold">{t.patOnceWarning}</p>
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-800 dark:bg-slate-900">
                      <code className="truncate font-mono text-xs text-slate-900 dark:text-emerald-200">
                        {newPlainToken}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyCommand(newPlainToken)}
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {copiedCmd === newPlainToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedCmd === newPlainToken ? t.copiedBtn : t.copyBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-5 space-y-2">
                  {tokens.map((tok) => (
                    <div
                      key={tok.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {tok.name}{' '}
                          <span className="ml-1 font-mono text-[11px] font-normal text-slate-500">
                            ({tok.token_prefix}…)
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {(tok.scopes || []).join(', ')} · {t.patCreated}{' '}
                          {new Date(tok.created_at).toLocaleDateString(locale)}
                          {tok.expires_at
                            ? ` · ${t.patExpires} ${new Date(tok.expires_at).toLocaleDateString(locale)}`
                            : ''}
                        </p>
                      </div>
                      {tok.revoked_at ? (
                        <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          {t.patRevoked}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void revokePat(tok.id)}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
                        >
                          {t.patRevoke}
                        </button>
                      )}
                    </div>
                  ))}
                  {!tokensLoading && tokens.length === 0 && (
                    <p className="py-4 text-center text-xs text-slate-400">{t.patEmpty}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Audit Export */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.auditTitle}
                    </h2>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.auditDesc}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={exportingAudit !== null}
                      onClick={() => void downloadAuditExport('csv')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                    >
                      {exportingAudit === 'csv' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>{t.auditCsvBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingAudit !== null}
                      onClick={() => void downloadAuditExport('json')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                    >
                      {exportingAudit === 'json' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>{t.auditJsonBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Live System Health */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t.healthTitle}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadSecurityData()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-300"
                    >
                      <RefreshCw className={`h-3 w-3 ${healthLoading ? 'animate-spin' : ''}`} />
                      <span>{t.healthRefresh}</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t.healthDesc}</p>

                  {systemHealth && (
                    <div className="mt-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {systemHealth.allMigrationsReady
                            ? t.healthMigrationsOk
                            : t.healthMigrationsPending}
                        </span>
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                          {systemHealth.databaseReady ? t.healthDbOk : 'Offline'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {systemHealth.migrations.map((m) => (
                          <div
                            key={m.migration}
                            className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-100 bg-[#F8F9FB] px-2.5 py-1.5 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-900"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              {m.migration.replace('.sql', '')}
                            </span>
                            {m.ready ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                        {[
                          ['Email (SMTP / Resend)', systemHealth.integrations.emailResend],
                          ['Cloudinary Storage', systemHealth.integrations.cloudinary],
                          ['GitHub Webhook', systemHealth.integrations.githubWebhook],
                          ['GitLab Webhook', systemHealth.integrations.gitlabWebhook],
                          ['Bitbucket Webhook', systemHealth.integrations.bitbucketWebhook],
                        ].map(([label, ok]) => (
                          <div
                            key={String(label)}
                            className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 dark:border-slate-800"
                          >
                            <span className="text-slate-600 dark:text-slate-300">{label}</span>
                            <span
                              className={`font-semibold ${
                                ok
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {ok ? t.healthReady : t.healthNotSet}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </section>

      {/* In-App Delete Project Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingDeleteProject)}
        onClose={() => {
          if (!savingProjectKey) setPendingDeleteProject(null);
        }}
        title={t.deleteModalTitle}
        description={t.deleteModalDesc}
        maxWidth="sm"
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {pendingDeleteProject ? t.deleteConfirmText(pendingDeleteProject.name) : ''}
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={Boolean(savingProjectKey)}
              onClick={() => setPendingDeleteProject(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t.deleteCancel}
            </button>
            <button
              type="button"
              disabled={Boolean(savingProjectKey)}
              onClick={() => void confirmDeleteProject()}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {savingProjectKey && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t.deleteConfirm}</span>
            </button>
          </div>
        </div>
      </Modal>

      <DownloadLocalModal
        isOpen={isDownloadLocalOpen}
        onClose={() => setIsDownloadLocalOpen(false)}
        lang={lang}
      />
    </main>
  );
}
