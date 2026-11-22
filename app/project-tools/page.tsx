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
  ExternalLink,
  Filter,
  FolderTree,
  GitMerge,
  Layers,
  Loader2,
  MapPin,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Zap,
} from 'lucide-react';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useLanguage } from '../../lib/i18n';
import { isNeonConfigured, neon } from '../../lib/neon';
import { KanbanCard, KanbanColumn } from '../../lib/types';

type Row = Record<string, unknown>;
type WorkflowStateDraft = {
  key: string;
  label: string;
  color: string;
  wipLimit: string;
  definitionOfDone: string;
};
type WorkflowStageRow = {
  id?: string;
  key: string;
  label: string;
  position?: number;
  wipLimit?: number | null;
  color?: string;
  definitionOfDone?: string;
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
  channel_type: 'slack' | 'discord' | 'webhook' | 'email';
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
  permissions: { design: false, workflow: false },
};

const STAGE_COLORS = ['#64748B', '#635bff', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444'];

const WORKFLOW_PRESETS = {
  agile: [
    { key: 'backlog', label: 'Backlog', color: '#64748B', wipLimit: '', definitionOfDone: 'Requirement & estimasi disepakati' },
    { key: 'in_progress', label: 'In Progress', color: '#635bff', wipLimit: '4', definitionOfDone: 'Kode selesai & unit test lulus' },
    { key: 'review', label: 'QA & Review', color: '#f59e0b', wipLimit: '3', definitionOfDone: 'PR disetujui & skenario QA lulus' },
    { key: 'done', label: 'Done', color: '#10b981', wipLimit: '', definitionOfDone: 'Siap rilis atau sudah terverifikasi' },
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
} as const;

const COPY = {
  id: {
    back: 'Kembali ke papan',
    title: 'Workflow, Pohon Fitur & Desain',
    subtitle:
      'Visualisasi alur kerja untuk non-developer, hierarki fitur ke task, filter board, dan token desain.',
    refresh: 'Muat ulang',
    tabWorkflows: 'Alur Kerja & Pohon Fitur',
    tabFilters: 'Filter Board Tersimpan',
    tabTokens: 'Token Desain · UI/FE',
    tabAnnotations: 'Anotasi Frame · Design',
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
    tabAutomations: 'Otomasi Trigger→Action',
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
    },
    actions: {
      move_column: 'Pindahkan kartu ke kolom target',
      notify_team: 'Kirim notifikasi ke anggota proyek',
      flag_priority_high: 'Naikkan prioritas kartu ke Tinggi',
    },
    tabNotifications: 'Notifikasi & Webhook',
    notifTitle: 'Integrasi Notifikasi Eksternal (Slack, Discord, Webhook, Email)',
    notifDesc: 'Kirim peringatan real-time saat bug kritis, PR merge, QA gagal, atau kartu melewati tenggat SLA.',
    notifName: 'Nama saluran',
    notifNamePh: 'mis. Channel #qa-alerts Slack',
    notifType: 'Jenis saluran',
    notifTarget: 'Webhook URL / Email tujuan',
    notifTargetPh: 'https://hooks.slack.com/services/... atau qa@perusahaan.com',
    notifFilter: 'Filter event',
    notifSave: 'Tambah Saluran Notifikasi',
    notifList: 'Saluran Notifikasi Terdaftar',
    notifEmpty: 'Belum ada saluran notifikasi eksternal.',
    notifTest: 'Uji Kirim',
    notifTestSent: 'Pesan uji berhasil dikirim.',
    notifSaved: 'Saluran notifikasi berhasil disimpan.',
  },
  en: {
    back: 'Back to board',
    title: 'Workflows, Feature Tree & Design',
    subtitle:
      'Visual workflow stages for non-developers, Epic-to-Task hierarchy tree, board filters, and design tokens.',
    refresh: 'Refresh',
    tabWorkflows: 'Workflows & Feature Tree',
    tabFilters: 'Saved Board Filters',
    tabTokens: 'Design Tokens · UI/FE',
    tabAnnotations: 'Frame Annotations · Design',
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
    tabAutomations: 'Automations · Trigger→Action',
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
    },
    actions: {
      move_column: 'Move matched card to column',
      notify_team: 'Notify project members',
      flag_priority_high: 'Escalate card priority to High',
    },
    tabNotifications: 'Notifications & Webhooks',
    notifTitle: 'Outbound Notifications (Slack, Discord, Webhook, Email)',
    notifDesc: 'Deliver real-time alerts for critical bugs, merged PRs, failed QA runs, and overdue SLA cards.',
    notifName: 'Channel name',
    notifNamePh: 'e.g. #qa-alerts Slack Channel',
    notifType: 'Channel provider',
    notifTarget: 'Webhook URL or Email address',
    notifTargetPh: 'https://hooks.slack.com/services/... or qa@company.com',
    notifFilter: 'Event filter',
    notifSave: 'Add Notification Channel',
    notifList: 'Configured Notification Channels',
    notifEmpty: 'No outbound notification channels configured yet.',
    notifTest: 'Test',
    notifTestSent: 'Test notification delivered.',
    notifSaved: 'Notification channel saved.',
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
  const [data, setData] = useState<ToolsData>(empty);
  const [boardColumns, setBoardColumns] = useState<KanbanColumn[]>([]);
  const [boardCards, setBoardCards] = useState<KanbanCard[]>([]);
  const [activeTab, setActiveTab] = useState<ToolTab>('workflows');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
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
  const [stages, setStages] = useState<WorkflowStateDraft[]>([...WORKFLOW_PRESETS.agile]);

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
  const [annotationX, setAnnotationX] = useState('0.50');
  const [annotationY, setAnnotationY] = useState('0.50');
  const [annotationBody, setAnnotationBody] = useState('');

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
  const [channelType, setChannelType] = useState<'slack' | 'discord' | 'webhook' | 'email'>('slack');
  const [channelTarget, setChannelTarget] = useState('');
  const [channelEventFilter, setChannelEventFilter] = useState('all');

  const authHeader = useCallback(async () => {
    if (!neon) throw new Error(t.errAuth);
    const { data: sessionData } = await neon.auth.getSession();
    if (!sessionData.session) throw new Error(t.errSession);
    return { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` };
  }, [t.errAuth, t.errSession]);

  const refresh = useCallback(
    async (key: string) => {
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
        setData({ ...empty, ...toolsResult });

        if (boardRes.ok) {
          const boardResult = await boardRes.json();
          const cols: KanbanColumn[] = Array.isArray(boardResult.project?.data?.columns)
            ? boardResult.project.data.columns
            : [];
          const cards: KanbanCard[] = Array.isArray(boardResult.project?.data?.cards)
            ? boardResult.project.data.cards
            : [];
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
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const timer = window.setTimeout(() => {
      setProject(key);
      if (!isNeonConfigured) {
        setLoading(false);
        setError(t.errNeon);
      } else {
        void refresh(key);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, t.errNeon]);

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
      x: Number(annotationX),
      y: Number(annotationY),
      body: annotationBody,
    });
    setNotice(t.noticeAnnotation);
    setAnnotationBody('');
  });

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
        lang={lang}
        onChangeLang={setLang}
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

        {/* Navigation Tabs */}
        <nav className="mt-6 flex flex-wrap gap-2" aria-label="Project tools tabs">
          {(
            [
              ['workflows', t.tabWorkflows, GitMerge],
              ['automations', t.tabAutomations, Zap],
              ['notifications', t.tabNotifications, Bell],
              ['filters', t.tabFilters, Filter],
              ...(data.permissions.design
                ? ([
                    ['tokens', t.tabTokens, Palette],
                    ['annotations', t.tabAnnotations, MapPin],
                  ] as const)
                : []),
            ] as Array<[ToolTab, string, typeof GitMerge]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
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
                          onClick={() => setStages([...WORKFLOW_PRESETS.agile])}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t.presetAgile}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStages([...WORKFLOW_PRESETS.qa])}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {t.presetQa}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStages([...WORKFLOW_PRESETS.discovery])}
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
                                  stages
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
                                  · {cards.length} task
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
                                  const clDone = card.checklist.filter((c) => c.completed).length;
                                  const clTotal = card.checklist.length;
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
                                          {card.checklist.map((item) => (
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

            {activeTab === 'automations' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    <Zap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{t.autoTitle}</span>
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t.autoDesc}</p>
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

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.autoRulesList} ({automations.length})
                  </h2>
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
            )}

            {activeTab === 'notifications' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{t.notifTitle}</span>
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t.notifDesc}</p>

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
                          onChange={(e) => setChannelType(e.target.value as 'slack' | 'discord' | 'webhook' | 'email')}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="slack">Slack Incoming Webhook</option>
                          <option value="discord">Discord Webhook</option>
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
                        placeholder={t.notifTargetPh}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs font-normal outline-none focus:border-indigo-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    {canManageChannels && button(t.notifSave)}
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.notifList} ({channels.length})
                  </h2>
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
            )}

            {activeTab === 'filters' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.filterCard}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.filterHint}</p>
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

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.savedFiltersTitle}
                  </h2>
                  {data.filters.length === 0 ? (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t.noFilters}</p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {data.filters.map((filter) => {
                        const q = (filter.query || {}) as Record<string, string>;
                        const parts = [
                          q.status ? `Status: ${q.status}` : '',
                          q.priority ? `Prioritas: ${q.priority}` : '',
                          q.search ? `Kata kunci: "${q.search}"` : '',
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
            )}

            {activeTab === 'tokens' && data.permissions.design && (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.tokensCard}
                  </h2>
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
                          placeholder="#635bff"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </label>
                    {button(t.saveToken)}
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.tokensCard} ({data.tokens.length})
                  </h2>
                  {data.tokens.length === 0 ? (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t.noTokens}</p>
                  ) : (
                    <ul className="mt-4 space-y-2">
                      {data.tokens.map((token) => {
                        const rawVal =
                          typeof token.value === 'string'
                            ? token.value
                            : JSON.stringify(token.value);
                        const isColor =
                          String(token.category) === 'color' &&
                          /^#[0-9a-f]{3,8}$/i.test(String(rawVal));
                        return (
                          <li
                            key={String(token.token_key)}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {isColor && (
                                <span
                                  className="h-5 w-5 shrink-0 rounded-md border border-slate-300 dark:border-slate-600"
                                  style={{ backgroundColor: String(rawVal) }}
                                />
                              )}
                              <span className="truncate font-mono font-semibold text-slate-900 dark:text-white">
                                {String(token.token_key)}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                              {String(token.category)} · {rawVal}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'annotations' && data.permissions.design && (
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.annotationCard}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.annotationHint}
                  </p>

                  {/* Interactive 0-1 Visual Pin Canvas */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={t.canvasLabel}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                      setAnnotationX(nx.toFixed(2));
                      setAnnotationY(ny.toFixed(2));
                    }}
                    className="relative mt-4 h-44 w-full cursor-crosshair overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FB] dark:border-slate-700 dark:bg-slate-900"
                  >
                    <span className="pointer-events-none absolute left-3 top-2.5 font-mono text-[11px] text-slate-400">
                      X {annotationX} · Y {annotationY}
                    </span>
                    {data.annotations.map((ann, idx) => (
                      <span
                        key={String(ann.id)}
                        title={String(ann.body)}
                        className={`pointer-events-none absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[10px] font-bold text-white shadow-xs ${
                          ann.resolved_at ? 'bg-emerald-500' : 'bg-slate-600'
                        }`}
                        style={{
                          left: `${Number(ann.x) * 100}%`,
                          top: `${Number(ann.y) * 100}%`,
                        }}
                      >
                        {idx + 1}
                      </span>
                    ))}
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
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.annotationLinkId}
                        <input
                          required
                          value={annotationLink}
                          onChange={(e) => setAnnotationLink(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.annotationItemId}
                        <input
                          required
                          value={annotationItem}
                          onChange={(e) => setAnnotationItem(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.annotationNote}
                      <input
                        required
                        value={annotationBody}
                        onChange={(e) => setAnnotationBody(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    {button(t.addAnnotation)}
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.annotationCard} ({data.annotations.length})
                  </h2>
                  {data.annotations.length === 0 ? (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t.noAnnotations}</p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {data.annotations.map((annotation, idx) => (
                        <li
                          key={String(annotation.id)}
                          className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              #{idx + 1} · {String(annotation.item_key)} · (
                              {String(annotation.x)}, {String(annotation.y)})
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void toggleAnnotationResolved(
                                  String(annotation.id),
                                  !annotation.resolved_at
                                )
                              }
                              className={`text-[11px] font-semibold hover:underline ${
                                annotation.resolved_at
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {annotation.resolved_at ? t.reopenText : t.markResolved}
                            </button>
                          </div>
                          <p className="mt-1 text-slate-700 dark:text-slate-300">{String(annotation.body)}</p>
                          <p className="mt-1 font-mono text-[10px] text-slate-400">
                            {annotation.resolved_at ? t.resolvedText : t.openText}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
