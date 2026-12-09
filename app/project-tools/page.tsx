'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Filter,
  FolderTree,
  GitMerge,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useLanguage } from '../../lib/i18n';
import {
  isWorkspaceLocalMode,
  loadLocalModuleProject,
  mutateLocalModuleProject,
} from '../../lib/local-module-store';
import { isNeonConfigured, neon } from '../../lib/neon';
import { useProjectLive } from '../../lib/use-project-live';
import { normalizeBoardSnapshot } from '../../lib/board-schema';
import { KanbanCard, KanbanColumn } from '../../lib/types';
import { computeContrastInfo, exportDesignTokens, validateSafeImageSource } from '../../lib/ux-helpers.mjs';

type Row = Record<string, unknown>;
type WorkflowStateDraft = {
  key: string;
  label: string;
  color: string;
  wipLimit: string;
  definitionOfDone: string;
  requireQaPass?: boolean;
  requireDesignApproved?: boolean;
};
type WorkflowStageRow = {
  id?: string;
  key: string;
  label: string;
  position?: number;
  wipLimit?: number | null;
  color?: string;
  definitionOfDone?: string;
  requireQaPass?: boolean;
  requireDesignApproved?: boolean;
};
type WorkflowRow = {
  id: string;
  name: string;
  item_type: string;
  is_default: boolean;
  states: WorkflowStageRow[];
};
type ToolsData = {
  tokens: Row[];
  filters: Row[];
  workflows: WorkflowRow[];
  annotations: Row[];
  designLinks: Row[];
  items: Row[];
  automationLogs: Row[];
  permissions: { design: boolean; workflow: boolean };
};

type AutomationRule = {
  id: string;
  name: string;
  trigger_type: string;
  action_type: string;
  target_column_id: string | null;
  enabled: boolean;
  last_triggered_at: string | null;
  trigger_count: number;
};

type NotificationChannelRow = {
  id: string;
  name: string;
  channel_type: 'slack' | 'discord' | 'telegram' | 'webhook' | 'email';
  target: string;
  event_filter: string;
  enabled: boolean;
  last_sent_at: string | null;
  last_error: string | null;
};

type ToolTab = 'workflows' | 'automations' | 'notifications' | 'filters' | 'tokens' | 'annotations';

const empty: ToolsData = {
  tokens: [],
  filters: [],
  workflows: [],
  annotations: [],
  designLinks: [],
  items: [],
  automationLogs: [],
  permissions: { design: false, workflow: false },
};

