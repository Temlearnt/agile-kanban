'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoadingScreen } from '../../components/LoadingScreen';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useLanguage } from '../../lib/i18n';
import {
  KanbanCard,
  KanbanColumn,
  CardHistoryItem,
  CardComment,
  CardBugReport,
  CardBugDraft,
  DesignLink,
  ItemAttachment,
  NotificationRow,
  Priority,
  UserRole,
  WorkType,
  CardLabel,
  ProjectModule,
  ProjectTheme,
  BoardSnapshot,
  CustomFieldDefinition,
} from '../../lib/types';
import { isNeonConfigured, neon } from '../../lib/neon';
import { generateId, getNowIso } from '../../lib/utils';
import { matchesSmartBoardQuery, mergeBoardSnapshots } from '../../lib/ux-helpers.mjs';
import { normalizeBoardSnapshot } from '../../lib/board-schema';
import { evaluateWorkflowGateFailures, isDoneColumnLike } from '../../lib/workflow-gates.mjs';
import {
  getUpcomingDeadlineCards,
  parseMentionHandles,
  spawnNextRecurringCard,
} from '../../lib/feature-engines.mjs';
import {
  DEFAULT_PROJECT_LABELS,
  DEFAULT_PROJECT_THEME,
  cacheCloudBoard,
  cacheCloudProjects,
  ensureDailyBackup,
  enqueueOfflineMutation,
  getBrowserLocalProject,
  getBrowserLocalProjects,
  getCachedCloudBoard,
  getOfflineMutationQueue,
  getReadLocalNotificationIds,
  hasConfidentialPassphrase,
  hydrateLocalStoreFromDesktop,
  isConfidentialUnlocked,
  listAllCachedAndLocalProjects,
  listRevisionCheckpoints,
  markLocalNotificationRead,
  removeOfflineMutation,
  saveRevisionCheckpoint,
  setConfidentialPassphrase,
  shouldUseLocalWorkspace,
  upsertBrowserLocalProject,
  verifyConfidentialPassphrase,
  type LocalProjectRecord,
} from '../../lib/local-store';
import { useProjectLive } from '../../lib/use-project-live';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { CardDetailModal } from '../../components/CardDetailModal';
import { NewCardModal } from '../../components/NewCardModal';
import { SettingsModal } from '../../components/SettingsModal';
import { HistoryDrawer } from '../../components/HistoryDrawer';
import { DownloadLocalModal } from '../../components/DownloadLocalModal';
import { LanCollaborationModal } from '../../components/LanCollaborationModal';
import { BoardGanttChart } from '../../components/BoardGanttChart';
import {
  ConfidentialLockModal,
  CustomFieldsManagerModal,
  RecycleBinModal,
  TimeTravelReplayModal,
  ConflictMergeModal,
  type ConflictMergeState,
} from '../../components/BoardPowerTools';
import {
  ensureLanSessionToken,
  lanAuthHeaders,
  sendLanHeartbeat,
  type LanPeerInfo,
} from '../../lib/lan-session';
import {
  Archive,
  ArchiveRestore,
  Boxes,
  Clock,
  Settings,
  Plus,
  Search,
  Calendar,
  CheckSquare,
  AlertTriangle,
  MoveRight,
  X,
  Layers,
  CircleDashed,
  CircleCheck,
  BarChart3,
  Bell,
  Keyboard,
  Palette,
  Pin,
  PinOff,
  ShieldAlert,
  Trash2,
  GitPullRequest,
  SlidersHorizontal,
  FlaskConical,
  ChevronLeft,
  ChevronRight,
  Users,
  History,
  Lock,
  Sliders,
  Inbox,
} from 'lucide-react';

type SavedBoardFilter = { id: string; name: string; query: Record<string, unknown> };

const BOARD_COPY = {
  id: {
    defaultUser: 'Pengguna',
    defaultProject: 'Proyek',
    activeProject: 'Proyek Aktif',
    allProjects: 'Semua proyek',
    notDeployed: 'Belum deploy · v1.0.0',
    releasePrefix: 'rilis',
    navBoard: 'Papan Kanban',
    navHistory: 'Histori perpindahan',
    navOps: 'Operasi & QA',
    navTools: 'Alur & Aturan',
    navImport: 'Impor CSV',
    navDocs: 'Dokumen & Git',
    navDiagrams: 'Diagram Alur',
    navSchema: 'Skema DB (ERD)',
    navMembers: 'Anggota Proyek',
    navSettings: 'Pengaturan',
    switchProjectLabel: 'Ganti proyek aktif',
    showKpis: 'Tampilkan Ringkasan',
    hideKpis: 'Sembunyikan Ringkasan',
    moreFilters: 'Filter',
    prOpenLabel: 'PR Terbuka',
    prMergedLabel: 'PR Merged',
    cardAssignedToast: 'Kartu Ditugaskan ke Anda',
    prioUpdatedToast: 'Prioritas Diperbarui',
    accountSync: 'Sinkronisasi akun',
    signOut: 'Keluar',
    openMenu: 'Buka navigasi',
    closeMenu: 'Tutup navigasi',
    cardsSuffix: 'kartu',
    connectingBackend: 'Menghubungkan ke server…',
    notifications: 'Notifikasi',
    unreadLabel: 'belum dibaca',
    markAllRead: 'Tandai semua dibaca',
    noNotifications: 'Belum ada notifikasi.',
    searchPlaceholder: 'Cari / prio:high bug:yes due:overdue…',
    allPriorities: 'Semua Prioritas',
    prioUrgent: 'Urgent',
    prioHigh: 'Tinggi',
    prioMedium: 'Sedang',
    prioLow: 'Rendah',
    prioNone: 'Tanpa Prioritas',
    allEpics: 'Semua Modul / Epic',
    allTypes: 'Semua Tipe',
    allLabels: 'Semua Label',
    typeLabel: 'Tipe',
    labelFilter: 'Label',
    onlyPinnedToggle: 'Hanya Dipin',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike',
    },
    modulesBtn: 'Modul',
    modulesTitle: 'Pelacak Modul & Epic',
    modulesDesc: 'Pantau progres setiap modul, sematkan (pin) modul prioritas, atau filter papan sekali klik.',
    modulesEmpty: 'Belum ada modul atau epic pada papan ini.',
    moduleDoneSuffix: 'selesai',
    moduleFilterBtn: 'Filter Papan',
    moduleAddPlaceholder: 'Nama modul baru…',
    moduleAddBtn: 'Tambah Modul',
    archiveBtn: 'Arsip',
    archiveTitle: 'Arsip Kartu',
    archiveDesc: 'Kartu yang diarsipkan disembunyikan dari papan utama tetapi catatan Markdown & checklist tetap tersimpan.',
    archiveEmpty: 'Belum ada kartu yang diarsipkan.',
    archiveSearchPh: 'Cari di arsip…',
    restoreBtn: 'Pulihkan',
    deleteForeverBtn: 'Hapus Permanen',
    pinStripLabel: 'Dipin:',
    cardArchivedToast: 'Kartu Diarsipkan',
    cardRestoredToast: 'Kartu Dipulihkan',
    cardPinnedToast: 'Pin Diperbarui',
    cardDoneToast: 'Ditandai Selesai',
    offlineQueuedTitle: 'Disimpan di Antrean Offline',
    offlineQueuedMsg: 'Perubahan tersimpan lokal dan akan dikirim saat koneksi kembali.',
    offlineSyncedTitle: 'Perubahan Offline Tersinkron',
    localBadge: 'Mode Lokal',
    localOfflineCacheNotice: 'Menampilkan salinan cache offline papan ini.',
    membersBtn: 'Anggota',
    docsBtn: 'Dokumen',
    addCardBtn: 'Tambah Kartu',
    kpiTotal: 'Total kartu',
    kpiDoing: 'Dikerjakan',
    kpiDone: 'Selesai',
    kpiProgress: 'Progres proyek',
    viewBoard: 'Papan',
    viewList: 'Daftar',
    viewCalendar: 'Kalender',
    viewTimeline: 'Linimasa',
    savedFilterLabel: 'Filter tersimpan',
    allItemsOption: 'Semua item',
    savedHint: 'Perubahan tersimpan otomatis',
    mobileColumnsLabel: 'Kolom:',
    wipExceeded: 'WIP Terlampaui!',
    wipFull: 'WIP Penuh (Kapasitas Maksimal)',
    wipLimitTitle: 'Batas WIP',
    bugSingular: 'bug',
    subtasksLabel: 'sub-tugas',
    noDate: 'Tanpa tanggal',
    moveNextTitle: 'Geser ke kolom berikutnya',
    emptyColTitle: 'Belum ada kartu',
    emptyColDrag: 'Tarik kartu ke sini atau buat baru',
    emptyColReadonly: 'Kolom ini masih kosong',
    listTitle: 'Judul',
    listStatus: 'Status',
    listPriority: 'Prioritas',
    listAssignee: 'Assignee',
    listDue: 'Target',
    noFilterMatch: 'Tidak ada item yang cocok dengan filter.',
    timelineHint:
      'Batang menunjukkan rentang tanggal dibuat hingga target. Item tanpa target tetap tampil di antrean.',
    noTarget: 'Tanpa target',
    daysSuffix: 'hari',
    cmdTitle: 'Command palette FlowBoard',
    cmdPlaceholder: 'Cari tugas atau perintah…',
    cmdSearchBoard: 'Cari item di papan',
    cmdNewCard: 'Buat item baru',
    cmdOps: 'Buka sprint, QA, dan rilis',
    cmdDocs: 'Buka dokumen, diagram, dan Git',
    cmdHistory: 'Buka histori aktivitas',
    cmdSearchPrefix: 'Cari',
    cmdSearchSuffix: 'di item papan',
    cmdHint: 'Gunakan Ctrl/Cmd+K untuk membuka panel ini dari papan.',
    lensLabel: 'Fokus peran:',
    lensAll: 'Semua',
    lensTech: 'Teknis IT',
    lensQa: 'QA & Review',
    lensPm: 'PM & BA',
    lensUiUx: 'UI/UX',
    lensSecurity: 'Security',
    swimlaneLabel: 'Swimlane:',
    swimlaneNone: 'Tanpa Swimlane',
    swimlaneAssignee: 'Per Assignee',
    swimlaneEpic: 'Per Epic',
    swimlanePriority: 'Per Prioritas',
    bulkSelected: 'dipilih',
    bulkMove: 'Pindah ke kolom…',
    bulkPriority: 'Ubah prioritas…',
    bulkDelete: 'Hapus',
    bulkClear: 'Batal',
    uiuxNoDesign: 'Belum ada link desain',
    uiuxDesignApproved: 'Desain disetujui',
    uiuxDesignChanges: 'Revisi desain',
    uiuxDesignReview: 'Menunggu review desain',
    secConfidential: 'Confidential',
    gateWarningTitle: 'Peringatan Gate Kualitas / Desain',
    gateWarningBody: 'Kartu dipindahkan ke Selesai, tetapi masih memiliki',
    allAssignees: 'Semua Assignee',
    onlyBugsToggle: 'Ada Bug',
    resetFilters: 'Reset Filter',
    qaReviewCue: 'Siap dicek QA / Review',
    techHint: 'Tekan J/K pilih kartu · ? untuk semua pintasan',
    cmdGlobalHeader: 'Hasil pencarian lintas modul',
    cmdSearching: 'Mencari dokumen, test case, dan commit…',
    shortcutsTitle: 'Pintasan Keyboard Papan Kanban',
    shortcutsList: [
      { key: 'Ctrl / ⌘ + K · ⌘ + 0', desc: 'Command Palette · Ringkasan Home Lintas Proyek' },
      { key: 'Alt + 1..9', desc: 'Pindah cepat ke proyek ke-1 hingga ke-9' },
      { key: 'J / K atau ↓ / ↑', desc: 'Pilih kartu berikutnya / sebelumnya' },
      { key: 'Enter / C', desc: 'Buka detail kartu / langsung ke Komentar' },
      { key: '[ / ] atau ⌘ + [ / ]', desc: 'Geser kartu ke kolom sebelumnya / berikutnya' },
      { key: '⌘ + Enter · P · E', desc: 'Tandai Selesai · Pin kartu · Arsipkan kartu' },
      { key: '1 / 2 / 3 / 4 / 5', desc: 'Set prioritas Urgent / High / Medium / Low / None' },
      { key: 'N / F / I / X / ?', desc: 'Kartu baru / Cari / Tugaskan ke saya / Pilih / Bantuan' },
    ],
    blockedByLabel: 'Terhalang:',
    shiftMinusDay: 'Mundur 1 hari',
    shiftPlusDay: 'Maju 1 hari',
    gateBlockedTitle: 'Perpindahan Ditolak Workflow Gate',
    checklistPromotedTitle: 'Sub-tugas dijadikan Kartu',
    liveOnlineLabel: 'online',
    opsSprintLabel: 'Sprint',
    opsNoSprint: 'Belum ada sprint aktif',
    opsQaLabel: 'QA',
    opsQaPass: 'lulus',
    opsQaFail: 'gagal',
    opsQaBlocked: 'terblokir',
    opsOpenBugsLabel: 'Bug kritis/tinggi',
    opsIncidentsLabel: 'Insiden terbuka',
    opsOpenBtn: 'Buka Ops & QA →',
    cardQaPass: 'QA Lulus',
    cardQaFail: 'QA Gagal',
    cardQaBlocked: 'QA Terblokir',
    cardQaLinked: 'QA Terkait',
    bugActiveSuffix: 'aktif',
    bugVerifiedSuffix: 'terverifikasi',
    filterDisplayBtn: 'Filter & Tampilan',
    showKpiSwitch: 'Tampilkan Strip KPI',
    calTodayBtn: 'Bulan Ini',
    calUnscheduled: 'Belum Dijadwalkan',
    calDays: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
    timelineToday: 'Hari Ini',
    trashBtn: 'Sampah',
    replayBtn: 'Replay',
    customFieldsBtn: 'Custom Fields',
    bulkAssign: 'Tugaskan ke…',
    intakeBtn: 'Form Intake',
    confLockBtn: 'Kunci Conf.',
  },
  en: {
    defaultUser: 'User',
    defaultProject: 'Project',
    activeProject: 'Active Project',
    allProjects: 'All projects',
    notDeployed: 'Not deployed · v1.0.0',
    releasePrefix: 'release',
    navBoard: 'Kanban Board',
    navHistory: 'Activity history',
    navOps: 'Ops & QA',
    navTools: 'Workflows & Rules',
    navImport: 'Import CSV',
    navDocs: 'Docs & Git',
    navDiagrams: 'Flow Diagrams',
    navSchema: 'DB Schema (ERD)',
    navMembers: 'Project Members',
    navSettings: 'Settings',
    switchProjectLabel: 'Switch active project',
    showKpis: 'Show Summary',
    hideKpis: 'Hide Summary',
    moreFilters: 'Filters',
    prOpenLabel: 'PR Open',
    prMergedLabel: 'PR Merged',
    cardAssignedToast: 'Card Assigned to You',
    prioUpdatedToast: 'Priority Updated',
    accountSync: 'Account synced',
    signOut: 'Sign out',
    openMenu: 'Open navigation',
    closeMenu: 'Close navigation',
    cardsSuffix: 'cards',
    connectingBackend: 'Connecting to backend…',
    notifications: 'Notifications',
    unreadLabel: 'unread',
    markAllRead: 'Mark all read',
    noNotifications: 'No notifications yet.',
    searchPlaceholder: 'Search / prio:high bug:yes due:overdue…',
    allPriorities: 'All Priorities',
    prioUrgent: 'Urgent',
    prioHigh: 'High',
    prioMedium: 'Medium',
    prioLow: 'Low',
    prioNone: 'No Priority',
    allEpics: 'All Modules / Epics',
    allTypes: 'All Types',
    allLabels: 'All Labels',
    typeLabel: 'Type',
    labelFilter: 'Label',
    onlyPinnedToggle: 'Pinned Only',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike',
    },
    modulesBtn: 'Modules',
    modulesTitle: 'Module & Epic Tracker',
    modulesDesc: 'Track progress per module, pin key modules, and filter the active board in one click.',
    modulesEmpty: 'No modules or epics on this board yet.',
    moduleDoneSuffix: 'done',
    moduleFilterBtn: 'Filter Board',
    moduleAddPlaceholder: 'New module name…',
    moduleAddBtn: 'Add Module',
    archiveBtn: 'Archive',
    archiveTitle: 'Archived Cards',
    archiveDesc: 'Archived cards stay hidden from active columns while preserving all Markdown notes and checklists.',
    archiveEmpty: 'No archived cards yet.',
    archiveSearchPh: 'Search archived cards…',
    restoreBtn: 'Restore',
    deleteForeverBtn: 'Delete Forever',
    pinStripLabel: 'Pinned:',
    cardArchivedToast: 'Card Archived',
    cardRestoredToast: 'Card Restored',
    cardPinnedToast: 'Card Pin Updated',
    cardDoneToast: 'Marked as Done',
    offlineQueuedTitle: 'Saved to Offline Queue',
    offlineQueuedMsg: 'Edits are stored locally and will sync automatically when online.',
    offlineSyncedTitle: 'Offline Edits Synced',
    localBadge: 'Local Mode',
    localOfflineCacheNotice: 'Showing offline cached snapshot of this board.',
    membersBtn: 'Members',
    docsBtn: 'Docs',
    addCardBtn: 'Add Card',
    kpiTotal: 'Total cards',
    kpiDoing: 'In progress',
    kpiDone: 'Completed',
    kpiProgress: 'Project progress',
    viewBoard: 'Board',
    viewList: 'List',
    viewCalendar: 'Calendar',
    viewTimeline: 'Timeline',
    savedFilterLabel: 'Saved filter',
    allItemsOption: 'All items',
    savedHint: 'Changes sync automatically',
    mobileColumnsLabel: 'Columns:',
    wipExceeded: 'WIP Limit Exceeded!',
    wipFull: 'WIP Full (Max Capacity)',
    wipLimitTitle: 'WIP Limit',
    bugSingular: 'bugs',
    subtasksLabel: 'subtasks',
    noDate: 'No date',
    moveNextTitle: 'Move to next column',
    emptyColTitle: 'No cards yet',
    emptyColDrag: 'Drag a card here or create a new one',
    emptyColReadonly: 'This column is empty',
    listTitle: 'Title',
    listStatus: 'Status',
    listPriority: 'Priority',
    listAssignee: 'Assignee',
    listDue: 'Due date',
    noFilterMatch: 'No items match your active filters.',
    timelineHint:
      'Bars show span from creation date to target date. Items without a target stay queued.',
    noTarget: 'No due date',
    daysSuffix: 'days',
    cmdTitle: 'FlowBoard Command Palette',
    cmdPlaceholder: 'Search tasks or commands…',
    cmdSearchBoard: 'Filter items on board',
    cmdNewCard: 'Create new item',
    cmdOps: 'Open sprints, QA, and releases',
    cmdDocs: 'Open docs, diagrams, and Git',
    cmdHistory: 'Open activity history',
    cmdSearchPrefix: 'Search',
    cmdSearchSuffix: 'in board items',
    cmdHint: 'Press Ctrl/Cmd+K anytime to open this command palette.',
    lensLabel: 'Role lens:',
    lensAll: 'All',
    lensTech: 'Engineering IT',
    lensQa: 'QA & Review',
    lensPm: 'PM & BA',
    lensUiUx: 'UI/UX',
    lensSecurity: 'Security',
    swimlaneLabel: 'Swimlane:',
    swimlaneNone: 'No Swimlanes',
    swimlaneAssignee: 'By Assignee',
    swimlaneEpic: 'By Epic',
    swimlanePriority: 'By Priority',
    bulkSelected: 'selected',
    bulkMove: 'Move to column…',
    bulkPriority: 'Set priority…',
    bulkDelete: 'Delete',
    bulkClear: 'Clear',
    uiuxNoDesign: 'No design link',
    uiuxDesignApproved: 'Design approved',
    uiuxDesignChanges: 'Design changes requested',
    uiuxDesignReview: 'Design in review',
    secConfidential: 'Confidential',
    gateWarningTitle: 'Quality / Design Gate Warning',
    gateWarningBody: 'Card moved to Done, but still has',
    allAssignees: 'All Assignees',
    onlyBugsToggle: 'Has Bugs',
    resetFilters: 'Reset Filters',
    qaReviewCue: 'Ready for QA / Review',
    techHint: 'Press J/K to focus card · ? for shortcuts',
    cmdGlobalHeader: 'Cross-module search results',
    cmdSearching: 'Searching docs, test cases, and commits…',
    shortcutsTitle: 'Kanban Board Keyboard Shortcuts',
    shortcutsList: [
      { key: 'Ctrl / ⌘ + K · ⌘ + 0', desc: 'Command Palette · Cross-project Home Summary' },
      { key: 'Alt + 1..9', desc: 'Quick switch to project 1 through 9' },
      { key: 'J / K or ↓ / ↑', desc: 'Focus next / previous card on board' },
      { key: 'Enter / C', desc: 'Open focused card / jump to Comments' },
      { key: '[ / ] or ⌘ + [ / ]', desc: 'Move focused card to prev / next column' },
      { key: '⌘ + Enter · P · E', desc: 'Mark Done · Pin card · Archive card' },
      { key: '1 / 2 / 3 / 4 / 5', desc: 'Set Urgent / High / Medium / Low / None priority' },
      { key: 'N / F / I / X / ?', desc: 'Create card / Search / Assign me / Select / Help' },
    ],
    blockedByLabel: 'Blocked by:',
    shiftMinusDay: 'Shift -1 day',
    shiftPlusDay: 'Shift +1 day',
    gateBlockedTitle: 'Transition Blocked by Workflow Gate',
    checklistPromotedTitle: 'Subtask Promoted to Card',
    liveOnlineLabel: 'online',
    opsSprintLabel: 'Sprint',
    opsNoSprint: 'No active sprint',
    opsQaLabel: 'QA',
    opsQaPass: 'pass',
    opsQaFail: 'fail',
    opsQaBlocked: 'blocked',
    opsOpenBugsLabel: 'Critical/high bugs',
    opsIncidentsLabel: 'Open incidents',
    opsOpenBtn: 'Open Ops & QA →',
    cardQaPass: 'QA Pass',
    cardQaFail: 'QA Fail',
    cardQaBlocked: 'QA Blocked',
    cardQaLinked: 'QA Linked',
    bugActiveSuffix: 'active',
    bugVerifiedSuffix: 'verified',
    filterDisplayBtn: 'View & Filters',
    showKpiSwitch: 'Show KPI Summary Strip',
    calTodayBtn: 'Today',
    calUnscheduled: 'Unscheduled Items',
    calDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    timelineToday: 'Today',
    trashBtn: 'Trash',
    replayBtn: 'Replay',
    customFieldsBtn: 'Custom Fields',
    bulkAssign: 'Assign PIC…',
    intakeBtn: 'Intake Form',
    confLockBtn: 'Conf. Lock',
  },
} as const;