const STAGE_COLORS = ['#64748B', '#635bff', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444'];

function getWorkflowPresets(lang: 'id' | 'en'): Record<'agile' | 'qa' | 'discovery', WorkflowStateDraft[]> {
  if (lang === 'en') {
    return {
      agile: [
        { key: 'backlog', label: 'Backlog', color: '#64748B', wipLimit: '', definitionOfDone: 'Requirements & estimation agreed', requireQaPass: false, requireDesignApproved: false },
        { key: 'in_progress', label: 'In Progress', color: '#635bff', wipLimit: '4', definitionOfDone: 'Code complete & unit tests passing', requireQaPass: false, requireDesignApproved: false },
        { key: 'review', label: 'QA & Review', color: '#f59e0b', wipLimit: '3', definitionOfDone: 'PR approved & QA scenarios passing', requireQaPass: true, requireDesignApproved: false },
        { key: 'done', label: 'Done', color: '#10b981', wipLimit: '', definitionOfDone: 'Ready for release or verified', requireQaPass: true, requireDesignApproved: true },
      ],
      qa: [
        { key: 'reported', label: 'Bug Reported', color: '#ef4444', wipLimit: '', definitionOfDone: 'Reproduction steps & evidence complete' },
        { key: 'triaged', label: 'Triaged', color: '#f59e0b', wipLimit: '5', definitionOfDone: 'Severity & assignee confirmed' },
        { key: 'fixing', label: 'Dev Fix', color: '#635bff', wipLimit: '3', definitionOfDone: 'Fix pushed to linked branch' },
        { key: 'qa_verify', label: 'QA Verification', color: '#0ea5e9', wipLimit: '3', definitionOfDone: 'Retest on staging passed' },
        { key: 'closed', label: 'Closed', color: '#10b981', wipLimit: '', definitionOfDone: 'Bug confirmed resolved' },
      ],
      discovery: [
        { key: 'idea', label: 'Feature Idea', color: '#64748B', wipLimit: '', definitionOfDone: 'User problem identified' },
        { key: 'spec_ba', label: 'BA Specification', color: '#0ea5e9', wipLimit: '4', definitionOfDone: 'BRD & acceptance criteria clear' },
        { key: 'design', label: 'UI/UX Design', color: '#f59e0b', wipLimit: '3', definitionOfDone: 'Prototype approved by stakeholders' },
        { key: 'delivery', label: 'Dev Execution', color: '#635bff', wipLimit: '4', definitionOfDone: 'Implementation & tests passing' },
        { key: 'released', label: 'Released', color: '#10b981', wipLimit: '', definitionOfDone: 'Available to users' },
      ],
    };
  }
  return {
    agile: [
      { key: 'backlog', label: 'Backlog', color: '#64748B', wipLimit: '', definitionOfDone: 'Requirement & estimasi disepakati', requireQaPass: false, requireDesignApproved: false },
      { key: 'in_progress', label: 'In Progress', color: '#635bff', wipLimit: '4', definitionOfDone: 'Kode selesai & unit test lulus', requireQaPass: false, requireDesignApproved: false },
      { key: 'review', label: 'QA & Review', color: '#f59e0b', wipLimit: '3', definitionOfDone: 'PR disetujui & skenario QA lulus', requireQaPass: true, requireDesignApproved: false },
      { key: 'done', label: 'Done', color: '#10b981', wipLimit: '', definitionOfDone: 'Siap rilis atau sudah terverifikasi', requireQaPass: true, requireDesignApproved: true },
    ],
    qa: [
      { key: 'reported', label: 'Bug Dilaporkan', color: '#ef4444', wipLimit: '', definitionOfDone: 'Langkah reproduksi & bukti lengkap' },
      { key: 'triaged', label: 'Triase', color: '#f59e0b', wipLimit: '5', definitionOfDone: 'Severity & assignee ditentukan' },
      { key: 'fixing', label: 'Perbaikan Dev', color: '#635bff', wipLimit: '3', definitionOfDone: 'Fix di-push ke branch terkait' },
      { key: 'qa_verify', label: 'Verifikasi QA', color: '#0ea5e9', wipLimit: '3', definitionOfDone: 'Retest di staging berhasil' },
      { key: 'closed', label: 'Selesai', color: '#10b981', wipLimit: '', definitionOfDone: 'Bug terkonfirmasi tertutup' },
    ],
    discovery: [
      { key: 'idea', label: 'Usulan Fitur', color: '#64748B', wipLimit: '', definitionOfDone: 'Masalah pengguna teridentifikasi' },
      { key: 'spec_ba', label: 'Spesifikasi BA', color: '#0ea5e9', wipLimit: '4', definitionOfDone: 'BRD & acceptance criteria jelas' },
      { key: 'design', label: 'Desain UI/UX', color: '#f59e0b', wipLimit: '3', definitionOfDone: 'Prototype disetujui stakeholder' },
      { key: 'delivery', label: 'Eksekusi Dev', color: '#635bff', wipLimit: '4', definitionOfDone: 'Implementasi & pengujian lulus' },
      { key: 'released', label: 'Rilis', color: '#10b981', wipLimit: '', definitionOfDone: 'Digunakan oleh pengguna' },
    ],
  };
}

const COPY = {
  id: {
    back: 'Kembali ke papan',
    title: 'Alur Kerja, Otomasi & Sistem Desain',
    subtitle:
      'Atur tahapan alur kerja & aturan guardrail, otomasi pemicu→aksi, notifikasi ChatOps, filter board, dan sistem desain secara terpisah.',
    refresh: 'Muat ulang',
    groupRules: 'Aturan & Alur Kerja',
    groupDesign: 'Sistem Desain',
    tabWorkflows: 'Alur & Pohon Fitur',
    tabFilters: 'Filter Tersimpan',
    tabTokens: 'Design Tokens',
    tabAnnotations: 'Anotasi Frame',
    stagesUnit: 'tahapan',
    taskUnit: 'task',
    flowchartTitle: 'Diagram Alur Kerja (Flowchart)',
    flowchartSubtitle:
      'Klik tahapan untuk melihat Definition of Done dan aturan perpindahan status. Memudahkan PM, BA, QA, dan Developer menyamakan persepsi.',
    toggleBuilder: 'Buat Workflow Baru',
    closeBuilder: 'Tutup Builder',
    noWorkflows: 'Belum ada workflow kustom tersimpan. Gunakan builder untuk membuat alur visual.',
    presetLabel: 'Gunakan templat cepat:',
    presetAgile: 'Agile Dev',
    presetQa: 'Alur Bug & QA',
    presetDiscovery: 'Discovery ke Delivery',
    workflowName: 'Nama workflow',
    workflowNamePlaceholder: 'Alur Pengujian Fitur Baru',
    itemTypeLabel: 'Tipe item',
    defaultCheck: 'Jadikan workflow default',
    stagesLabel: 'Tahapan Alur (urut dari kiri ke kanan)',
    addStage: 'Tambah tahap',
    stageLabelPh: 'Nama tahap (mis. Review QA)',
    stageWipPh: 'Batas WIP',
    stageDodPh: 'Definition of Done (syarat selesai tahap ini)…',
    createWorkflow: 'Simpan Workflow Visual',
    stageInspector: 'Detail Tahap Terpilih',
    stageWipText: 'Batas WIP:',
    noWip: 'Tanpa batas',
    stageDodText: 'Definition of Done:',
    noDod: 'Belum ada catatan kriteria selesai.',
    stagePermission: 'Izin transisi: item.transition (anggota aktif)',
    treeTitle: 'Pohon Fitur & Task Proyek (Feature Tree)',
    treeSubtitle:
      'Susunan langsung dari Epic/Fitur ke Task dan Sub-tugas agar stakeholder & non-IT mudah membaca progres tanpa membuka kartu satu per satu.',
    treeSearch: 'Cari fitur atau task…',
    treeAllCols: 'Semua status',
    expandAll: 'Buka semua',
    collapseAll: 'Tutup semua',
    openBoard: 'Buka papan',
    treeEmpty: 'Belum ada item di papan proyek ini.',
    subtasksDone: 'sub-tugas',
    filterCard: 'Buat Filter Board Tanpa Kode',
    filterHint: 'Filter ini langsung muncul di dropdown "Filter tersimpan" pada Papan Kanban.',
    filterName: 'Nama filter',
    filterNamePlaceholder: 'Prioritas Tinggi di Review',
    filterSearchLabel: 'Kata kunci judul/epic (opsional)',
    filterSearchPlaceholder: 'mis. Checkout, Auth, API…',
    filterStatusLabel: 'Status / Kolom board',
    filterPriorityLabel: 'Prioritas',
    allStatuses: 'Semua kolom',
    allPriorities: 'Semua prioritas',
    prioHigh: 'Tinggi',
    prioMedium: 'Sedang',
    prioLow: 'Rendah',
    filterSharedLabel: 'Bagikan filter ini ke seluruh anggota proyek',
    saveFilter: 'Simpan Filter',
    savedFiltersTitle: 'Daftar Filter Tersimpan',
    noFilters: 'Belum ada filter tersimpan.',
    sharedLabel: 'Dibagikan ke tim',
    privateLabel: 'Pribadi',
    tokensCard: 'Token Design System',
    tokenKey: 'Token key',
    category: 'Kategori',
    catColor: 'Warna',
    catTypography: 'Tipografi',
    catSpacing: 'Spasi',
    catComponent: 'Komponen',
    catLink: 'Tautan',
    tokenValue: 'Nilai (warna, ukuran, atau JSON)',
    saveToken: 'Simpan token',
    noTokens: 'Belum ada token design system.',
    annotationCard: 'Anotasi Koordinat Frame Desain',
    annotationHint:
      'Klik area kanvas di bawah untuk menentukan posisi titik X & Y (0–1) secara visual tanpa menebak angka.',
    annotationLinkId: 'ID tautan desain',
    annotationItemId: 'ID item',
    annotationNote: 'Catatan desain / QA',
    addAnnotation: 'Tambahkan anotasi',
    canvasLabel: 'Klik pada kanvas untuk memilih titik koordinat X/Y',
    resolvedText: 'Selesai',
    openText: 'Terbuka',
    markResolved: 'Tandai selesai',
    reopenText: 'Buka lagi',
    noAnnotations: 'Belum ada anotasi desain.',
    errAuth: 'Autentikasi belum tersedia.',
    errSession: 'Sesi berakhir. Silakan masuk kembali.',
    errLoad: 'Gagal memuat pengaturan proyek.',
    errNeon: 'Neon belum dikonfigurasi.',
    errFail: 'Operasi gagal.',
    noticeToken: 'Token design system tersimpan.',
    noticeFilter: 'Filter tersimpan untuk papan Kanban.',
    noticeWorkflow: 'Workflow visual berhasil dibuat.',
    noticeAnnotation: 'Anotasi desain tersimpan.',
    noticeResolved: 'Status anotasi diperbarui.',
    tabAutomations: 'Otomasi',
    autoTitle: 'Builder Otomasi Workflow Tanpa Kode',
    autoDesc:
      'Otomatisasi pemindahan kartu, notifikasi tim, atau penandaan prioritas saat Git PR/commit atau event QA terjadi.',
    autoNameLabel: 'Nama aturan otomasi',
    autoNamePh: 'mis. Pindah PR Merge ke Selesai',
    autoTriggerLabel: 'Saat pemicu (Trigger)',
    autoActionLabel: 'Jalankan aksi (Action)',
    autoTargetColLabel: 'Kolom tujuan',
    autoSaveBtn: 'Simpan Aturan Otomasi',
    autoRulesList: 'Aturan Otomasi Aktif',
    autoNoRules: 'Belum ada aturan otomasi. Buat aturan pertama di sebelah kiri.',
    autoMigrationNote: 'Jalankan migration 011_enterprise_features.sql untuk mengaktifkan penyimpanan otomasi.',
    autoNoticeSaved: 'Aturan otomasi berhasil ditambahkan.',
    autoEnabled: 'Aktif',
    autoDisabled: 'Nonaktif',
    autoRunsSuffix: 'kali dijalankan',
    triggers: {
      pr_opened: 'GitHub PR / MR Dibuka',
      pr_merged: 'GitHub PR / MR Di-merge',
      commit_push: 'Push Commit ke Repositori',
      bug_critical_created: 'Bug Severity Kritis Dilaporkan',
      test_run_failed: 'QA Test Run Gagal',
      sla_overdue_check: 'Pengecekan Kartu Lewat SLA',
      deploy_succeeded: 'Deploy / Rilis Berhasil (DevOps)',
      deploy_failed: 'Deploy Gagal (DevOps Alert)',
      incident_opened: 'Insiden Operasional Dibuka',
    },
    actions: {
      move_column: 'Pindahkan kartu ke kolom target',
      notify_team: 'Kirim notifikasi ke anggota proyek',
      flag_priority_high: 'Naikkan prioritas kartu ke Tinggi',
    },
    tabNotifications: 'Notifikasi & ChatOps',
    notifTitle: 'Integrasi Notifikasi & ChatOps (Slack, Discord, Telegram, Webhook, Email)',
    notifDesc: 'Kirim peringatan real-time ke Telegram/Discord/Slack saat bug kritis, PR merge, deploy, QA gagal, atau kartu lewat SLA.',
    notifName: 'Nama saluran',
    notifNamePh: 'mis. Grup DevOps Telegram / #qa-alerts Discord',
    notifType: 'Jenis saluran',
    notifTarget: 'Target (Webhook URL / BotToken:ChatID / Email)',
    notifTargetPh: 'https://hooks.slack.com/... atau <bot_token>:<chat_id>',
    notifFilter: 'Filter event',
    notifSave: 'Tambah Saluran Notifikasi',
    notifList: 'Saluran Notifikasi Terdaftar',
    notifEmpty: 'Belum ada saluran notifikasi eksternal.',
    notifTest: 'Uji Kirim',
    notifTestSent: 'Pesan uji berhasil dikirim.',
    notifSaved: 'Saluran notifikasi berhasil disimpan.',
    guardQaPass: 'Wajib QA Pass',
    guardDesignApproved: 'Wajib Design Approved',
    guardSummary: 'Guardrail transisi:',
    guardNone: 'Tidak ada blokir wajib',
    logsTitle: 'Riwayat Eksekusi Otomasi & Pengiriman Webhook',
    logsEmpty: 'Belum ada catatan eksekusi otomasi atau webhook.',
    tokenStudioTitle: 'Visual Design System Studio',
    tokenCopyCss: 'Salin CSS Vars',
    tokenCopyTailwind: 'Salin Tailwind @theme',
    tokenCopyJson: 'Salin JSON',
    tokenCopied: 'Kode design token disalin ke clipboard.',
    annotationLinkSelect: 'Tautan desain / frame',
    annotationItemSelect: 'Item / kartu proyek',
    annotationCatLabel: 'Kategori anotasi',
    annotationNewLinkBtn: 'Buat Design Link + Upload Mockup',
    annotationHideLinkBtn: 'Tutup form link',
    annotationLinkTitlePh: 'mis. Checkout V2 — Mobile Frame',
    annotationLinkUrlPh: 'https://www.figma.com/file/...',
    annotationUploadLabel: 'Upload Screenshot Frame (PNG/JPG/WEBP ≤ 1.5MB) atau URL Gambar',
    annotationNoLinks: 'Belum ada tautan desain. Klik "Buat Design Link + Upload Mockup" untuk memulai.',
    annotationCreatedLink: 'Tautan desain & frame mockup berhasil dibuat.',
    annotationFilterAll: 'Semua status',
    annotationCats: {
      layout: 'Layout & Grid',
      typography: 'Tipografi',
      contrast: 'Kontras & Warna',
      copy: 'UX Copywriting',
      responsive: 'Responsif',
      interaction: 'Interaksi & State',
    },
    errMockupFormat: 'Format gambar mockup harus PNG, JPG, atau WEBP.',
    errMockupSize: 'Ukuran file mockup maksimal 1.5 MB.',
    errMockupInvalid: 'Gambar frame tidak valid.',
    errClipboard: 'Clipboard tidak tersedia di browser ini.',
    logColRule: 'Aturan / Saluran',
    logColTrigger: 'Pemicu',
    logColStatus: 'Status',
    logColDetail: 'Detail',
    logColTime: 'Waktu',
    filterPartStatus: 'Status',
    filterPartPriority: 'Prioritas',
    filterPartSearch: 'Kata kunci',
    contrastPreview: 'Aa · Pratinjau Kontras',
    annotationFrameTitleLabel: 'Judul Frame / Prototype',
    annotationFrameUrlLabel: 'URL Figma / Framer / Zeplin',
    annotationMockupReady: 'Mockup siap diunggah',
    annotationCanvasHint: 'Klik area kanvas ini untuk menempatkan pin X & Y, atau unggah gambar mockup saat membuat design link.',
    annotationSelectLinkOpt: '— Pilih Design Link —',
    annotationSelectItemOpt: '— Pilih Item —',
    annotationNotePh: 'mis. Jarak tombol CTA terlalu rapat 4px di viewport 375px',
  },
  en: {
    back: 'Back to board',
    title: 'Workflows, Rules & Design System',
    subtitle:
      'Configure workflow rules & guardrails, trigger→action automations, ChatOps alerts, saved filters, and design tokens in two clear workspaces.',
    refresh: 'Refresh',
    groupRules: 'Rules & Workflows',
    groupDesign: 'Design System',
    tabWorkflows: 'Workflows & Tree',
    tabFilters: 'Saved Filters',
    tabTokens: 'Design Tokens',
    tabAnnotations: 'Frame Annotations',
    stagesUnit: 'stages',
    taskUnit: 'tasks',
    flowchartTitle: 'Visual Workflow Flowchart',
    flowchartSubtitle:
      'Click any stage to inspect its Definition of Done and transition rules — keeping PMs, BAs, QA, and engineers aligned.',
    toggleBuilder: 'Create New Workflow',
    closeBuilder: 'Close Builder',
    noWorkflows: 'No custom workflows yet. Open the visual builder to define stages.',
    presetLabel: 'Load starter preset:',
    presetAgile: 'Agile Dev',
    presetQa: 'Bug & QA Flow',
    presetDiscovery: 'Discovery to Delivery',
    workflowName: 'Workflow name',
    workflowNamePlaceholder: 'Feature QA Verification Flow',
    itemTypeLabel: 'Item type',
    defaultCheck: 'Set as default workflow',
    stagesLabel: 'Flow Stages (left to right)',
    addStage: 'Add stage',
    stageLabelPh: 'Stage label (e.g. QA Review)',
    stageWipPh: 'WIP limit',
    stageDodPh: 'Definition of Done for this stage…',
    createWorkflow: 'Save Visual Workflow',
    stageInspector: 'Selected Stage Details',
    stageWipText: 'WIP limit:',
    noWip: 'Unlimited',
    stageDodText: 'Definition of Done:',
    noDod: 'No completion criteria defined yet.',
    stagePermission: 'Transition permission: item.transition (project editors)',
    treeTitle: 'Project Feature & Task Tree',
    treeSubtitle:
      'Live Epic/Feature → Task → Subtask hierarchy so non-IT stakeholders can inspect progress clearly without opening every card.',
    treeSearch: 'Search features or tasks…',
    treeAllCols: 'All columns',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    openBoard: 'Open board',
    treeEmpty: 'No cards found on this project board yet.',
    subtasksDone: 'subtasks',
    filterCard: 'No-Code Board Filter Builder',
    filterHint: 'Saved filters appear directly inside the Kanban Board "Saved filter" dropdown.',
    filterName: 'Filter name',
    filterNamePlaceholder: 'High Priority in Review',
    filterSearchLabel: 'Keyword in title or epic (optional)',
    filterSearchPlaceholder: 'e.g. Checkout, Auth, API…',
    filterStatusLabel: 'Board column / status',
    filterPriorityLabel: 'Priority',
    allStatuses: 'All columns',
    allPriorities: 'All priorities',
    prioHigh: 'High',
    prioMedium: 'Medium',
    prioLow: 'Low',
    filterSharedLabel: 'Share this filter with all project members',
    saveFilter: 'Save Filter',
    savedFiltersTitle: 'Saved Filters',
    noFilters: 'No saved filters yet.',
    sharedLabel: 'Shared with team',
    privateLabel: 'Private',
    tokensCard: 'Design System Tokens',
    tokenKey: 'Token key',
    category: 'Category',
    catColor: 'Color',
    catTypography: 'Typography',
    catSpacing: 'Spacing',
    catComponent: 'Component',
    catLink: 'Link',
    tokenValue: 'Value (color hex, scale, or JSON)',
    saveToken: 'Save token',
    noTokens: 'No design tokens saved yet.',
    annotationCard: 'Visual Frame Annotations',
    annotationHint:
      'Click anywhere on the frame canvas below to pick X & Y coordinates (0–1) visually.',
    annotationLinkId: 'Design link ID',
    annotationItemId: 'Item ID',
    annotationNote: 'Design / QA note',
    addAnnotation: 'Add annotation',
    canvasLabel: 'Click canvas to set X/Y pin coordinates',
    resolvedText: 'Resolved',
    openText: 'Open',
    markResolved: 'Mark resolved',
    reopenText: 'Reopen',
    noAnnotations: 'No design annotations yet.',
    errAuth: 'Authentication is not ready yet.',
    errSession: 'Session expired. Please sign in again.',
    errLoad: 'Failed to load project tools.',
    errNeon: 'Neon is not configured.',
    errFail: 'Operation failed.',
    noticeToken: 'Design system token saved.',
    noticeFilter: 'Filter saved to Kanban board.',
    noticeWorkflow: 'Visual workflow saved.',
    noticeAnnotation: 'Design annotation saved.',
    noticeResolved: 'Annotation status updated.',
    tabAutomations: 'Automations',
    autoTitle: 'No-Code Workflow Automation Builder',
    autoDesc:
      'Automatically move cards, notify team members, or escalate priority when Git PRs/commits or QA events fire.',
    autoNameLabel: 'Automation rule name',
    autoNamePh: 'e.g. Move Merged PR to Done',
    autoTriggerLabel: 'When trigger fires',
    autoActionLabel: 'Execute action',
    autoTargetColLabel: 'Target column',
    autoSaveBtn: 'Create Automation Rule',
    autoRulesList: 'Configured Automation Rules',
    autoNoRules: 'No automation rules configured yet.',
    autoMigrationNote: 'Run migration 011_enterprise_features.sql to enable persistent automation rules.',
    autoNoticeSaved: 'Automation rule created.',
    autoEnabled: 'Enabled',
    autoDisabled: 'Paused',
    autoRunsSuffix: 'runs',
    triggers: {
      pr_opened: 'GitHub PR / MR Opened',
      pr_merged: 'GitHub PR / MR Merged',
      commit_push: 'Repository Commit Push',
      bug_critical_created: 'Critical Bug Reported',
      test_run_failed: 'QA Test Run Failed',
      sla_overdue_check: 'SLA Overdue Card Scan',
      deploy_succeeded: 'Deployment Succeeded (DevOps)',
      deploy_failed: 'Deployment Failed (DevOps Alert)',
      incident_opened: 'Operational Incident Opened',
    },
    actions: {
      move_column: 'Move matched card to column',
      notify_team: 'Notify project members',
      flag_priority_high: 'Escalate card priority to High',
    },
    tabNotifications: 'Notifications & ChatOps',
    notifTitle: 'Outbound Notifications & ChatOps (Slack, Discord, Telegram, Webhook, Email)',
    notifDesc: 'Deliver real-time alerts to Telegram/Discord/Slack on critical bugs, merged PRs, deploys, failed QA runs, and overdue SLA cards.',
    notifName: 'Channel name',
    notifNamePh: 'e.g. DevOps Telegram Group / #qa-alerts Discord',
    notifType: 'Channel provider',
    notifTarget: 'Target (Webhook URL / BotToken:ChatID / Email)',
    notifTargetPh: 'https://hooks.slack.com/... or <bot_token>:<chat_id>',
    notifFilter: 'Event filter',
    notifSave: 'Add Notification Channel',
    notifList: 'Configured Notification Channels',
    notifEmpty: 'No outbound notification channels configured yet.',
    notifTest: 'Test',
    notifTestSent: 'Test notification delivered.',
    notifSaved: 'Notification channel saved.',
    guardQaPass: 'Require QA Pass',
    guardDesignApproved: 'Require Design Approved',
    guardSummary: 'Transition guardrails:',
    guardNone: 'No blocking gates',
    logsTitle: 'Automation Execution & Webhook Delivery Logs',
    logsEmpty: 'No automation execution or webhook delivery logs yet.',
    tokenStudioTitle: 'Visual Design System Studio',
    tokenCopyCss: 'Copy CSS Vars',
    tokenCopyTailwind: 'Copy Tailwind @theme',
    tokenCopyJson: 'Copy JSON',
    tokenCopied: 'Design tokens copied to clipboard.',
    annotationLinkSelect: 'Design link / frame',
    annotationItemSelect: 'Project item / card',
    annotationCatLabel: 'Annotation category',
    annotationNewLinkBtn: 'Create Design Link + Upload Mockup',
    annotationHideLinkBtn: 'Close link form',
    annotationLinkTitlePh: 'e.g. Checkout V2 — Mobile Frame',
    annotationLinkUrlPh: 'https://www.figma.com/file/...',
    annotationUploadLabel: 'Upload Frame Mockup (PNG/JPG/WEBP ≤ 1.5MB) or Image URL',
    annotationNoLinks: 'No design links yet. Click "Create Design Link + Upload Mockup" to start.',
    annotationCreatedLink: 'Design link & frame mockup created.',
    annotationFilterAll: 'All statuses',
    annotationCats: {
      layout: 'Layout & Spacing',
      typography: 'Typography',
      contrast: 'Color & Contrast',
      copy: 'UX Copywriting',
      responsive: 'Responsive',
      interaction: 'Interaction & States',
    },
    errMockupFormat: 'Mockup image format must be PNG, JPG, or WEBP.',
    errMockupSize: 'Maximum mockup file size is 1.5 MB.',
    errMockupInvalid: 'Invalid frame image.',
    errClipboard: 'Clipboard is unavailable in this browser.',
    logColRule: 'Rule / Channel',
    logColTrigger: 'Trigger',
    logColStatus: 'Status',
    logColDetail: 'Detail',
    logColTime: 'Time',
    filterPartStatus: 'Status',
    filterPartPriority: 'Priority',
    filterPartSearch: 'Keyword',
    contrastPreview: 'Aa · Contrast Preview',
    annotationFrameTitleLabel: 'Frame / Prototype Title',
    annotationFrameUrlLabel: 'Figma / Framer / Zeplin URL',
    annotationMockupReady: 'Mockup ready to upload',
    annotationCanvasHint: 'Click this canvas area to place X & Y coordinates, or upload a mockup screenshot when creating a design link.',
    annotationSelectLinkOpt: '— Select Design Link —',
    annotationSelectItemOpt: '— Select Item —',
    annotationNotePh: 'e.g. CTA button spacing too tight (4px) at 375px viewport',
  },
} as const;

function slugKey(label: string, fallbackIndex: number) {
  const normalized = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return normalized && /^[a-z0-9]/.test(normalized)
    ? normalized
    : `stage_${fallbackIndex + 1}`;
}

export default function ProjectToolsPage() {
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [project, setProject] = useState('');
  const [projectName, setProjectName] = useState('');
  const [localMode, setLocalMode] = useState(false);
  const [data, setData] = useState<ToolsData>(empty);
  const [boardColumns, setBoardColumns] = useState<KanbanColumn[]>([]);
  const [boardCards, setBoardCards] = useState<KanbanCard[]>([]);
  const [activeTab, setActiveTab] = useState<ToolTab>('workflows');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Workflow flowchart & builder state
  const [showWorkflowBuilder, setShowWorkflowBuilder] = useState(false);
  const [selectedStage, setSelectedStage] = useState<{
    workflowId: string;
    stage: WorkflowStageRow;
  } | null>(null);
  const [workflowName, setWorkflowName] = useState('');
  const [workflowItemType, setWorkflowItemType] = useState('task');
  const [workflowIsDefault, setWorkflowIsDefault] = useState(false);
  const [stages, setStages] = useState<WorkflowStateDraft[]>(() => [...getWorkflowPresets(lang).agile]);

  // Feature tree state
  const [treeSearch, setTreeSearch] = useState('');
  const [treeColumn, setTreeColumn] = useState('all');
  const [expandedEpics, setExpandedEpics] = useState<Record<string, boolean>>({});

  // No-code filter state
  const [filterName, setFilterName] = useState('');
  const [filterSearchText, setFilterSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterShared, setFilterShared] = useState(true);

  // Design tokens & annotations state
  const [tokenKey, setTokenKey] = useState('');
  const [tokenCategory, setTokenCategory] = useState('color');
  const [tokenValue, setTokenValue] = useState('#635bff');
  const [annotationLink, setAnnotationLink] = useState('');
  const [annotationItem, setAnnotationItem] = useState('');
  const [annotationCategory, setAnnotationCategory] = useState('layout');
  const [annotationX, setAnnotationX] = useState('0.50');
  const [annotationY, setAnnotationY] = useState('0.50');
  const [annotationBody, setAnnotationBody] = useState('');
  const [annotationStatusFilter, setAnnotationStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string>('');
  const [showNewDesignLinkForm, setShowNewDesignLinkForm] = useState(false);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkItemId, setNewLinkItemId] = useState('');
  const [newLinkFrameImage, setNewLinkFrameImage] = useState('');

  // Automations state
  const [automations, setAutomations] = useState<AutomationRule[]>([]);
  const [autoCanManage, setAutoCanManage] = useState(false);
  const [autoMigrationRequired, setAutoMigrationRequired] = useState(false);
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState('pr_merged');
  const [autoAction, setAutoAction] = useState('move_column');
  const [autoTargetColumn, setAutoTargetColumn] = useState('');

  // Outbound notification channels state
  const [channels, setChannels] = useState<NotificationChannelRow[]>([]);
  const [canManageChannels, setCanManageChannels] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelType, setChannelType] = useState<'slack' | 'discord' | 'telegram' | 'webhook' | 'email'>('slack');
  const [channelTarget, setChannelTarget] = useState('');
  const [channelEventFilter, setChannelEventFilter] = useState('all');

  // Collapsible form drawers so primary lists/studios stay spacious
  const [openToolForms, setOpenToolForms] = useState<Record<string, boolean>>({});
  const isToolFormOpen = (key: string, defaultOpen = false) => openToolForms[key] ?? defaultOpen;
  const toggleToolForm = (key: string, defaultOpen = false) =>
    setOpenToolForms((prev) => ({ ...prev, [key]: !(prev[key] ?? defaultOpen) }));

  const authHeader = useCallback(async () => {
    if (!neon) throw new Error(t.errAuth);
    const { data: sessionData } = await neon.auth.getSession();
    if (!sessionData.session) throw new Error(t.errSession);
    return { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` };
  }, [t.errAuth, t.errSession]);

  const refresh = useCallback(
    async (key: string) => {
      if (isWorkspaceLocalMode()) {
        setLocalMode(true);
        setLoading(true);
        setError('');
        try {
          const { project: localProj, extra, myRole } = await loadLocalModuleProject(key);
          setProject(localProj.project_key);
          setProjectName(localProj.name);
          const normalizedBoard = normalizeBoardSnapshot(localProj.data);
          const cols = normalizedBoard.columns;
          const cards = normalizedBoard.cards;
          const canEdit = myRole !== 'viewer';
          const localItems = cards.map((c) => ({
            id: c.id,
            item_key: c.id.slice(0, 8).toUpperCase(),
            title: c.title,
          }));
          const mergedTools: ToolsData = {
            workflows: extra.workflows as unknown as WorkflowRow[],
            filters: extra.filters,
            tokens: extra.tokens,
            annotations: extra.annotations,
            designLinks: extra.designLinks,
            items: localItems,
            automationLogs: [],
            permissions: { design: canEdit, workflow: canEdit },
          };
          setData(mergedTools);
          setBoardColumns(cols);
          setBoardCards(cards);
          setAutoTargetColumn((prev) => prev || cols[cols.length - 1]?.id || cols[0]?.id || '');
          const initialExpanded: Record<string, boolean> = {};
          for (const card of cards) {
            initialExpanded[card.epic || 'General'] = true;
          }
          setExpandedEpics(initialExpanded);
          if (mergedTools.designLinks.length > 0) {
            const firstLink = mergedTools.designLinks[0];
            setAnnotationLink((prev) => prev || String(firstLink.id || ''));
            setAnnotationItem((prev) => prev || String(firstLink.item_id || ''));
          }
          if (localItems.length > 0) {
            const firstItemId = String(localItems[0].id || '');
            setAnnotationItem((prev) => prev || firstItemId);
            setNewLinkItemId((prev) => prev || firstItemId);
          }
          setAutomations(extra.automations as unknown as AutomationRule[]);
          setAutoCanManage(canEdit);
          setAutoMigrationRequired(false);
          setChannels([]);
          setCanManageChannels(false);
          setActiveTab((cur) => (cur === 'notifications' ? 'workflows' : cur));
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : t.errLoad);
        } finally {
          setLoading(false);
        }
        return;
      }

      setLocalMode(false);
      if (!key || !neon) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const headers = await authHeader();
        const [toolsRes, boardRes, autoRes, notifRes] = await Promise.all([
          fetch(`/api/project-tools?project=${encodeURIComponent(key)}`, {
            headers,
            cache: 'no-store',
          }),
          fetch(`/api/board?project=${encodeURIComponent(key)}`, {
            headers,
            cache: 'no-store',
          }),
          fetch(`/api/automations?project=${encodeURIComponent(key)}`, {
            headers,
            cache: 'no-store',
          }).catch(() => null),
          fetch(`/api/notification-channels?project=${encodeURIComponent(key)}`, {
            headers,
            cache: 'no-store',
          }).catch(() => null),
        ]);
        const toolsResult = await toolsRes.json();
        if (!toolsRes.ok) throw new Error(toolsResult.error || t.errLoad);
        const mergedTools: ToolsData = { ...empty, ...toolsResult };
        setData(mergedTools);
        if (Array.isArray(mergedTools.designLinks) && mergedTools.designLinks.length > 0) {
          const firstLink = mergedTools.designLinks[0];
          setAnnotationLink((prev) => prev || String(firstLink.id || ''));
          setAnnotationItem((prev) => prev || String(firstLink.item_id || ''));
        }
        if (Array.isArray(mergedTools.items) && mergedTools.items.length > 0) {
          const firstItemId = String(mergedTools.items[0].id || '');
          setAnnotationItem((prev) => prev || firstItemId);
          setNewLinkItemId((prev) => prev || firstItemId);
        }

        if (boardRes.ok) {
          const boardResult = await boardRes.json();
          setProjectName(boardResult.project?.name || '');
          const normalizedBoard = normalizeBoardSnapshot(boardResult.project?.data);
          const cols: KanbanColumn[] = normalizedBoard.columns;
          const cards: KanbanCard[] = normalizedBoard.cards;
          setBoardColumns(cols);
          setBoardCards(cards);
          setAutoTargetColumn((prev) => prev || cols[cols.length - 1]?.id || cols[0]?.id || '');
          const initialExpanded: Record<string, boolean> = {};
          for (const card of cards) {
            initialExpanded[card.epic || 'General'] = true;
          }
          setExpandedEpics(initialExpanded);
        }

        if (autoRes && autoRes.ok) {
          const autoJson = await autoRes.json();
          setAutomations(Array.isArray(autoJson.rules) ? autoJson.rules : []);
          setAutoCanManage(Boolean(autoJson.canManage));
          setAutoMigrationRequired(Boolean(autoJson.migrationRequired));
        }

        if (notifRes && notifRes.ok) {
          const notifJson = await notifRes.json();
          setChannels(Array.isArray(notifJson.channels) ? notifJson.channels : []);
          setCanManageChannels(Boolean(notifJson.canManage));
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      } finally {
        setLoading(false);
      }
    },
    [authHeader, t.errLoad]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('project') || '';
    const tabParam = params.get('tab') as ToolTab | null;
    const isLocal = isWorkspaceLocalMode();
    const validTabs: ToolTab[] = isLocal
      ? ['workflows', 'automations', 'filters', 'tokens', 'annotations']
      : ['workflows', 'automations', 'notifications', 'filters', 'tokens', 'annotations'];
    const timer = window.setTimeout(() => {
      setLocalMode(isLocal);
      setProject(key);
      if (tabParam && validTabs.includes(tabParam)) {
        setActiveTab(tabParam);
      } else if (tabParam === 'notifications' && isLocal) {
        setActiveTab('workflows');
      }
      if (isLocal) {
        void refresh(key);
      } else if (!isNeonConfigured) {
        setLoading(false);
        setError(t.errNeon);
      } else {
        if (neon) {
          void neon.auth.getSession().then(({ data: sessionData }) => {
            if (sessionData.session?.user) {
              setUserId(sessionData.session.user.id);
              setUserName(sessionData.session.user.email?.split('@')[0] || sessionData.session.user.email || '');
            }
          });
        }
        void refresh(key);
      }
    }, 0);
    const handleModeChange = () => {
      void refresh(key);
    };
    window.addEventListener('flowboard:connection-mode-changed', handleModeChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('flowboard:connection-mode-changed', handleModeChange);
    };
  }, [refresh, t.errNeon]);

  const changeTab = (next: ToolTab) => {
    setActiveTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  };

  const { peers: livePeers, connected: liveConnected } = useProjectLive({
    projectKey: project,
    activeView: 'project-tools',
    activeTargetId: activeTab,
    userName,
    enabled: !localMode && Boolean(project) && isNeonConfigured && Boolean(neon),
    getToken: async () => {
      try {
        return (await authHeader()).Authorization.replace(/^Bearer\s+/i, '');
      } catch {
        return null;
      }
    },
    onBoardRevisionChanged: () => {
      if (project) void refresh(project);
    },
  });

  const activeTeammates = livePeers.filter((peer) => peer.userId !== userId);

  const submit =
    (action: () => Promise<void>) => async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError('');
      setNotice('');
      try {
        await action();
        await refresh(project);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errFail);
      } finally {
        setBusy(false);
      }
    };

  const post = async (body: Row, method = 'POST') => {
    if (isWorkspaceLocalMode()) {
      const now = new Date().toISOString();
      const kind = String(body.kind || '');
      const createdDesignLinkId = '';
      await mutateLocalModuleProject(project, (_proj, extra) => {
        if (kind === 'token') {
          const tokKey = String(body.key || '').trim();
          const filtered = extra.tokens.filter((item) => item.token_key !== tokKey);
          return {
            extra: {
              ...extra,
              tokens: [{ token_key: tokKey, category: body.category, value: body.value, updated_at: now }, ...filtered],
            },
          };
        }
        if (kind === 'filter') {
          return {
            extra: {
              ...extra,
              filters: [
                {
                  id: `flt-${Date.now()}`,
                  name: body.name,
                  query: body.query || {},
                  is_shared: Boolean(body.isShared),
                  created_at: now,
                },
                ...extra.filters,
              ],
            },
          };
        }
        if (kind === 'workflow') {
          const isDef = Boolean(body.isDefault);
          const nextList = isDef
            ? extra.workflows.map((w) => ({ ...w, is_default: false }))
            : extra.workflows;
          return {
            extra: {
              ...extra,
              workflows: [
                {
                  id: `wf-${Date.now()}`,
                  name: body.name,
                  item_type: body.itemType || 'task',
                  is_default: isDef,
                  states: body.states || [],
                },
                ...nextList,
              ],
            },
          };
        }
        if (kind === 'annotation' && method === 'PATCH') {
          return {
            extra: {
              ...extra,
              annotations: extra.annotations.map((ann) =>
                String(ann.id) === String(body.id)
                  ? { ...ann, resolved_at: body.resolved ? now : null }
                  : ann
              ),
            },
          };
        }
        if (kind === 'annotation') {
          const itemObj = boardCards.find((c) => c.id === String(body.itemId || ''));
          const linkObj = extra.designLinks.find((l) => String(l.id) === String(body.designLinkId || ''));
          return {
            extra: {
              ...extra,
              annotations: [
                {
                  id: `ann-${Date.now()}`,
                  design_link_id: body.designLinkId,
                  item_id: body.itemId,
                  item_key: itemObj ? itemObj.id.slice(0, 8).toUpperCase() : String(body.itemId || ''),
                  category: body.category || 'layout',
                  x: Number(body.x || 0.5),
                  y: Number(body.y || 0.5),
                  body: String(body.body || ''),
                  resolved_at: null,
                  design_url: linkObj?.url || '',
                  design_title: linkObj?.title || '',
                  created_at: now,
                },
                ...extra.annotations,
              ],
            },
          };
        }
        return { extra };
      });
      return { ok: true, id: createdDesignLinkId };
    }

    const response = await fetch('/api/project-tools', {
      method,
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ project, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || t.errFail);
    return result;
  };

  const saveToken = submit(async () => {
    let value: unknown;
    try {
      value = JSON.parse(tokenValue);
    } catch {
      value = tokenValue;
    }
    await post({
      kind: 'token',
      key: tokenKey,
      category: tokenCategory,
      value,
    });
    setNotice(t.noticeToken);
    setTokenKey('');
    setTokenValue(tokenCategory === 'color' ? '#635bff' : '');
  });

  const saveFilter = submit(async () => {
    const query: Record<string, string> = {};
    if (filterSearchText.trim()) query.search = filterSearchText.trim();
    if (filterPriority) query.priority = filterPriority;
    if (filterStatus) query.status = filterStatus;
    await post({
      kind: 'filter',
      name: filterName,
      query,
      isShared: filterShared,
    });
    setNotice(t.noticeFilter);
    setFilterName('');
    setFilterSearchText('');
    setFilterStatus('');
    setFilterPriority('');
  });

  const saveWorkflow = submit(async () => {
    const payloadStates = stages
      .filter((stage) => stage.label.trim())
      .map((stage, idx) => ({
        key: stage.key.trim() || slugKey(stage.label, idx),
        label: stage.label.trim(),
        color: stage.color,
        wipLimit: stage.wipLimit.trim() ? Number(stage.wipLimit) : null,
        definitionOfDone: stage.definitionOfDone.trim(),
        requireQaPass: stage.requireQaPass === true,
        requireDesignApproved: stage.requireDesignApproved === true,
      }));
    await post({
      kind: 'workflow',
      name: workflowName,
      itemType: workflowItemType,
      isDefault: workflowIsDefault,
      states: payloadStates,
    });
    setNotice(t.noticeWorkflow);
    setWorkflowName('');
    setShowWorkflowBuilder(false);
  });

  const saveAnnotation = submit(async () => {
    await post({
      kind: 'annotation',
      designLinkId: annotationLink,
      itemId: annotationItem,
      category: annotationCategory,
      x: Number(annotationX),
      y: Number(annotationY),
      body: annotationBody,
    });
    setNotice(t.noticeAnnotation);
    setAnnotationBody('');
  });

  const createDesignLinkQuick = submit(async () => {
    if (isWorkspaceLocalMode()) {
      const linkId = `dl-${Date.now()}`;
      const matchedItem = boardCards.find((c) => c.id === newLinkItemId);
      await mutateLocalModuleProject(project, (_proj, extra) => ({
        extra: {
          ...extra,
          designLinks: [
            {
              id: linkId,
              item_id: newLinkItemId,
              item_key: matchedItem ? matchedItem.id.slice(0, 8).toUpperCase() : newLinkItemId,
              title: newLinkTitle,
              url: newLinkUrl,
              provider: /figma\.com/i.test(newLinkUrl) ? 'figma' : 'design',
              frame_image_url: newLinkFrameImage || null,
              created_at: new Date().toISOString(),
            },
            ...extra.designLinks,
          ],
        },
      }));
      setAnnotationLink(linkId);
      setAnnotationItem(newLinkItemId);
      setNewLinkTitle('');
      setNewLinkUrl('');
      setNewLinkFrameImage('');
      setShowNewDesignLinkForm(false);
      setNotice(t.annotationCreatedLink);
      return;
    }

    const res = await fetch('/api/design-links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({
        project,
        itemId: newLinkItemId,
        title: newLinkTitle,
        url: newLinkUrl,
        frameImageUrl: newLinkFrameImage,
      }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || t.errFail);
    if (result.link?.id) {
      setAnnotationLink(String(result.link.id));
      if (result.link?.item_id) setAnnotationItem(String(result.link.item_id));
    }
    setNewLinkTitle('');
    setNewLinkUrl('');
    setNewLinkFrameImage('');
    setShowNewDesignLinkForm(false);
    setNotice(t.annotationCreatedLink);
  });

  const handleFrameFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError(t.errMockupFormat);
      return;
    }
    if (file.size > 1_500_000) {
      setError(t.errMockupSize);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const encoded = typeof reader.result === 'string' ? reader.result : '';
      if (validateSafeImageSource(encoded)) {
        setNewLinkFrameImage(encoded);
        setError('');
      } else {
        setError(t.errMockupInvalid);
      }
    };
    reader.readAsDataURL(file);
  };

  const copyTokenExport = async (format: 'css' | 'tailwind' | 'json') => {
    const output = exportDesignTokens(data.tokens, format);
    try {
      await navigator.clipboard.writeText(output);
      setNotice(t.tokenCopied);
    } catch {
      setError(t.errClipboard);
    }
  };

  const seedStarterTokens = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const starters = [
        { key: 'color.brand.primary', category: 'color', value: '#635bff' },
        { key: 'color.surface.canvas', category: 'color', value: '#f8f9fb' },
        { key: 'color.ink.primary', category: 'color', value: '#0f172a' },
        { key: 'color.status.success', category: 'color', value: '#10b981' },
        { key: 'spacing.card.padding', category: 'spacing', value: '16px' },
        { key: 'typography.heading.display', category: 'typography', value: '600 / 24px / -0.02em' },
      ];
      for (const tok of starters) {
        await post({ kind: 'token', ...tok });
      }
      setNotice(lang === 'id' ? '6 starter design token berhasil ditambahkan.' : '6 starter design tokens added.');
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const attachFrameToSelectedLink = async (linkId: string, file: File | undefined) => {
    if (!file || !linkId) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError(t.errMockupFormat);
      return;
    }
    if (file.size > 1_500_000) {
      setError(t.errMockupSize);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const encoded = typeof reader.result === 'string' ? reader.result : '';
      if (!validateSafeImageSource(encoded)) {
        setError(t.errMockupInvalid);
        return;
      }
      setBusy(true);
      setError('');
      try {
        if (isWorkspaceLocalMode()) {
          await mutateLocalModuleProject(project, (_proj, extra) => ({
            extra: {
              ...extra,
              designLinks: extra.designLinks.map((l) =>
                String(l.id) === linkId ? { ...l, frame_image_url: encoded } : l
              ),
            },
          }));
          setNotice(lang === 'id' ? 'Mockup frame berhasil dipasang.' : 'Frame mockup attached.');
          await refresh(project);
          return;
        }
        const res = await fetch('/api/design-links', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
          body: JSON.stringify({ project, id: linkId, frameImageUrl: encoded }),
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || t.errFail);
        setNotice(lang === 'id' ? 'Mockup frame berhasil dipasang.' : 'Frame mockup attached.');
        await refresh(project);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errFail);
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleAnnotationResolved = async (id: string, resolved: boolean) => {
    setBusy(true);
    setError('');
    try {
      await post({ kind: 'annotation', id, resolved }, 'PATCH');
      setNotice(t.noticeResolved);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const saveAutomation = submit(async () => {
    if (isWorkspaceLocalMode()) {
      await mutateLocalModuleProject(project, (_proj, extra) => ({
        extra: {
          ...extra,
          automations: [
            {
              id: `auto-${Date.now()}`,
              name: autoName,
              trigger_type: autoTrigger,
              action_type: autoAction,
              target_column_id: autoAction === 'move_column' ? autoTargetColumn : null,
              enabled: true,
              last_triggered_at: null,
              trigger_count: 0,
            },
            ...extra.automations,
          ],
        },
      }));
      setAutoName('');
      setNotice(t.autoNoticeSaved);
      return;
    }

    const res = await fetch('/api/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({
        project,
        name: autoName,
        triggerType: autoTrigger,
        actionType: autoAction,
        targetColumnId: autoAction === 'move_column' ? autoTargetColumn : '',
      }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || t.errFail);
    setAutoName('');
    setNotice(t.autoNoticeSaved);
  });

  const toggleAutomationRule = async (id: string, enabled: boolean) => {
    setBusy(true);
    setError('');
    try {
      if (isWorkspaceLocalMode()) {
        await mutateLocalModuleProject(project, (_proj, extra) => ({
          extra: {
            ...extra,
            automations: extra.automations.map((r) => (String(r.id) === id ? { ...r, enabled } : r)),
          },
        }));
        await refresh(project);
        return;
      }
      const res = await fetch('/api/automations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ project, id, enabled }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errFail);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const deleteAutomationRule = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      if (isWorkspaceLocalMode()) {
        await mutateLocalModuleProject(project, (_proj, extra) => ({
          extra: {
            ...extra,
            automations: extra.automations.filter((r) => String(r.id) !== id),
          },
        }));
        await refresh(project);
        return;
      }
      const res = await fetch(
        `/api/automations?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: await authHeader() }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errFail);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const saveChannel = submit(async () => {
    const res = await fetch('/api/notification-channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({
        project,
        name: channelName,
        channelType,
        target: channelTarget,
        eventFilter: channelEventFilter,
      }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || t.errFail);
    setChannelName('');
    setChannelTarget('');
    setNotice(t.notifSaved);
  });

  const testChannel = async (id: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/notification-channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ project, kind: 'test', id }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errFail);
      setNotice(t.notifTestSent);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const toggleChannel = async (id: string, enabled: boolean) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/notification-channels', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ project, id, enabled }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errFail);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  const deleteChannel = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(
        `/api/notification-channels?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: await authHeader() }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errFail);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  // Group live board cards into Epic -> Task Tree
  const featureTree = useMemo(() => {
    const colMap = new Map(boardColumns.map((c) => [c.id, c]));
    const filtered = boardCards.filter((card) => {
      if (treeColumn !== 'all' && card.columnId !== treeColumn) return false;
      if (!treeSearch.trim()) return true;
      const q = treeSearch.toLowerCase();
      return (
        card.title.toLowerCase().includes(q) ||
        card.epic.toLowerCase().includes(q) ||
        card.assignee?.name?.toLowerCase().includes(q)
      );
    });

    const groups = new Map<string, KanbanCard[]>();
    for (const card of filtered) {
      const epicName = card.epic?.trim() || 'General';
      const list = groups.get(epicName) || [];
      list.push(card);
      groups.set(epicName, list);
    }

    return Array.from(groups.entries()).map(([epic, cards]) => {
      const doneCount = cards.filter((c) =>
        /done|selesai|released/i.test(colMap.get(c.columnId)?.name || c.columnId)
      ).length;
      const pct = cards.length ? Math.round((doneCount / cards.length) * 100) : 0;
      return { epic, cards, doneCount, pct, colMap };
    });
  }, [boardCards, boardColumns, treeColumn, treeSearch]);

  const moveStage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stages.length) return;
    setStages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const button = (label: string) => (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-indigo-700 disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      <span>{label}</span>
    </button>
  );

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection="tools"
        project={project}
        projectName={projectName}
        lang={lang}
        onChangeLang={setLang}
        rightExtra={
          activeTeammates.length > 0 ? (
            <span
              title={activeTeammates.map((p) => `${p.userName || 'Rekan'} (${p.activeView})`).join(', ')}
              className="hidden items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              <Users className="h-3 w-3" />
              <span>{activeTeammates.length + 1} online</span>
            </span>
          ) : null
        }
      />

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {t.title}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh(project)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
        </div>

        {/* Grouped Navigation Tabs */}
        <nav
          className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-[#111827]"
          aria-label="Workflows, rules, and design system navigation"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {t.groupRules}:
            </span>
            {(
              [
                ['workflows', t.tabWorkflows, GitMerge],
                ['automations', t.tabAutomations, Zap],
                ...(!localMode ? ([['notifications', t.tabNotifications, Bell]] as const) : []),
                ['filters', t.tabFilters, Filter],
              ] as Array<[ToolTab, string, typeof GitMerge]>
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => changeTab(id)}
                aria-current={activeTab === id ? 'page' : undefined}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === id
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-[#F8F9FB] text-slate-600 hover:border-indigo-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {data.permissions.design && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0 dark:border-slate-800">
              <span className="mr-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {t.groupDesign}:
              </span>
              {(
                [
                  ['tokens', t.tabTokens, Palette],
                  ['annotations', t.tabAnnotations, MapPin],
                ] as Array<[ToolTab, string, typeof GitMerge]>
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => changeTab(id)}
                  aria-current={activeTab === id ? 'page' : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === id
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-[#F8F9FB] text-slate-600 hover:border-indigo-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </nav>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {notice}
          </p>
        )}

        {loading ? (
          <div className="grid min-h-64 place-items-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {activeTab === 'workflows' && (
              <>
                {/* 1. Visual Workflow Flowchart & Builder */}
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {t.flowchartTitle}
                      </h2>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {t.flowchartSubtitle}
                      </p>
                    </div>
                    {data.permissions.workflow && (
                      <button
                        type="button"
                        onClick={() => setShowWorkflowBuilder((open) => !open)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{showWorkflowBuilder ? t.closeBuilder : t.toggleBuilder}</span>
                      </button>
                    )}
                  </div>

                  {/* Visual No-Code Workflow Builder */}
                  {data.permissions.workflow && showWorkflowBuilder && (
                    <form
                      onSubmit={saveWorkflow}
                      className="mt-5 rounded-xl border border-indigo-200/80 bg-[#F8F9FB] p-5 dark:border-indigo-900/60 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {t.presetLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => setStages([...getWorkflowPresets(lang).agile])}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t.presetAgile}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStages([...getWorkflowPresets(lang).qa])}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t.presetQa}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStages([...getWorkflowPresets(lang).discovery])}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t.presetDiscovery}
                        </button>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <label className="block text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-300">
                          {t.workflowName}
                          <input
                            required
                            value={workflowName}
                            onChange={(e) => setWorkflowName(e.target.value)}
                            placeholder={t.workflowNamePlaceholder}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.itemTypeLabel}
                          <select
                            value={workflowItemType}
                            onChange={(e) => setWorkflowItemType(e.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                          >
                            <option value="task">Task</option>
                            <option value="bug">Bug</option>
                            <option value="story">User Story</option>
                            <option value="epic">Epic</option>
                          </select>
                        </label>
                      </div>

                      <div className="mt-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.stagesLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setStages((prev) => [
                                ...prev,
                                {
                                  key: '',
                                  label: '',
                                  color: STAGE_COLORS[prev.length % STAGE_COLORS.length],
                                  wipLimit: '',
                                  definitionOfDone: '',
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{t.addStage}</span>
                          </button>
                        </div>

                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          {stages.map((stage, index) => (
                            <div
                              key={index}
                              className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-[#111827]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-400">
                                  #{String(index + 1).padStart(2, '0')}
                                </span>
                                <div className="flex items-center gap-1">
                                  {STAGE_COLORS.map((hex) => (
                                    <button
                                      key={hex}
                                      type="button"
                                      onClick={() =>
                                        setStages((prev) =>
                                          prev.map((s, i) =>
                                            i === index ? { ...s, color: hex } : s
                                          )
                                        )
                                      }
                                      aria-label={`Color ${hex}`}
                                      className={`h-4 w-4 rounded-full border ${
                                        stage.color === hex
                                          ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900'
                                          : 'border-slate-200 dark:border-slate-600'
                                      }`}
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                  <button
                                    type="button"
                                    disabled={index === 0}
                                    onClick={() => moveStage(index, -1)}
                                    className="ml-1 rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                                    aria-label="Move stage left"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === stages.length - 1}
                                    onClick={() => moveStage(index, 1)}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                                    aria-label="Move stage right"
                                  >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                  {stages.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStages((prev) => prev.filter((_, i) => i !== index))
                                      }
                                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                      aria-label="Remove stage"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_92px]">
                                <input
                                  required
                                  value={stage.label}
                                  placeholder={t.stageLabelPh}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setStages((prev) =>
                                      prev.map((s, i) =>
                                        i === index
                                          ? {
                                              ...s,
                                              label: val,
                                              key: slugKey(val, index),
                                            }
                                          : s
                                      )
                                    );
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={1000}
                                  value={stage.wipLimit}
                                  placeholder={t.stageWipPh}
                                  onChange={(e) =>
                                    setStages((prev) =>
                                      prev.map((s, i) =>
                                        i === index ? { ...s, wipLimit: e.target.value } : s
                                      )
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                              </div>

                              <input
                                value={stage.definitionOfDone}
                                placeholder={t.stageDodPh}
                                onChange={(e) =>
                                  setStages((prev) =>
                                    prev.map((s, i) =>
                                      i === index
                                        ? { ...s, definitionOfDone: e.target.value }
                                        : s
                                    )
                                  )
                                }
                                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              />
                              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                                <label className="inline-flex items-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={stage.requireQaPass === true}
                                    onChange={(e) =>
                                      setStages((prev) =>
                                        prev.map((s, i) =>
                                          i === index ? { ...s, requireQaPass: e.target.checked } : s
                                        )
                                      )
                                    }
                                  />
                                  <span>{t.guardQaPass}</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={stage.requireDesignApproved === true}
                                    onChange={(e) =>
                                      setStages((prev) =>
                                        prev.map((s, i) =>
                                          i === index ? { ...s, requireDesignApproved: e.target.checked } : s
                                        )
                                      )
                                    }
                                  />
                                  <span>{t.guardDesignApproved}</span>
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={workflowIsDefault}
                            onChange={(e) => setWorkflowIsDefault(e.target.checked)}
                          />
                          <span>{t.defaultCheck}</span>
                        </label>
                        {button(t.createWorkflow)}
                      </div>
                    </form>
                  )}

                  {/* Existing Workflows Rendered as Interactive Flowchart Nodes */}
                  {data.workflows.length === 0 ? (
                    <p className="mt-5 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t.noWorkflows}
                    </p>
                  ) : (
                    <div className="mt-5 space-y-5">
                      {data.workflows.map((workflow) => {
                        const flowStates = Array.isArray(workflow.states) ? workflow.states : [];
                        const activeInspector =
                          selectedStage?.workflowId === workflow.id ? selectedStage.stage : null;
                        return (
                          <div
                            key={workflow.id}
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                                  {workflow.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {workflow.item_type}
                                  {workflow.is_default ? ' · default' : ''} · {flowStates.length}{' '}
                                  {t.stagesUnit}
                                </p>
                              </div>
                            </div>

                            {/* Connected Flowchart Canvas */}
                            <div className="mt-4 flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
                              {flowStates.map((stage, idx) => {
                                const isSelected =
                                  selectedStage?.workflowId === workflow.id &&
                                  selectedStage.stage.key === stage.key;
                                return (
                                  <div
                                    key={stage.key || idx}
                                    className="flex items-center gap-2"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedStage({ workflowId: workflow.id, stage })
                                      }
                                      className={`min-w-[156px] rounded-xl border bg-white px-3.5 py-2.5 text-left transition-colors dark:bg-[#111827] ${
                                        isSelected
                                          ? 'border-indigo-500 ring-2 ring-indigo-100 dark:ring-indigo-900/50'
                                          : 'border-slate-200 hover:border-indigo-300 dark:border-slate-700 dark:hover:border-indigo-500'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-400">
                                          <span
                                            className="h-2.5 w-2.5 rounded-full"
                                            style={{
                                              backgroundColor: stage.color || '#64748B',
                                            }}
                                          />
                                          {String(idx + 1).padStart(2, '0')}
                                        </span>
                                        {stage.wipLimit ? (
                                          <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                            WIP {stage.wipLimit}
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                                        {stage.label}
                                      </p>
                                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                                        {stage.key}
                                      </p>
                                    </button>
                                    {idx < flowStates.length - 1 && (
                                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Selected Stage Inspector */}
                            {activeInspector && (
                              <div className="mt-4 rounded-xl border border-indigo-200/80 bg-white p-4 text-xs dark:border-indigo-900/60 dark:bg-[#111827]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-slate-900 dark:text-white">
                                    {t.stageInspector}: {activeInspector.label} (
                                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                                      {activeInspector.key}
                                    </span>
                                    )
                                  </p>
                                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    {t.stageWipText}{' '}
                                    {activeInspector.wipLimit ?? t.noWip}
                                  </span>
                                </div>
                                <p className="mt-2 text-slate-600 dark:text-slate-300">
                                  <strong className="text-slate-800 dark:text-slate-100">{t.stageDodText}</strong>{' '}
                                  {activeInspector.definitionOfDone || t.noDod}
                                </p>
                                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                                  <strong className="text-slate-800 dark:text-slate-100">{t.guardSummary}</strong>{' '}
                                  {activeInspector.requireQaPass || activeInspector.requireDesignApproved ? (
                                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                                      <ShieldCheck className="h-3.5 w-3.5" />
                                      {[
                                        activeInspector.requireQaPass ? t.guardQaPass : '',
                                        activeInspector.requireDesignApproved ? t.guardDesignApproved : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  ) : (
                                    <span>{t.guardNone}</span>
                                  )}
                                </p>
                                <p className="mt-1 font-mono text-[11px] text-slate-400">
                                  {t.stagePermission}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 2. Live Feature & Task Hierarchy Tree */}
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                        <FolderTree className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span>{t.treeTitle}</span>
                      </h2>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {t.treeSubtitle}
                      </p>
                    </div>
                    <Link
                      href={`/board?project=${encodeURIComponent(project)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                    >
                      <span>{t.openBoard}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {/* Tree Controls */}
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        value={treeSearch}
                        onChange={(e) => setTreeSearch(e.target.value)}
                        placeholder={t.treeSearch}
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <select
                      value={treeColumn}
                      onChange={(e) => setTreeColumn(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="all">{t.treeAllCols}</option>
                      {boardColumns.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, boolean> = {};
                        for (const group of featureTree) next[group.epic] = true;
                        setExpandedEpics(next);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {t.expandAll}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedEpics({})}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {t.collapseAll}
                    </button>
                  </div>

                  {featureTree.length === 0 ? (
                    <p className="mt-5 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t.treeEmpty}
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {featureTree.map(({ epic, cards, doneCount, pct, colMap }) => {
                        const isOpen = expandedEpics[epic] !== false;
                        return (
                          <div
                            key={epic}
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] dark:border-slate-800 dark:bg-slate-900"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedEpics((prev) => ({ ...prev, [epic]: !isOpen }))
                              }
                              className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left"
                            >
                              <div className="flex items-center gap-2.5">
                                {isOpen ? (
                                  <ChevronDown className="h-4 w-4 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-slate-400" />
                                )}
                                <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                                  {epic}
                                </span>
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  · {cards.length} {t.taskUnit}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  {doneCount}/{cards.length} ({pct}%)
                                </span>
                                <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <span
                                    className="block h-full rounded-full bg-indigo-600"
                                    style={{ width: `${pct}%` }}
                                  />
                                </span>
                              </div>
                            </button>

                            {isOpen && (
                              <ul className="space-y-2 border-t border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
                                {cards.map((card) => {
                                  const col = colMap.get(card.columnId);
                                  const checklist = Array.isArray(card.checklist) ? card.checklist : [];
                                  const clDone = checklist.filter((c) => c.completed).length;
                                  const clTotal = checklist.length;
                                  return (
                                    <li
                                      key={card.id}
                                      className="rounded-lg border border-slate-200/80 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                          <span
                                            className="h-2 w-2 shrink-0 rounded-full"
                                            style={{
                                              backgroundColor: col?.color || '#64748B',
                                            }}
                                          />
                                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                            {card.title}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                                          <span>{col?.name || card.columnId}</span>
                                          <span>·</span>
                                          <span className="capitalize">{card.priority}</span>
                                          {card.assignee?.name ? (
                                            <>
                                              <span>·</span>
                                              <span>{card.assignee.name}</span>
                                            </>
                                          ) : null}
                                          {card.dueDate ? (
                                            <>
                                              <span>·</span>
                                              <span className="font-mono tabular-nums">
                                                {card.dueDate}
                                              </span>
                                            </>
                                          ) : null}
                                        </div>
                                      </div>

                                      {clTotal > 0 && (
                                        <ul className="mt-2 space-y-1 border-t border-slate-200/70 pt-2 pl-4 dark:border-slate-800">
                                          {checklist.map((item) => (
                                            <li
                                              key={item.id}
                                              className={`flex items-center gap-2 text-[11px] ${
                                                item.completed
                                                  ? 'text-slate-400 line-through'
                                                  : 'text-slate-600 dark:text-slate-300'
                                              }`}
                                            >
                                              <Check
                                                className={`h-3 w-3 shrink-0 ${
                                                  item.completed
                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                    : 'text-slate-300 dark:text-slate-600'
                                                }`}
                                              />
                                              <span>{item.text}</span>
                                            </li>
                                          ))}
                                          <li className="font-mono text-[10px] tabular-nums text-slate-400">
                                            {clDone}/{clTotal} {t.subtasksDone}
                                          </li>
                                        </ul>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}

            {activeTab === 'automations' && (() => {
              const autoFormOpen = isToolFormOpen('automations', automations.length === 0);
              return (
              <>
              <div className={`grid gap-5 ${autoFormOpen ? 'lg:grid-cols-2' : ''}`}>
                {autoFormOpen && (
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        <Zap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span>{t.autoTitle}</span>
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t.autoDesc}</p>
                    </div>
                    {automations.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('automations', false)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        {lang === 'id' ? 'Tutup' : 'Close'}
                      </button>
                    )}
                  </div>
                  {autoMigrationRequired && (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                      {t.autoMigrationNote}
                    </p>
                  )}

                  <form onSubmit={saveAutomation} className="mt-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.autoNameLabel}
                      <input
                        required
                        disabled={!autoCanManage || autoMigrationRequired}
                        value={autoName}
                        onChange={(e) => setAutoName(e.target.value)}
                        placeholder={t.autoNamePh}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.autoTriggerLabel}
                      <select
                        disabled={!autoCanManage || autoMigrationRequired}
                        value={autoTrigger}
                        onChange={(e) => setAutoTrigger(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {Object.entries(t.triggers).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.autoActionLabel}
                      <select
                        disabled={!autoCanManage || autoMigrationRequired}
                        value={autoAction}
                        onChange={(e) => setAutoAction(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {Object.entries(t.actions).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {autoAction === 'move_column' && (
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.autoTargetColLabel}
                        <select
                          required
                          disabled={!autoCanManage || autoMigrationRequired}
                          value={autoTargetColumn}
                          onChange={(e) => setAutoTargetColumn(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {boardColumns.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {autoCanManage && !autoMigrationRequired && button(t.autoSaveBtn)}
                  </form>
                </section>
                )}

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.autoRulesList} ({automations.length})
                    </h2>
                    {autoCanManage && !autoMigrationRequired && !autoFormOpen && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('automations', false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.autoSaveBtn}</span>
                      </button>
                    )}
                  </div>
                  {automations.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t.autoNoRules}
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {automations.map((rule) => {
                        const targetCol = boardColumns.find(
                          (c) => c.id === rule.target_column_id
                        );
                        return (
                          <li
                            key={rule.id}
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white">{rule.name}</p>
                                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                  {(t.triggers as Record<string, string>)[rule.trigger_type] ||
                                    rule.trigger_type}{' '}
                                  →{' '}
                                  {(t.actions as Record<string, string>)[rule.action_type] ||
                                    rule.action_type}
                                  {rule.action_type === 'move_column' && rule.target_column_id
                                    ? ` (${targetCol?.name || rule.target_column_id})`
                                    : ''}
                                </p>
                                <p className="mt-1 font-mono text-[10px] tabular-nums text-slate-400">
                                  {rule.trigger_count} {t.autoRunsSuffix}
                                  {rule.last_triggered_at
                                    ? ` · ${new Date(rule.last_triggered_at).toLocaleString(
                                        lang === 'id' ? 'id-ID' : 'en-US'
                                      )}`
                                    : ''}
                                </p>
                              </div>
                              {autoCanManage && (
                                <div className="flex shrink-0 items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void toggleAutomationRule(rule.id, !rule.enabled)
                                    }
                                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                                      rule.enabled
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                    }`}
                                  >
                                    {rule.enabled ? t.autoEnabled : t.autoDisabled}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void deleteAutomationRule(rule.id)}
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                    aria-label="Delete rule"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
              {/* Execution Logs Table */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {t.logsTitle} ({data.automationLogs.length})
                </h2>
                {data.automationLogs.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.logsEmpty}</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <th className="py-2 pr-3">{t.logColRule}</th>
                          <th className="py-2 pr-3">{t.logColTrigger}</th>
                          <th className="py-2 pr-3">{t.logColStatus}</th>
                          <th className="py-2 pr-3">{t.logColDetail}</th>
                          <th className="py-2 text-right">{t.logColTime}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {data.automationLogs.slice(0, 12).map((log) => (
                          <tr key={String(log.id)}>
                            <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                              {String(log.rule_name || log.channel_type || '-')}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {String(log.trigger_type)} · {String(log.action_type)}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px] font-semibold">
                              <span
                                className={
                                  String(log.status) === 'success'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : String(log.status) === 'failed'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-500'
                                }
                              >
                                {String(log.status)}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                              {String(log.detail || log.target_summary || '')}
                            </td>
                            <td className="py-2 text-right font-mono text-[11px] tabular-nums text-slate-400">
                              {log.created_at
                                ? new Date(String(log.created_at)).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')
                                : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              </>
              );
            })()}

            {activeTab === 'notifications' && !localMode && (() => {
              const notifFormOpen = isToolFormOpen('notifications', channels.length === 0);
              return (
              <div className="space-y-5">
              <div className={`grid gap-5 ${notifFormOpen ? 'lg:grid-cols-2' : ''}`}>
                {notifFormOpen && (
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span>{t.notifTitle}</span>
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t.notifDesc}</p>
                    </div>
                    {channels.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('notifications', false)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        {lang === 'id' ? 'Tutup' : 'Close'}
                      </button>
                    )}
                  </div>

                  <form onSubmit={saveChannel} className="mt-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.notifName}
                      <input
                        required
                        disabled={!canManageChannels}
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                        placeholder={t.notifNamePh}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.notifType}
                        <select
                          disabled={!canManageChannels}
                          value={channelType}
                          onChange={(e) => setChannelType(e.target.value as 'slack' | 'discord' | 'telegram' | 'webhook' | 'email')}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="slack">Slack Incoming Webhook</option>
                          <option value="discord">Discord Webhook</option>
                          <option value="telegram">Telegram Bot (token:chat_id)</option>
                          <option value="webhook">Custom JSON Webhook</option>
                          <option value="email">Email (Resend)</option>
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.notifFilter}
                        <select
                          disabled={!canManageChannels}
                          value={channelEventFilter}
                          onChange={(e) => setChannelEventFilter(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="all">{lang === 'id' ? 'Semua Event Penting' : 'All Key Events'}</option>
                          <option value="bug">Bug & Security</option>
                          <option value="qa">QA & Test Runs</option>
                          <option value="git">Git PR & Commits</option>
                          <option value="sla">SLA Overdue</option>
                          <option value="ops.deploy">DevOps Deploy & Release</option>
                          <option value="ops.incident">Operational Incidents</option>
                        </select>
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.notifTarget}
                      <input
                        required
                        disabled={!canManageChannels}
                        value={channelTarget}
                        onChange={(e) => setChannelTarget(e.target.value)}
                        placeholder={
                          channelType === 'telegram'
                            ? '123456:ABC-DEF...:-1001234567890'
                            : channelType === 'discord'
                              ? 'https://discord.com/api/webhooks/...'
                              : channelType === 'email'
                                ? 'qa@perusahaan.com'
                                : t.notifTargetPh
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs font-normal outline-none focus:border-indigo-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    {channelType === 'telegram' && (
                      <p className="rounded-lg border border-indigo-200/80 bg-indigo-50/50 px-3 py-2 text-[11px] text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
                        {lang === 'id'
                          ? 'Format Telegram: <bot_token>:<chat_id> (atau :<topic_id> untuk forum supergroup). Token otomatis disamarkan di daftar.'
                          : 'Telegram format: <bot_token>:<chat_id> (optional :<topic_id>). Bot tokens are masked in UI responses.'}
                      </p>
                    )}
                    {canManageChannels && button(t.notifSave)}
                  </form>
                </section>
                )}

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.notifList} ({channels.length})
                    </h2>
                    {canManageChannels && !notifFormOpen && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('notifications', false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.notifSave}</span>
                      </button>
                    )}
                  </div>
                  {channels.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t.notifEmpty}
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {channels.map((ch) => (
                        <li
                          key={ch.id}
                          className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white">{ch.name}</p>
                              <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {ch.channel_type.toUpperCase()} · {ch.event_filter} · {ch.target}
                              </p>
                              {ch.last_error && (
                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                  {ch.last_error}
                                </p>
                              )}
                            </div>
                            {canManageChannels && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void testChannel(ch.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>{t.notifTest}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void toggleChannel(ch.id, !ch.enabled)}
                                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                                    ch.enabled
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                  }`}
                                >
                                  {ch.enabled ? t.autoEnabled : t.autoDisabled}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void deleteChannel(ch.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                  aria-label="Delete channel"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-[#111827]">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {lang === 'id' ? 'Two-Way ChatOps Bot (Telegram & Discord)' : 'Two-Way ChatOps Bot (Telegram & Discord)'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Hubungkan Telegram/Discord bot webhook ke endpoint berikut agar developer dapat mengetik /list, /task, /status, /comment, atau /incident langsung dari chat:'
                    : 'Point Telegram/Discord webhooks here so engineers can run /list, /task, /status, /comment, or /incident directly from chat:'}
                </p>
                <code className="mt-2 block overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-indigo-200">
                  POST /api/chatops/webhook?project={project || 'PROJECT'} (Header: X-FlowBoard-ChatOps-Secret)
                </code>
              </div>
              </div>
              );
            })()}

            {activeTab === 'filters' && (() => {
              const filterFormOpen = isToolFormOpen('filters', data.filters.length === 0);
              return (
              <div className={`grid gap-5 ${filterFormOpen ? 'lg:grid-cols-2' : ''}`}>
                {filterFormOpen && (
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t.filterCard}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.filterHint}</p>
                    </div>
                    {data.filters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('filters', false)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        {lang === 'id' ? 'Tutup' : 'Close'}
                      </button>
                    )}
                  </div>
                  <form onSubmit={saveFilter} className="mt-4 space-y-3">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.filterName}
                      <input
                        required
                        value={filterName}
                        onChange={(e) => setFilterName(e.target.value)}
                        placeholder={t.filterNamePlaceholder}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.filterSearchLabel}
                      <input
                        value={filterSearchText}
                        onChange={(e) => setFilterSearchText(e.target.value)}
                        placeholder={t.filterSearchPlaceholder}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.filterStatusLabel}
                        <select
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">{t.allStatuses}</option>
                          {boardColumns.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.filterPriorityLabel}
                        <select
                          value={filterPriority}
                          onChange={(e) => setFilterPriority(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">{t.allPriorities}</option>
                          <option value="high">{t.prioHigh}</option>
                          <option value="medium">{t.prioMedium}</option>
                          <option value="low">{t.prioLow}</option>
                        </select>
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={filterShared}
                        onChange={(e) => setFilterShared(e.target.checked)}
                      />
                      <span>{t.filterSharedLabel}</span>
                    </label>
                    {button(t.saveFilter)}
                  </form>
                </section>
                )}

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.savedFiltersTitle} ({data.filters.length})
                    </h2>
                    {!filterFormOpen && (
                      <button
                        type="button"
                        onClick={() => toggleToolForm('filters', false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.saveFilter}</span>
                      </button>
                    )}
                  </div>
                  {data.filters.length === 0 ? (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t.noFilters}</p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {data.filters.map((filter) => {
                        const q = (filter.query || {}) as Record<string, string>;
                        const parts = [
                          q.status ? `${t.filterPartStatus}: ${q.status}` : '',
                          q.priority ? `${t.filterPartPriority}: ${q.priority}` : '',
                          q.search ? `${t.filterPartSearch}: "${q.search}"` : '',
                        ].filter(Boolean);
                        return (
                          <li
                            key={String(filter.id)}
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {String(filter.name)}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {filter.is_shared ? t.sharedLabel : t.privateLabel}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                              {parts.length ? parts.join(' · ') : JSON.stringify(filter.query)}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
              );
            })()}

            {activeTab === 'tokens' && data.permissions.design && (() => {
              const liveContrast = tokenCategory === 'color' ? computeContrastInfo(tokenValue) : null;
              const tokenFormOpen = isToolFormOpen('tokens', data.tokens.length === 0);
              return (
                <div className={`grid gap-5 ${tokenFormOpen ? 'lg:grid-cols-[400px_1fr]' : ''}`}>
                  {tokenFormOpen && (
                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t.tokensCard}
                      </h2>
                      {data.tokens.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleToolForm('tokens', false)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          {lang === 'id' ? 'Tutup' : 'Close'}
                        </button>
                      )}
                    </div>
                    <form onSubmit={saveToken} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.tokenKey}
                        <input
                          required
                          value={tokenKey}
                          onChange={(e) => setTokenKey(e.target.value)}
                          placeholder="color.brand.primary"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.category}
                        <select
                          value={tokenCategory}
                          onChange={(e) => setTokenCategory(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="color">{t.catColor}</option>
                          <option value="typography">{t.catTypography}</option>
                          <option value="spacing">{t.catSpacing}</option>
                          <option value="component">{t.catComponent}</option>
                          <option value="link">{t.catLink}</option>
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.tokenValue}
                        <div className="mt-1.5 flex items-center gap-2">
                          {tokenCategory === 'color' && (
                            <input
                              type="color"
                              aria-label="Color picker"
                              value={/^#[0-9a-f]{6}$/i.test(tokenValue) ? tokenValue : '#635bff'}
                              onChange={(e) => setTokenValue(e.target.value)}
                              className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
                            />
                          )}
                          <input
                            required
                            value={tokenValue}
                            onChange={(e) => setTokenValue(e.target.value)}
                            placeholder={tokenCategory === 'color' ? '#635bff' : tokenCategory === 'spacing' ? '16px' : '1.5rem / 600'}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </label>
                      {liveContrast && (
                        <div
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-700"
                          style={{ backgroundColor: liveContrast.hex, color: liveContrast.textColor }}
                        >
                          <span className="font-semibold">{t.contrastPreview}</span>
                          <span className="font-mono text-[11px] tabular-nums">
                            {liveContrast.contrastRatio}:1 · {liveContrast.wcagAa ? 'WCAG AA' : 'Low Contrast'}
                          </span>
                        </div>
                      )}
                      {button(t.saveToken)}
                    </form>
                  </section>
                  )}

                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t.tokenStudioTitle} ({data.tokens.length})
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!tokenFormOpen && (
                          <button
                            type="button"
                            onClick={() => toggleToolForm('tokens', false)}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{t.saveToken}</span>
                          </button>
                        )}
                      {data.tokens.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => void copyTokenExport('css')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{t.tokenCopyCss}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyTokenExport('tailwind')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{t.tokenCopyTailwind}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyTokenExport('json')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{t.tokenCopyJson}</span>
                          </button>
                        </>
                      )}
                      </div>
                    </div>
                    {data.tokens.length === 0 ? (
                      <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-700">
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t.noTokens}</p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void seedStarterTokens()}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          <Palette className="h-3.5 w-3.5" />
                          <span>{lang === 'id' ? 'Muat Starter Design Tokens (6)' : 'Load Starter Design Tokens (6)'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {data.tokens.map((token) => {
                          const rawVal =
                            typeof token.value === 'string'
                              ? token.value
                              : JSON.stringify(token.value);
                          const contrast =
                            String(token.category) === 'color' ? computeContrastInfo(String(rawVal)) : null;
                          const isSpacing = String(token.category) === 'spacing';
                          const pxMatch = /^(\d+(?:\.\d+)?)px$/i.exec(String(rawVal).trim());
                          const spacingWidth = pxMatch ? Math.min(140, Math.max(8, Number(pxMatch[1]))) : 28;
                          return (
                            <div
                              key={String(token.token_key)}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FB] dark:border-slate-800 dark:bg-slate-900"
                            >
                              {contrast ? (
                                <div
                                  className="flex items-center justify-between px-3.5 py-4"
                                  style={{ backgroundColor: contrast.hex, color: contrast.textColor }}
                                >
                                  <span className="font-display text-sm font-semibold">Aa</span>
                                  <span className="font-mono text-[11px] tabular-nums">
                                    {contrast.hex} · {contrast.contrastRatio}:1 ({contrast.wcagAa ? 'AA' : 'Check'})
                                  </span>
                                </div>
                              ) : isSpacing ? (
                                <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-[#111827]">
                                  <span
                                    className="h-3 rounded bg-indigo-500"
                                    style={{ width: `${spacingWidth}px` }}
                                  />
                                  <span className="font-mono text-[11px] text-slate-500">{rawVal}</span>
                                </div>
                              ) : String(token.category) === 'typography' ? (
                                <div className="border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#111827]">
                                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                                    The quick brown fox · Specimen
                                  </p>
                                </div>
                              ) : null}
                              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                                <span className="truncate font-mono font-semibold text-slate-900 dark:text-white">
                                  {String(token.token_key)}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {String(token.category)} · {rawVal}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              );
            })()}

            {activeTab === 'annotations' && data.permissions.design && (() => {
              const selectedLinkObj =
                data.designLinks.find((l) => String(l.id) === annotationLink) || data.designLinks[0] || null;
              const activeImageSrc = String(
                selectedLinkObj?.frame_image_url || selectedLinkObj?.thumbnail_url || ''
              ).trim();
              const visibleAnnotations = data.annotations.filter((ann) => {
                if (annotationLink && data.designLinks.length > 0 && String(ann.design_link_id) !== annotationLink) {
                  return false;
                }
                if (annotationStatusFilter === 'open' && ann.resolved_at) return false;
                if (annotationStatusFilter === 'resolved' && !ann.resolved_at) return false;
                return true;
              });

              return (
                <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {t.annotationCard}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {t.annotationHint}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedLinkObj && (
                          <>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              <ImageIcon className="h-3.5 w-3.5 text-indigo-600" />
                              <span>{activeImageSrc ? (lang === 'id' ? 'Ganti Mockup' : 'Replace Mockup') : (lang === 'id' ? 'Pasang Mockup' : 'Attach Mockup')}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void attachFrameToSelectedLink(String(selectedLinkObj.id), e.target.files?.[0])}
                              />
                            </label>
                            {selectedLinkObj.url ? (
                              <a
                                href={String(selectedLinkObj.url)}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Figma</span>
                              </a>
                            ) : null}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNewDesignLinkForm((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{showNewDesignLinkForm ? t.annotationHideLinkBtn : t.annotationNewLinkBtn}</span>
                        </button>
                      </div>
                    </div>

                    {showNewDesignLinkForm && (
                      <form
                        onSubmit={createDesignLinkQuick}
                        className="mt-4 space-y-3 rounded-xl border border-indigo-200 bg-[#F8F9FB] p-4 dark:border-indigo-900/60 dark:bg-slate-900"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.annotationItemSelect}
                            <select
                              required
                              value={newLinkItemId}
                              onChange={(e) => setNewLinkItemId(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                            >
                              {data.items.map((item) => (
                                <option key={String(item.id)} value={String(item.id)}>
                                  {String(item.item_key)} · {String(item.title)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.annotationFrameTitleLabel}
                            <input
                              required
                              value={newLinkTitle}
                              onChange={(e) => setNewLinkTitle(e.target.value)}
                              placeholder={t.annotationLinkTitlePh}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                            />
                          </label>
                        </div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.annotationFrameUrlLabel}
                          <input
                            required
                            type="url"
                            value={newLinkUrl}
                            onChange={(e) => setNewLinkUrl(e.target.value)}
                            placeholder={t.annotationLinkUrlPh}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                          />
                        </label>
                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.annotationUploadLabel}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => handleFrameFileUpload(e.target.files?.[0])}
                              className="text-xs text-slate-600 file:mr-2 file:rounded-md file:border file:border-slate-200 file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-semibold dark:text-slate-300 dark:file:border-slate-700 dark:file:bg-slate-800"
                            />
                            {newLinkFrameImage && (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                {t.annotationMockupReady}
                              </span>
                            )}
                          </div>
                        </div>
                        {button(t.annotationNewLinkBtn)}
                      </form>
                    )}

                    {/* Interactive Frame / Mockup Canvas (supports Ctrl+V screenshot paste) */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={t.canvasLabel}
                      onPaste={(e) => {
                        const items = Array.from(e.clipboardData?.items || []);
                        const imgItem = items.find((it) => it.type.startsWith('image/'));
                        const file = imgItem?.getAsFile();
                        if (!file) return;
                        e.preventDefault();
                        if (showNewDesignLinkForm) {
                          handleFrameFileUpload(file);
                        } else if (selectedLinkObj?.id) {
                          void attachFrameToSelectedLink(String(selectedLinkObj.id), file);
                        } else {
                          setError(lang === 'id' ? 'Pilih atau buat Design Link terlebih dahulu untuk menempel screenshot.' : 'Select or create a Design Link first before pasting a screenshot.');
                        }
                      }}
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setAnnotationX(nx.toFixed(2));
                        setAnnotationY(ny.toFixed(2));
                      }}
                      className="relative mt-4 flex h-72 w-full cursor-crosshair items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FB] outline-none focus:ring-2 focus:ring-indigo-400 dark:border-slate-700 dark:bg-slate-900"
                    >
                      {activeImageSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeImageSrc}
                          alt={String(selectedLinkObj?.title || 'Frame mockup')}
                          referrerPolicy="no-referrer"
                          className="pointer-events-none h-full w-full object-contain"
                        />
                      ) : (
                        <div className="pointer-events-none flex flex-col items-center justify-center px-6 text-center">
                          <ImageIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                          <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {selectedLinkObj
                              ? `${String(selectedLinkObj.title || 'Frame Desain')} · ${String(selectedLinkObj.provider || 'figma').toUpperCase()}`
                              : t.annotationNoLinks}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {t.annotationCanvasHint}
                          </p>
                        </div>
                      )}
                      <span className="pointer-events-none absolute left-3 top-2.5 rounded bg-slate-900/75 px-2 py-0.5 font-mono text-[11px] text-white">
                        X {annotationX} · Y {annotationY}
                      </span>
                      {visibleAnnotations.map((ann, idx) => {
                        const isSelected = selectedAnnotationId === String(ann.id);
                        return (
                          <button
                            key={String(ann.id)}
                            type="button"
                            title={String(ann.body)}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedAnnotationId(String(ann.id));
                            }}
                            className={`absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white font-mono text-[10px] font-bold text-white shadow-md transition-transform ${
                              isSelected
                                ? 'scale-125 bg-indigo-600 ring-2 ring-indigo-300'
                                : ann.resolved_at
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-700 hover:scale-110'
                            }`}
                            style={{
                              left: `${Number(ann.x) * 100}%`,
                              top: `${Number(ann.y) * 100}%`,
                            }}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                      <span
                        className="pointer-events-none absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-[10px] font-bold text-white shadow-md"
                        style={{
                          left: `${Math.max(0, Math.min(1, Number(annotationX) || 0.5)) * 100}%`,
                          top: `${Math.max(0, Math.min(1, Number(annotationY) || 0.5)) * 100}%`,
                        }}
                      >
                        +
                      </span>
                    </div>

                    <form onSubmit={saveAnnotation} className="mt-4 space-y-3">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.annotationLinkSelect}
                          <select
                            required
                            value={annotationLink}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setAnnotationLink(nextId);
                              const match = data.designLinks.find((l) => String(l.id) === nextId);
                              if (match?.item_id) setAnnotationItem(String(match.item_id));
                            }}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">{t.annotationSelectLinkOpt}</option>
                            {data.designLinks.map((link) => (
                              <option key={String(link.id)} value={String(link.id)}>
                                {String(link.title || link.url)} ({String(link.item_key || '')})
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.annotationItemSelect}
                          <select
                            required
                            value={annotationItem}
                            onChange={(e) => setAnnotationItem(e.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">{t.annotationSelectItemOpt}</option>
                            {data.items.map((item) => (
                              <option key={String(item.id)} value={String(item.id)}>
                                {String(item.item_key)} · {String(item.title)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.annotationCatLabel}
                          <select
                            value={annotationCategory}
                            onChange={(e) => setAnnotationCategory(e.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {Object.entries(t.annotationCats).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.annotationNote}
                        <input
                          required
                          value={annotationBody}
                          onChange={(e) => setAnnotationBody(e.target.value)}
                          placeholder={t.annotationNotePh}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                      {button(t.addAnnotation)}
                    </form>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t.annotationCard} ({visibleAnnotations.length})
                      </h2>
                      <select
                        value={annotationStatusFilter}
                        onChange={(e) => setAnnotationStatusFilter(e.target.value as 'all' | 'open' | 'resolved')}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="all">{t.annotationFilterAll}</option>
                        <option value="open">{t.openText}</option>
                        <option value="resolved">{t.resolvedText}</option>
                      </select>
                    </div>
                    {visibleAnnotations.length === 0 ? (
                      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t.noAnnotations}</p>
                    ) : (
                      <ul className="mt-4 space-y-2.5">
                        {visibleAnnotations.map((annotation, idx) => {
                          const isSelected = selectedAnnotationId === String(annotation.id);
                          const catKey = String(annotation.category || 'layout');
                          return (
                            <li
                              key={String(annotation.id)}
                              onClick={() => setSelectedAnnotationId(String(annotation.id))}
                              className={`cursor-pointer rounded-xl border p-3.5 text-xs transition-colors ${
                                isSelected
                                  ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/30'
                                  : 'border-slate-200 bg-[#F8F9FB] hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                  #{idx + 1} · {String(annotation.item_key)} · {catKey} · (
                                  {Number(annotation.x).toFixed(2)}, {Number(annotation.y).toFixed(2)})
                                </span>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    void toggleAnnotationResolved(
                                      String(annotation.id),
                                      !annotation.resolved_at
                                    );
                                  }}
                                  className={`text-[11px] font-semibold hover:underline ${
                                    annotation.resolved_at
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-indigo-600 dark:text-indigo-400'
                                  }`}
                                >
                                  {annotation.resolved_at ? t.reopenText : t.markResolved}
                                </button>
                              </div>
                              <p className="mt-1.5 text-slate-700 dark:text-slate-300">{String(annotation.body)}</p>
                              <p className="mt-1 font-mono text-[10px] text-slate-400">
                                {annotation.resolved_at ? t.resolvedText : t.openText}
                                {annotation.design_url ? ` · ${String(annotation.design_title || annotation.design_provider)}` : ''}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>
              );
            })()}
          </div>
        )}
      </section>
    </main>
  );
}