export default function BoardPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = BOARD_COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [userRole, setUserRole] = useState<UserRole>('viewer');
  const [userName, setUserName] = useState<string>(t.defaultUser);
  const [projectName, setProjectName] = useState<string>(t.defaultProject);
  const [projectKey, setProjectKey] = useState('default');

  const [isAppLoading, setIsAppLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(35);

  // Board Data State
  const [columns, setColumns] = useState<KanbanColumn[]>([]);
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [history, setHistory] = useState<CardHistoryItem[]>([]);
  const [comments, setComments] = useState<CardComment[]>([]);
  const [projectLabels, setProjectLabels] = useState<CardLabel[]>(DEFAULT_PROJECT_LABELS);
  const [projectModules, setProjectModules] = useState<ProjectModule[]>([]);
  const [customFieldDefs, setCustomFieldDefs] = useState<CustomFieldDefinition[]>([]);
  const [projectTheme, setProjectTheme] = useState<ProjectTheme>(DEFAULT_PROJECT_THEME);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [bugReports, setBugReports] = useState<Record<string, CardBugReport[]>>({});
  const [designLinks, setDesignLinks] = useState<Record<string, DesignLink[]>>({});
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [readLocalNotifs, setReadLocalNotifs] = useState<Set<string>>(new Set());
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [activeCardModal, setActiveCardModal] = useState<KanbanCard | null>(null);
  const [isTimeTravelOpen, setIsTimeTravelOpen] = useState(false);
  const [isCustomFieldsOpen, setIsCustomFieldsOpen] = useState(false);
  const [conflictState, setConflictState] = useState<ConflictMergeState | null>(null);
  const [confLockMode, setConfLockMode] = useState<'unlock' | 'setup' | null>(null);
  const [pendingConfTarget, setPendingConfTarget] = useState<{ card: KanbanCard; tab: 'detail' | 'comments' | 'history' } | null>(null);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [isModulesOpen, setIsModulesOpen] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');
  const [isDownloadLocalOpen, setIsDownloadLocalOpen] = useState(false);
  const [isLanCollabOpen, setIsLanCollabOpen] = useState(false);
  const [lanPeers, setLanPeers] = useState<LanPeerInfo[]>([]);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [cardAttachments, setCardAttachments] = useState<Record<string, ItemAttachment[]>>({});
  const [cloudinaryEnabled, setCloudinaryEnabled] = useState(false);
  const [mentionCandidates, setMentionCandidates] = useState<string[]>([]);
  const [boardView, setBoardView] = useState<'board' | 'list' | 'calendar' | 'timeline'>('board');
  const [calendarMonthDate, setCalendarMonthDate] = useState('');
  const [savedFilters, setSavedFilters] = useState<SavedBoardFilter[]>([]);
  const [activeSavedFilter, setActiveSavedFilter] = useState('');
  const [todayIso, setTodayIso] = useState('');
  const [liveReady, setLiveReady] = useState(false);
  const [currentUserId, setCurrentUserId] = useState('');
  const [projectsList, setProjectsList] = useState<Array<{ project_key: string; name: string }>>([]);
  const [gitEvents, setGitEvents] = useState<
    Array<{
      id: string;
      item_id?: string | null;
      item_key?: string | null;
      branch_name?: string | null;
      event_type?: string | null;
      status?: string | null;
      url?: string | null;
      title?: string | null;
      metadata?: Record<string, unknown> | null;
    }>
  >([]);
  const [focusedCardId, setFocusedCardId] = useState<string | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<'detail' | 'comments' | 'history'>('detail');
  const [showKpiStrip, setShowKpiStrip] = useState(false);
  const [projectSwitchNonce, setProjectSwitchNonce] = useState(0);
  const [opsSummary, setOpsSummary] = useState<{
    sprints: Array<{ id: string; name: string; status: string; items?: Array<{ id: string; key?: string; title?: string }> }>;
    testRuns: Array<{ id: string; run_key: string; passed: number; failed: number; blocked: number; total: number }>;
    testCases: Array<{ id: string; item_key?: string; case_key?: string | null; requirement_ref?: string | null; title?: string }>;
    testResults: Array<{ test_case_item_id: string; result: string; executed_at: string }>;
    projectItems: Array<{ id: string; item_key: string; legacy_card_id: string | null }>;
    traceability: Array<{ link_type: string; source_key: string; target_key: string }>;
    incidents: Array<{ item_key: string; status: string }>;
    openCriticalBugs: number;
  } | null>(null);
  const deepLinkOpenedRef = useRef('');
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const boardRef = useRef<{
    columns: KanbanColumn[];
    cards: KanbanCard[];
    history: CardHistoryItem[];
    comments: CardComment[];
    labels: CardLabel[];
    modules: ProjectModule[];
    customFieldDefinitions: CustomFieldDefinition[];
    theme: ProjectTheme;
  }>({
    columns,
    cards,
    history,
    comments,
    labels: DEFAULT_PROJECT_LABELS,
    modules: [],
    customFieldDefinitions: [],
    theme: DEFAULT_PROJECT_THEME,
  });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const userIdRef = useRef<string | null>(null);
  const projectKeyRef = useRef('default');
  const revisionRef = useRef(0);
  const itemRevisionsRef = useRef<Record<string, number>>({});
  const pendingSavesRef = useRef(0);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (
      type: 'success' | 'warning' | 'error' | 'info',
      title: string,
      message?: string,
      options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }
    ) => {
      const newToast: ToastMessage = {
        id: generateId('toast'),
        type,
        title,
        message,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      };
      setToasts((prev) => [...prev, newToast]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
      }, options?.durationMs ?? 4500);
    },
    []
  );

  const authHeader = useCallback(async () => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    return `Bearer ${await neon.auth.getJWTToken(false)}`;
  }, []);

  const loadBugReports = useCallback(async (key: string) => {
    if (!neon) return;
    const response = await fetch(`/api/item-bugs?project=${encodeURIComponent(key)}`, { headers: { Authorization: await authHeader() }, cache: 'no-store' });
    if (!response.ok) return;
    const body = await response.json();
    const grouped: Record<string, CardBugReport[]> = {};
    for (const bug of (body.bugs || []) as CardBugReport[]) {
      if (!bug.cardId) continue;
      (grouped[bug.cardId] ||= []).push(bug);
    }
    setBugReports(grouped);
  }, [authHeader]);

  const loadDesignLinks = useCallback(async (key: string) => {
    if (!neon) return;
    const response = await fetch(`/api/design-links?project=${encodeURIComponent(key)}`, { headers: { Authorization: await authHeader() }, cache: 'no-store' });
    if (!response.ok) return;
    const body = await response.json();
    const grouped: Record<string, DesignLink[]> = {};
    for (const link of (body.links || []) as DesignLink[]) {
      const cardId = link.cardId || '';
      if (!cardId) continue;
      (grouped[cardId] ||= []).push(link);
    }
    setDesignLinks(grouped);
  }, [authHeader]);

  const loadNotifications = useCallback(async () => {
    if (!neon) return;
    const response = await fetch('/api/notifications', { headers: { Authorization: await authHeader() }, cache: 'no-store' });
    if (!response.ok) return;
    const body = await response.json();
    setNotifications(Array.isArray(body.notifications) ? body.notifications : []);
    setUnreadNotifications(Number(body.unread) || 0);
  }, [authHeader]);

  useEffect(() => {
    let cancelled = false;
    const applyLoadedProject = (proj: {
      project_key: string;
      name?: string;
      role?: UserRole;
      revision?: number;
      itemRevisions?: Record<string, number>;
      data?: BoardSnapshot | null;
    }) => {
      const normalized = normalizeBoardSnapshot(proj.data);
      const nextBoard = {
        columns: normalized.columns,
        cards: normalized.cards,
        history: normalized.history,
        comments: normalized.comments,
        labels: Array.isArray(normalized.labels) && normalized.labels.length > 0 ? normalized.labels : DEFAULT_PROJECT_LABELS,
        modules: Array.isArray(normalized.modules) ? normalized.modules : [],
        customFieldDefinitions: Array.isArray(normalized.customFieldDefinitions) ? normalized.customFieldDefinitions : [],
        theme: normalized.theme || DEFAULT_PROJECT_THEME,
      };
      const resolvedName = proj.name || t.defaultProject;
      setProjectName(resolvedName);
      setUserRole(proj.role || 'admin');
      boardRef.current = nextBoard;
      revisionRef.current = Number(proj.revision || 1);
      itemRevisionsRef.current = proj.itemRevisions || {};
      setColumns(nextBoard.columns);
      setCards(nextBoard.cards);
      setHistory(nextBoard.history);
      setComments(nextBoard.comments);
      setProjectLabels(nextBoard.labels);
      setProjectModules(nextBoard.modules);
      setCustomFieldDefs(nextBoard.customFieldDefinitions);
      setProjectTheme(nextBoard.theme);
      setReadLocalNotifs(getReadLocalNotificationIds(proj.project_key || projectKeyRef.current));
      ensureDailyBackup(proj.project_key || projectKeyRef.current, resolvedName, {
        schemaVersion: 2,
        ...nextBoard,
      });
    };

    const loadBoard = async () => {
      setLoadingProgress(55);
      await hydrateLocalStoreFromDesktop();
      const params = new URLSearchParams(window.location.search);
      const requestedProject = params.get('project') || 'default';
      const localActive = shouldUseLocalWorkspace(window.location.search) || !isNeonConfigured || !neon;
      if (!localActive && params.get('local') === '1') {
        params.delete('local');
        const cleanedQuery = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${cleanedQuery ? `?${cleanedQuery}` : ''}`);
      }

      if (localActive) {
        setIsLocalMode(true);
        projectKeyRef.current = requestedProject;
        setUserName(lang === 'id' ? 'Anda' : 'You');
        // Try local server workspace first (supports WiFi LAN collaboration & role enforcement)
        let loadedFromLan = false;
        try {
          const lanSession = await ensureLanSessionToken();
          if (lanSession.me) {
            setUserName(lanSession.me.displayName || (lang === 'id' ? 'Anda' : 'You'));
            setUserRole(lanSession.me.role);
          }
          const lanRes = await fetch(`/api/local/workspace?project=${encodeURIComponent(requestedProject)}`, {
            headers: lanAuthHeaders(),
            cache: 'no-store',
          });
          if (lanRes.ok) {
            const body = await lanRes.json();
            if (Array.isArray(body.peers)) setLanPeers(body.peers);
            const lanAllRes = await fetch('/api/local/workspace', {
              headers: lanAuthHeaders(),
              cache: 'no-store',
            }).catch(() => null);
            const allJson = lanAllRes && lanAllRes.ok ? await lanAllRes.json() : null;
            const lanList: LocalProjectRecord[] = Array.isArray(allJson?.projects) ? allJson.projects : [];
            if (lanList.length > 0) {
              setProjectsList(lanList.map((p) => ({ project_key: p.project_key, name: p.name })));
            }
            const target = body.project || lanList[0];
            if (target) {
              projectKeyRef.current = target.project_key;
              setProjectKey(target.project_key);
              window.localStorage.setItem('flowboard.activeProject', target.project_key);
              applyLoadedProject(target);
              if (body.me?.role) setUserRole(body.me.role);
              upsertBrowserLocalProject(target);
              loadedFromLan = true;
            }
          }
        } catch {
          // Offline or restricted -> browser localStore handles seamlessly
        }

        if (!loadedFromLan && !cancelled) {
          const allLocal = getBrowserLocalProjects();
          setProjectsList(allLocal.map((p) => ({ project_key: p.project_key, name: p.name })));
          const localProj = getBrowserLocalProject(requestedProject) || allLocal[0];
          if (localProj) {
            projectKeyRef.current = localProj.project_key;
            setProjectKey(localProj.project_key);
            window.localStorage.setItem('flowboard.activeProject', localProj.project_key);
            applyLoadedProject(localProj);
          }
        }

        const nowIso = new Date().toISOString();
        setTodayIso(nowIso.slice(0, 10));
        setCalendarMonthDate((prev) => prev || nowIso.slice(0, 7));
        setLoadingProgress(100);
        setIsAppLoading(false);
        return;
      }

      setIsLocalMode(false);
      const { data: { session }, error: authError } = await neon!.auth.getSession();
      if (cancelled) return;
      if (authError || !session) {
        const nextUrl = `${window.location.pathname}${window.location.search}`;
        router.replace(`/login?next=${encodeURIComponent(nextUrl)}`);
        return;
      }
      userIdRef.current = session.user.id;
      setCurrentUserId(session.user.id);
      setUserName(session.user.email?.split('@')[0] || 'Pengguna');
      projectKeyRef.current = requestedProject;
      window.localStorage.setItem('flowboard.activeProject', projectKeyRef.current);
      setProjectKey(projectKeyRef.current);

      try {
        const tokenStr = await neon!.auth.getJWTToken(false);
        const response = await fetch(`/api/board?project=${encodeURIComponent(projectKeyRef.current)}`, {
          headers: { Authorization: `Bearer ${tokenStr}` }, cache: 'no-store',
        });
        if (cancelled) return;
        const result = await response.json();
        if (!response.ok) {
          addToast('error', 'Gagal Memuat Proyek', result.error || 'Gagal memuat proyek.');
        } else if (!result.project) {
          router.replace('/dashboard'); return;
        } else {
          const data = result.project;
          applyLoadedProject(data);
          cacheCloudBoard(projectKeyRef.current, {
            project_key: projectKeyRef.current,
            name: data.name || 'Proyek',
            role: 'admin',
            revision: data.revision,
            data: { schemaVersion: 2, ...boardRef.current },
          });
          await Promise.all([
            loadBugReports(projectKeyRef.current),
            loadDesignLinks(projectKeyRef.current),
            loadNotifications(),
            fetch('/api/projects', { headers: { Authorization: `Bearer ${tokenStr}` }, cache: 'no-store' })
              .then(async (res) => {
                if (res.ok) {
                  const body = await res.json();
                  const projs = Array.isArray(body.projects) ? body.projects : [];
                  setProjectsList(projs);
                  cacheCloudProjects(projs);
                }
              })
              .catch(() => undefined),
            fetch(`/api/git?project=${encodeURIComponent(projectKeyRef.current)}`, {
              headers: { Authorization: `Bearer ${tokenStr}` },
              cache: 'no-store',
            })
              .then(async (res) => {
                if (res.ok) {
                  const body = await res.json();
                  setGitEvents(Array.isArray(body.events) ? body.events : []);
                }
              })
              .catch(() => undefined),
            fetch(`/api/project-tools?project=${encodeURIComponent(projectKeyRef.current)}`, { headers: { Authorization: `Bearer ${tokenStr}` }, cache: 'no-store' }).then(async (response) => {
              if (response.ok) { const tools = await response.json(); setSavedFilters(Array.isArray(tools.filters) ? tools.filters : []); }
            }).catch(() => undefined),
            fetch(`/api/project-members?project=${encodeURIComponent(projectKeyRef.current)}`, { headers: { Authorization: `Bearer ${tokenStr}` }, cache: 'no-store' }).then(async (response) => {
              if (response.ok) {
                const body = await response.json();
                const members = Array.isArray(body.members) ? (body.members as Array<{ email?: string }>) : [];
                const handles = members
                  .map((m) => String(m.email || '').split('@')[0]?.trim())
                  .filter(Boolean);
                setMentionCandidates([...new Set(handles)]);
              }
            }).catch(() => undefined),
            fetch(`/api/operations?project=${encodeURIComponent(projectKeyRef.current)}`, { headers: { Authorization: `Bearer ${tokenStr}` }, cache: 'no-store' })
              .then(async (res) => {
                if (res.ok) {
                  const body = await res.json();
                  setOpsSummary({
                    sprints: Array.isArray(body.sprints) ? body.sprints : [],
                    testRuns: Array.isArray(body.testRuns) ? body.testRuns : [],
                    testCases: Array.isArray(body.testCases) ? body.testCases : [],
                    testResults: Array.isArray(body.testResults) ? body.testResults : [],
                    projectItems: Array.isArray(body.projectItems) ? body.projectItems : [],
                    traceability: Array.isArray(body.traceability) ? body.traceability : [],
                    incidents: Array.isArray(body.incidents) ? body.incidents : [],
                    openCriticalBugs: Number(body.openCriticalBugs || 0),
                  });
                }
              })
              .catch(() => undefined),
          ]);
          const nowIso = new Date().toISOString();
          setTodayIso(nowIso.slice(0, 10));
          setCalendarMonthDate((prev) => prev || nowIso.slice(0, 7));
          setLiveReady(true);
        }
      } catch (networkErr) {
        const cached = getCachedCloudBoard(projectKeyRef.current);
        if (cached && !cancelled) {
          applyLoadedProject(cached);
          const allCached = listAllCachedAndLocalProjects();
          if (allCached.length > 0) {
            setProjectsList(allCached.map((p) => ({ project_key: p.project_key, name: p.name })));
          }
          const nowIso = new Date().toISOString();
          setTodayIso(nowIso.slice(0, 10));
          setCalendarMonthDate((prev) => prev || nowIso.slice(0, 7));
          addToast('info', t.localOfflineCacheNotice);
        } else {
          throw networkErr;
        }
      }
      setLoadingProgress(100); setIsAppLoading(false);
    };
    void loadBoard().catch((error: unknown) => {
      if (cancelled) return;
      addToast('error', 'Gagal Memuat Proyek', error instanceof Error ? error.message : 'Gagal memuat proyek.');
      setLoadingProgress(100); setIsAppLoading(false);
    });
    return () => { cancelled = true; };
  }, [router, loadBugReports, loadDesignLinks, loadNotifications, projectSwitchNonce, addToast, lang, t.defaultProject, t.localOfflineCacheNotice]);

  useEffect(() => {
    const saved = window.localStorage.getItem('flowboard.showKpiStrip');
    if (saved === '1') {
      const timer = window.setTimeout(() => setShowKpiStrip(true), 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!isFilterMenuOpen && !isNotificationsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (isFilterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setIsFilterMenuOpen(false);
      }
      if (isNotificationsOpen && notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setIsNotificationsOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [isFilterMenuOpen, isNotificationsOpen]);

  const refreshBoardFromServer = useCallback(async () => {
    if (pendingSavesRef.current > 0 || !projectKey) return;
    if (isLocalMode || !neon) {
      try {
        const lanRes = await fetch(`/api/local/workspace?project=${encodeURIComponent(projectKey)}`, {
          headers: lanAuthHeaders(),
          cache: 'no-store',
        });
        if (!lanRes.ok) return;
        const body = await lanRes.json();
        if (Array.isArray(body.peers)) setLanPeers(body.peers);
        if (body.me?.role) setUserRole(body.me.role);
        const data = body.project;
        if (!data || Number(data.revision) <= revisionRef.current || pendingSavesRef.current > 0) return;
        const normalized = normalizeBoardSnapshot(data.data);
        const nextBoard = {
          columns: normalized.columns,
          cards: normalized.cards,
          history: normalized.history,
          comments: normalized.comments,
          labels: Array.isArray(normalized.labels) && normalized.labels.length > 0 ? normalized.labels : DEFAULT_PROJECT_LABELS,
          modules: Array.isArray(normalized.modules) ? normalized.modules : [],
          customFieldDefinitions: Array.isArray(normalized.customFieldDefinitions) ? normalized.customFieldDefinitions : [],
          theme: normalized.theme || DEFAULT_PROJECT_THEME,
        };
        boardRef.current = nextBoard;
        revisionRef.current = Number(data.revision);
        setColumns(nextBoard.columns);
        setCards(nextBoard.cards);
        setHistory(nextBoard.history);
        setComments(nextBoard.comments);
        setProjectLabels(nextBoard.labels);
        setProjectModules(nextBoard.modules);
        setCustomFieldDefs(nextBoard.customFieldDefinitions);
        setProjectTheme(nextBoard.theme);
        saveRevisionCheckpoint(projectKey, Number(data.revision), { schemaVersion: 2, ...nextBoard }, 'LAN Sync');
      } catch {
        // ignore transient LAN polling error
      }
      return;
    }

    try {
      const response = await fetch(`/api/board?project=${encodeURIComponent(projectKey)}`, {
        headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        cache: 'no-store',
      });
      if (!response.ok) return;
      const result = await response.json();
      const data = result.project;
      if (!data || Number(data.revision) <= revisionRef.current || pendingSavesRef.current > 0) return;
      const normalized = normalizeBoardSnapshot(data.data);
      const nextBoard = {
        columns: normalized.columns,
        cards: normalized.cards,
        history: normalized.history,
        comments: normalized.comments,
        labels: Array.isArray(normalized.labels) && normalized.labels.length > 0 ? normalized.labels : DEFAULT_PROJECT_LABELS,
        modules: Array.isArray(normalized.modules) ? normalized.modules : [],
        customFieldDefinitions: Array.isArray(normalized.customFieldDefinitions) ? normalized.customFieldDefinitions : [],
        theme: normalized.theme || DEFAULT_PROJECT_THEME,
      };
      boardRef.current = nextBoard;
      revisionRef.current = Number(data.revision);
      itemRevisionsRef.current = data.itemRevisions || {};
      setColumns(nextBoard.columns);
      setCards(nextBoard.cards);
      setHistory(nextBoard.history);
      setComments(nextBoard.comments);
      setProjectLabels(nextBoard.labels);
      setProjectModules(nextBoard.modules);
      setCustomFieldDefs(nextBoard.customFieldDefinitions);
      setProjectTheme(nextBoard.theme);
      saveRevisionCheckpoint(projectKey, Number(data.revision), { schemaVersion: 2, ...nextBoard }, 'Cloud Sync');
      cacheCloudBoard(projectKey, {
        project_key: projectKey,
        name: data.name || projectName,
        role: 'admin',
        revision: Number(data.revision),
        data: { schemaVersion: 2, ...nextBoard },
      });
      await Promise.all([loadBugReports(projectKey), loadDesignLinks(projectKey), loadNotifications()]);
    } catch {
      /* jaringan sementara tidak tersedia; percobaan berikutnya mencoba kembali */
    }
  }, [isLocalMode, projectKey, projectName, loadBugReports, loadDesignLinks, loadNotifications]);

  useEffect(() => {
    const onFlushQueue = async () => {
      if (isLocalMode || !neon || !navigator.onLine) return;
      const queue = getOfflineMutationQueue();
      if (queue.length === 0) return;
      let syncedCount = 0;
      for (const item of queue) {
        try {
          const token = await neon.auth.getJWTToken(false);
          const res = await fetch(`/api/board?project=${encodeURIComponent(item.projectKey)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              data: item.data,
              expectedRevision: item.expectedRevision,
              changedCardIds: item.changedCardIds,
              baseItemRevisions: item.baseItemRevisions,
            }),
          });
          if (res.ok || res.status === 409) {
            removeOfflineMutation(item.id);
            if (res.ok) syncedCount += 1;
          }
        } catch {
          // still offline
          break;
        }
      }
      if (syncedCount > 0) {
        addToast('success', t.offlineSyncedTitle);
        void refreshBoardFromServer();
      }
    };
    const onConnectionModeChanged = () => {
      setProjectSwitchNonce((n) => n + 1);
    };
    window.addEventListener('flowboard:flush-offline-queue', onFlushQueue);
    window.addEventListener('flowboard:connection-mode-changed', onConnectionModeChanged);
    return () => {
      window.removeEventListener('flowboard:flush-offline-queue', onFlushQueue);
      window.removeEventListener('flowboard:connection-mode-changed', onConnectionModeChanged);
    };
  }, [isLocalMode, addToast, t.offlineSyncedTitle, refreshBoardFromServer]);

  const { peers: livePeers, connected: liveConnected } = useProjectLive({
    projectKey,
    activeView: 'board',
    userName,
    enabled: liveReady && Boolean(neon),
    getToken: async () => (neon ? await neon.auth.getJWTToken(false) : null),
    onBoardRevisionChanged: (rev) => {
      if (rev > revisionRef.current) {
        void refreshBoardFromServer();
      }
    },
  });

  const activeTeammates = livePeers.filter((peer) => peer.userId !== currentUserId);

  useEffect(() => {
    if (!projectKey) return;
    if (isLocalMode) {
      const lanTimer = window.setInterval(() => {
        void sendLanHeartbeat();
        void refreshBoardFromServer();
      }, 4000);
      return () => window.clearInterval(lanTimer);
    }
    if (!liveReady) return;
    const fallback = window.setInterval(() => void refreshBoardFromServer(), 30_000);
    return () => window.clearInterval(fallback);
  }, [isLocalMode, liveReady, projectKey, refreshBoardFromServer]);

  // Search, Filter & Role Lens State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [selectedWorkType, setSelectedWorkType] = useState<string>('all');
  const [selectedLabelId, setSelectedLabelId] = useState<string>('all');
  const [selectedEpic, setSelectedEpic] = useState<string>('all');
  const [selectedAssignee, setSelectedAssignee] = useState<string>('all');
  const [onlyWithBugs, setOnlyWithBugs] = useState(false);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [roleLens, setRoleLens] = useState<'all' | 'tech' | 'qa' | 'pm' | 'uiux' | 'security'>('all');
  const [swimlaneBy, setSwimlaneBy] = useState<'none' | 'assignee' | 'epic' | 'priority'>('none');
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  // Modals & Drawers State
  const [isNewCardModalOpen, setIsNewCardModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [targetColumnForNewCard, setTargetColumnForNewCard] = useState<string>('backlog');

  const keyboardCtxRef = useRef<{
    filteredCards: KanbanCard[];
    columns: KanbanColumn[];
    focusedCardId: string | null;
    userRole: UserRole;
    userName: string;
    hasModalOpen: boolean;
    onOpenCard: (card: KanbanCard, tab: 'detail' | 'comments') => void;
    onMovePrev: (card: KanbanCard) => void;
    onMoveNext: (card: KanbanCard) => void;
    onMarkDone: (cardId: string) => void;
    onToggleArchive: (cardId: string) => void;
    onTogglePin: (cardId: string) => void;
    onToggleSelect: (cardId: string) => void;
    onAssignToMe: (cardId: string) => void;
    onSetPriority: (cardId: string, priority: Priority) => void;
  }>({
    filteredCards: [],
    columns: [],
    focusedCardId: null,
    userRole: 'viewer',
    userName: '',
    hasModalOpen: false,
    onOpenCard: () => undefined,
    onMovePrev: () => undefined,
    onMoveNext: () => undefined,
    onMarkDone: () => undefined,
    onToggleArchive: () => undefined,
    onTogglePin: () => undefined,
    onToggleSelect: () => undefined,
    onAssignToMe: () => undefined,
    onSetPriority: () => undefined,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsShortcutsModalOpen(false);
        setIsFilterMenuOpen(false);
        setIsNotificationsOpen(false);
        setIsArchiveOpen(false);
        setIsModulesOpen(false);
        return;
      }
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      const ctx = keyboardCtxRef.current;
      if (isTyping || event.altKey || ctx.hasModalOpen) return;

      // Cmd/Ctrl shortcuts on focused card
      if (event.metaKey || event.ctrlKey) {
        if (!ctx.focusedCardId || ctx.userRole === 'viewer') return;
        const focusedCard = ctx.filteredCards.find((c) => c.id === ctx.focusedCardId);
        if (!focusedCard) return;
        if (event.key === '[') {
          event.preventDefault();
          ctx.onMovePrev(focusedCard);
        } else if (event.key === ']') {
          event.preventDefault();
          ctx.onMoveNext(focusedCard);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          ctx.onMarkDone(focusedCard.id);
        }
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'n' && ctx.userRole !== 'viewer') {
        event.preventDefault();
        setTargetColumnForNewCard(boardRef.current.columns[0]?.id || 'backlog');
        setIsNewCardModalOpen(true);
      } else if (key === 'f') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === '?') {
        event.preventDefault();
        setIsShortcutsModalOpen((open) => !open);
      } else if (key === 'j' || event.key === 'ArrowDown') {
        if (!ctx.filteredCards.length) return;
        event.preventDefault();
        const idx = ctx.filteredCards.findIndex((c) => c.id === ctx.focusedCardId);
        const nextIdx = idx < 0 ? 0 : Math.min(ctx.filteredCards.length - 1, idx + 1);
        const nextId = ctx.filteredCards[nextIdx]?.id || null;
        setFocusedCardId(nextId);
        if (nextId) document.getElementById(`board-card-${nextId}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else if (key === 'k' || event.key === 'ArrowUp') {
        if (!ctx.filteredCards.length) return;
        event.preventDefault();
        const idx = ctx.filteredCards.findIndex((c) => c.id === ctx.focusedCardId);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        const prevId = ctx.filteredCards[prevIdx]?.id || null;
        setFocusedCardId(prevId);
        if (prevId) document.getElementById(`board-card-${prevId}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else if (event.key === 'Enter' && ctx.focusedCardId) {
        const card = ctx.filteredCards.find((c) => c.id === ctx.focusedCardId);
        if (card) {
          event.preventDefault();
          ctx.onOpenCard(card, 'detail');
        }
      } else if (key === 'c' && ctx.focusedCardId) {
        const card = ctx.filteredCards.find((c) => c.id === ctx.focusedCardId);
        if (card) {
          event.preventDefault();
          ctx.onOpenCard(card, 'comments');
        }
      } else if (key === 'x' && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        event.preventDefault();
        ctx.onToggleSelect(ctx.focusedCardId);
      } else if ((key === 's' || event.key === ']') && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        const card = ctx.filteredCards.find((c) => c.id === ctx.focusedCardId);
        if (card) {
          event.preventDefault();
          ctx.onMoveNext(card);
        }
      } else if (event.key === '[' && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        const card = ctx.filteredCards.find((c) => c.id === ctx.focusedCardId);
        if (card) {
          event.preventDefault();
          ctx.onMovePrev(card);
        }
      } else if (key === 'e' && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        event.preventDefault();
        ctx.onToggleArchive(ctx.focusedCardId);
      } else if (key === 'p' && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        event.preventDefault();
        ctx.onTogglePin(ctx.focusedCardId);
      } else if (key === 'i' && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        event.preventDefault();
        ctx.onAssignToMe(ctx.focusedCardId);
      } else if ((key === '1' || key === '2' || key === '3' || key === '4' || key === '5') && ctx.focusedCardId && ctx.userRole !== 'viewer') {
        event.preventDefault();
        const prioMap: Record<string, Priority> = {
          '1': 'urgent',
          '2': 'high',
          '3': 'medium',
          '4': 'low',
          '5': 'none',
        };
        ctx.onSetPriority(ctx.focusedCardId, prioMap[key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Drag and drop tracking
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  // Persist a full snapshot so CLI, offline cache, WiFi LAN, and DB stay consistent.
  const saveBoardPart = (patch: Partial<typeof boardRef.current>, changedCardIds: string[] = []) => {
    const baseItemRevisions = { ...itemRevisionsRef.current };
    const expectedRevision = revisionRef.current;
    const previousSnapshot = {
      columns: [...boardRef.current.columns],
      cards: [...boardRef.current.cards],
      history: [...boardRef.current.history],
      comments: [...boardRef.current.comments],
      labels: [...boardRef.current.labels],
      modules: [...boardRef.current.modules],
      customFieldDefinitions: [...boardRef.current.customFieldDefinitions],
      theme: { ...boardRef.current.theme },
    };
    const next = { ...boardRef.current, ...patch };
    boardRef.current = next;
    const nextSnapshot: BoardSnapshot = { schemaVersion: 2, ...next };
    ensureDailyBackup(projectKeyRef.current, projectName, nextSnapshot);

    if (userRole === 'viewer') return;

    // Local / Zero-Account / WiFi LAN Workspace persistence
    if (isLocalMode || !neon || !userIdRef.current) {
      const nextRev = revisionRef.current + 1;
      revisionRef.current = nextRev;
      saveRevisionCheckpoint(projectKeyRef.current, nextRev, nextSnapshot);
      const localRecord: LocalProjectRecord = {
        project_key: projectKeyRef.current,
        name: projectName,
        role: 'admin',
        data: nextSnapshot,
        revision: nextRev,
        release_major: 1,
        release_minor: 0,
        release_patch: 0,
        release_revision: nextRev,
        updated_at: getNowIso(),
      };
      upsertBrowserLocalProject(localRecord);
      syncQueueRef.current = syncQueueRef.current.then(async () => {
        try {
          const res = await fetch(`/api/local/workspace?project=${encodeURIComponent(projectKeyRef.current)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
            body: JSON.stringify({ data: nextSnapshot, expectedRevision }),
          });
          if (res.ok) {
            const body = await res.json();
            revisionRef.current = Number(body.revision || nextRev);
          } else if (res.status === 403 || res.status === 409) {
            const body = await res.json().catch(() => ({}));
            if (res.status === 409 && body.serverData) {
              setConflictState({
                message: body.error || 'Perangkat lain memperbarui board secara bersamaan.',
                localSnapshot: nextSnapshot,
                serverSnapshot: normalizeBoardSnapshot(body.serverData),
                serverRevision: Number(body.serverRevision || expectedRevision),
                conflictCardIds: [],
              });
              return;
            }
            boardRef.current = previousSnapshot;
            revisionRef.current = expectedRevision;
            setColumns(previousSnapshot.columns);
            setCards(previousSnapshot.cards);
            setHistory(previousSnapshot.history);
            setComments(previousSnapshot.comments);
            setProjectLabels(previousSnapshot.labels);
            setProjectModules(previousSnapshot.modules);
            setCustomFieldDefs(previousSnapshot.customFieldDefinitions);
            setProjectTheme(previousSnapshot.theme);
            addToast(
              'warning',
              res.status === 403 ? 'Akses Role WiFi' : 'Konflik WiFi LAN',
              body.error || 'Perubahan tidak diizinkan atau perangkat lain memperbarui board.'
            );
          }
        } catch {
          // Offline in browser-only local mode — already saved to localStorage
        }
      });
      return;
    }

    cacheCloudBoard(projectKeyRef.current, {
      project_key: projectKeyRef.current,
      name: projectName,
      role: 'admin',
      revision: expectedRevision,
      data: nextSnapshot,
    });

    pendingSavesRef.current += 1;
    const neonClient = neon;

    syncQueueRef.current = syncQueueRef.current.then(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueOfflineMutation({
          projectKey: projectKeyRef.current,
          data: nextSnapshot,
          expectedRevision,
          changedCardIds,
          baseItemRevisions,
        });
        pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
        addToast('info', t.offlineQueuedTitle, t.offlineQueuedMsg);
        return;
      }

      const { data: { session }, error } = await neonClient.auth.getSession();
      if (error || !session) {
        pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
        addToast('warning', 'Sesi Berakhir', 'Masuk kembali untuk menyimpan perubahan.');
        return;
      }
      const response = await fetch(`/api/board?project=${encodeURIComponent(projectKeyRef.current)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neonClient.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ data: nextSnapshot, expectedRevision, changedCardIds, baseItemRevisions }),
      });
      const result = await response.json();
      if (!response.ok) {
        pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
        const msg = result.error || 'Versi server berubah. Muat ulang website untuk memuat versi terbaru.';
        if (response.status === 409 && result.serverData) {
          setConflictState({
            message: msg,
            localSnapshot: nextSnapshot,
            serverSnapshot: normalizeBoardSnapshot(result.serverData),
            serverRevision: Number(result.serverRevision || expectedRevision),
            conflictCardIds: Array.isArray(result.conflictCardIds) ? result.conflictCardIds : [],
          });
          return;
        }
        boardRef.current = previousSnapshot;
        setColumns(previousSnapshot.columns);
        setCards(previousSnapshot.cards);
        setHistory(previousSnapshot.history);
        setComments(previousSnapshot.comments);
        setProjectLabels(previousSnapshot.labels);
        setProjectModules(previousSnapshot.modules);
        setCustomFieldDefs(previousSnapshot.customFieldDefinitions);
        setProjectTheme(previousSnapshot.theme);
        setActiveCardModal((open) =>
          open ? previousSnapshot.cards.find((c) => c.id === open.id) || null : null
        );
        addToast('warning', response.status === 422 ? t.gateBlockedTitle : 'Sinkronisasi Ditolak', msg);
        return;
      }
      revisionRef.current = result.revision;
      if (result.itemRevisions) itemRevisionsRef.current = result.itemRevisions;
      pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
      if (pendingSavesRef.current === 0 && result.data) {
        const normalized = normalizeBoardSnapshot(result.data);
        const latest = {
          columns: normalized.columns,
          cards: normalized.cards,
          history: normalized.history,
          comments: normalized.comments,
          labels: Array.isArray(normalized.labels) && normalized.labels.length > 0 ? normalized.labels : boardRef.current.labels,
          modules: Array.isArray(normalized.modules) ? normalized.modules : boardRef.current.modules,
          customFieldDefinitions: Array.isArray(normalized.customFieldDefinitions)
            ? normalized.customFieldDefinitions
            : boardRef.current.customFieldDefinitions,
          theme: normalized.theme || boardRef.current.theme,
        };
        boardRef.current = latest;
        setColumns(latest.columns); setCards(latest.cards); setHistory(latest.history); setComments(latest.comments);
        setProjectLabels(latest.labels); setProjectModules(latest.modules);
        setCustomFieldDefs(latest.customFieldDefinitions); setProjectTheme(latest.theme);
        saveRevisionCheckpoint(projectKeyRef.current, Number(result.revision), { schemaVersion: 2, ...latest });
        cacheCloudBoard(projectKeyRef.current, {
          project_key: projectKeyRef.current,
          name: projectName,
          role: 'admin',
          revision: result.revision,
          data: { schemaVersion: 2, ...latest },
        });
      }
      if (result.release && result.releasesCreated > 0) {
        const version = `${result.release.major}.${result.release.minor}.${result.release.patch}`;
        addToast('success', 'Task dipindahkan ke Selesai', `Versi rilis tercatat v${version} · revisi ${result.release.revision}. Deployment tidak dijalankan.`);
      }
    }).catch((error: unknown) => {
      pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueOfflineMutation({
          projectKey: projectKeyRef.current,
          data: nextSnapshot,
          expectedRevision,
          changedCardIds,
          baseItemRevisions,
        });
        addToast('info', t.offlineQueuedTitle, t.offlineQueuedMsg);
        return;
      }
      addToast('error', 'Sinkronisasi Gagal', error instanceof Error ? error.message : 'Gagal menyinkronkan board.');
    });
  };

  const saveCards = (newCards: KanbanCard[]) => {
    const previous = new Map(boardRef.current.cards.map((card) => [card.id, JSON.stringify(card)]));
    const incoming = new Map(newCards.map((card) => [card.id, JSON.stringify(card)]));
    const changed = [...new Set([...previous.keys(), ...incoming.keys()])].filter((id) => previous.get(id) !== incoming.get(id));
    setCards(newCards);
    saveBoardPart({ cards: newCards }, changed);
  };

  const setCardVisibility = (cardId: string, visibility: 'internal' | 'shared' | 'confidential') => {
    saveCards(cards.map((card) => card.id === cardId ? { ...card, visibility } : card));
  };

  const handleUpdateCardDetails = (
    cardId: string,
    patch: Partial<
      Pick<
        KanbanCard,
        | 'title'
        | 'description'
        | 'priority'
        | 'workType'
        | 'labels'
        | 'pinned'
        | 'archived'
        | 'archivedAt'
        | 'epic'
        | 'assignee'
        | 'startDate'
        | 'dueDate'
        | 'estimatedHours'
        | 'loggedHours'
        | 'blockedBy'
        | 'isMilestone'
        | 'customFields'
        | 'recurrence'
        | 'timeEntries'
        | 'checklist'
        | 'deletedAt'
        | 'deletedBy'
      >
    >
  ) => {
    const updated = cards.map((c) =>
      c.id === cardId ? { ...c, ...patch, updatedAt: getNowIso() } : c
    );
    saveCards(updated);
    if (activeCardModal?.id === cardId) {
      const next = updated.find((c) => c.id === cardId);
      if (next) setActiveCardModal(next);
    }
  };

  const handleCreateProjectLabel = (label: CardLabel) => {
    const labelName = (label?.name || '').trim();
    if (!labelName) return;
    if (
      projectLabels.some((l) => {
        const name = typeof l === 'string' ? l : l?.name || '';
        return name.toLowerCase() === labelName.toLowerCase();
      })
    ) {
      return;
    }
    const next = [...projectLabels, label];
    setProjectLabels(next);
    saveBoardPart({ labels: next });
  };

  const handleUpdateProjectLabels = (labels: CardLabel[]) => {
    setProjectLabels(labels);
    saveBoardPart({ labels });
  };

  const handleUpdateProjectTheme = (theme: ProjectTheme) => {
    setProjectTheme(theme);
    saveBoardPart({ theme });
  };

  const handleArchiveCard = (cardId: string) => {
    const now = getNowIso();
    const updated = cards.map((c) =>
      c.id === cardId ? { ...c, archived: true, archivedAt: now, pinned: false, updatedAt: now } : c
    );
    saveCards(updated);
    if (activeCardModal?.id === cardId) setActiveCardModal(null);
    addToast('info', t.cardArchivedToast);
  };

  const handleRestoreCard = (cardId: string) => {
    const now = getNowIso();
    const updated = cards.map((c) =>
      c.id === cardId ? { ...c, archived: false, archivedAt: undefined, updatedAt: now } : c
    );
    saveCards(updated);
    if (activeCardModal?.id === cardId) {
      const next = updated.find((c) => c.id === cardId);
      if (next) setActiveCardModal(next);
    }
    addToast('success', t.cardRestoredToast);
  };

  const handleTogglePin = (cardId: string) => {
    const now = getNowIso();
    const updated = cards.map((c) =>
      c.id === cardId ? { ...c, pinned: !c.pinned, updatedAt: now } : c
    );
    saveCards(updated);
    if (activeCardModal?.id === cardId) {
      const next = updated.find((c) => c.id === cardId);
      if (next) setActiveCardModal(next);
    }
    addToast('info', t.cardPinnedToast);
  };

  const handleAddProjectModule = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (
      projectModules.some((m) => {
        const existingName = typeof m === 'string' ? m : m?.name || '';
        return existingName.toLowerCase() === clean.toLowerCase();
      })
    ) {
      return;
    }
    const next: ProjectModule[] = [
      ...projectModules,
      { id: generateId('mod'), name: clean, color: projectTheme.accentColor || '#5B55EA', pinned: false },
    ];
    setProjectModules(next);
    saveBoardPart({ modules: next });
  };

  const handleToggleModulePin = (moduleName: string) => {
    const cleanTarget = (moduleName || '').trim().toLowerCase();
    if (!cleanTarget) return;
    const existing = projectModules.find((m) => {
      const name = typeof m === 'string' ? m : m?.name || '';
      return name.toLowerCase() === cleanTarget;
    });
    const next = existing
      ? projectModules.map((m) => {
          const name = typeof m === 'string' ? m : m?.name || '';
          return name.toLowerCase() === cleanTarget
            ? typeof m === 'string'
              ? { id: generateId('mod'), name, color: projectTheme.accentColor || '#5B55EA', pinned: true }
              : { ...m, pinned: !m.pinned }
            : m;
        })
      : [
          ...projectModules,
          { id: generateId('mod'), name: moduleName, color: projectTheme.accentColor || '#5B55EA', pinned: true },
        ];
    setProjectModules(next);
    saveBoardPart({ modules: next });
  };

  const loadAttachmentsForCard = useCallback(async (cardId: string) => {
    if (!neon || !cardId) return;
    try {
      const res = await fetch(
        `/api/attachments?project=${encodeURIComponent(projectKey)}&cardId=${encodeURIComponent(cardId)}`,
        { headers: { Authorization: await authHeader() }, cache: 'no-store' }
      );
      if (!res.ok) return;
      const body = await res.json();
      if (typeof body.cloudinaryEnabled === 'boolean') {
        setCloudinaryEnabled(body.cloudinaryEnabled);
      }
      setCardAttachments((prev) => ({
        ...prev,
        [cardId]: Array.isArray(body.attachments) ? body.attachments : [],
      }));
    } catch {
      // ignore transient errors
    }
  }, [authHeader, projectKey]);

  const openCardDetail = useCallback(
    (card: KanbanCard, tab: 'detail' | 'comments' | 'history' = 'detail') => {
      if (
        isLocalMode &&
        card.visibility === 'confidential' &&
        hasConfidentialPassphrase(projectKey) &&
        !isConfidentialUnlocked(projectKey)
      ) {
        setPendingConfTarget({ card, tab });
        setConfLockMode('unlock');
        return;
      }
      setFocusedCardId(card.id);
      setModalInitialTab(tab);
      setActiveCardModal(card);
      void loadAttachmentsForCard(card.id);
    },
    [isLocalMode, loadAttachmentsForCard, projectKey]
  );

  const itemKeyByCardId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const pi of opsSummary?.projectItems || []) {
      if (pi.legacy_card_id) map[pi.legacy_card_id] = pi.item_key;
      map[pi.id] = pi.item_key;
    }
    return map;
  }, [opsSummary]);

  useEffect(() => {
    const onBoardAction = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; value?: string }>).detail;
      if (!detail) return;
      if (detail.action === 'new-card' && userRole !== 'viewer') {
        setTargetColumnForNewCard(columns[0]?.id || 'backlog');
        setIsNewCardModalOpen(true);
      } else if (detail.action === 'history') {
        setIsHistoryDrawerOpen(true);
      } else if (detail.action === 'filter' && typeof detail.value === 'string') {
        setSearchQuery(detail.value);
      }
    };
    const onOpenCardByKey = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string; key?: string }>).detail;
      if (!detail) return;
      const found = cards.find(
        (c) =>
          (detail.id && c.id === detail.id) ||
          (detail.key && itemKeyByCardId[c.id]?.toLowerCase() === detail.key.toLowerCase())
      );
      if (found) {
        openCardDetail(found, 'detail');
      }
    };
    window.addEventListener('flowboard:board-action', onBoardAction);
    window.addEventListener('flowboard:open-board-card', onOpenCardByKey);
    return () => {
      window.removeEventListener('flowboard:board-action', onBoardAction);
      window.removeEventListener('flowboard:open-board-card', onOpenCardByKey);
    };
  }, [cards, columns, itemKeyByCardId, openCardDetail, userRole]);

  useEffect(() => {
    if (isAppLoading || cards.length === 0) return;
    const itemParam = new URLSearchParams(window.location.search).get('item')?.trim() || '';
    if (!itemParam || deepLinkOpenedRef.current === itemParam) return;
    const itemLower = itemParam.toLowerCase();
    const matchedCard = cards.find(
      (c) =>
        c.id === itemParam ||
        c.id.toLowerCase() === itemLower ||
        itemKeyByCardId[c.id]?.toLowerCase() === itemLower ||
        c.title.toLowerCase() === itemLower
    );
    if (!matchedCard) return;
    deepLinkOpenedRef.current = itemParam;
    const timer = window.setTimeout(() => {
      openCardDetail(matchedCard, 'detail');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isAppLoading, cards, itemKeyByCardId, openCardDetail]);

  const uploadAttachment = async (cardId: string, file: File) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const token = await authHeader();
    const mimeType = file.type || 'application/octet-stream';

    const requestHeaders = {
      'Content-Type': 'application/json',
      Authorization: token,
    };
    const requestBody = {
      project: projectKeyRef.current,
      cardId,
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
    };

    const prepareRes = await fetch('/api/attachments', {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({ ...requestBody, action: 'prepare' }),
    });
    const prepared = await prepareRes.json();
    if (!prepareRes.ok) {
      throw new Error(prepared.error || 'Gagal menyiapkan unggahan Cloudinary.');
    }
    if (
      typeof prepared.uploadUrl !== 'string' ||
      typeof prepared.uploadParams !== 'object' ||
      !prepared.uploadParams
    ) {
      throw new Error('Respons persiapan unggahan Cloudinary tidak valid.');
    }

    const uploadForm = new FormData();
    for (const [key, value] of Object.entries(prepared.uploadParams as Record<string, string | number>)) {
      uploadForm.set(key, String(value));
    }
    uploadForm.set('file', file);
    const cloudinaryRes = await fetch(prepared.uploadUrl, {
      method: 'POST',
      body: uploadForm,
    });
    const cloudinaryBody = await cloudinaryRes.json();
    if (!cloudinaryRes.ok) {
      throw new Error(
        cloudinaryBody.error?.message ||
          `Cloudinary gagal mengunggah file (HTTP ${cloudinaryRes.status}).`
      );
    }

    const completeRes = await fetch('/api/attachments', {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({
        ...requestBody,
        action: 'complete',
        upload: {
          publicId: cloudinaryBody.public_id,
          version: cloudinaryBody.version,
          signature: cloudinaryBody.signature,
        },
      }),
    });
    const completed = await completeRes.json();
    if (!completeRes.ok) {
      throw new Error(completed.error || 'Gagal menyimpan lampiran Cloudinary.');
    }
    await loadAttachmentsForCard(cardId);
  };

  const deleteAttachment = async (attachmentId: string, cardId: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const res = await fetch(
      `/api/attachments?project=${encodeURIComponent(projectKeyRef.current)}&id=${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE', headers: { Authorization: await authHeader() } }
    );
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Gagal menghapus lampiran.');
    await loadAttachmentsForCard(cardId);
  };

  const saveHistory = (newHistory: CardHistoryItem[]) => {
    setHistory(newHistory);
    saveBoardPart({ history: newHistory });
  };

  const saveBugReport = async (cardId: string, draft: CardBugDraft, image: File | null) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const form = new FormData();
    form.set('project', projectKeyRef.current);
    form.set('cardId', cardId);
    for (const [key, value] of Object.entries(draft)) form.set(key, value ?? '');
    if (image) form.set('image', image);
    const response = await fetch('/api/item-bugs', { method: 'POST', headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: form });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menyimpan temuan bug.');
    await loadBugReports(projectKeyRef.current);
  };

  const deleteBugReport = async (bugId: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch(`/api/item-bugs?project=${encodeURIComponent(projectKeyRef.current)}&bugId=${encodeURIComponent(bugId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` } });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menghapus temuan bug.');
    await loadBugReports(projectKeyRef.current);
  };

  const handleBugWorkflowAction = async (bugId: string, action: 'submit_fix' | 'verify' | 'reopen' | 'comment', message?: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch('/api/item-bugs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      body: JSON.stringify({ project: projectKeyRef.current, bugId, action, message }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal memperbarui laporan bug.');
    await loadBugReports(projectKeyRef.current);
  };

  const addDesignLink = async (cardId: string, url: string, title: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch('/api/design-links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      body: JSON.stringify({ project: projectKeyRef.current, cardId, url, title }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menambahkan tautan desain.');
    await loadDesignLinks(projectKeyRef.current);
  };

  const updateDesignLink = async (linkId: string, reviewStatus: DesignLink['review_status']) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch('/api/design-links', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      body: JSON.stringify({ project: projectKeyRef.current, id: linkId, reviewStatus }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal memperbarui review desain.');
    await loadDesignLinks(projectKeyRef.current);
  };

  const deleteDesignLink = async (linkId: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch(`/api/design-links?project=${encodeURIComponent(projectKeyRef.current)}&id=${encodeURIComponent(linkId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` } });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menghapus tautan desain.');
    await loadDesignLinks(projectKeyRef.current);
  };


  const saveColumns = (newCols: KanbanColumn[]) => {
    setColumns(newCols);
    saveBoardPart({ columns: newCols });
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // --- MOVE & REORDER CARD LOGIC WITH WIP LIMIT + WORKFLOW BLOCKER GATE + RECURRING TASKS ---
  const handleMoveCard = (cardId: string, targetColId: string, insertBeforeCardId?: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;

    // Intra-column drag reorder
    if (card.columnId === targetColId) {
      if (!insertBeforeCardId || insertBeforeCardId === cardId) return;
      const without = cards.filter((c) => c.id !== cardId);
      const targetIdx = without.findIndex((c) => c.id === insertBeforeCardId);
      if (targetIdx < 0) return;
      const reordered = [
        ...without.slice(0, targetIdx),
        { ...card, updatedAt: getNowIso() },
        ...without.slice(targetIdx),
      ];
      saveCards(reordered);
      return;
    }

    const sourceCol = columns.find((c) => c.id === card.columnId);
    const targetCol = columns.find((c) => c.id === targetColId);

    if (!targetCol) return;

    // Evaluate dependency blockers before transition
    const preflightGate = evaluateWorkflowGateFailures({
      workflowStates: [],
      bugsByCardId: bugReports,
      designsByCardId: designLinks,
      movedCards: [
        {
          id: card.id,
          title: card.title,
          fromColumnId: card.columnId,
          toColumnId: targetColId,
          targetColumnName: targetCol.name,
        },
      ],
      allCards: cards.filter((c) => !c.archived && !c.deletedAt),
      columns,
      enforceBlockers: true,
    });
    if (preflightGate.blocked && preflightGate.failures.length > 0) {
      addToast('warning', t.gateBlockedTitle, preflightGate.failures[0].reason);
      return;
    }

    // Check WIP limit on target column
    if (targetCol.wipLimit !== null) {
      const currentCardsInTarget = cards.filter(
        (c) => !c.archived && !c.deletedAt && c.columnId === targetColId
      ).length;
      if (currentCardsInTarget >= targetCol.wipLimit) {
        addToast(
          'warning',
          `Batas WIP Terlampaui di Kolom "${targetCol.name}"!`,
          `Kolom ini dibatasi maksimal ${targetCol.wipLimit} kartu aktif. Selesaikan kartu yang ada terlebih dahulu.`
        );
        return;
      }
    }

    const movedCard = { ...card, columnId: targetColId, updatedAt: getNowIso() };
    let updatedCards: KanbanCard[];
    if (insertBeforeCardId && insertBeforeCardId !== cardId) {
      const without = cards.filter((c) => c.id !== cardId);
      const targetIdx = without.findIndex((c) => c.id === insertBeforeCardId);
      updatedCards =
        targetIdx >= 0
          ? [...without.slice(0, targetIdx), movedCard, ...without.slice(targetIdx)]
          : without.concat(movedCard);
    } else {
      updatedCards = cards.map((c) => (c.id === cardId ? movedCard : c));
    }

    let spawnedRecurringCard: KanbanCard | null = null;
    if (
      isDoneColumnLike(targetCol.id, targetCol.name) &&
      card.recurrence?.frequency &&
      card.recurrence.frequency !== 'none'
    ) {
      const resetColId = columns[0]?.id || 'todo';
      spawnedRecurringCard = spawnNextRecurringCard(movedCard, resetColId) as KanbanCard | null;
      if (spawnedRecurringCard) {
        updatedCards = [spawnedRecurringCard, ...updatedCards];
      }
    }

    saveCards(updatedCards);

    // Update active modal card if open
    if (activeCardModal && activeCardModal.id === cardId) {
      setActiveCardModal(movedCard);
    }

    // Record History
    const historyEntry: CardHistoryItem = {
      id: generateId('hist'),
      cardId: card.id,
      cardTitle: card.title,
      action: 'Memindahkan kartu',
      fromColumn: sourceCol?.name || card.columnId,
      toColumn: targetCol.name,
      userName,
      userRole,
      timestamp: getNowIso(),
    };

    saveHistory([historyEntry, ...history]);

    addToast(
      'success',
      'Kartu Berhasil Dipindahkan',
      `"${card.title}" dipindahkan ke ${targetCol.name}.`
    );

    if (spawnedRecurringCard) {
      addToast(
        'info',
        lang === 'id' ? 'Tugas Berulang Dibuat' : 'Recurring Task Created',
        `${spawnedRecurringCard.title} (${spawnedRecurringCard.dueDate || '—'})`
      );
    }

    if (/done|selesai|complete/i.test(targetCol.name)) {
      const openBugs = (bugReports[cardId] || []).filter(
        (b) => b.status === 'open' || b.status === 'reopened'
      ).length;
      const pendingDesigns = (designLinks[cardId] || []).filter(
        (d) => d.review_status === 'changes_requested'
      ).length;
      if (openBugs > 0 || pendingDesigns > 0) {
        const parts: string[] = [];
        if (openBugs > 0) parts.push(`${openBugs} bug aktif`);
        if (pendingDesigns > 0) parts.push(`${pendingDesigns} revisi desain`);
        addToast('warning', t.gateWarningTitle, `${t.gateWarningBody} ${parts.join(' & ')}.`);
      }
    }
  };

  // --- HTML5 DRAG & DROP HANDLERS ---
  const handleDragStart = (e: React.DragEvent, cardId: string) => {
    setDraggedCardId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
  };

  const handleDragOver = (e: React.DragEvent, columnId: string) => {
    e.preventDefault();
    setDragOverColumnId(columnId);
  };

  const handleDragLeave = () => {
    setDragOverColumnId(null);
  };

  const handleDrop = (e: React.DragEvent, targetColumnId: string, insertBeforeCardId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverColumnId(null);
    setDragOverCardId(null);
    const cardId = e.dataTransfer.getData('text/plain') || draggedCardId;
    if (cardId) {
      handleMoveCard(cardId, targetColumnId, insertBeforeCardId);
    }
    setDraggedCardId(null);
  };

  // --- CARD CRUD HANDLERS ---
  const handleCreateCard = (newCardData: {
    title: string;
    description: string;
    epic: string;
    workType: WorkType;
    priority: Priority;
    labels: CardLabel[];
    columnId: string;
    assigneeName: string;
    dueDate: string;
    checklistItems: string[];
  }) => {
    // Check WIP limit on target column
    const targetCol = columns.find((c) => c.id === newCardData.columnId);
    if (targetCol && targetCol.wipLimit !== null) {
      const currentCount = cards.filter((c) => !c.archived && c.columnId === newCardData.columnId).length;
      if (currentCount >= targetCol.wipLimit) {
        addToast(
          'warning',
          `Batas WIP Terlampaui di "${targetCol.name}"!`,
          `Batas maksimal adalah ${targetCol.wipLimit} kartu. Kartu tidak dapat dibuat langsung di kolom ini.`
        );
        return;
      }
    }

    const newCard: KanbanCard = {
      id: generateId('card'),
      columnId: newCardData.columnId,
      title: newCardData.title,
      description: newCardData.description,
      epic: newCardData.epic,
      workType: newCardData.workType,
      priority: newCardData.priority,
      labels: newCardData.labels,
      assignee: {
        name: newCardData.assigneeName,
        initials: newCardData.assigneeName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
      },
      dueDate: newCardData.dueDate,
      checklist: newCardData.checklistItems.map((text, idx) => ({
        id: generateId(`cl-${idx}`),
        text,
        completed: false,
      })),
      createdAt: getNowIso(),
      updatedAt: getNowIso(),
      visibility: 'internal',
    };

    saveCards([newCard, ...cards]);

    // Record history
    const historyEntry: CardHistoryItem = {
      id: generateId('hist'),
      cardId: newCard.id,
      cardTitle: newCard.title,
      action: 'Membuat kartu baru',
      toColumn: targetCol?.name || newCard.columnId,
      userName,
      userRole,
      timestamp: getNowIso(),
    };
    saveHistory([historyEntry, ...history]);

    addToast('success', 'Kartu Berhasil Dibuat', `"${newCard.title}" siap dikerjakan.`);
  };

  const handleRestoreFromTrash = (cardId: string) => {
    const updated = boardRef.current.cards.map((c) =>
      c.id === cardId ? { ...c, deletedAt: undefined, deletedBy: undefined, updatedAt: getNowIso() } : c
    );
    saveCards(updated);
    addToast('success', t.cardRestoredToast, lang === 'id' ? 'Kartu dikembalikan ke papan.' : 'Card restored from Recycle Bin.');
  };

  const handlePurgeCard = (cardId: string) => {
    saveCards(boardRef.current.cards.filter((c) => c.id !== cardId));
    addToast('info', lang === 'id' ? 'Dihapus Permanen' : 'Permanently Deleted');
  };

  const handleEmptyTrash = () => {
    saveCards(boardRef.current.cards.filter((c) => !c.deletedAt));
    addToast('info', lang === 'id' ? 'Recycle Bin Dikosongkan' : 'Recycle Bin Emptied');
  };

  const handleDeleteCard = (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    if (card.deletedAt) {
      handlePurgeCard(cardId);
      return;
    }
    const now = getNowIso();
    const updated = cards.map((c) =>
      c.id === cardId ? { ...c, deletedAt: now, deletedBy: userName, pinned: false, updatedAt: now } : c
    );
    saveCards(updated);

    const historyEntry: CardHistoryItem = {
      id: generateId('hist'),
      cardId,
      cardTitle: card.title,
      action: 'Memindahkan kartu ke Recycle Bin',
      userName,
      userRole,
      timestamp: now,
    };
    saveHistory([historyEntry, ...history]);

    addToast(
      'info',
      lang === 'id' ? 'Dipindahkan ke Recycle Bin' : 'Moved to Recycle Bin',
      `"${card.title}"`,
      {
        actionLabel: lang === 'id' ? 'Urungkan' : 'Undo',
        durationMs: 8000,
        onAction: () => handleRestoreFromTrash(cardId),
      }
    );
  };

  const toggleCardSelection = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const handleBulkMove = (targetColId: string) => {
    if (!targetColId || selectedCardIds.length === 0) return;
    const targetCol = columns.find((c) => c.id === targetColId);
    if (!targetCol) return;
    const selectedSet = new Set(selectedCardIds);
    const updatedCards = cards.map((c) =>
      selectedSet.has(c.id) ? { ...c, columnId: targetColId, updatedAt: getNowIso() } : c
    );
    saveCards(updatedCards);
    const entries: CardHistoryItem[] = cards
      .filter((c) => selectedSet.has(c.id) && c.columnId !== targetColId)
      .map((c) => ({
        id: generateId('hist'),
        cardId: c.id,
        cardTitle: c.title,
        action: 'Memindahkan kartu (massal)',
        fromColumn: columns.find((col) => col.id === c.columnId)?.name || c.columnId,
        toColumn: targetCol.name,
        userName,
        userRole,
        timestamp: getNowIso(),
      }));
    if (entries.length) saveHistory([...entries, ...history]);
    addToast('success', 'Aksi Massal', `${selectedCardIds.length} kartu dipindahkan ke ${targetCol.name}.`);
    setSelectedCardIds([]);
  };

  const handleBulkPriority = (priority: Priority) => {
    if (selectedCardIds.length === 0) return;
    const selectedSet = new Set(selectedCardIds);
    saveCards(
      cards.map((c) => (selectedSet.has(c.id) ? { ...c, priority, updatedAt: getNowIso() } : c))
    );
    addToast('success', 'Prioritas Diperbarui', `${selectedCardIds.length} kartu diubah ke prioritas ${priority}.`);
    setSelectedCardIds([]);
  };

  const handleBulkAssign = (assigneeName: string) => {
    if (!assigneeName || selectedCardIds.length === 0) return;
    const selectedSet = new Set(selectedCardIds);
    const initials = assigneeName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'PIC';
    saveCards(
      cards.map((c) =>
        selectedSet.has(c.id)
          ? { ...c, assignee: { name: assigneeName, initials }, updatedAt: getNowIso() }
          : c
      )
    );
    addToast('success', lang === 'id' ? 'PIC Diperbarui' : 'Assignee Updated', `${selectedCardIds.length} → ${assigneeName}`);
    setSelectedCardIds([]);
  };

  const handleBulkDelete = () => {
    if (selectedCardIds.length === 0) return;
    const selectedIdsSnapshot = [...selectedCardIds];
    const selectedSet = new Set(selectedIdsSnapshot);
    const count = selectedSet.size;
    const now = getNowIso();
    saveCards(
      cards.map((c) =>
        selectedSet.has(c.id) ? { ...c, deletedAt: now, deletedBy: userName, pinned: false, updatedAt: now } : c
      )
    );
    setSelectedCardIds([]);
    addToast(
      'info',
      lang === 'id' ? 'Dipindahkan ke Recycle Bin' : 'Moved to Recycle Bin',
      `${count} ${t.cardsSuffix}`,
      {
        actionLabel: lang === 'id' ? 'Urungkan' : 'Undo',
        durationMs: 8000,
        onAction: () => {
          const restoreSet = new Set(selectedIdsSnapshot);
          saveCards(
            boardRef.current.cards.map((c) =>
              restoreSet.has(c.id) ? { ...c, deletedAt: undefined, deletedBy: undefined, updatedAt: getNowIso() } : c
            )
          );
        },
      }
    );
  };

  // --- CHECKLIST HANDLERS ---
  const handleToggleChecklist = (cardId: string, itemId: string) => {

    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        const checklist = Array.isArray(c.checklist) ? c.checklist : [];
        return {
          ...c,
          checklist: checklist.map((item) =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
          ),
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handleAddChecklistItem = (cardId: string, text: string) => {


    const newItem = {
      id: generateId('cl'),
      text,
      completed: false,
    };

    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        const checklist = Array.isArray(c.checklist) ? c.checklist : [];
        return {
          ...c,
          checklist: [...checklist, newItem],
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handleDeleteChecklistItem = (cardId: string, itemId: string) => {


    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        const checklist = Array.isArray(c.checklist) ? c.checklist : [];
        return {
          ...c,
          checklist: checklist.filter((item) => item.id !== itemId),
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handleUpdateChecklistItemText = (cardId: string, itemId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const updatedCards = cards.map((c) =>
      c.id === cardId
        ? {
            ...c,
            checklist: (Array.isArray(c.checklist) ? c.checklist : []).map((item) =>
              item.id === itemId ? { ...item, text: clean } : item
            ),
            updatedAt: getNowIso(),
          }
        : c
    );
    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handlePromoteChecklistItem = (sourceCard: KanbanCard, itemId: string, text: string) => {
    const targetColId = columns[0]?.id || sourceCard.columnId || 'backlog';
    const targetCol = columns.find((c) => c.id === targetColId);
    if (targetCol && targetCol.wipLimit !== null) {
      const currentCount = cards.filter((c) => !c.archived && c.columnId === targetColId).length;
      if (currentCount >= targetCol.wipLimit) {
        addToast(
          'warning',
          `Batas WIP Terlampaui di "${targetCol.name}"!`,
          `Kolom tujuan penuh (${targetCol.wipLimit} kartu).`
        );
        return;
      }
    }
    const newCard: KanbanCard = {
      id: generateId('card'),
      columnId: targetColId,
      title: text,
      description: `Dipromosikan dari sub-tugas "${sourceCard.title}"`,
      epic: sourceCard.epic,
      priority: sourceCard.priority,
      assignee: sourceCard.assignee || { name: 'Unassigned', initials: 'UN' },
      dueDate: sourceCard.dueDate || '',
      checklist: [],
      createdAt: getNowIso(),
      updatedAt: getNowIso(),
      visibility: sourceCard.visibility || 'internal',
    };
    const updatedCards = [
      newCard,
      ...cards.map((c) =>
        c.id === sourceCard.id
          ? {
              ...c,
              checklist: (Array.isArray(c.checklist) ? c.checklist : []).filter((item) => item.id !== itemId),
              updatedAt: getNowIso(),
            }
          : c
      ),
    ];
    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === sourceCard.id) {
      const refreshed = updatedCards.find((c) => c.id === sourceCard.id);
      if (refreshed) setActiveCardModal(refreshed);
    }
    addToast('success', t.checklistPromotedTitle, `"${text}" -> ${targetCol?.name || targetColId}`);
  };

  // --- COMMENTS HANDLER (Cloud + Local Offline @mention) ---
  const handleAddComment = async (cardId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (isLocalMode || !neon || !userIdRef.current) {
      const localComment: CardComment = {
        id: generateId('cmt'),
        cardId,
        userName,
        userRole,
        text: clean,
        createdAt: getNowIso(),
      };
      const nextComments = [...comments, localComment];
      setComments(nextComments);
      saveBoardPart({ comments: nextComments }, [cardId]);
      const mentions = parseMentionHandles(clean);
      addToast(
        'success',
        lang === 'id' ? 'Komentar Tersimpan' : 'Comment Saved',
        mentions.length > 0 ? `@${mentions.join(', @')}` : undefined
      );
      return;
    }
    try {
      const response = await fetch('/api/comments', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: JSON.stringify({ project: projectKeyRef.current, cardId, text: clean }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Komentar gagal dikirim.');
      const saved = result.comment as CardComment;
      setComments((current) => [...current, saved]);
      boardRef.current.comments = [...boardRef.current.comments, saved];
      addToast('success', 'Komentar Terkirim', 'Komentar Anda telah ditambahkan.');
    } catch (error) { addToast('error', 'Komentar Gagal', error instanceof Error ? error.message : 'Komentar gagal dikirim.'); }
  };

  // --- SETTINGS WIP LIMIT HANDLER ---
  const handleUpdateWipLimit = (columnId: string, limit: number | null) => {
    const updated = columns.map((col) =>
      col.id === columnId ? { ...col, wipLimit: limit } : col
    );
    saveColumns(updated);
    addToast('success', 'WIP Limit Diperbarui', 'Konfigurasi batas kartu aktif tersimpan.');
  };

  const handleMarkDone = (cardId: string) => {
    const doneCol =
      columns.find((c) => /done|selesai|complete/i.test(c.name)) || columns[columns.length - 1];
    const target = cards.find((c) => c.id === cardId);
    if (!doneCol || !target) return;
    if (target.columnId !== doneCol.id) {
      handleMoveCard(cardId, doneCol.id);
    }
    addToast('success', t.cardDoneToast, target.title);
  };

  // --- BACKUP & RESET ---
  const handleExportData = () => {
    const data: BoardSnapshot = {
      schemaVersion: 2,
      columns,
      cards,
      history,
      comments,
      labels: projectLabels,
      modules: projectModules,
      theme: projectTheme,
      exportedAt: getNowIso(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowboard-${projectKeyRef.current}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Data Diekspor', 'File JSON backup FlowBoard berhasil diunduh.');
  };

  const applyImportedSnapshot = (nextSnap: BoardSnapshot) => {
    const normalized = normalizeBoardSnapshot(nextSnap);
    const nextColumns = normalized.columns.length > 0 ? normalized.columns : columns;
    const nextCards = Array.isArray(normalized.cards) ? normalized.cards : cards;
    const nextHistory = Array.isArray(normalized.history) ? normalized.history : history;
    const nextComments = Array.isArray(normalized.comments) ? normalized.comments : comments;
    const nextLabels =
      Array.isArray(normalized.labels) && normalized.labels.length > 0 ? normalized.labels : projectLabels;
    const nextModules = Array.isArray(normalized.modules) ? normalized.modules : projectModules;
    const nextCustomFields = Array.isArray(normalized.customFieldDefinitions)
      ? normalized.customFieldDefinitions
      : customFieldDefs;
    const nextTheme = normalized.theme || projectTheme;

    setColumns(nextColumns);
    setCards(nextCards);
    setHistory(nextHistory);
    setComments(nextComments);
    setProjectLabels(nextLabels);
    setProjectModules(nextModules);
    setCustomFieldDefs(nextCustomFields);
    setProjectTheme(nextTheme);
    saveBoardPart({
      columns: nextColumns,
      cards: nextCards,
      history: nextHistory,
      comments: nextComments,
      labels: nextLabels,
      modules: nextModules,
      customFieldDefinitions: nextCustomFields,
      theme: nextTheme,
    });
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleImportDataWithMode(file, 'replace');
  };

  const handleImportDataWithMode = (file: File, mode: 'merge' | 'replace') => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string) as Partial<BoardSnapshot>;
        if (parsed.cards && parsed.columns) {
          if (mode === 'merge') {
            const merged = mergeBoardSnapshots(
              {
                schemaVersion: 2,
                columns,
                cards,
                history,
                comments,
                labels: projectLabels,
                modules: projectModules,
                customFieldDefinitions: customFieldDefs,
                theme: projectTheme,
              },
              parsed
            ) as BoardSnapshot;
            applyImportedSnapshot(merged);
          } else {
            applyImportedSnapshot({
              schemaVersion: 2,
              columns: parsed.columns,
              cards: parsed.cards,
              history: parsed.history || [],
              comments: parsed.comments || [],
              labels: parsed.labels || projectLabels,
              modules: parsed.modules || [],
              customFieldDefinitions: parsed.customFieldDefinitions || customFieldDefs,
              theme: parsed.theme || projectTheme,
            });
          }
          addToast('success', 'Data Berhasil Diimpor', 'Papan telah diperbarui dari file cadangan.');
        } else {
          addToast('error', 'Format File Tidak Valid', 'Struktur file JSON tidak sesuai.');
        }
      } catch {
        addToast('error', 'Gagal Mengimpor', 'Pastikan file adalah JSON valid.');
      }
    };
    reader.readAsText(file);
  };

  const handleRestoreSnapshot = (snapshot: BoardSnapshot) => {
    if (!snapshot || !Array.isArray(snapshot.cards) || !Array.isArray(snapshot.columns)) return;
    applyImportedSnapshot(snapshot);
    addToast('success', t.cardRestoredToast, 'Snapshot berhasil dipulihkan.');
  };

  // Separate active cards, archived cards, and soft-deleted Recycle Bin cards
  const activeCards = useMemo(() => cards.filter((c) => !c.archived && !c.deletedAt), [cards]);
  const archivedCards = useMemo(() => cards.filter((c) => Boolean(c.archived) && !c.deletedAt), [cards]);
  const trashedCards = useMemo(() => cards.filter((c) => Boolean(c.deletedAt)), [cards]);
  const pinnedCards = useMemo(() => activeCards.filter((c) => Boolean(c.pinned)), [activeCards]);

  // Smart In-App Notifications (@mentions + Deadline H-1) merged cleanly for both Local & Online mode
  const smartLocalNotifications = useMemo(() => {
    const items: Array<{
      id: string;
      kind: string;
      item_key?: string | null;
      item_title?: string | null;
      created_at: string;
      cardId?: string;
    }> = [];
    if (todayIso) {
      const dueSoon = getUpcomingDeadlineCards(activeCards, columns, todayIso);
      for (const d of dueSoon) {
        const due = d.card.dueDate || '';
        items.push({
          id: `due-${d.card.id}-${due}`,
          kind:
            d.status === 'overdue'
              ? 'deadline.overdue'
              : d.status === 'today'
                ? 'deadline.today'
                : 'deadline.h-1',
          item_key: due,
          item_title: d.card.title,
          created_at: due ? `${due}T09:00:00Z` : '',
          cardId: d.card.id,
        });
      }
    }
    for (const cmt of comments.slice(-20)) {
      const mentions = parseMentionHandles(cmt.text || '');
      if (mentions.length === 0) continue;
      const targetCard = activeCards.find((c) => c.id === cmt.cardId);
      if (!targetCard) continue;
      items.push({
        id: `mention-${cmt.id}`,
        kind: `mention @${mentions.join(', @')}`,
        item_key: cmt.userName,
        item_title: `${targetCard.title}: "${cmt.text.slice(0, 48)}"`,
        created_at: cmt.createdAt || '',
        cardId: cmt.cardId,
      });
    }
    return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  }, [activeCards, columns, comments, todayIso]);

  const effectiveUnreadCount = useMemo(() => {
    const localUnread = smartLocalNotifications.filter((n) => !readLocalNotifs.has(n.id)).length;
    return isLocalMode ? localUnread : unreadNotifications + localUnread;
  }, [isLocalMode, unreadNotifications, smartLocalNotifications, readLocalNotifs]);

  const markNotificationsRead = async (id?: number | string) => {
    if (typeof id === 'string') {
      const next = markLocalNotificationRead(projectKey, id);
      setReadLocalNotifs(next);
      return;
    }
    if (isLocalMode || !neon) {
      let next = getReadLocalNotificationIds(projectKey);
      for (const item of smartLocalNotifications) {
        next = markLocalNotificationRead(projectKey, item.id);
      }
      setReadLocalNotifs(next);
      return;
    }
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: await authHeader() },
        body: JSON.stringify(id ? { id } : { markAllRead: true }),
      });
      await loadNotifications();
    } catch { /* notifikasi akan dimuat ulang pada pemeriksaan berikutnya */ }
  };

  // Aggregate Modules / Epics with progress + pin state
  const modulesSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; total: number; done: number; pinned: boolean; color: string }
    >();
    for (const m of projectModules) {
      const modName = (typeof m === 'string' ? m : m?.name || '').trim();
      if (!modName) continue;
      map.set(modName.toLowerCase(), {
        name: modName,
        total: 0,
        done: 0,
        pinned: typeof m === 'string' ? false : Boolean(m?.pinned),
        color: (typeof m !== 'string' ? m?.color : undefined) || projectTheme.accentColor || '#5B55EA',
      });
    }
    for (const card of activeCards) {
      const cardModule = (card as { module?: unknown }).module;
      const epicName = (card.epic || (typeof cardModule === 'string' ? cardModule : '') || '').trim();
      if (!epicName) continue;
      const key = epicName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: epicName,
          total: 0,
          done: 0,
          pinned: false,
          color: projectTheme.accentColor || '#5B55EA',
        });
      }
      const entry = map.get(key)!;
      entry.total += 1;
      const colName = columns.find((col) => col.id === card.columnId)?.name || '';
      if (/done|selesai|complete/i.test(colName)) entry.done += 1;
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.total - a.total || a.name.localeCompare(b.name)
    );
  }, [activeCards, projectModules, columns, projectTheme.accentColor]);

  // Filtered Cards (supports smart Jira/Linear operators + itemKey + type + label + pin)
  const filteredCards = useMemo(() => {
    const savedQuery = savedFilters.find((filter) => filter.id === activeSavedFilter)?.query || {};
    const savedSearch = typeof savedQuery.search === 'string' ? savedQuery.search : '';
    const savedPriority = typeof savedQuery.priority === 'string' ? savedQuery.priority : '';
    const savedStatus = typeof savedQuery.status === 'string' ? savedQuery.status : '';
    const trimmedQ = searchQuery.trim().toLowerCase();
    return activeCards.filter((card) => {
      const bugCount = bugReports[card.id]?.length || 0;
      const cardItemKey = itemKeyByCardId[card.id]?.toLowerCase() || '';
      const matchesKey = Boolean(trimmedQ && cardItemKey && cardItemKey.includes(trimmedQ));
      const matchesSearch =
        matchesKey || matchesSmartBoardQuery(card, searchQuery, bugCount, todayIso || undefined);
      const matchesSavedSearch =
        !savedSearch || matchesSmartBoardQuery(card, savedSearch, bugCount, todayIso || undefined);

      const matchesPriority =
        (selectedPriority === 'all' || card.priority === selectedPriority) &&
        (!savedPriority || card.priority === savedPriority);

      const matchesWorkType =
        selectedWorkType === 'all' || (card.workType || 'task') === selectedWorkType;

      const matchesLabel =
        selectedLabelId === 'all' ||
        Boolean(
          card.labels?.some((lbl) =>
            typeof lbl === 'string'
              ? lbl === selectedLabelId
              : lbl?.id === selectedLabelId || lbl?.name === selectedLabelId
          )
        );

      const matchesEpic =
        (selectedEpic === 'all' || card.epic === selectedEpic) &&
        (!savedStatus || card.columnId === savedStatus);

      const matchesAssignee =
        selectedAssignee === 'all' || card.assignee?.name === selectedAssignee;
      const matchesBug = !onlyWithBugs || bugCount > 0;
      const matchesPinned = !onlyPinned || Boolean(card.pinned);

      return (
        matchesSearch &&
        matchesSavedSearch &&
        matchesPriority &&
        matchesWorkType &&
        matchesLabel &&
        matchesEpic &&
        matchesAssignee &&
        matchesBug &&
        matchesPinned
      );
    });
  }, [
    activeCards,
    searchQuery,
    selectedPriority,
    selectedWorkType,
    selectedLabelId,
    selectedEpic,
    selectedAssignee,
    onlyWithBugs,
    onlyPinned,
    bugReports,
    savedFilters,
    activeSavedFilter,
    todayIso,
    itemKeyByCardId,
  ]);

  // Unique Epics, Assignees, Dependency Options & Column Counts
  const epics = useMemo(() => {
    return Array.from(
      new Set(
        [
          ...projectModules.map((m) => (typeof m === 'string' ? m : m?.name || '')),
          ...activeCards.map((c) => c.epic),
        ].filter(Boolean)
      )
    );
  }, [activeCards, projectModules]);
  const assignees = useMemo(() => {
    return Array.from(
      new Set(activeCards.map((c) => c.assignee?.name).filter((n): n is string => Boolean(n)))
    );
  }, [activeCards]);
  const assigneeOptions = useMemo(() => {
    return Array.from(new Set([...assignees, ...mentionCandidates, userName].filter(Boolean)));
  }, [assignees, mentionCandidates, userName]);
  const dependencyOptions = useMemo(() => {
    return activeCards.map((c) => ({
      key: itemKeyByCardId[c.id] || c.id.slice(0, 8),
      title: c.title,
      cardId: c.id,
    }));
  }, [activeCards, itemKeyByCardId]);
  const columnCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const card of activeCards) counts[card.columnId] = (counts[card.columnId] || 0) + 1;
    return counts;
  }, [activeCards]);
  const activeFilterCount =
    (selectedPriority !== 'all' ? 1 : 0) +
    (selectedWorkType !== 'all' ? 1 : 0) +
    (selectedLabelId !== 'all' ? 1 : 0) +
    (selectedEpic !== 'all' ? 1 : 0) +
    (selectedAssignee !== 'all' ? 1 : 0) +
    (onlyWithBugs ? 1 : 0) +
    (onlyPinned ? 1 : 0) +
    (activeSavedFilter ? 1 : 0) +
    (swimlaneBy !== 'none' ? 1 : 0) +
    (roleLens !== 'all' ? 1 : 0);
  const hasActiveFilters = Boolean(searchQuery || activeFilterCount > 0);
  const doneCount = activeCards.filter((card) =>
    /done|selesai/i.test(columns.find((column) => column.id === card.columnId)?.name || '')
  ).length;
  const inProgressCount = activeCards.filter((card) =>
    /progress|dikerjakan|berjalan/i.test(
      columns.find((column) => column.id === card.columnId)?.name || ''
    )
  ).length;
  const progressPercent = activeCards.length ? Math.round((doneCount / activeCards.length) * 100) : 0;

  const swimlaneGroups = useMemo(() => {
    if (swimlaneBy === 'none') {
      return [{ key: 'all', label: '', cards: filteredCards }];
    }
    const map = new Map<string, KanbanCard[]>();
    for (const card of filteredCards) {
      let key = '';
      if (swimlaneBy === 'assignee') key = card.assignee?.name || 'Unassigned';
      else if (swimlaneBy === 'epic') key = card.epic || 'No Epic';
      else if (swimlaneBy === 'priority') {
        key =
          card.priority === 'urgent'
            ? t.prioUrgent
            : card.priority === 'high'
            ? t.prioHigh
            : card.priority === 'medium'
            ? t.prioMedium
            : card.priority === 'low'
            ? t.prioLow
            : t.prioNone;
      }
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(card);
    }
    return Array.from(map.entries()).map(([key, list]) => ({ key, label: key, cards: list }));
  }, [filteredCards, swimlaneBy, t.prioUrgent, t.prioHigh, t.prioMedium, t.prioLow, t.prioNone]);

  const prByCardId = useMemo(() => {
    const map: Record<string, { state: 'open' | 'merged'; count: number; url?: string | null }> = {};
    if (!gitEvents.length || !activeCards.length) return map;
    for (const ev of gitEvents) {
      const eventType = (ev.event_type || '').toLowerCase();
      if (!eventType.includes('pull') && !eventType.includes('pr') && !eventType.includes('merge')) continue;
      const isMerged =
        (ev.status || '').toLowerCase() === 'merged' ||
        eventType.includes('merged') ||
        Boolean((ev.metadata as { merged?: unknown } | null)?.merged);
      const matchedCard = activeCards.find((c) => {
        if (ev.item_id && c.id === ev.item_id) return true;
        if (ev.item_key && c.id === ev.item_key) return true;
        if (ev.branch_name) {
          const branchLow = ev.branch_name.toLowerCase();
          if (branchLow.includes(c.id.toLowerCase())) return true;
          const slug = (c.title || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 24);
          if (slug.length >= 6 && branchLow.includes(slug)) return true;
        }
        return false;
      });
      if (!matchedCard) continue;
      const cur = map[matchedCard.id];
      const nextState: 'open' | 'merged' = isMerged || cur?.state === 'merged' ? 'merged' : 'open';
      map[matchedCard.id] = {
        state: nextState,
        count: (cur?.count || 0) + 1,
        url: ev.url || cur?.url,
      };
    }
    return map;
  }, [gitEvents, activeCards]);

  const opsCardSignals = useMemo(() => {
    const activeSprint =
      opsSummary?.sprints.find((s) => s.status === 'active') || opsSummary?.sprints[0] || null;
    const latestRun = opsSummary?.testRuns[0] || null;
    const openIncidentsCount = (opsSummary?.incidents || []).filter(
      (inc) => inc.status !== 'resolved' && inc.status !== 'closed'
    ).length;

    const itemByLegacyCard = new Map<string, { id: string; item_key: string }>();
    const legacyByItemId = new Map<string, string>();
    for (const pi of opsSummary?.projectItems || []) {
      if (pi.legacy_card_id) {
        itemByLegacyCard.set(pi.legacy_card_id, { id: pi.id, item_key: pi.item_key });
        legacyByItemId.set(pi.id, pi.legacy_card_id);
      }
    }

    const activeSprintCardIds = new Set<string>();
    for (const spItem of activeSprint?.items || []) {
      const legacyId = legacyByItemId.get(spItem.id);
      if (legacyId) activeSprintCardIds.add(legacyId);
      if (spItem.key) activeSprintCardIds.add(spItem.key);
    }

    const latestResultByTestCase = new Map<string, string>();
    for (const r of opsSummary?.testResults || []) {
      if (!latestResultByTestCase.has(r.test_case_item_id)) {
        latestResultByTestCase.set(r.test_case_item_id, r.result);
      }
    }

    const qaByCardId: Record<string, { total: number; passed: number; failed: number; blocked: number }> = {};
    if (opsSummary && opsSummary.testCases.length > 0 && activeCards.length > 0) {
      for (const card of activeCards) {
        const linkedItem = itemByLegacyCard.get(card.id);
        const cardTitleLower = card.title.trim().toLowerCase();
        const cardIdLower = card.id.toLowerCase();
        const itemKeyLower = linkedItem?.item_key?.toLowerCase() || '';

        const linkedTestKeys = new Set<string>();
        if (linkedItem?.item_key) {
          for (const tr of opsSummary.traceability) {
            if (tr.source_key === linkedItem.item_key) linkedTestKeys.add(tr.target_key);
            if (tr.target_key === linkedItem.item_key) linkedTestKeys.add(tr.source_key);
          }
        }

        const matchedCases = opsSummary.testCases.filter((tc) => {
          if (tc.item_key && linkedTestKeys.has(tc.item_key)) return true;
          const ref = (tc.requirement_ref || '').toLowerCase();
          if (!ref) return false;
          if (ref.includes(cardIdLower)) return true;
          if (itemKeyLower && ref.includes(itemKeyLower)) return true;
          if (cardTitleLower.length >= 6 && ref.includes(cardTitleLower)) return true;
          return false;
        });

        if (matchedCases.length > 0) {
          let passed = 0;
          let failed = 0;
          let blocked = 0;
          for (const tc of matchedCases) {
            const res = latestResultByTestCase.get(tc.id);
            if (res === 'passed') passed += 1;
            else if (res === 'failed') failed += 1;
            else if (res === 'blocked') blocked += 1;
          }
          qaByCardId[card.id] = { total: matchedCases.length, passed, failed, blocked };
        }
      }
    }

    return {
      activeSprint,
      latestRun,
      openIncidentsCount,
      openCriticalBugs: opsSummary?.openCriticalBugs || 0,
      activeSprintCardIds,
      qaByCardId,
    };
  }, [opsSummary, activeCards]);

  useEffect(() => {
    keyboardCtxRef.current = {
      filteredCards,
      columns,
      focusedCardId,
      userRole,
      userName,
      hasModalOpen: Boolean(
        activeCardModal ||
          isNewCardModalOpen ||
          isSettingsOpen ||
          isShortcutsModalOpen ||
          isArchiveOpen ||
          isTrashOpen ||
          isTimeTravelOpen ||
          isCustomFieldsOpen ||
          confLockMode ||
          conflictState ||
          isModulesOpen ||
          isDownloadLocalOpen
      ),
      onOpenCard: (card, tab) => {
        openCardDetail(card, tab);
      },
      onMovePrev: (card) => {
        const colIdx = columns.findIndex((c) => c.id === card.columnId);
        if (colIdx > 0) {
          handleMoveCard(card.id, columns[colIdx - 1].id);
        }
      },
      onMoveNext: (card) => {
        const colIdx = columns.findIndex((c) => c.id === card.columnId);
        if (colIdx >= 0 && colIdx < columns.length - 1) {
          handleMoveCard(card.id, columns[colIdx + 1].id);
        }
      },
      onMarkDone: handleMarkDone,
      onToggleArchive: (cardId) => {
        const target = cards.find((c) => c.id === cardId);
        if (target?.archived) handleRestoreCard(cardId);
        else handleArchiveCard(cardId);
      },
      onTogglePin: handleTogglePin,
      onToggleSelect: toggleCardSelection,
      onAssignToMe: (cardId) => {
        const initials = userName.slice(0, 2).toUpperCase() || 'ME';
        saveCards(
          cards.map((c) =>
            c.id === cardId
              ? { ...c, assignee: { name: userName, initials }, updatedAt: getNowIso() }
              : c
          )
        );
        addToast('success', t.cardAssignedToast, userName);
      },
      onSetPriority: (cardId, priority) => {
        saveCards(
          cards.map((c) => (c.id === cardId ? { ...c, priority, updatedAt: getNowIso() } : c))
        );
        addToast('success', t.prioUpdatedToast, priority);
      },
    };
  });

  const renderBoardCard = (card: KanbanCard, column: KanbanColumn) => {
    const checklist = Array.isArray(card.checklist) ? card.checklist : [];
    const completedCount = checklist.filter((i) => i.completed).length;
    const totalChecklist = checklist.length;
    const assigneeName = card.assignee?.name || 'Unassigned';
    const assigneeInitials =
      card.assignee?.initials ||
      assigneeName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') ||
      'UN';
    const isDraggable = userRole !== 'viewer';
    const isDragging = draggedCardId === card.id;
    const isDropBefore = dragOverCardId === card.id && draggedCardId !== card.id;
    const isSelected = selectedCardIds.includes(card.id);
    const isFocused = focusedCardId === card.id;
    const cardDesignLinks = designLinks[card.id] || [];
    const hasChangesRequested = cardDesignLinks.some((d) => d.review_status === 'changes_requested');
    const hasApprovedDesign = cardDesignLinks.some((d) => d.review_status === 'approved');
    const allCardBugs = bugReports[card.id] || [];
    const openCardBugs = allCardBugs.filter((b) => b.status !== 'verified').length;
    const verifiedCardBugs = allCardBugs.length - openCardBugs;
    const prBadge = prByCardId[card.id];
    const cardQa = opsCardSignals.qaByCardId[card.id];
    const inActiveSprint = opsCardSignals.activeSprintCardIds.has(card.id);
    const cardKey = itemKeyByCardId[card.id];
    const isConfMasked =
      isLocalMode &&
      card.visibility === 'confidential' &&
      hasConfidentialPassphrase(projectKey) &&
      !isConfidentialUnlocked(projectKey);

    return (
      <div
        key={card.id}
        id={`board-card-${card.id}`}
        draggable={isDraggable}
        onDragStart={(e) => handleDragStart(e, card.id)}
        onDragEnd={() => {
          setDraggedCardId(null);
          setDragOverCardId(null);
          setDragOverColumnId(null);
        }}
        onDragOver={(e) => {
          if (!isDraggable || !draggedCardId || draggedCardId === card.id) return;
          e.preventDefault();
          e.stopPropagation();
          setDragOverColumnId(column.id);
          setDragOverCardId(card.id);
        }}
        onDrop={(e) => {
          if (!isDraggable) return;
          handleDrop(e, column.id, card.id);
        }}
        onClick={() => openCardDetail(card, 'detail')}
        className={`group p-3.5 rounded-xl bg-white dark:bg-slate-900 border transition-colors hover:border-indigo-300 flex flex-col gap-2 text-left select-none relative ${
          isDropBefore ? 'border-t-2 border-t-indigo-600' : ''
        } ${
          isSelected || isFocused
            ? 'border-indigo-500 ring-2 ring-indigo-500/25'
            : 'border-slate-200 dark:border-slate-800'
        } ${
          isDragging ? 'card-3d-dragging ring-2 ring-indigo-500' : ''
        } ${
          isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
      >
        {/* Card Header: Selection, Key · Epic, Pin & 5-Level Priority */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {userRole !== 'viewer' && (
              <input
                type="checkbox"
                checked={isSelected}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggleCardSelection(card.id)}
                aria-label={`Select ${card.title}`}
                className={`h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 transition-opacity ${
                  isSelected ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                }`}
              />
            )}
            {card.pinned && <Pin className="h-3 w-3 text-amber-500 shrink-0" />}
            {cardKey && (
              <span className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                {cardKey}
              </span>
            )}
            <span className="font-medium text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
              {cardKey ? `· ${card.epic}` : card.epic}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePin(card.id);
                }}
                title={card.pinned ? 'Unpin' : 'Pin'}
                className={`p-0.5 rounded transition-opacity ${
                  card.pinned
                    ? 'text-amber-500 opacity-100'
                    : 'text-slate-300 hover:text-amber-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                }`}
              >
                <Pin className="h-3 w-3" />
              </button>
            )}
            <span
              className={`font-semibold shrink-0 ${
                card.priority === 'urgent'
                  ? 'text-rose-700 dark:text-rose-400'
                  : card.priority === 'high'
                  ? 'text-red-600 dark:text-red-400'
                  : card.priority === 'medium'
                  ? 'text-amber-600 dark:text-amber-400'
                  : card.priority === 'low'
                  ? 'text-slate-500 dark:text-slate-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {card.priority === 'urgent'
                ? t.prioUrgent
                : card.priority === 'high'
                ? t.prioHigh
                : card.priority === 'medium'
                ? t.prioMedium
                : card.priority === 'low'
                ? t.prioLow
                : t.prioNone}
            </span>
          </div>
        </div>

        {/* Work Type & Colored Multi-Labels */}
        {(card.workType || (card.labels && card.labels.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1">
            {card.workType && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                  card.workType === 'bug'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : card.workType === 'feature'
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : card.workType === 'spike'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t.workTypes[card.workType] || String(card.workType)}
              </span>
            )}
            {(Array.isArray(card.labels) ? card.labels : []).slice(0, 3).map((lbl, lblIdx) => {
              const labelName = typeof lbl === 'string' ? lbl : lbl?.name || '';
              const labelColor = (typeof lbl !== 'string' ? lbl?.color : '') || '#5B55EA';
              const labelKey = (typeof lbl !== 'string' ? lbl?.id : '') || `${labelName}-${lblIdx}`;
              if (!labelName) return null;
              return (
                <span
                  key={labelKey}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border"
                  style={{
                    borderColor: `${labelColor}40`,
                    backgroundColor: `${labelColor}14`,
                    color: labelColor,
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: labelColor }} />
                  {labelName}
                </span>
              );
            })}
            {(card.labels?.length || 0) > 3 && (
              <span className="font-mono text-[10px] text-slate-400">
                +{(card.labels?.length || 0) - 3}
              </span>
            )}
          </div>
        )}

        {/* Card Title */}
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
          {card.title}
        </h3>
        {(allCardBugs.length > 0 || prBadge || cardQa || inActiveSprint) ? (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {allCardBugs.length > 0 ? (
              <span
                className={`inline-flex w-fit items-center gap-1 text-[11px] font-semibold ${
                  openCardBugs > 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                {openCardBugs > 0
                  ? `${openCardBugs} ${t.bugActiveSuffix}`
                  : `${verifiedCardBugs} ${t.bugVerifiedSuffix}`}
              </span>
            ) : null}
            {cardQa ? (
              <Link
                href={`/operations?project=${encodeURIComponent(projectKey)}&tab=qa`}
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex w-fit items-center gap-1 font-mono text-[10px] font-semibold hover:underline ${
                  cardQa.failed > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : cardQa.blocked > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : cardQa.passed === cardQa.total
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}
              >
                <FlaskConical className="h-3 w-3" />
                {cardQa.failed > 0
                  ? `${t.cardQaFail} (${cardQa.failed})`
                  : cardQa.blocked > 0
                  ? `${t.cardQaBlocked} (${cardQa.blocked})`
                  : cardQa.passed > 0
                  ? `${t.cardQaPass} ${cardQa.passed}/${cardQa.total}`
                  : `${t.cardQaLinked} (${cardQa.total})`}
              </Link>
            ) : null}
            {inActiveSprint ? (
              <Link
                href={`/operations?project=${encodeURIComponent(projectKey)}&tab=planning`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex w-fit items-center gap-1 font-mono text-[10px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
              >
                <Layers className="h-3 w-3" />
                {opsCardSignals.activeSprint?.name || t.opsSprintLabel}
              </Link>
            ) : null}
            {prBadge ? (
              <span
                className={`inline-flex w-fit items-center gap-1 font-mono text-[10px] font-semibold ${
                  prBadge.state === 'merged'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}
              >
                <GitPullRequest className="h-3 w-3" />
                {prBadge.state === 'merged' ? t.prMergedLabel : t.prOpenLabel}
                {prBadge.count > 1 ? ` (${prBadge.count})` : ''}
              </span>
            ) : null}
          </div>
        ) : null}
        {roleLens === 'qa' && /review|qa|test/i.test(column.name) && (
          <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
            {t.qaReviewCue}
          </p>
        )}
        {roleLens === 'uiux' && (
          <p
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
              hasChangesRequested
                ? 'text-amber-600 dark:text-amber-400'
                : hasApprovedDesign
                ? 'text-emerald-600 dark:text-emerald-400'
                : cardDesignLinks.length > 0
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400'
            }`}
          >
            <Palette className="h-3 w-3 shrink-0" />
            <span>
              {cardDesignLinks.length === 0
                ? t.uiuxNoDesign
                : hasChangesRequested
                ? t.uiuxDesignChanges
                : hasApprovedDesign
                ? t.uiuxDesignApproved
                : t.uiuxDesignReview}{' '}
              {cardDesignLinks.length > 0 ? `(${cardDesignLinks.length})` : ''}
            </span>
          </p>
        )}
        {roleLens === 'security' && (card.visibility === 'confidential' || openCardBugs > 0 || (card.blockedBy?.length || 0) > 0) && (
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-3 w-3 shrink-0" />
            <span>
              {[
                card.visibility === 'confidential' ? t.secConfidential : '',
                openCardBugs > 0 ? `${openCardBugs} ${t.bugSingular}` : '',
                (card.blockedBy?.length || 0) > 0 ? `${card.blockedBy!.length} blocker` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
        )}

        {/* Card Description Snippet */}
        {roleLens !== 'pm' && card.description && (
          <p className={`text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed ${isConfMasked ? 'blur-xs select-none' : ''}`}>
            {isConfMasked ? 'Confidential card locked' : card.description}
          </p>
        )}

        {/* Checklist Progress Bar */}
        {totalChecklist > 0 && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 tabular-nums">
                <CheckSquare className="w-3 h-3 text-slate-400" />
                {completedCount}/{totalChecklist} {t.subtasksLabel}
              </span>
              <span className="font-mono tabular-nums">{Math.round((completedCount / totalChecklist) * 100)}%</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-indigo-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${(completedCount / totalChecklist) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Footer: Due date & Assignee & Quick Move */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
          <span className="flex items-center gap-1 tabular-nums">
            <Calendar className="w-3 h-3 text-slate-400" />
            {card.dueDate || t.noDate}
          </span>

          <div className="flex items-center gap-1.5">
            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const colIndex = columns.findIndex((c) => c.id === card.columnId);
                  if (colIndex < columns.length - 1) {
                    const nextCol = columns[colIndex + 1];
                    handleMoveCard(card.id, nextCol.id);
                  }
                }}
                title={t.moveNextTitle}
                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 text-slate-400 hover:text-indigo-600 transition-opacity"
              >
                <MoveRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Assignee Avatar */}
            <span
              title={assigneeName}
              className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold text-[10px] flex items-center justify-center"
            >
              {assigneeInitials}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`${
        boardView === 'board' ? 'lg:h-screen lg:overflow-hidden ' : ''
      }min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans relative`}
    >
      {isAppLoading && <LoadingScreen progress={loadingProgress} />}
      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />

      <WorkspaceTopBar
        project={projectKey}
        projectName={projectName}
        projectTheme={projectTheme}
        activeSection="board"
        lang={lang}
        onChangeLang={setLang}
        fullWidth
        projectsOverride={projectsList}
        onSwitchProject={(nextKey) => {
          window.localStorage.setItem('flowboard.activeProject', nextKey);
          const localSuffix = isLocalMode ? '&local=1' : '';
          window.history.replaceState({}, '', `/board?project=${encodeURIComponent(nextKey)}${localSuffix}`);
          deepLinkOpenedRef.current = '';
          setFocusedCardId(null);
          setActiveCardModal(null);
          setSelectedCardIds([]);
          setIsAppLoading(true);
          setLoadingProgress(40);
          setProjectSwitchNonce((n) => n + 1);
        }}
        rightExtra={
          <div className="flex items-center gap-1">
            {liveConnected && activeTeammates.length > 0 && (
              <span
                title={activeTeammates.map((p) => p.userName).join(', ')}
                className="hidden 2xl:inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono text-emerald-700 dark:text-emerald-400"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {activeTeammates.length} {t.liveOnlineLabel}
              </span>
            )}

            {/* Notifications Bell */}
            <div ref={notificationsRef} className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationsOpen((open) => !open)}
                className="relative rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label={`${t.notifications}${effectiveUnreadCount ? `, ${effectiveUnreadCount} ${t.unreadLabel}` : ''}`}
                aria-expanded={isNotificationsOpen}
              >
                <Bell className="h-4 w-4" />
                {effectiveUnreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white tabular-nums">
                    {effectiveUnreadCount > 9 ? '9+' : effectiveUnreadCount}
                  </span>
                )}
              </button>
              {isNotificationsOpen && (
                <div className="absolute right-0 top-10 z-50 w-80 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {t.notifications}
                    </p>
                    {effectiveUnreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markNotificationsRead()}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        {t.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 space-y-1 overflow-y-auto">
                    {notifications.map((notification) => (
                      <button
                        key={`srv-${notification.id}`}
                        type="button"
                        onClick={() => void markNotificationsRead(notification.id)}
                        className={`block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 ${notification.read_at ? 'opacity-60' : ''}`}
                      >
                        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {notification.item_key ? `${notification.item_key} · ` : ''}
                          {notification.kind.replace(/[._]/g, ' ')}
                        </p>
                        {notification.item_title && (
                          <p className="truncate text-[11px] text-slate-500">{notification.item_title}</p>
                        )}
                        <p className="text-[10px] tabular-nums text-slate-400">
                          {new Date(notification.created_at).toLocaleString(locale)}
                        </p>
                      </button>
                    ))}
                    {smartLocalNotifications.map((smart) => {
                      const isRead = readLocalNotifs.has(smart.id);
                      return (
                        <button
                          key={smart.id}
                          type="button"
                          onClick={() => {
                            void markNotificationsRead(smart.id);
                            if (smart.cardId) {
                              const found = activeCards.find((c) => c.id === smart.cardId);
                              if (found) {
                                setIsNotificationsOpen(false);
                                openCardDetail(found, 'detail');
                              }
                            }
                          }}
                          className={`block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 ${isRead ? 'opacity-55' : ''}`}
                        >
                          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            {smart.item_key ? `${smart.item_key} · ` : ''}
                            {smart.kind.replace(/[._]/g, ' ')}
                          </p>
                          {smart.item_title && (
                            <p className="truncate text-[11px] text-slate-500">{smart.item_title}</p>
                          )}
                        </button>
                      );
                    })}
                    {!notifications.length && !smartLocalNotifications.length && (
                      <p className="py-6 text-center text-xs text-slate-400">{t.noNotifications}</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                title={t.navSettings}
                aria-label={t.navSettings}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
          </div>
        }
      />

      {/* --- MAIN BOARD WORKSPACE --- */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Single Compact Board Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/95 shrink-0">
          {/* Left: View Switcher + Compact Ops/QA Signal */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
            <div className="flex items-center gap-4">
              {([
                ['board', t.viewBoard],
                ['list', t.viewList],
                ['calendar', t.viewCalendar],
                ['timeline', t.viewTimeline],
              ] as const).map(([view, label]) => (
                <button
                  type="button"
                  key={view}
                  onClick={() => setBoardView(view)}
                  aria-pressed={boardView === view}
                  className={`border-b-2 py-2.5 font-semibold whitespace-nowrap transition-colors ${
                    boardView === view
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {opsSummary && (
              <div className="hidden xl:flex items-center gap-2.5 border-l border-slate-200 pl-4 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <Link
                  href={`/operations?project=${encodeURIComponent(projectKey)}&tab=planning`}
                  className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <Layers className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {opsCardSignals.activeSprint?.name || t.opsNoSprint}
                  </span>
                </Link>
                <span>·</span>
                <Link
                  href={`/operations?project=${encodeURIComponent(projectKey)}&tab=qa`}
                  className="inline-flex items-center gap-1 font-mono tabular-nums hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  {opsCardSignals.latestRun
                    ? `${opsCardSignals.latestRun.run_key}: ${opsCardSignals.latestRun.passed}/${opsCardSignals.latestRun.total}`
                    : `${t.opsQaLabel}: 0`}
                </Link>
                {(opsCardSignals.openCriticalBugs > 0 || opsCardSignals.openIncidentsCount > 0) && (
                  <>
                    <span>·</span>
                    <Link
                      href={`/operations?project=${encodeURIComponent(projectKey)}&tab=release`}
                      className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span className="tabular-nums">
                        {opsCardSignals.openCriticalBugs + opsCardSignals.openIncidentsCount}
                      </span>
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Search, Unified Filter & Display Popover, History */}
          <div className="flex flex-wrap items-center gap-2 py-1.5">
            <div className="relative w-44 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#F8F9FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Unified Filter & Display Popover */}
            <div ref={filterMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsFilterMenuOpen((v) => !v)}
                aria-expanded={isFilterMenuOpen}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  isFilterMenuOpen || activeFilterCount > 0 || showKpiStrip
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t.filterDisplayBtn}</span>
                {activeFilterCount > 0 && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.2 font-mono text-[10px] text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {isFilterMenuOpen && (
                <div className="absolute right-0 top-10 z-50 w-[330px] sm:w-[390px] rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-[#111827] space-y-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.listPriority}
                      <select
                        value={selectedPriority}
                        onChange={(e) => setSelectedPriority(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="all">{t.allPriorities}</option>
                        <option value="urgent">{t.prioUrgent}</option>
                        <option value="high">{t.prioHigh}</option>
                        <option value="medium">{t.prioMedium}</option>
                        <option value="low">{t.prioLow}</option>
                        <option value="none">{t.prioNone}</option>
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.typeLabel}
                      <select
                        value={selectedWorkType}
                        onChange={(e) => setSelectedWorkType(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="all">{t.allTypes}</option>
                        <option value="feature">{t.workTypes.feature}</option>
                        <option value="bug">{t.workTypes.bug}</option>
                        <option value="task">{t.workTypes.task}</option>
                        <option value="spike">{t.workTypes.spike}</option>
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.labelFilter}
                      <select
                        value={selectedLabelId}
                        onChange={(e) => setSelectedLabelId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="all">{t.allLabels}</option>
                        {projectLabels.map((lbl) => (
                          <option key={lbl.id} value={lbl.id}>
                            {lbl.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-slate-500">
                      Epic / Modul
                      <select
                        value={selectedEpic}
                        onChange={(e) => setSelectedEpic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="all">{t.allEpics}</option>
                        {epics.map((epic) => (
                          <option key={epic} value={epic}>
                            {epic}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.listAssignee}
                      <select
                        value={selectedAssignee}
                        onChange={(e) => setSelectedAssignee(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="all">{t.allAssignees}</option>
                        {assignees.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.savedFilterLabel}
                      <select
                        value={activeSavedFilter}
                        onChange={(event) => setActiveSavedFilter(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="">{t.allItemsOption}</option>
                        {savedFilters.map((filter) => (
                          <option key={filter.id} value={filter.id}>
                            {filter.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {boardView === 'board' && (
                    <label className="block text-[11px] font-medium text-slate-500">
                      {t.swimlaneLabel}
                      <select
                        value={swimlaneBy}
                        onChange={(e) =>
                          setSwimlaneBy(e.target.value as 'none' | 'assignee' | 'epic' | 'priority')
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="none">{t.swimlaneNone}</option>
                        <option value="assignee">{t.swimlaneAssignee}</option>
                        <option value="epic">{t.swimlaneEpic}</option>
                        <option value="priority">{t.swimlanePriority}</option>
                      </select>
                    </label>
                  )}

                  <div>
                    <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                      {t.lensLabel}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {([
                        ['all', t.lensAll],
                        ['tech', t.lensTech],
                        ['qa', t.lensQa],
                        ['pm', t.lensPm],
                        ['uiux', t.lensUiUx],
                        ['security', t.lensSecurity],
                      ] as const).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setRoleLens(id)}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                            roleLens === id
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 bg-[#F8F9FB] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={onlyWithBugs}
                        onChange={(e) => setOnlyWithBugs(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                      />
                      <span>{t.onlyBugsToggle}</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={onlyPinned}
                        onChange={(e) => setOnlyPinned(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-amber-500"
                      />
                      <span>{t.onlyPinnedToggle}</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={showKpiStrip}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setShowKpiStrip(next);
                          window.localStorage.setItem('flowboard.showKpiStrip', next ? '1' : '0');
                        }}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                      />
                      <span>{t.showKpiSwitch}</span>
                    </label>
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedPriority('all');
                        setSelectedWorkType('all');
                        setSelectedLabelId('all');
                        setSelectedEpic('all');
                        setSelectedAssignee('all');
                        setOnlyWithBugs(false);
                        setOnlyPinned(false);
                        setActiveSavedFilter('');
                        setSwimlaneBy('none');
                        setRoleLens('all');
                      }}
                      className="w-full rounded-lg border border-slate-200 py-1.5 text-center text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                    >
                      {t.resetFilters}
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsHistoryDrawerOpen(true)}
              title={t.navHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Clock className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t.navHistory}</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">{history.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModulesOpen(true)}
              title={t.modulesTitle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Boxes className="h-3.5 w-3.5 text-indigo-500" />
              <span className="hidden md:inline">{t.modulesBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsArchiveOpen(true)}
              title={t.archiveTitle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Archive className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t.archiveBtn}</span>
              {archivedCards.length > 0 && (
                <span className="rounded bg-slate-200 px-1 font-mono text-[10px] font-semibold text-slate-700 tabular-nums dark:bg-slate-700 dark:text-slate-200">
                  {archivedCards.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsTrashOpen(true)}
              title={t.trashBtn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.trashBtn}</span>
              {trashedCards.length > 0 && (
                <span className="rounded bg-rose-100 px-1 font-mono text-[10px] font-semibold text-rose-700 tabular-nums dark:bg-rose-950 dark:text-rose-300">
                  {trashedCards.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsTimeTravelOpen(true)}
              title={t.replayBtn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">{t.replayBtn}</span>
            </button>

            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={() => setIsCustomFieldsOpen(true)}
                title={t.customFieldsBtn}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">{t.customFieldsBtn}</span>
              </button>
            )}

            <Link
              href={`/intake?project=${encodeURIComponent(projectKey)}${isLocalMode ? '&local=1' : ''}`}
              title={t.intakeBtn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Inbox className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">{t.intakeBtn}</span>
            </Link>

            {isLocalMode && (
              <>
                <button
                  type="button"
                  onClick={() => setConfLockMode('setup')}
                  title={t.confLockBtn}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLanCollabOpen(true)}
                  title={lang === 'id' ? 'Kolaborasi WiFi LAN & Role Anggota' : 'WiFi LAN Collab & Roles'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">
                    {lang === 'id' ? 'Tim WiFi' : 'WiFi Team'} ({userRole})
                  </span>
                  {lanPeers.filter((p) => p.online).length > 1 && (
                    <span className="rounded bg-emerald-600 px-1 font-mono text-[10px] text-white tabular-nums">
                      {lanPeers.filter((p) => p.online).length}
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsShortcutsModalOpen(true)}
              title={t.shortcutsTitle}
              aria-label={t.shortcutsTitle}
              className="hidden sm:inline-flex rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>

            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={() => {
                  setTargetColumnForNewCard(columns[0]?.id || 'backlog');
                  setIsNewCardModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.addCardBtn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Pinned Quick Access Strip */}
        {pinnedCards.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200/80 bg-amber-50/40 px-4 py-1.5 text-xs sm:px-6 dark:border-slate-800 dark:bg-amber-950/10 shrink-0 scrollbar-none">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
              <Pin className="h-3 w-3" />
              {t.pinStripLabel}
            </span>
            {pinnedCards.map((pCard) => (
              <div
                key={pCard.id}
                className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-2xs dark:border-amber-900/50 dark:bg-slate-900 dark:text-slate-200 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => openCardDetail(pCard, 'detail')}
                  className="max-w-[160px] truncate hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  {itemKeyByCardId[pCard.id] ? `${itemKeyByCardId[pCard.id]} · ` : ''}
                  {pCard.title}
                </button>
                {userRole !== 'viewer' && (
                  <button
                    type="button"
                    onClick={() => handleTogglePin(pCard.id)}
                    aria-label="Unpin"
                    className="text-slate-400 hover:text-amber-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Optional KPI Strip (Collapsed by default for maximum Kanban canvas height) */}
        {showKpiStrip && (
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 px-4 sm:px-6 pt-4 pb-1 shrink-0">
            {[
              { label: t.kpiTotal, value: activeCards.length, Icon: Layers },
              { label: t.kpiDoing, value: inProgressCount, Icon: CircleDashed },
              { label: t.kpiDone, value: doneCount, Icon: CircleCheck },
              { label: t.kpiProgress, value: `${progressPercent}%`, Icon: BarChart3 },
            ].map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold leading-none tabular-nums text-slate-900 dark:text-slate-100">
                    {value}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">{label}</p>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Sticky Bulk Selection Bar */}
        {selectedCardIds.length > 0 && userRole !== 'viewer' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200 bg-indigo-50/90 px-4 py-2 text-xs sm:px-6 dark:border-indigo-900 dark:bg-indigo-950/50 shrink-0">
            <span className="font-semibold text-indigo-900 tabular-nums dark:text-indigo-200">
              {selectedCardIds.length} {t.bulkSelected}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleBulkMove(e.target.value);
                }}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">{t.bulkMove}</option>
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleBulkPriority(e.target.value as Priority);
                }}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">{t.bulkPriority}</option>
                <option value="urgent">{t.prioUrgent}</option>
                <option value="high">{t.prioHigh}</option>
                <option value="medium">{t.prioMedium}</option>
                <option value="low">{t.prioLow}</option>
                <option value="none">{t.prioNone}</option>
              </select>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleBulkAssign(e.target.value);
                }}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">{t.bulkAssign}</option>
                {assigneeOptions.map((pic) => (
                  <option key={pic} value={pic}>{pic}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.bulkDelete}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCardIds([])}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                {t.bulkClear}
              </button>
            </div>
          </div>
        )}

        {/* --- MOBILE COLUMN QUICK SWITCHER --- */}
        <div className="flex sm:hidden overflow-x-auto gap-1.5 px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 scrollbar-none items-center justify-start shrink-0">
          <span className="text-xs font-semibold text-slate-400 shrink-0 mr-1">
            {t.mobileColumnsLabel}
          </span>
          {columns.map((col) => {
            const count = filteredCards.filter((c) => c.columnId === col.id).length;
            return (
              <button
                type="button"
                key={col.id}
                onClick={() => {
                  const el = document.getElementById(`col-view-${col.id}`);
                  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                }}
                className="px-2.5 py-1 text-xs font-semibold whitespace-nowrap rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 transition-colors flex items-center gap-1.5 shrink-0"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: col.color }}
                />
                {col.name}
                <span className="font-mono text-[11px] tabular-nums opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* --- KANBAN COLUMNS CANVAS --- */}
        {boardView === 'board' ? (
          swimlaneBy === 'none' ? (
            <div
              className={`flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-4 sm:p-6 transition-colors ${
                projectTheme.sidebarTone === 'dark'
                  ? 'bg-slate-900/95'
                  : 'bg-[#F8F9FB] dark:bg-slate-950'
              }`}
              style={{
                backgroundColor:
                  projectTheme.sidebarTone === 'tinted' && projectTheme.accentColor
                    ? `${projectTheme.accentColor}0D`
                    : undefined,
                backgroundImage: projectTheme.grain
                  ? 'radial-gradient(rgba(100,116,139,0.14) 1px, transparent 0)'
                  : undefined,
                backgroundSize: projectTheme.grain ? '18px 18px' : undefined,
              }}
            >
              <div className="perspective-deep flex gap-4 h-full items-start snap-x snap-mandatory sm:snap-none">
                {columns.map((column) => {
                  const columnCards = filteredCards.filter((c) => c.columnId === column.id);
                  const cardCount = columnCards.length;
                  const isOverWip = column.wipLimit !== null && cardCount > column.wipLimit;
                  const isAtWip = column.wipLimit !== null && cardCount === column.wipLimit;
                  const isDragTarget = dragOverColumnId === column.id;

                  return (
                    <div
                      key={column.id}
                      id={`col-view-${column.id}`}
                      onDragOver={(e) => handleDragOver(e, column.id)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, column.id)}
                      className={`kanban-column flex flex-col h-full max-h-full rounded-2xl bg-slate-50/90 dark:bg-slate-900 border transition-all duration-200 shrink-0 ${
                        isDragTarget
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30 dark:bg-indigo-950/20'
                          : 'border-slate-200/80 dark:border-slate-800 shadow-xs'
                      }`}
                    >
                      {/* Column Header */}
                      <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: column.color }}
                          />
                          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {column.name}
                          </h2>
                        </div>

                        {/* WIP Badge Indicator */}
                        <div className="flex items-center gap-1.5">
                          {column.wipLimit !== null ? (
                            <span
                              title={
                                isOverWip
                                  ? t.wipExceeded
                                  : isAtWip
                                  ? t.wipFull
                                  : t.wipLimitTitle
                              }
                              className={`font-mono text-[11px] tabular-nums font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors ${
                                isOverWip || isAtWip
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {(isOverWip || isAtWip) && <AlertTriangle className="w-3 h-3 text-amber-600" />}
                              WIP {cardCount}/{column.wipLimit}
                            </span>
                          ) : (
                            <span className="font-mono text-xs tabular-nums font-medium text-slate-400 px-1.5 py-0.5">
                              {cardCount}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Cards Container */}
                      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5 min-h-0">
                        {columnCards.map((card) => renderBoardCard(card, column))}

                        {/* Empty State */}
                        {columnCards.length === 0 && (
                          <div className="flex-1 flex flex-col items-center justify-center p-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center">
                            <p className="text-xs font-medium text-slate-500">
                              {t.emptyColTitle}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {userRole !== 'viewer'
                                ? t.emptyColDrag
                                : t.emptyColReadonly}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Column Bottom Quick Add */}
                      {userRole !== 'viewer' && (
                        <div className="p-2 border-t border-slate-200/60 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetColumnForNewCard(column.id);
                              setIsNewCardModalOpen(true);
                            }}
                            className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded-lg flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{t.addCardBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 bg-[#F8F9FB] dark:bg-slate-950 space-y-6">
              {swimlaneGroups.map((lane) => (
                <section key={lane.key} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                    <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      {lane.label}
                    </h2>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {lane.cards.length} {t.cardsSuffix}
                    </span>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-2 items-start">
                    {columns.map((column) => {
                      const laneColCards = lane.cards.filter((c) => c.columnId === column.id);
                      const isDragTarget = dragOverColumnId === column.id;
                      return (
                        <div
                          key={`${lane.key}-${column.id}`}
                          onDragOver={(e) => handleDragOver(e, column.id)}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => handleDrop(e, column.id)}
                          className={`kanban-column flex flex-col rounded-2xl bg-slate-50/90 dark:bg-slate-900 border transition-all duration-200 shrink-0 min-h-[160px] ${
                            isDragTarget
                              ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30 dark:bg-indigo-950/20'
                              : 'border-slate-200/80 dark:border-slate-800 shadow-xs'
                          }`}
                        >
                          <div className="px-3.5 py-2.5 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between">
                            <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: column.color }} />
                              {column.name}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">
                              {laneColCards.length}
                            </span>
                          </div>
                          <div className="p-3 flex flex-col gap-2.5">
                            {laneColCards.map((card) => renderBoardCard(card, column))}
                            {laneColCards.length === 0 && (
                              <p className="py-4 text-center text-[11px] text-slate-400">
                                {t.emptyColTitle}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
              {swimlaneGroups.length === 0 && (
                <p className="p-8 text-center text-xs text-slate-500">{t.noFilterMatch}</p>
              )}
            </div>
          )
        ) : <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#F8F9FB] dark:bg-slate-950">
          {boardView === 'list' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8F9FB] text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    <th className="p-3.5 font-mono font-semibold w-24">Key</th>
                    <th className="p-3.5 font-semibold">{t.listTitle}</th>
                    <th className="p-3.5 font-semibold">{t.listStatus}</th>
                    <th className="p-3.5 font-semibold">{t.listPriority}</th>
                    <th className="p-3.5 font-semibold">{t.listAssignee}</th>
                    <th className="p-3.5 font-semibold">{t.listDue}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCards.map((card) => (
                    <tr
                      key={card.id}
                      onClick={() => openCardDetail(card, 'detail')}
                      className="cursor-pointer border-b border-slate-100 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="p-3.5 font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {itemKeyByCardId[card.id] || '—'}
                      </td>
                      <td className="p-3.5 font-semibold text-slate-900 dark:text-slate-100">
                        {card.title}
                      </td>
                      <td className="p-3.5">
                        {columns.find((column) => column.id === card.columnId)?.name || card.columnId}
                      </td>
                      <td className="p-3.5 capitalize">
                        {card.priority === 'urgent'
                          ? t.prioUrgent
                          : card.priority === 'high'
                            ? t.prioHigh
                            : card.priority === 'medium'
                              ? t.prioMedium
                              : card.priority === 'low'
                                ? t.prioLow
                                : t.prioNone}
                      </td>
                      <td className="p-3.5">{card.assignee?.name || '—'}</td>
                      <td className="p-3.5 font-mono tabular-nums">{card.dueDate || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredCards.length === 0 && (
                <p className="p-8 text-center text-xs text-slate-500">{t.noFilterMatch}</p>
              )}
            </div>
          )}

          {boardView === 'calendar' && (() => {
            const effectiveMonth = calendarMonthDate || todayIso.slice(0, 7) || '2026-01';
            const [yStr, mStr] = effectiveMonth.split('-');
            const yearNum = Number(yStr) || 2026;
            const monthIdx = Math.max(0, (Number(mStr) || 1) - 1);
            const firstOfMonth = new Date(Date.UTC(yearNum, monthIdx, 1));
            const startDow = (firstOfMonth.getUTCDay() + 6) % 7; // Mon=0..Sun=6
            const gridStart = new Date(firstOfMonth);
            gridStart.setUTCDate(firstOfMonth.getUTCDate() - startDow);
            const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
            for (let i = 0; i < 42; i += 1) {
              const d = new Date(gridStart);
              d.setUTCDate(gridStart.getUTCDate() + i);
              cells.push({
                iso: d.toISOString().slice(0, 10),
                day: d.getUTCDate(),
                inMonth: d.getUTCMonth() === monthIdx,
              });
            }
            const shiftMonth = (delta: number) => {
              const d = new Date(Date.UTC(yearNum, monthIdx + delta, 1));
              setCalendarMonthDate(d.toISOString().slice(0, 7));
            };
            const unscheduledCards = filteredCards.filter((c) => !c.dueDate);
            const monthLabel = firstOfMonth.toLocaleDateString(locale, {
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            });
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-sm font-semibold capitalize text-slate-900 dark:text-white">
                    {monthLabel}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      aria-label="Previous month"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarMonthDate(new Date().toISOString().slice(0, 7))}
                      className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {t.calTodayBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      aria-label="Next month"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="min-w-[780px]">
                    <div className="grid grid-cols-7 border-b border-slate-200 bg-[#F8F9FB] text-center text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                      {t.calDays.map((dayName) => (
                        <div key={dayName} className="py-2">
                          {dayName}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                      {cells.map((cell) => {
                        const dayCards = filteredCards.filter((c) => c.dueDate === cell.iso);
                        const isToday = cell.iso === todayIso;
                        return (
                          <div
                            key={cell.iso}
                            className={`min-h-[112px] p-2 ${
                              cell.inMonth
                                ? 'bg-white dark:bg-slate-900'
                                : 'bg-slate-50/70 text-slate-400 dark:bg-slate-950/60'
                            }`}
                          >
                            <div className="mb-1.5 flex items-center justify-between">
                              <span
                                className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] tabular-nums ${
                                  isToday
                                    ? 'bg-indigo-600 font-bold text-white'
                                    : cell.inMonth
                                      ? 'font-semibold text-slate-700 dark:text-slate-300'
                                      : 'text-slate-400'
                                }`}
                              >
                                {cell.day}
                              </span>
                              {dayCards.length > 0 && (
                                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                  {dayCards.length}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              {dayCards.map((card) => (
                                <button
                                  key={card.id}
                                  type="button"
                                  onClick={() => openCardDetail(card, 'detail')}
                                  className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] font-medium transition-colors ${
                                    card.priority === 'high'
                                      ? 'bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-200'
                                      : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-200'
                                  }`}
                                >
                                  {itemKeyByCardId[card.id] ? `${itemKeyByCardId[card.id]} · ` : ''}
                                  {card.title}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {unscheduledCards.length > 0 && (
                  <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.calUnscheduled} ({unscheduledCards.length})
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {unscheduledCards.map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => openCardDetail(card, 'detail')}
                          className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {itemKeyByCardId[card.id] ? (
                            <span className="mr-1.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                              {itemKeyByCardId[card.id]}
                            </span>
                          ) : null}
                          {card.title}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            );
          })()}

          {boardView === 'timeline' && (
            <BoardGanttChart
              cards={filteredCards}
              columns={columns}
              itemKeyByCardId={itemKeyByCardId}
              todayIso={todayIso}
              userRole={userRole}
              lang={lang}
              onOpenCard={(card) => openCardDetail(card, 'detail')}
              onUpdateSchedule={(card, startDate, dueDate) =>
                handleUpdateCardDetails(card.id, { startDate, dueDate })
              }
            />
          )}
        </div>}
      </main>

      {/* --- MODALS & DRAWERS --- */}
      <CardDetailModal
        card={activeCardModal}
        columns={columns}
        isOpen={Boolean(activeCardModal)}
        initialTab={modalInitialTab}
        onClose={() => {
          setActiveCardModal(null);
          setModalInitialTab('detail');
        }}
        userRole={userRole}
        userName={userName}
        onToggleChecklistItem={handleToggleChecklist}
        onAddChecklistItem={handleAddChecklistItem}
        onDeleteChecklistItem={handleDeleteChecklistItem}
        onUpdateChecklistItemText={handleUpdateChecklistItemText}
        onPromoteChecklistItem={handlePromoteChecklistItem}
        onMoveCard={handleMoveCard}
        onSetVisibility={setCardVisibility}
        onUpdateCardDetails={handleUpdateCardDetails}
        comments={comments}
        onAddComment={handleAddComment}
        history={history}
        onDeleteCard={handleDeleteCard}
        bugReports={activeCardModal ? bugReports[activeCardModal.id] || [] : []}
        onSaveBugReport={saveBugReport}
        onDeleteBugReport={deleteBugReport}
        onBugWorkflowAction={handleBugWorkflowAction}
        designLinks={activeCardModal ? designLinks[activeCardModal.id] || [] : []}
        onAddDesignLink={addDesignLink}
        onUpdateDesignLink={updateDesignLink}
        onDeleteDesignLink={deleteDesignLink}
        attachments={activeCardModal ? cardAttachments[activeCardModal.id] || [] : []}
        cloudinaryEnabled={cloudinaryEnabled}
        onUploadAttachment={uploadAttachment}
        onDeleteAttachment={
          activeCardModal ? (attId) => deleteAttachment(attId, activeCardModal.id) : undefined
        }
        mentionCandidates={mentionCandidates}
        projectKey={projectKey}
        itemKey={activeCardModal ? itemKeyByCardId[activeCardModal.id] : undefined}
        availableEpics={epics}
        availableLabels={projectLabels}
        onCreateProjectLabel={handleCreateProjectLabel}
        onArchiveCard={handleArchiveCard}
        onRestoreCard={handleRestoreCard}
        onMarkDone={handleMarkDone}
        assigneeOptions={assigneeOptions}
        dependencyOptions={dependencyOptions}
        customFieldDefinitions={customFieldDefs}
        allCards={activeCards}
      />

      <NewCardModal
        isOpen={isNewCardModalOpen}
        onClose={() => setIsNewCardModalOpen(false)}
        columns={columns}
        defaultColumnId={targetColumnForNewCard}
        availableLabels={projectLabels}
        onAddCard={handleCreateCard}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        columns={columns}
        columnCounts={columnCounts}
        onUpdateWipLimit={handleUpdateWipLimit}
        onExportData={handleExportData}
        onImportData={handleImportData}
        onImportDataWithMode={handleImportDataWithMode}
        onRestoreSnapshot={handleRestoreSnapshot}
        projectKey={projectKey}
        projectName={projectName}
        projectTheme={projectTheme}
        onUpdateProjectTheme={handleUpdateProjectTheme}
        projectLabels={projectLabels}
        onUpdateProjectLabels={handleUpdateProjectLabels}
        onOpenLocalWifiModal={() => {
          setIsSettingsOpen(false);
          setIsDownloadLocalOpen(true);
        }}
      />

      <HistoryDrawer
        isOpen={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        history={history}
        onSelectCard={(cardId) => {
          const found = cards.find((c) => c.id === cardId);
          if (found) {
            setActiveCardModal(found);
            void loadAttachmentsForCard(found.id);
          }
        }}
      />

      {/* Modules / Epics Tracker Modal */}
      {isModulesOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsModulesOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Boxes className="h-4 w-4 text-indigo-600" />
                  {t.modulesTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.modulesDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModulesOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {userRole !== 'viewer' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newModuleName.trim()) return;
                  handleAddProjectModule(newModuleName);
                  setNewModuleName('');
                }}
                className="mt-4 flex gap-2"
              >
                <input
                  type="text"
                  value={newModuleName}
                  onChange={(e) => setNewModuleName(e.target.value)}
                  placeholder={t.moduleAddPlaceholder}
                  className="flex-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {t.moduleAddBtn}
                </button>
              </form>
            )}

            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
              {modulesSummary.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">{t.modulesEmpty}</p>
              ) : (
                modulesSummary.map((mod) => {
                  const pct = mod.total > 0 ? Math.round((mod.done / mod.total) * 100) : 0;
                  return (
                    <div
                      key={mod.name}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: mod.color }}
                          />
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {mod.name}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            {mod.done}/{mod.total} {t.moduleDoneSuffix} ({pct}%)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {userRole !== 'viewer' && (
                            <button
                              type="button"
                              onClick={() => handleToggleModulePin(mod.name)}
                              className={`rounded-md p-1 transition-colors ${
                                mod.pinned
                                  ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                                  : 'text-slate-400 hover:text-amber-500'
                              }`}
                              title={mod.pinned ? 'Unpin module' : 'Pin module'}
                            >
                              {mod.pinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEpic(mod.name);
                              setIsModulesOpen(false);
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
                          >
                            {t.moduleFilterBtn}
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: mod.color }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* Archive Drawer Modal (1-Click Restore / Permanent Delete) */}
      {isArchiveOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsArchiveOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Archive className="h-4 w-4 text-indigo-600" />
                  {t.archiveTitle} ({archivedCards.length})
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.archiveDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsArchiveOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {archivedCards.length > 0 && (
              <div className="mt-3 relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder={t.archiveSearchPh}
                  className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}

            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {archivedCards.filter((c) => {
                const q = archiveSearch.trim().toLowerCase();
                return !q || c.title.toLowerCase().includes(q) || (c.epic || '').toLowerCase().includes(q);
              }).length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">{t.archiveEmpty}</p>
              ) : (
                archivedCards
                  .filter((c) => {
                    const q = archiveSearch.trim().toLowerCase();
                    return !q || c.title.toLowerCase().includes(q) || (c.epic || '').toLowerCase().includes(q);
                  })
                  .map((archCard) => (
                    <div
                      key={archCard.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsArchiveOpen(false);
                            setActiveCardModal(archCard);
                          }}
                          className="block truncate text-left text-xs font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                        >
                          {archCard.title}
                        </button>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {archCard.epic || '—'} ·{' '}
                          {columns.find((col) => col.id === archCard.columnId)?.name || archCard.columnId}
                        </p>
                      </div>
                      {userRole !== 'viewer' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRestoreCard(archCard.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                          >
                            <ArchiveRestore className="h-3.5 w-3.5" />
                            <span>{t.restoreBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCard(archCard.id)}
                            title={t.deleteForeverBtn}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
              )}
            </div>
          </section>
        </div>
      )}

      <DownloadLocalModal
        isOpen={isDownloadLocalOpen}
        onClose={() => setIsDownloadLocalOpen(false)}
        lang={lang}
      />

      <LanCollaborationModal
        isOpen={isLanCollabOpen}
        onClose={() => setIsLanCollabOpen(false)}
        lang={lang}
        onRoleUpdated={(me) => {
          setUserName(me.displayName);
          setUserRole(me.role);
        }}
      />

      <RecycleBinModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
        trashedCards={trashedCards}
        columns={columns}
        canEdit={userRole !== 'viewer'}
        lang={lang}
        onRestoreCard={handleRestoreFromTrash}
        onPurgeCard={handlePurgeCard}
        onEmptyTrash={handleEmptyTrash}
      />

      <ConflictMergeModal
        conflict={conflictState}
        columns={columns}
        lang={lang}
        onClose={() => setConflictState(null)}
        onUseServerAll={() => {
          if (!conflictState) return;
          revisionRef.current = conflictState.serverRevision;
          applyImportedSnapshot(conflictState.serverSnapshot);
          setConflictState(null);
        }}
        onResolve={(mergedCards, serverRev) => {
          revisionRef.current = serverRev;
          saveCards(mergedCards);
          setConflictState(null);
          addToast('success', lang === 'id' ? 'Konflik Digabung' : 'Conflict Merged');
        }}
      />

      <TimeTravelReplayModal
        isOpen={isTimeTravelOpen}
        onClose={() => setIsTimeTravelOpen(false)}
        checkpoints={isTimeTravelOpen ? listRevisionCheckpoints(projectKey) : []}
        canEdit={userRole !== 'viewer'}
        lang={lang}
        onRestoreSnapshot={handleRestoreSnapshot}
      />

      <CustomFieldsManagerModal
        isOpen={isCustomFieldsOpen}
        onClose={() => setIsCustomFieldsOpen(false)}
        definitions={customFieldDefs}
        lang={lang}
        onSaveDefinitions={(nextDefs) => {
          setCustomFieldDefs(nextDefs);
          saveBoardPart({ customFieldDefinitions: nextDefs });
        }}
      />

      <ConfidentialLockModal
        isOpen={Boolean(confLockMode)}
        mode={confLockMode || 'setup'}
        onClose={() => {
          setConfLockMode(null);
          setPendingConfTarget(null);
        }}
        lang={lang}
        onSubmitPassphrase={(pass) => {
          if (confLockMode === 'unlock') {
            const ok = verifyConfidentialPassphrase(projectKey, pass);
            if (ok && pendingConfTarget) {
              const target = pendingConfTarget;
              setPendingConfTarget(null);
              setFocusedCardId(target.card.id);
              setModalInitialTab(target.tab);
              setActiveCardModal(target.card);
              void loadAttachmentsForCard(target.card.id);
            }
            return ok;
          }
          setConfidentialPassphrase(projectKey, pass);
          addToast('success', lang === 'id' ? 'Passphrase Disimpan' : 'Passphrase Saved');
          return true;
        }}
        onClearPassphrase={() => {
          setConfidentialPassphrase(projectKey, '');
          addToast('info', lang === 'id' ? 'Kunci Passphrase Dinonaktifkan' : 'Passphrase Lock Disabled');
        }}
      />

      {isShortcutsModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsShortcutsModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Keyboard className="h-4 w-4 text-indigo-600" />
                {t.shortcutsTitle}
              </h2>
              <button
                type="button"
                onClick={() => setIsShortcutsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs">
              {t.shortcutsList.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#F8F9FB] px-3 py-2.5 dark:bg-slate-800/50"
                >
                  <span className="text-slate-700 dark:text-slate-300">{item.desc}</span>
                  <kbd className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    {item.key}
                  </kbd>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
