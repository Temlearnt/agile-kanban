'use client';

import React, { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  KanbanCard,
  KanbanColumn,
  CardComment,
  CardHistoryItem,
  CardBugReport,
  CardBugDraft,
  CardLabel,
  CardTimeEntry,
  ChecklistItem,
  CustomFieldDefinition,
  DesignLink,
  ItemAttachment,
  Priority,
  RecurrenceConfig,
  UserRole,
  WorkType,
} from '../lib/types';
import { useLanguage, type Lang } from '../lib/i18n';
import { DEFAULT_PROJECT_LABELS } from '../lib/local-store';
import { validateSafeImageSource } from '../lib/ux-helpers.mjs';
import { buildAiTaskHandoffPrompt, buildGitBranchSlug } from '../lib/feature-engines.mjs';
import { MarkdownNotesEditor } from './MarkdownNotesEditor';
import { Modal } from './Modal';
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  CheckCircle2,
  Plus,
  Trash2,
  Clock,
  MessageSquare,
  Send,
  User,
  ShieldCheck,
  Eye,
  Bug,
  Link2,
  ExternalLink,
  Paperclip,
  Download,
  GitBranch,
  AtSign,
  Copy,
  Check,
  FileText,
  Pin,
  Play,
  Pause,
  Square,
  Pencil,
  KanbanSquare,
  ChevronUp,
  Sparkles,
  Repeat,
  Flag,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface CardDetailModalProps {
  card: KanbanCard | null;
  columns: KanbanColumn[];
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole;
  userName: string;
  onToggleChecklistItem: (cardId: string, itemId: string) => void;
  onAddChecklistItem: (cardId: string, text: string) => void;
  onDeleteChecklistItem: (cardId: string, itemId: string) => void;
  onUpdateChecklistItemText?: (cardId: string, itemId: string, text: string) => void;
  onPromoteChecklistItem?: (card: KanbanCard, itemId: string, text: string) => void;
  onMoveCard: (cardId: string, targetColumnId: string) => void;
  onSetVisibility: (cardId: string, visibility: 'internal' | 'shared' | 'confidential') => void;
  onUpdateCardDetails?: (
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
  ) => void;
  customFieldDefinitions?: CustomFieldDefinition[];
  allCards?: KanbanCard[];
  comments: CardComment[];
  onAddComment: (cardId: string, text: string) => void;
  history: CardHistoryItem[];
  onDeleteCard: (cardId: string) => void;
  bugReports: CardBugReport[];
  onSaveBugReport: (cardId: string, draft: CardBugDraft, image: File | null) => Promise<void>;
  onDeleteBugReport: (bugId: string) => Promise<void>;
  onBugWorkflowAction: (
    bugId: string,
    action: 'submit_fix' | 'verify' | 'reopen' | 'comment',
    message?: string
  ) => Promise<void>;
  designLinks: DesignLink[];
  onAddDesignLink: (cardId: string, url: string, title: string) => Promise<void>;
  onUpdateDesignLink: (linkId: string, reviewStatus: DesignLink['review_status']) => Promise<void>;
  onDeleteDesignLink: (linkId: string) => Promise<void>;
  attachments?: ItemAttachment[];
  cloudinaryEnabled?: boolean;
  onUploadAttachment?: (cardId: string, file: File) => Promise<void>;
  onDeleteAttachment?: (attachmentId: string) => Promise<void>;
  mentionCandidates?: string[];
  initialTab?: 'detail' | 'comments' | 'history';
  projectKey?: string;
  itemKey?: string;
  availableEpics?: string[];
  availableLabels?: CardLabel[];
  onCreateProjectLabel?: (label: CardLabel) => void;
  onArchiveCard?: (cardId: string) => void;
  onRestoreCard?: (cardId: string) => void;
  onMarkDone?: (cardId: string) => void;
  assigneeOptions?: string[];
  dependencyOptions?: Array<{ key: string; title: string; cardId: string }>;
}

const emptyBugDraft: CardBugDraft = {
  title: '',
  description: '',
  severity: 'medium',
  reproductionSteps: '',
  expectedResult: '',
  actualResult: '',
  environment: '',
  appVersion: '',
};

const statusClass: Record<CardBugReport['status'], string> = {
  open: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60',
  fix_submitted:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/60',
  verified:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60',
  reopened:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60',
};

const COPY: Record<
  Lang,
  {
    currentColumn: string;
    tabs: {
      overview: string;
      bugs: string;
      assets: string;
      activity: string;
    };
    activityFilter: { all: string; comments: string; history: string };
    editTitleAria: string;
    editDescBtn: string;
    saveBtn: string;
    cancelBtn: string;
    titlePlaceholder: string;
    descPlaceholder: string;
    propertiesTitle: string;
    epic: string;
    epicPlaceholder: string;
    workType: string;
    workTypes: Record<WorkType, string>;
    priority: string;
    priorities: Record<Priority, string>;
    labelsTitle: string;
    newLabelPlaceholder: string;
    addLabelBtn: string;
    pinCard: string;
    unpinCard: string;
    archiveCard: string;
    restoreCard: string;
    markDoneBtn: string;
    assignee: string;
    assigneePlaceholder: string;
    customAssignee: string;
    dueDate: string;
    notSet: string;
    projectRole: string;
    ownerRole: string;
    memberRole: string;
    stakeholderRole: string;
    visibilityTitle: string;
    visibilityHint: string;
    visibilities: Record<'internal' | 'shared' | 'confidential', string>;
    bugSection: {
      title: string;
      subtitle: string;
      activeSuffix: string;
      unknownReporter: string;
      severity: Record<CardBugReport['severity'], string>;
      status: Record<CardBugReport['status'], string>;
      proofAlt: string;
      reproSteps: string;
      expectedResult: string;
      actualResult: string;
      environment: string;
      appVersion: string;
      fixNote: string;
      from: string;
      verifiedBy: string;
      sendFixLabel: string;
      sendFixPlaceholder: string;
      sending: string;
      sendFixBtn: string;
      verifyBtn: string;
      reopenBtn: string;
      waitingVerify: string;
      discussion: string;
      noReplies: string;
      replyLabel: string;
      replyPlaceholder: string;
      replyBtn: string;
      deleteBtn: string;
      confirmDeleteBug: string;
      confirmYes: string;
      confirmCancel: string;
      empty: string;
      reportNew: string;
      hideForm: string;
      titleLabel: string;
      titlePlaceholder: string;
      severityLabel: string;
      envLabel: string;
      envPlaceholder: string;
      descLabel: string;
      descPlaceholder: string;
      stepsLabel: string;
      actualLabel: string;
      expectedLabel: string;
      versionLabel: string;
      versionPlaceholder: string;
      pickImage: string;
      imageNote: string;
      saving: string;
      submitBtn: string;
      saveErr: string;
      deleteErr: string;
      updateErr: string;
    };
    design: {
      title: string;
      subtitle: string;
      review: Record<DesignLink['review_status'], string>;
      reviewAriaPrefix: string;
      deleteAria: string;
      empty: string;
      urlLabel: string;
      titleLabel: string;
      titlePlaceholder: string;
      saving: string;
      addBtn: string;
      addErr: string;
      updateErr: string;
      deleteErr: string;
    };
    descriptionTitle: string;
    noDescription: string;
    checklistTitle: string;
    completedSuffix: string;
    deleteItemTitle: string;
    deleteItemAria: string;
    noChecklist: string;
    addSubtaskPlaceholder: string;
    addBtn: string;
    viewerChecklistNote: string;
    deleteCardBtn: string;
    confirmDeleteCardPrefix: string;
    ownerBadge: string;
    userBadge: string;
    noComments: string;
    commentPlaceholderPrefix: string;
    sendBtn: string;
    fromTo: (from: string, to: string) => string;
    byLabel: string;
    noHistory: string;
    planning: {
      title: string;
      startDate: string;
      dueDate: string;
      estHours: string;
      loggedHours: string;
      blockedBy: string;
      blockedByPick: string;
      blockedByPh: string;
      noBlockedBy: string;
      saveBtn: string;
      saved: string;
    };
    attachments: {
      title: string;
      subtitle: string;
      subtitleCloudinary: string;
      pickBtn: string;
      uploading: string;
      empty: string;
      download: string;
      deleteAria: string;
      uploadErr: string;
      deleteErr: string;
      pastedNotice: string;
    };
    copyBranch: string;
    copyEmbed: string;
    copyAiPrompt: string;
    copied: string;
    mentionHint: string;
    codeHint: string;
    timerLabel: string;
    timerStart: string;
    timerPause: string;
    timerApply: string;
    timerNotePlaceholder: string;
    timeEntriesHeading: string;
    subtaskMetaAria: string;
    subtaskUnassigned: string;
    milestoneToggle: string;
    recurrenceLabel: string;
    recurrences: Record<RecurrenceConfig['frequency'], string>;
    customFieldsTitle: string;
    customFieldEmpty: string;
    editChecklistAria: string;
    promoteChecklistTitle: string;
    previewToggle: string;
    openInOpsBtn: string;
    commentsHeading: string;
    historyHeading: string;
  }
> = {
  id: {
    currentColumn: 'Status / Kolom',
    tabs: {
      overview: 'Ringkasan & Sub-tugas',
      bugs: 'Bug & QA',
      assets: 'Desain & File',
      activity: 'Aktivitas',
    },
    activityFilter: { all: 'Semua', comments: 'Komentar', history: 'Histori' },
    editTitleAria: 'Edit judul kartu',
    editDescBtn: 'Edit',
    saveBtn: 'Simpan',
    cancelBtn: 'Batal',
    titlePlaceholder: 'Judul tugas...',
    descPlaceholder: 'Tulis spesifikasi, kriteria penerimaan, atau konteks tugas...',
    propertiesTitle: 'Properti & Jadwal',
    epic: 'Modul / Epic',
    epicPlaceholder: 'mis. Auth & Security',
    workType: 'Tipe Pekerjaan',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike',
    },
    priority: 'Prioritas',
    priorities: {
      urgent: 'Urgent',
      high: 'Tinggi',
      medium: 'Sedang',
      low: 'Rendah',
      none: 'None',
    },
    labelsTitle: 'Label',
    newLabelPlaceholder: '+ Label baru...',
    addLabelBtn: 'Tambah',
    pinCard: 'Sematkan',
    unpinCard: 'Lepas Sematan',
    archiveCard: 'Arsipkan',
    restoreCard: 'Pulihkan',
    markDoneBtn: 'Selesai (⌘↩)',
    assignee: 'Assignee',
    assigneePlaceholder: 'Nama penanggung jawab',
    customAssignee: 'Ketik manual...',
    dueDate: 'Target Selesai',
    notSet: 'Belum diatur',
    projectRole: 'Peran Anda',
    ownerRole: 'Pemilik',
    memberRole: 'Anggota',
    stakeholderRole: 'Viewer (Baca)',
    visibilityTitle: 'Visibilitas',
    visibilityHint: 'Confidential hanya terlihat Pemilik & Security.',
    visibilities: { internal: 'Internal', shared: 'Dibagikan', confidential: 'Confidential' },
    bugSection: {
      title: 'Temuan Bug',
      subtitle: 'Laporan bug tertaut pada tugas ini beserta alur perbaikan dan verifikasi QA.',
      activeSuffix: 'aktif',
      unknownReporter: 'Pelapor tidak diketahui',
      severity: { low: 'Rendah', medium: 'Sedang', high: 'Tinggi', critical: 'Kritis' },
      status: {
        open: 'Belum diperbaiki',
        fix_submitted: 'Menunggu verifikasi',
        verified: 'Fix terverifikasi',
        reopened: 'Perlu diperbaiki lagi',
      },
      proofAlt: 'Bukti bug',
      reproSteps: 'Langkah reproduksi',
      expectedResult: 'Hasil diharapkan',
      actualResult: 'Hasil aktual',
      environment: 'Lingkungan',
      appVersion: 'Versi aplikasi',
      fixNote: 'Catatan perbaikan',
      from: 'dari',
      verifiedBy: 'Diverifikasi oleh',
      sendFixLabel: 'Kirim fix dari developer',
      sendFixPlaceholder: 'Jelaskan perubahan yang sudah dibuat dan cara mengeceknya...',
      sending: 'Mengirim...',
      sendFixBtn: 'Kirim perbaikan untuk ditinjau',
      verifyBtn: 'Fix sudah benar',
      reopenBtn: 'Masih ada bug',
      waitingVerify: 'Menunggu verifikasi QA atau pemilik proyek. Pembuat fix tidak dapat memverifikasi sendiri.',
      discussion: 'Diskusi',
      noReplies: 'Belum ada balasan.',
      replyLabel: 'Balasan bug',
      replyPlaceholder: 'Tulis balasan...',
      replyBtn: 'Balas',
      deleteBtn: 'Hapus laporan bug',
      confirmDeleteBug: 'Hapus laporan bug ini permanen?',
      confirmYes: 'Ya, hapus',
      confirmCancel: 'Batal',
      empty: 'Belum ada bug yang dilaporkan untuk tugas ini.',
      reportNew: 'Laporkan Bug Baru',
      hideForm: 'Tutup Form',
      titleLabel: 'Judul bug',
      titlePlaceholder: 'Ringkasan singkat bug',
      severityLabel: 'Severity',
      envLabel: 'Lingkungan',
      envPlaceholder: 'mis. Chrome 126 / production',
      descLabel: 'Deskripsi bug',
      descPlaceholder: 'Jelaskan bug yang ditemukan pada tugas ini...',
      stepsLabel: 'Langkah reproduksi',
      actualLabel: 'Hasil aktual',
      expectedLabel: 'Hasil diharapkan',
      versionLabel: 'Versi aplikasi',
      versionPlaceholder: 'mis. 1.4.2',
      pickImage: 'Pilih gambar bukti',
      imageNote: 'Maksimal 1,5 MB',
      saving: 'Menyimpan...',
      submitBtn: 'Kirim Laporan Bug',
      saveErr: 'Gagal menyimpan temuan bug.',
      deleteErr: 'Gagal menghapus laporan bug.',
      updateErr: 'Gagal memperbarui laporan bug.',
    },
    design: {
      title: 'Tautan Desain',
      subtitle: 'Figma, Zeplin, Framer, atau tautan desain lain beserta status review.',
      review: {
        pending: 'Menunggu review',
        approved: 'Disetujui',
        changes_requested: 'Perlu revisi',
      },
      reviewAriaPrefix: 'Status review',
      deleteAria: 'Hapus tautan desain',
      empty: 'Belum ada tautan desain.',
      urlLabel: 'URL desain',
      titleLabel: 'Judul desain',
      titlePlaceholder: 'Judul (opsional)',
      saving: 'Menyimpan...',
      addBtn: 'Tambah',
      addErr: 'Gagal menambahkan tautan desain.',
      updateErr: 'Gagal memperbarui review.',
      deleteErr: 'Gagal menghapus tautan.',
    },
    descriptionTitle: 'Deskripsi',
    noDescription: 'Belum ada deskripsi. Klik Edit untuk menambahkan konteks atau acceptance criteria.',
    checklistTitle: 'Checklist Sub-tugas',
    completedSuffix: 'Selesai',
    deleteItemTitle: 'Hapus item',
    deleteItemAria: 'Hapus item checklist',
    noChecklist: 'Belum ada checklist sub-tugas.',
    addSubtaskPlaceholder: 'Tambah sub-tugas baru...',
    addBtn: 'Tambah',
    viewerChecklistNote: 'Sebagai Viewer, Anda hanya dapat melihat progres checklist.',
    deleteCardBtn: 'Hapus Kartu',
    confirmDeleteCardPrefix: 'Hapus permanen?',
    ownerBadge: 'Pemilik',
    userBadge: 'Pengguna',
    noComments: 'Belum ada komentar untuk kartu ini.',
    commentPlaceholderPrefix: 'Tulis komentar sebagai',
    sendBtn: 'Kirim',
    fromTo: (from, to) => `dari ${from} ke ${to}`,
    byLabel: 'Oleh',
    noHistory: 'Belum ada catatan perpindahan kartu.',
    planning: {
      title: 'Jadwal & Estimasi',
      startDate: 'Mulai',
      dueDate: 'Tenggat',
      estHours: 'Est. (Jam)',
      loggedHours: 'Tercatat (Jam)',
      blockedBy: 'Diblokir oleh',
      blockedByPick: '+ Pilih tiket pemblokir...',
      blockedByPh: 'Ketik key (mis. FB-12) + Enter',
      noBlockedBy: 'Tidak ada dependensi pemblokir.',
      saveBtn: 'Simpan Jadwal',
      saved: 'Tersimpan!',
    },
    attachments: {
      title: 'Lampiran File & Spesifikasi',
      subtitle: 'Cloudinary belum dikonfigurasi. Minta admin mengisi variabel CLOUDINARY_*.',
      subtitleCloudinary: 'Disimpan di Cloudinary (maks. 25 MB) · Ctrl+V tempel screenshot.',
      pickBtn: 'Unggah File',
      uploading: 'Mengunggah...',
      empty: 'Belum ada file lampiran pada kartu ini.',
      download: 'Unduh',
      deleteAria: 'Hapus lampiran',
      uploadErr: 'Gagal mengunggah lampiran.',
      deleteErr: 'Gagal menghapus lampiran.',
      pastedNotice: 'Screenshot dari clipboard berhasil diunggah!',
    },
    copyBranch: 'Salin Git Branch',
    copyEmbed: 'Salin Embed Tag',
    copyAiPrompt: 'Salin AI Handoff Prompt',
    copied: 'Tersalin!',
    mentionHint: 'Mention:',
    codeHint: 'Dukung ```kode``` & @username',
    timerLabel: 'Worklog Timer',
    timerStart: 'Mulai',
    timerPause: 'Jeda',
    timerApply: 'Catat',
    timerNotePlaceholder: 'Catatan sesi kerja (opsional)...',
    timeEntriesHeading: 'Riwayat Sesi Kerja',
    subtaskMetaAria: 'Atur PIC, tenggat & prioritas sub-tugas',
    subtaskUnassigned: 'Belum ada PIC',
    milestoneToggle: 'Tandai sebagai Milestone (◆ Gantt)',
    recurrenceLabel: 'Tugas Berulang',
    recurrences: {
      none: 'Sekali (Tidak berulang)',
      daily: 'Harian (Daily)',
      weekly: 'Mingguan (Weekly)',
      monthly: 'Bulanan (Monthly)',
    },
    customFieldsTitle: 'Custom Fields Proyek',
    customFieldEmpty: 'Belum ada custom field yang didefinisikan di board.',
    editChecklistAria: 'Ubah teks sub-tugas',
    promoteChecklistTitle: 'Jadikan Kartu Kanban terpisah',
    previewToggle: 'Pratinjau frame',
    openInOpsBtn: 'Buka di Ops & QA',
    commentsHeading: 'Komentar Diskusi',
    historyHeading: 'Riwayat Perubahan',
  },
  en: {
    currentColumn: 'Status / Column',
    tabs: {
      overview: 'Overview & Subtasks',
      bugs: 'Bugs & QA',
      assets: 'Design & Files',
      activity: 'Activity',
    },
    activityFilter: { all: 'All', comments: 'Comments', history: 'History' },
    editTitleAria: 'Edit card title',
    editDescBtn: 'Edit',
    saveBtn: 'Save',
    cancelBtn: 'Cancel',
    titlePlaceholder: 'Task title...',
    descPlaceholder: 'Write acceptance criteria, technical notes, or context...',
    propertiesTitle: 'Properties & Schedule',
    epic: 'Module / Epic',
    epicPlaceholder: 'e.g. Auth & Security',
    workType: 'Work Type',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike',
    },
    priority: 'Priority',
    priorities: {
      urgent: 'Urgent',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      none: 'None',
    },
    labelsTitle: 'Labels',
    newLabelPlaceholder: '+ New label...',
    addLabelBtn: 'Add',
    pinCard: 'Pin',
    unpinCard: 'Pinned',
    archiveCard: 'Archive',
    restoreCard: 'Restore',
    markDoneBtn: 'Done (⌘↩)',
    assignee: 'Assignee',
    assigneePlaceholder: 'Assignee name',
    customAssignee: 'Type custom...',
    dueDate: 'Due Date',
    notSet: 'Not set',
    projectRole: 'Your Role',
    ownerRole: 'Owner',
    memberRole: 'Member',
    stakeholderRole: 'Viewer (Read-only)',
    visibilityTitle: 'Visibility',
    visibilityHint: 'Confidential is visible only to Owners & Security.',
    visibilities: { internal: 'Internal', shared: 'Shared', confidential: 'Confidential' },
    bugSection: {
      title: 'Bug Reports',
      subtitle: 'Track bugs linked to this task with developer fix & QA verification workflow.',
      activeSuffix: 'active',
      unknownReporter: 'Unknown reporter',
      severity: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
      status: {
        open: 'Open',
        fix_submitted: 'Awaiting verification',
        verified: 'Fix verified',
        reopened: 'Reopened',
      },
      proofAlt: 'Bug evidence',
      reproSteps: 'Reproduction steps',
      expectedResult: 'Expected result',
      actualResult: 'Actual result',
      environment: 'Environment',
      appVersion: 'App version',
      fixNote: 'Fix notes',
      from: 'from',
      verifiedBy: 'Verified by',
      sendFixLabel: 'Submit developer fix',
      sendFixPlaceholder: 'Describe what changed and how to verify it...',
      sending: 'Sending...',
      sendFixBtn: 'Submit fix for review',
      verifyBtn: 'Verify fix',
      reopenBtn: 'Still broken',
      waitingVerify: 'Waiting for QA or owner verification. Fix author cannot self-verify.',
      discussion: 'Discussion',
      noReplies: 'No replies yet.',
      replyLabel: 'Bug reply',
      replyPlaceholder: 'Write a reply...',
      replyBtn: 'Reply',
      deleteBtn: 'Delete bug report',
      confirmDeleteBug: 'Permanently delete this bug report?',
      confirmYes: 'Yes, delete',
      confirmCancel: 'Cancel',
      empty: 'No bugs reported for this task yet.',
      reportNew: 'Report New Bug',
      hideForm: 'Close Form',
      titleLabel: 'Bug title',
      titlePlaceholder: 'Short bug summary',
      severityLabel: 'Severity',
      envLabel: 'Environment',
      envPlaceholder: 'e.g. Chrome 126 / production',
      descLabel: 'Bug description',
      descPlaceholder: 'Describe the bug found in this task...',
      stepsLabel: 'Reproduction steps',
      actualLabel: 'Actual result',
      expectedLabel: 'Expected result',
      versionLabel: 'App version',
      versionPlaceholder: 'e.g. 1.4.2',
      pickImage: 'Choose screenshot',
      imageNote: 'Max 1.5 MB',
      saving: 'Saving...',
      submitBtn: 'Submit Bug Report',
      saveErr: 'Failed to save bug report.',
      deleteErr: 'Failed to delete bug report.',
      updateErr: 'Failed to update bug report.',
    },
    design: {
      title: 'Design Links',
      subtitle: 'Figma, Zeplin, Framer, or design specs with live review status.',
      review: {
        pending: 'Pending review',
        approved: 'Approved',
        changes_requested: 'Changes requested',
      },
      reviewAriaPrefix: 'Review status',
      deleteAria: 'Delete design link',
      empty: 'No design links yet.',
      urlLabel: 'Design URL',
      titleLabel: 'Design title',
      titlePlaceholder: 'Title (optional)',
      saving: 'Saving...',
      addBtn: 'Add',
      addErr: 'Failed to add design link.',
      updateErr: 'Failed to update review status.',
      deleteErr: 'Failed to delete design link.',
    },
    descriptionTitle: 'Description',
    noDescription: 'No description yet. Click Edit to add context or acceptance criteria.',
    checklistTitle: 'Subtask Checklist',
    completedSuffix: 'Completed',
    deleteItemTitle: 'Delete item',
    deleteItemAria: 'Delete checklist item',
    noChecklist: 'No subtask checklist items yet.',
    addSubtaskPlaceholder: 'Add a new subtask...',
    addBtn: 'Add',
    viewerChecklistNote: 'As a Viewer, you can only monitor checklist progress.',
    deleteCardBtn: 'Delete Card',
    confirmDeleteCardPrefix: 'Delete permanently?',
    ownerBadge: 'Owner',
    userBadge: 'User',
    noComments: 'No comments on this card yet.',
    commentPlaceholderPrefix: 'Write a comment as',
    sendBtn: 'Send',
    fromTo: (from, to) => `from ${from} to ${to}`,
    byLabel: 'By',
    noHistory: 'No movement activity recorded yet.',
    planning: {
      title: 'Schedule & Effort',
      startDate: 'Start',
      dueDate: 'Due',
      estHours: 'Est. (Hrs)',
      loggedHours: 'Logged (Hrs)',
      blockedBy: 'Blocked By',
      blockedByPick: '+ Pick blocking ticket...',
      blockedByPh: 'Type key (e.g. FB-12) + Enter',
      noBlockedBy: 'No blocking dependencies.',
      saveBtn: 'Save Schedule',
      saved: 'Saved!',
    },
    attachments: {
      title: 'File Attachments & Specs',
      subtitle: 'Cloudinary is not configured. Ask an admin to set CLOUDINARY_* variables.',
      subtitleCloudinary: 'Stored in Cloudinary (max 25 MB) · paste screenshots with Ctrl+V.',
      pickBtn: 'Upload File',
      uploading: 'Uploading...',
      empty: 'No attachments uploaded to this card yet.',
      download: 'Download',
      deleteAria: 'Delete attachment',
      uploadErr: 'Failed to upload attachment.',
      deleteErr: 'Failed to delete attachment.',
      pastedNotice: 'Clipboard screenshot uploaded!',
    },
    copyBranch: 'Copy Git Branch',
    copyEmbed: 'Copy Embed Tag',
    copyAiPrompt: 'Copy AI Handoff Prompt',
    copied: 'Copied!',
    mentionHint: 'Mention:',
    codeHint: 'Supports ```code``` & @username',
    timerLabel: 'Worklog Timer',
    timerStart: 'Start',
    timerPause: 'Pause',
    timerApply: 'Log',
    timerNotePlaceholder: 'Work session note (optional)...',
    timeEntriesHeading: 'Time Log Entries',
    subtaskMetaAria: 'Configure subtask owner, due date & priority',
    subtaskUnassigned: 'Unassigned',
    milestoneToggle: 'Mark as Milestone (◆ Gantt)',
    recurrenceLabel: 'Recurring Schedule',
    recurrences: {
      none: 'One-time (None)',
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
    },
    customFieldsTitle: 'Project Custom Fields',
    customFieldEmpty: 'No custom fields defined on this board yet.',
    editChecklistAria: 'Edit subtask text',
    promoteChecklistTitle: 'Promote to standalone Kanban card',
    previewToggle: 'Preview frame',
    openInOpsBtn: 'Open in Ops & QA',
    commentsHeading: 'Discussion Comments',
    historyHeading: 'Activity Timeline',
  },
};

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function renderInlineTokens(text: string) {
  const parts = text.split(/(`[^`]+`|@[a-zA-Z0-9._-]{2,40})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('@') && part.length > 2) {
      return (
        <span
          key={idx}
          className="rounded bg-indigo-50 px-1 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function CommentBodyRenderer({ text }: { text: string }) {
  const segments = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="mt-1 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
      {segments.map((segment, idx) => {
        if (segment.startsWith('```') && segment.endsWith('```') && segment.length >= 6) {
          const inner = segment.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-2.5 font-mono text-[11px] leading-relaxed text-slate-100 dark:border-slate-700"
            >
              <code>{inner}</code>
            </pre>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInlineTokens(segment)}
          </p>
        );
      })}
    </div>
  );
}

type ModalTab = 'overview' | 'bugs' | 'assets' | 'activity';

function CardDetailModalContent({
  card,
  columns,
  isOpen,
  onClose,
  userRole,
  userName,
  onToggleChecklistItem,
  onAddChecklistItem,
  onDeleteChecklistItem,
  onUpdateChecklistItemText,
  onPromoteChecklistItem,
  onMoveCard,
  onSetVisibility,
  onUpdateCardDetails,
  comments,
  onAddComment,
  history,
  onDeleteCard,
  bugReports,
  onSaveBugReport,
  onDeleteBugReport,
  onBugWorkflowAction,
  designLinks,
  onAddDesignLink,
  onUpdateDesignLink,
  onDeleteDesignLink,
  attachments = [],
  cloudinaryEnabled = false,
  onUploadAttachment,
  onDeleteAttachment,
  mentionCandidates = [],
  initialTab = 'detail',
  projectKey,
  itemKey,
  availableEpics = [],
  availableLabels = DEFAULT_PROJECT_LABELS,
  onCreateProjectLabel,
  onArchiveCard,
  onRestoreCard,
  onMarkDone,
  assigneeOptions = [],
  dependencyOptions = [],
  customFieldDefinitions = [],
  allCards = [],
}: CardDetailModalProps) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const locale = lang === 'en' ? 'en-US' : 'id-ID';
  const canEdit = userRole !== 'viewer';

  const resolvedInitialTab: ModalTab =
    initialTab === 'comments' || initialTab === 'history' ? 'activity' : 'overview';

  const [activeTab, setActiveTab] = useState<ModalTab>(resolvedInitialTab);
  const [activityFilter, setActivityFilter] = useState<'all' | 'comments' | 'history'>(
    initialTab === 'history' ? 'history' : initialTab === 'comments' ? 'comments' : 'all'
  );

  // Title & description inline editing
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(card?.title || '');
  const [descriptionDraft, setDescriptionDraft] = useState(card?.description || '');
  const descriptionDraftRef = useRef(card?.description || '');
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#5B55EA');

  // Properties editing
  const [epicDraft, setEpicDraft] = useState(card?.epic || '');
  const [customAssigneeMode, setCustomAssigneeMode] = useState(false);
  const [assigneeDraft, setAssigneeDraft] = useState(card?.assignee?.name || '');

  // Checklist & Comments
  const [newChecklistText, setNewChecklistText] = useState('');
  const [newCommentText, setNewCommentText] = useState('');
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [editingChecklistText, setEditingChecklistText] = useState('');
  const [openMetaChecklistId, setOpenMetaChecklistId] = useState<string | null>(null);

  // Bugs
  const [showNewBugForm, setShowNewBugForm] = useState(false);
  const [bugDraft, setBugDraft] = useState<CardBugDraft>(emptyBugDraft);
  const [bugImage, setBugImage] = useState<File | null>(null);
  const [bugSaving, setBugSaving] = useState(false);
  const [bugError, setBugError] = useState('');
  const [confirmDeleteBugId, setConfirmDeleteBugId] = useState<string | null>(null);
  const [confirmDeleteCard, setConfirmDeleteCard] = useState(false);
  const [fixDescriptions, setFixDescriptions] = useState<Record<string, string>>({});
  const [bugReplies, setBugReplies] = useState<Record<string, string>>({});

  // Design & Attachments
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [expandedDesignId, setExpandedDesignId] = useState<string | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const [pastedAttachmentNotice, setPastedAttachmentNotice] = useState('');

  // Schedule, Effort & Dependencies
  const [startDateInput, setStartDateInput] = useState(card?.startDate || '');
  const [dueDateInput, setDueDateInput] = useState(card?.dueDate || '');
  const [estHoursInput, setEstHoursInput] = useState(
    typeof card?.estimatedHours === 'number' ? String(card.estimatedHours) : ''
  );
  const [loggedHoursInput, setLoggedHoursInput] = useState(
    typeof card?.loggedHours === 'number' ? String(card.loggedHours) : ''
  );
  const [blockedByList, setBlockedByList] = useState<string[]>(
    Array.isArray(card?.blockedBy) ? card.blockedBy : []
  );
  const [manualBlockerInput, setManualBlockerInput] = useState('');
  const [planningSaved, setPlanningSaved] = useState(false);

  // Worklog & clipboard feedback
  const [copiedKey, setCopiedKey] = useState<'branch' | 'embed' | 'ai' | ''>('');
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerNote, setTimerNote] = useState('');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const cardAssigneeName = card?.assignee?.name || '';
  const mergedAssignees = useMemo(() => {
    const set = new Set<string>();
    assigneeOptions.forEach((a) => {
      if (a.trim()) set.add(a.trim());
    });
    if (cardAssigneeName) set.add(cardAssigneeName);
    if (userName) set.add(userName);
    return Array.from(set);
  }, [assigneeOptions, cardAssigneeName, userName]);

  if (!card) return null;

  const formattedTimer = [
    Math.floor(timerSeconds / 3600),
    Math.floor((timerSeconds % 3600) / 60),
    timerSeconds % 60,
  ]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');

  const currentColumn = columns.find((c) => c.id === card.columnId);
  const cardComments = comments.filter((c) => c.cardId === card.id);
  const cardHistory = history.filter((h) => h.cardId === card.id);
  const activeBugsCount = bugReports.filter((b) => b.status !== 'verified').length;

  const checklist = Array.isArray(card.checklist) ? card.checklist : [];
  const completedCount = checklist.filter((i) => i.completed).length;
  const totalChecklist = checklist.length;
  const progressPercent = totalChecklist > 0 ? Math.round((completedCount / totalChecklist) * 100) : 0;

  const saveTitle = () => {
    const next = titleDraft.trim();
    if (next && next !== card.title && onUpdateCardDetails) {
      onUpdateCardDetails(card.id, { title: next });
    }
    setEditingTitle(false);
  };

  const saveDescription = () => {
    const next = descriptionDraftRef.current.trim();
    if (next !== (card.description || '').trim() && onUpdateCardDetails) {
      onUpdateCardDetails(card.id, { description: next });
    }
  };

  const saveAssigneeName = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed || !onUpdateCardDetails) return;
    onUpdateCardDetails(card.id, {
      assignee: { name: trimmed, initials: deriveInitials(trimmed) },
    });
    setAssigneeDraft(trimmed);
    setCustomAssigneeMode(false);
  };

  const updateBlockedBy = (nextList: string[]) => {
    const clean = Array.from(new Set(nextList.map((k) => k.trim()).filter(Boolean))).slice(0, 12);
    setBlockedByList(clean);
    onUpdateCardDetails?.(card.id, { blockedBy: clean });
  };

  const handleAddChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistText.trim()) return;
    onAddChecklistItem(card.id, newChecklistText.trim());
    setNewChecklistText('');
  };

  const handleAddCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    onAddComment(card.id, newCommentText.trim());
    setNewCommentText('');
  };

  const updateDraft = (patch: Partial<CardBugDraft>) =>
    setBugDraft((current) => ({ ...current, ...patch }));

  const submitBug = async (event: React.FormEvent) => {
    event.preventDefault();
    setBugSaving(true);
    setBugError('');
    try {
      await onSaveBugReport(card.id, bugDraft, bugImage);
      setBugDraft(emptyBugDraft);
      setBugImage(null);
      setShowNewBugForm(false);
    } catch (error) {
      setBugError(error instanceof Error ? error.message : copy.bugSection.saveErr);
    } finally {
      setBugSaving(false);
    }
  };

  const submitBugDelete = async (bugId: string) => {
    setBugSaving(true);
    setBugError('');
    try {
      await onDeleteBugReport(bugId);
      setConfirmDeleteBugId(null);
    } catch (error) {
      setBugError(error instanceof Error ? error.message : copy.bugSection.deleteErr);
    } finally {
      setBugSaving(false);
    }
  };

  const submitWorkflowAction = async (
    bugId: string,
    action: 'submit_fix' | 'verify' | 'reopen' | 'comment',
    message?: string
  ) => {
    setBugSaving(true);
    setBugError('');
    try {
      await onBugWorkflowAction(bugId, action, message);
      if (action === 'submit_fix') setFixDescriptions((current) => ({ ...current, [bugId]: '' }));
      if (action === 'comment') setBugReplies((current) => ({ ...current, [bugId]: '' }));
    } catch (error) {
      setBugError(error instanceof Error ? error.message : copy.bugSection.updateErr);
    } finally {
      setBugSaving(false);
    }
  };

  const submitDesignLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setLinkSaving(true);
    setLinkError('');
    try {
      await onAddDesignLink(card.id, linkUrl.trim(), linkTitle.trim());
      setLinkUrl('');
      setLinkTitle('');
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : copy.design.addErr);
    } finally {
      setLinkSaving(false);
    }
  };

  const handlePasteImage = (event: React.ClipboardEvent<HTMLDivElement>) => {
    if (!card || !canEdit || !onUploadAttachment || attachmentBusy) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.kind === 'file' && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (!blob) continue;
        event.preventDefault();
        const ext = blob.type.includes('jpeg') ? 'jpg' : blob.type.includes('webp') ? 'webp' : 'png';
        const file = new File([blob], `pasted-screenshot-${Date.now()}.${ext}`, {
          type: blob.type,
        });
        setAttachmentBusy(true);
        setAttachmentError('');
        setPastedAttachmentNotice('');
        void onUploadAttachment(card.id, file)
          .then(() => {
            setPastedAttachmentNotice(copy.attachments.pastedNotice);
            window.setTimeout(() => setPastedAttachmentNotice(''), 2500);
          })
          .catch((err: unknown) =>
            setAttachmentError(err instanceof Error ? err.message : copy.attachments.uploadErr)
          )
          .finally(() => setAttachmentBusy(false));
        break;
      }
    }
  };

  const displayKey = itemKey || `CARD-${card.id.slice(0, 6).toUpperCase()}`;

  const headerContent = (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
            {displayKey}
          </span>
          <span>·</span>
          <span className="font-medium text-slate-700 dark:text-slate-300">{card.epic}</span>
          <span>·</span>
          <span>{currentColumn?.name || card.columnId}</span>
          {activeBugsCount > 0 && (
            <>
              <span>·</span>
              <button
                type="button"
                onClick={() => setActiveTab('bugs')}
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                <Bug className="h-3 w-3" />
                {activeBugsCount} {copy.bugSection.activeSuffix}
              </button>
            </>
          )}
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            {onUpdateCardDetails && (
              <button
                type="button"
                onClick={() => onUpdateCardDetails(card.id, { pinned: !card.pinned })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  card.pinned
                    ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Pin className="h-3 w-3" />
                <span>{card.pinned ? copy.unpinCard : copy.pinCard}</span>
              </button>
            )}

            {onMarkDone && !card.archived && (
              <button
                type="button"
                onClick={() => {
                  onMarkDone(card.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>{copy.markDoneBtn}</span>
              </button>
            )}

            {card.archived && onRestoreCard ? (
              <button
                type="button"
                onClick={() => {
                  onRestoreCard(card.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <ArchiveRestore className="h-3 w-3" />
                <span>{copy.restoreCard}</span>
              </button>
            ) : onArchiveCard ? (
              <button
                type="button"
                onClick={() => {
                  onArchiveCard(card.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <Archive className="h-3 w-3" />
                <span>{copy.archiveCard}</span>
              </button>
            ) : null}
          </div>
        )}
      </div>

      {editingTitle && canEdit && onUpdateCardDetails ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveTitle();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <span id="modal-title" className="sr-only">
            {card.title}
          </span>
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setTitleDraft(card.title);
                setEditingTitle(false);
              }
            }}
            placeholder={copy.titlePlaceholder}
            className="min-w-0 flex-1 rounded-lg border border-indigo-400 bg-white px-3 py-1.5 font-display text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200 dark:border-indigo-500 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            {copy.saveBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setTitleDraft(card.title);
              setEditingTitle(false);
            }}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            {copy.cancelBtn}
          </button>
        </form>
      ) : (
        <div className="group flex items-start gap-2">
          <h3
            id="modal-title"
            onClick={() => {
              if (canEdit && onUpdateCardDetails) {
                setTitleDraft(card.title);
                setEditingTitle(true);
              }
            }}
            className={`font-display text-base font-semibold leading-snug text-slate-900 sm:text-lg dark:text-white ${
              canEdit && onUpdateCardDetails ? 'cursor-pointer hover:text-indigo-700 dark:hover:text-indigo-300' : ''
            }`}
          >
            {card.title}
          </h3>
          {canEdit && onUpdateCardDetails && (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(card.title);
                setEditingTitle(true);
              }}
              aria-label={copy.editTitleAria}
              className="mt-0.5 rounded p-1 text-slate-400 opacity-70 transition-opacity hover:bg-slate-100 hover:text-indigo-600 group-hover:opacity-100 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={card.title}
      headerContent={headerContent}
      maxWidth="4xl"
    >
      <div
        className="grid gap-6 lg:grid-cols-[1fr_290px]"
        onPaste={handlePasteImage}
      >
        {/* LEFT COLUMN: Tabs + Main Task Workspace */}
        <div className="min-w-0 space-y-5">
          {/* Clean 4-Tab Bar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'overview'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>{copy.tabs.overview}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                ({completedCount}/{totalChecklist})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bugs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'bugs'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Bug className={`h-3.5 w-3.5 ${activeBugsCount > 0 && activeTab !== 'bugs' ? 'text-rose-500' : ''}`} />
              <span>{copy.tabs.bugs}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                ({bugReports.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('assets')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'assets'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span>{copy.tabs.assets}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                ({designLinks.length + attachments.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'activity'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{copy.tabs.activity}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                ({cardComments.length + cardHistory.length})
              </span>
            </button>
          </div>

          {/* TAB 1: OVERVIEW & SUBTASKS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Inline Markdown Notes & Code Viewer */}
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {copy.descriptionTitle}
                  </h4>
                </div>
                <MarkdownNotesEditor
                  value={descriptionDraft}
                  onChange={(next) => {
                    descriptionDraftRef.current = next;
                    setDescriptionDraft(next);
                  }}
                  onSave={saveDescription}
                  onCancel={() => {
                    descriptionDraftRef.current = card.description || '';
                    setDescriptionDraft(card.description || '');
                  }}
                  canEdit={Boolean(canEdit && onUpdateCardDetails)}
                  lang={lang}
                  placeholder={copy.descPlaceholder}
                  emptyText={copy.noDescription}
                />
              </section>

              {/* Checklist Section */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {copy.checklistTitle} (
                    <span className="font-mono tabular-nums">
                      {completedCount}/{totalChecklist}
                    </span>
                    )
                  </h4>
                  <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                    {progressPercent}% {copy.completedSuffix}
                  </span>
                </div>

                <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  {checklist.map((item) => {
                    const isEditingThis = editingChecklistId === item.id;
                    const isMetaOpen = openMetaChecklistId === item.id;
                    const patchChecklistMeta = (patch: Partial<ChecklistItem>) => {
                      if (!onUpdateCardDetails) return;
                      const nextList = checklist.map((entry) =>
                        entry.id === item.id ? { ...entry, ...patch } : entry
                      );
                      onUpdateCardDetails(card.id, { checklist: nextList });
                    };
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          {isEditingThis ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (editingChecklistText.trim() && onUpdateChecklistItemText) {
                                  onUpdateChecklistItemText(
                                    card.id,
                                    item.id,
                                    editingChecklistText.trim()
                                  );
                                }
                                setEditingChecklistId(null);
                              }}
                              className="flex flex-1 items-center gap-1.5"
                            >
                              <input
                                autoFocus
                                value={editingChecklistText}
                                onChange={(e) => setEditingChecklistText(e.target.value)}
                                className="flex-1 rounded border border-indigo-300 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none dark:border-indigo-600 dark:bg-slate-900 dark:text-white"
                              />
                              <button
                                type="submit"
                                className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                              >
                                {copy.saveBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingChecklistId(null)}
                                className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                              >
                                {copy.cancelBtn}
                              </button>
                            </form>
                          ) : (
                            <>
                              <label className="flex flex-1 cursor-pointer select-none items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={item.completed}
                                  disabled={!canEdit}
                                  onChange={() => onToggleChecklistItem(card.id, item.id)}
                                  className="h-4 w-4 cursor-pointer rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-60 dark:border-slate-700"
                                />
                                <span
                                  className={`text-sm ${
                                    item.completed
                                      ? 'text-slate-400 line-through dark:text-slate-500'
                                      : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {item.text}
                                </span>
                              </label>

                              {canEdit && (
                                <div className="flex shrink-0 items-center gap-1">
                                  {onUpdateCardDetails && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenMetaChecklistId((cur) => (cur === item.id ? null : item.id))
                                      }
                                      className={`p-1 transition-colors ${
                                        isMetaOpen || item.assignee || item.dueDate || (item.priority && item.priority !== 'none')
                                          ? 'text-indigo-600'
                                          : 'text-slate-400 hover:text-indigo-600'
                                      }`}
                                      title={copy.subtaskMetaAria}
                                      aria-label={copy.subtaskMetaAria}
                                    >
                                      <SlidersHorizontal className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {onUpdateChecklistItemText && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingChecklistId(item.id);
                                        setEditingChecklistText(item.text);
                                      }}
                                      className="p-1 text-slate-400 transition-colors hover:text-indigo-600"
                                      title={copy.editChecklistAria}
                                      aria-label={copy.editChecklistAria}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {onPromoteChecklistItem && (
                                    <button
                                      type="button"
                                      onClick={() => onPromoteChecklistItem(card, item.id, item.text)}
                                      className="p-1 text-slate-400 transition-colors hover:text-emerald-600"
                                      title={copy.promoteChecklistTitle}
                                      aria-label={copy.promoteChecklistTitle}
                                    >
                                      <KanbanSquare className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onDeleteChecklistItem(card.id, item.id)}
                                    className="p-1 text-slate-400 transition-colors hover:text-rose-500"
                                    title={copy.deleteItemTitle}
                                    aria-label={copy.deleteItemAria}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {(item.assignee || item.dueDate || (item.priority && item.priority !== 'none')) &&
                          !isMetaOpen && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-6 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {item.assignee && <span>@{item.assignee}</span>}
                              {item.dueDate && <span className="tabular-nums">{item.dueDate}</span>}
                              {item.priority && item.priority !== 'none' && (
                                <span className="uppercase text-amber-600 dark:text-amber-400">
                                  {item.priority}
                                </span>
                              )}
                            </div>
                          )}

                        {isMetaOpen && canEdit && onUpdateCardDetails && (
                          <div className="mt-2 grid gap-1.5 border-t border-slate-200/80 pt-2 sm:grid-cols-3 dark:border-slate-700">
                            <select
                              value={item.assignee || ''}
                              onChange={(e) => patchChecklistMeta({ assignee: e.target.value || undefined })}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <option value="">{copy.subtaskUnassigned}</option>
                              {mergedAssignees.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="date"
                              value={item.dueDate || ''}
                              onChange={(e) => patchChecklistMeta({ dueDate: e.target.value || undefined })}
                              className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            />
                            <select
                              value={item.priority || 'none'}
                              onChange={(e) => patchChecklistMeta({ priority: e.target.value as Priority })}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <option value="none">{copy.priorities.none}</option>
                              <option value="low">{copy.priorities.low}</option>
                              <option value="medium">{copy.priorities.medium}</option>
                              <option value="high">{copy.priorities.high}</option>
                              <option value="urgent">{copy.priorities.urgent}</option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {checklist.length === 0 && (
                    <p className="py-2 text-xs italic text-slate-400">{copy.noChecklist}</p>
                  )}
                </div>

                {canEdit ? (
                  <form onSubmit={handleAddChecklist} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newChecklistText}
                      onChange={(e) => setNewChecklistText(e.target.value)}
                      placeholder={copy.addSubtaskPlaceholder}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={!newChecklistText.trim()}
                      className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> {copy.addBtn}
                    </button>
                  </form>
                ) : (
                  <p className="mt-2 rounded bg-slate-50 p-2 text-center text-[11px] text-slate-500 dark:bg-slate-800/30 dark:text-slate-400">
                    {copy.viewerChecklistNote}
                  </p>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: BUGS & QA */}
          {activeTab === 'bugs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <Bug className="h-4 w-4 text-rose-500" /> {copy.bugSection.title} (
                    <span className="font-mono tabular-nums">{bugReports.length}</span>)
                    {activeBugsCount > 0 && (
                      <span className="ml-1 font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        · {activeBugsCount} {copy.bugSection.activeSuffix}
                      </span>
                    )}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {copy.bugSection.subtitle}
                  </p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setShowNewBugForm((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      showNewBugForm
                        ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                  >
                    {showNewBugForm ? <ChevronUp className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>{showNewBugForm ? copy.bugSection.hideForm : copy.bugSection.reportNew}</span>
                  </button>
                )}
              </div>

              {bugError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  {bugError}
                </p>
              )}

              {canEdit && showNewBugForm && (
                <form
                  onSubmit={(event) => void submitBug(event)}
                  className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/60 dark:bg-rose-950/15"
                >
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-title"
                      >
                        {copy.bugSection.titleLabel}
                      </label>
                      <input
                        id="bug-title"
                        value={bugDraft.title}
                        onChange={(event) => updateDraft({ title: event.target.value })}
                        maxLength={180}
                        placeholder={copy.bugSection.titlePlaceholder}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-severity"
                      >
                        {copy.bugSection.severityLabel}
                      </label>
                      <select
                        id="bug-severity"
                        value={bugDraft.severity}
                        onChange={(event) =>
                          updateDraft({ severity: event.target.value as CardBugDraft['severity'] })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="low">{copy.bugSection.severity.low}</option>
                        <option value="medium">{copy.bugSection.severity.medium}</option>
                        <option value="high">{copy.bugSection.severity.high}</option>
                        <option value="critical">{copy.bugSection.severity.critical}</option>
                      </select>
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-environment"
                      >
                        {copy.bugSection.envLabel}
                      </label>
                      <input
                        id="bug-environment"
                        value={bugDraft.environment}
                        onChange={(event) => updateDraft({ environment: event.target.value })}
                        maxLength={300}
                        placeholder={copy.bugSection.envPlaceholder}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                      htmlFor="bug-description"
                    >
                      {copy.bugSection.descLabel}
                    </label>
                    <textarea
                      id="bug-description"
                      value={bugDraft.description}
                      onChange={(event) => updateDraft({ description: event.target.value })}
                      maxLength={3000}
                      required
                      rows={2}
                      placeholder={copy.bugSection.descPlaceholder}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-200 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-steps"
                      >
                        {copy.bugSection.stepsLabel}
                      </label>
                      <textarea
                        id="bug-steps"
                        value={bugDraft.reproductionSteps}
                        onChange={(event) => updateDraft({ reproductionSteps: event.target.value })}
                        maxLength={5000}
                        rows={2}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-actual"
                      >
                        {copy.bugSection.actualLabel}
                      </label>
                      <textarea
                        id="bug-actual"
                        value={bugDraft.actualResult}
                        onChange={(event) => updateDraft({ actualResult: event.target.value })}
                        maxLength={3000}
                        rows={2}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-expected"
                      >
                        {copy.bugSection.expectedLabel}
                      </label>
                      <textarea
                        id="bug-expected"
                        value={bugDraft.expectedResult}
                        onChange={(event) => updateDraft({ expectedResult: event.target.value })}
                        maxLength={3000}
                        rows={2}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        htmlFor="bug-version"
                      >
                        {copy.bugSection.versionLabel}
                      </label>
                      <input
                        id="bug-version"
                        value={bugDraft.appVersion}
                        onChange={(event) => updateDraft({ appVersion: event.target.value })}
                        maxLength={80}
                        placeholder={copy.bugSection.versionPlaceholder}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                      {bugImage ? bugImage.name : copy.bugSection.pickImage}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(event) => setBugImage(event.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={bugSaving || !bugDraft.description.trim()}
                      className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      {bugSaving ? copy.bugSection.saving : copy.bugSection.submitBtn}
                    </button>
                  </div>
                  {bugImage && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {(bugImage.size / 1024 / 1024).toFixed(2)} MB · {copy.bugSection.imageNote}
                    </p>
                  )}
                </form>
              )}

              <div className="space-y-3">
                {bugReports.map((bug) => (
                  <article
                    key={bug.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h5 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {bug.title || bug.description.slice(0, 80)}
                        </h5>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {bug.reporterEmail || copy.bugSection.unknownReporter} ·{' '}
                          {new Date(bug.createdAt).toLocaleString(locale)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            bug.severity === 'critical'
                              ? 'bg-rose-600 text-white'
                              : bug.severity === 'high'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                : bug.severity === 'medium'
                                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {copy.bugSection.severity[bug.severity]}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusClass[bug.status]}`}
                        >
                          {copy.bugSection.status[bug.status]}
                        </span>
                      </div>
                    </div>

                    {bug.imageDataUrl && (
                      <Image
                        src={bug.imageDataUrl}
                        alt={`${copy.bugSection.proofAlt}: ${bug.title || bug.description.slice(0, 40)}`}
                        width={500}
                        height={300}
                        unoptimized
                        referrerPolicy="no-referrer"
                        className="mt-3 max-h-56 w-auto rounded-lg border border-slate-200 object-contain dark:border-slate-800"
                      />
                    )}

                    <p className="mt-2 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">
                      {bug.description}
                    </p>

                    <dl className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2">
                      {bug.reproductionSteps && (
                        <div>
                          <dt className="font-semibold text-slate-500">{copy.bugSection.reproSteps}</dt>
                          <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                            {bug.reproductionSteps}
                          </dd>
                        </div>
                      )}
                      {bug.expectedResult && (
                        <div>
                          <dt className="font-semibold text-slate-500">
                            {copy.bugSection.expectedResult}
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                            {bug.expectedResult}
                          </dd>
                        </div>
                      )}
                      {bug.actualResult && (
                        <div>
                          <dt className="font-semibold text-slate-500">
                            {copy.bugSection.actualResult}
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                            {bug.actualResult}
                          </dd>
                        </div>
                      )}
                      {bug.environment && (
                        <div>
                          <dt className="font-semibold text-slate-500">
                            {copy.bugSection.environment}
                          </dt>
                          <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                            {bug.environment}
                          </dd>
                        </div>
                      )}
                      {bug.appVersion && (
                        <div>
                          <dt className="font-semibold text-slate-500">{copy.bugSection.appVersion}</dt>
                          <dd className="mt-0.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {bug.appVersion}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {bug.fixDescription && (
                      <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                        <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {copy.bugSection.fixNote}{' '}
                          {bug.fixedByEmail ? `${copy.bugSection.from} ${bug.fixedByEmail}` : ''}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">
                          {bug.fixDescription}
                        </p>
                        {bug.verifiedByEmail && (
                          <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                            {copy.bugSection.verifiedBy} {bug.verifiedByEmail}
                          </p>
                        )}
                      </div>
                    )}

                    {canEdit && bug.status !== 'verified' && (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submitWorkflowAction(
                            bug.id,
                            'submit_fix',
                            fixDescriptions[bug.id] || ''
                          );
                        }}
                        className="mt-3 space-y-2"
                      >
                        <label
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                          htmlFor={`fix-${bug.id}`}
                        >
                          {copy.bugSection.sendFixLabel}
                        </label>
                        <textarea
                          id={`fix-${bug.id}`}
                          value={fixDescriptions[bug.id] || ''}
                          onChange={(event) =>
                            setFixDescriptions((current) => ({
                              ...current,
                              [bug.id]: event.target.value,
                            }))
                          }
                          maxLength={3000}
                          rows={2}
                          required
                          placeholder={copy.bugSection.sendFixPlaceholder}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-indigo-950"
                        />
                        <button
                          type="submit"
                          disabled={bugSaving || !(fixDescriptions[bug.id] || '').trim()}
                          className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {bugSaving ? copy.bugSection.sending : copy.bugSection.sendFixBtn}
                        </button>
                      </form>
                    )}

                    {bug.status === 'fix_submitted' && bug.canVerify && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={bugSaving}
                          onClick={() => void submitWorkflowAction(bug.id, 'verify')}
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {copy.bugSection.verifyBtn}
                        </button>
                        <button
                          type="button"
                          disabled={bugSaving}
                          onClick={() => void submitWorkflowAction(bug.id, 'reopen')}
                          className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40"
                        >
                          {copy.bugSection.reopenBtn}
                        </button>
                      </div>
                    )}
                    {bug.status === 'fix_submitted' && !bug.canVerify && (
                      <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {copy.bugSection.waitingVerify}
                      </p>
                    )}

                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {copy.bugSection.discussion} ({bug.messages.length})
                      </summary>
                      <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                        {bug.messages.map((entry) => (
                          <div
                            key={entry.id}
                            className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                          >
                            <p className="text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                              {entry.userEmail} · {new Date(entry.createdAt).toLocaleString(locale)}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">
                              {entry.message}
                            </p>
                          </div>
                        ))}
                        {!bug.messages.length && (
                          <p className="text-[11px] italic text-slate-500">
                            {copy.bugSection.noReplies}
                          </p>
                        )}
                      </div>
                      {canEdit && (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void submitWorkflowAction(bug.id, 'comment', bugReplies[bug.id] || '');
                          }}
                          className="mt-2 flex gap-2"
                        >
                          <label className="sr-only" htmlFor={`reply-${bug.id}`}>
                            {copy.bugSection.replyLabel}
                          </label>
                          <input
                            id={`reply-${bug.id}`}
                            value={bugReplies[bug.id] || ''}
                            onChange={(event) =>
                              setBugReplies((current) => ({
                                ...current,
                                [bug.id]: event.target.value,
                              }))
                            }
                            maxLength={3000}
                            placeholder={copy.bugSection.replyPlaceholder}
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                          <button
                            type="submit"
                            disabled={bugSaving || !(bugReplies[bug.id] || '').trim()}
                            className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
                          >
                            {copy.bugSection.replyBtn}
                          </button>
                        </form>
                      )}
                    </details>

                    {canEdit && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {confirmDeleteBugId === bug.id ? (
                          <>
                            <span className="text-[11px] text-rose-700 dark:text-rose-300">
                              {copy.bugSection.confirmDeleteBug}
                            </span>
                            <button
                              type="button"
                              disabled={bugSaving}
                              onClick={() => void submitBugDelete(bug.id)}
                              className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {copy.bugSection.confirmYes}
                            </button>
                            <button
                              type="button"
                              disabled={bugSaving}
                              onClick={() => setConfirmDeleteBugId(null)}
                              className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              {copy.bugSection.confirmCancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={bugSaving}
                            onClick={() => setConfirmDeleteBugId(bug.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" /> {copy.bugSection.deleteBtn}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
                {!bugReports.length && !showNewBugForm && (
                  <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs italic text-slate-400 dark:border-slate-800">
                    {copy.bugSection.empty}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DESIGN & FILES */}
          {activeTab === 'assets' && (
            <div className="space-y-5">
              {/* Design Links */}
              <section className="rounded-xl border border-indigo-200/80 bg-indigo-50/35 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/15">
                <div className="mb-3">
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-indigo-800 dark:text-indigo-300">
                    <Link2 className="h-4 w-4" /> {copy.design.title} (
                    <span className="font-mono tabular-nums">{designLinks.length}</span>)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {copy.design.subtitle}
                  </p>
                </div>
                <div className="space-y-2">
                  {designLinks.map((link) => {
                    const previewSrc = validateSafeImageSource(
                      link.frame_image_url || link.thumbnail_url || ''
                    );
                    const isExpanded = expandedDesignId === link.id;
                    return (
                      <div
                        key={link.id}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {previewSrc && (
                              <button
                                type="button"
                                onClick={() => setExpandedDesignId(isExpanded ? null : link.id)}
                                title={copy.previewToggle}
                                className="h-9 w-14 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={previewSrc}
                                  alt={link.title || link.url}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            )}
                            <div className="min-w-0">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                              >
                                {link.title || link.url} <ExternalLink className="h-3 w-3" />
                              </a>
                              <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                {link.provider} · v{link.version}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`${copy.design.reviewAriaPrefix} ${link.title || link.url}`}
                              disabled={!canEdit || linkSaving}
                              value={link.review_status}
                              onChange={(event) => {
                                setLinkSaving(true);
                                setLinkError('');
                                void onUpdateDesignLink(
                                  link.id,
                                  event.target.value as DesignLink['review_status']
                                )
                                  .catch((error: unknown) =>
                                    setLinkError(
                                      error instanceof Error ? error.message : copy.design.updateErr
                                    )
                                  )
                                  .finally(() => setLinkSaving(false));
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                            >
                              {(
                                Object.keys(copy.design.review) as DesignLink['review_status'][]
                              ).map((status) => (
                                <option key={status} value={status}>
                                  {copy.design.review[status]}
                                </option>
                              ))}
                            </select>
                            {canEdit && (
                              <button
                                type="button"
                                disabled={linkSaving}
                                onClick={() => {
                                  setLinkSaving(true);
                                  void onDeleteDesignLink(link.id)
                                    .catch((error: unknown) =>
                                      setLinkError(
                                        error instanceof Error
                                          ? error.message
                                          : copy.design.deleteErr
                                      )
                                    )
                                    .finally(() => setLinkSaving(false));
                                }}
                                className="text-slate-400 hover:text-rose-600 disabled:opacity-50"
                                aria-label={copy.design.deleteAria}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {previewSrc && isExpanded && (
                          <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={previewSrc}
                              alt={link.title || link.url}
                              referrerPolicy="no-referrer"
                              className="max-h-64 w-full object-contain"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!designLinks.length && (
                    <p className="text-xs italic text-slate-500">{copy.design.empty}</p>
                  )}
                </div>
                {canEdit && (
                  <form
                    onSubmit={(event) => void submitDesignLink(event)}
                    className="mt-3 flex flex-col gap-2 border-t border-indigo-200/80 pt-3 dark:border-indigo-900/50 sm:flex-row"
                  >
                    <label className="sr-only" htmlFor="design-url">
                      {copy.design.urlLabel}
                    </label>
                    <input
                      id="design-url"
                      type="url"
                      required
                      value={linkUrl}
                      onChange={(event) => setLinkUrl(event.target.value)}
                      placeholder="https://figma.com/file/..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <label className="sr-only" htmlFor="design-title">
                      {copy.design.titleLabel}
                    </label>
                    <input
                      id="design-title"
                      value={linkTitle}
                      onChange={(event) => setLinkTitle(event.target.value)}
                      maxLength={180}
                      placeholder={copy.design.titlePlaceholder}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 sm:w-36"
                    />
                    <button
                      type="submit"
                      disabled={linkSaving || !linkUrl.trim()}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {linkSaving ? copy.design.saving : copy.design.addBtn}
                    </button>
                  </form>
                )}
                {linkError && (
                  <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">
                    {linkError}
                  </p>
                )}
              </section>

              {/* File Attachments */}
              {onUploadAttachment && (
                <section className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/30">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        <Paperclip className="h-4 w-4 text-indigo-600" />
                        {copy.attachments.title} (
                        <span className="font-mono tabular-nums">{attachments.length}</span>)
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {cloudinaryEnabled
                          ? copy.attachments.subtitleCloudinary
                          : copy.attachments.subtitle}
                      </p>
                    </div>
                    {canEdit && (
                      <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400">
                        {attachmentBusy ? copy.attachments.uploading : copy.attachments.pickBtn}
                        <input
                          type="file"
                          disabled={attachmentBusy}
                          accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,video/mp4,video/webm"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setAttachmentBusy(true);
                            setAttachmentError('');
                            void onUploadAttachment(card.id, f)
                              .catch((err: unknown) =>
                                setAttachmentError(
                                  err instanceof Error ? err.message : copy.attachments.uploadErr
                                )
                              )
                              .finally(() => {
                                setAttachmentBusy(false);
                                e.target.value = '';
                              });
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {attachmentError && (
                    <p
                      role="alert"
                      className="mb-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-rose-700"
                    >
                      {attachmentError}
                    </p>
                  )}
                  {pastedAttachmentNotice && (
                    <p
                      role="status"
                      className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      {pastedAttachmentNotice}
                    </p>
                  )}
                  <div className="space-y-2">
                    {attachments.map((att) => {
                      const isImage = att.mime_type.startsWith('image/');
                      return (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {isImage && (
                              <Image
                                src={att.content_data_url}
                                alt={att.file_name}
                                width={40}
                                height={40}
                                unoptimized
                                referrerPolicy="no-referrer"
                                className="h-9 w-9 shrink-0 rounded border border-slate-200 object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                {att.file_name}
                              </p>
                              <p className="font-mono text-[10px] tabular-nums text-slate-400">
                                {(att.size_bytes / 1024).toFixed(1)} KB · {att.uploaded_by_email}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <a
                              href={att.content_data_url}
                              download={att.file_name}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-200"
                            >
                              <Download className="h-3 w-3" />
                              <span>{copy.attachments.download}</span>
                            </a>
                            {canEdit && onDeleteAttachment && (
                              <button
                                type="button"
                                disabled={attachmentBusy}
                                onClick={() => {
                                  setAttachmentBusy(true);
                                  setAttachmentError('');
                                  void onDeleteAttachment(att.id)
                                    .catch((err: unknown) =>
                                      setAttachmentError(
                                        err instanceof Error
                                          ? err.message
                                          : copy.attachments.deleteErr
                                      )
                                    )
                                    .finally(() => setAttachmentBusy(false));
                                }}
                                aria-label={copy.attachments.deleteAria}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {attachments.length === 0 && (
                      <p className="text-xs italic text-slate-500">{copy.attachments.empty}</p>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 4: ACTIVITY (COMMENTS + HISTORY) */}
          {activeTab === 'activity' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5">
                {(['all', 'comments', 'history'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setActivityFilter(mode)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      activityFilter === mode
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    {copy.activityFilter[mode]}
                  </button>
                ))}
              </div>

              {(activityFilter === 'all' || activityFilter === 'comments') && (
                <section className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {copy.commentsHeading} ({cardComments.length})
                  </h4>
                  <div className="flex max-h-64 flex-col gap-2.5 overflow-y-auto pr-1">
                    {cardComments.map((comment) => (
                      <div
                        key={comment.id}
                        className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            {comment.userName}
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                comment.userRole === 'admin'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              }`}
                            >
                              {comment.userRole === 'admin' ? copy.ownerBadge : copy.userBadge}
                            </span>
                          </span>
                          <span className="text-[11px] tabular-nums text-slate-400">
                            {new Date(comment.createdAt).toLocaleDateString(locale, {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <CommentBodyRenderer text={comment.text} />
                      </div>
                    ))}
                    {cardComments.length === 0 && (
                      <p className="py-3 text-xs italic text-slate-400">{copy.noComments}</p>
                    )}
                  </div>

                  {canEdit && (
                    <form
                      onSubmit={handleAddCommentSubmit}
                      className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800"
                    >
                      {mentionCandidates.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <AtSign className="h-3 w-3" /> {copy.mentionHint}
                          </span>
                          {mentionCandidates.slice(0, 6).map((handle) => (
                            <button
                              key={handle}
                              type="button"
                              onClick={() =>
                                setNewCommentText((prev) =>
                                  prev ? `${prev.trimEnd()} @${handle} ` : `@${handle} `
                                )
                              }
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
                            >
                              @{handle}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <textarea
                          rows={2}
                          value={newCommentText}
                          onChange={(e) => setNewCommentText(e.target.value)}
                          placeholder={`${copy.commentPlaceholderPrefix} ${userName}... (${copy.codeHint})`}
                          className="flex-1 resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={!newCommentText.trim()}
                          className="flex h-fit items-center gap-1.5 self-end rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" /> {copy.sendBtn}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              {(activityFilter === 'all' || activityFilter === 'history') && (
                <section className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {copy.historyHeading} ({cardHistory.length})
                  </h4>
                  <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
                    {cardHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F8F9FB] p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/25"
                      >
                        <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                        <div className="flex-1">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {h.action}{' '}
                            {h.fromColumn && h.toColumn && (
                              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {copy.fromTo(h.fromColumn, h.toColumn)}
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                            {copy.byLabel}{' '}
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              {h.userName}
                            </span>{' '}
                            ·{' '}
                            {new Date(h.timestamp).toLocaleString(locale, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </p>
                        </div>
                      </div>
                    ))}
                    {cardHistory.length === 0 && (
                      <p className="py-3 text-xs italic text-slate-400">{copy.noHistory}</p>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* RIGHT STICKY PROPERTIES SIDEBAR */}
        <aside className="space-y-4 border-t border-slate-200 pt-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0 dark:border-slate-800">
          {/* Status / Column */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {copy.currentColumn}
            </label>
            <select
              disabled={!canEdit}
              value={card.columnId}
              onChange={(e) => onMoveCard(card.id, e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {columns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                  {col.wipLimit !== null ? ` (WIP: ${col.wipLimit})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Work Type, Priority & Role */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {copy.workType}
              </label>
              <select
                disabled={!canEdit || !onUpdateCardDetails}
                value={card.workType || 'task'}
                onChange={(e) =>
                  onUpdateCardDetails?.(card.id, {
                    workType: e.target.value as WorkType,
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="feature">{copy.workTypes.feature}</option>
                <option value="bug">{copy.workTypes.bug}</option>
                <option value="task">{copy.workTypes.task}</option>
                <option value="spike">{copy.workTypes.spike}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {copy.priority}
              </label>
              <select
                disabled={!canEdit || !onUpdateCardDetails}
                value={card.priority || 'medium'}
                onChange={(e) =>
                  onUpdateCardDetails?.(card.id, {
                    priority: e.target.value as KanbanCard['priority'],
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="urgent">{copy.priorities.urgent}</option>
                <option value="high">{copy.priorities.high}</option>
                <option value="medium">{copy.priorities.medium}</option>
                <option value="low">{copy.priorities.low}</option>
                <option value="none">{copy.priorities.none}</option>
              </select>
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {copy.projectRole}
            </span>
            <div className="flex h-[32px] items-center gap-1 rounded-lg border border-slate-200/80 bg-[#F8F9FB] px-2.5 text-[11px] font-medium dark:border-slate-800 dark:bg-slate-800/50">
              {canEdit ? (
                <span className="flex items-center gap-1 truncate text-indigo-600 dark:text-indigo-400">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {userRole === 'admin' || userRole === 'superadmin'
                      ? copy.ownerRole
                      : copy.memberRole}
                  </span>
                </span>
              ) : (
                <span className="flex items-center gap-1 truncate text-slate-500">
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{copy.stakeholderRole}</span>
                </span>
              )}
            </div>
          </div>

          {/* Colored Multi-Labels */}
          {onUpdateCardDetails && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {copy.labelsTitle}
              </span>
              <div className="flex flex-wrap gap-1">
                {availableLabels.map((lbl) => {
                  const active = (card.labels || []).some((l) => l.id === lbl.id || l.name === lbl.name);
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        const cur = card.labels || [];
                        const next = active
                          ? cur.filter((l) => l.id !== lbl.id && l.name !== lbl.name)
                          : [...cur, lbl];
                        onUpdateCardDetails(card.id, { labels: next });
                      }}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: lbl.color }} />
                      <span>{lbl.name}</span>
                    </button>
                  );
                })}
              </div>
              {canEdit && onCreateProjectLabel && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = newLabelName.trim();
                    if (!trimmed) return;
                    const created: CardLabel = {
                      id: `lbl-${Date.now().toString(36)}`,
                      name: trimmed,
                      color: newLabelColor,
                    };
                    onCreateProjectLabel(created);
                    onUpdateCardDetails(card.id, {
                      labels: [...(card.labels || []), created],
                    });
                    setNewLabelName('');
                  }}
                  className="flex items-center gap-1.5 pt-1"
                >
                  <input
                    type="color"
                    value={newLabelColor}
                    onChange={(e) => setNewLabelColor(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border border-slate-200 bg-transparent"
                  />
                  <input
                    type="text"
                    value={newLabelName}
                    onChange={(e) => setNewLabelName(e.target.value)}
                    placeholder={copy.newLabelPlaceholder}
                    className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white dark:bg-indigo-600"
                  >
                    {copy.addLabelBtn}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Assignee */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {copy.assignee}
            </label>
            {customAssigneeMode && canEdit && onUpdateCardDetails ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveAssigneeName(assigneeDraft);
                }}
                className="flex gap-1.5"
              >
                <input
                  autoFocus
                  value={assigneeDraft}
                  onChange={(e) => setAssigneeDraft(e.target.value)}
                  placeholder={copy.assigneePlaceholder}
                  className="min-w-0 flex-1 rounded-lg border border-indigo-400 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none dark:border-indigo-500 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  {copy.saveBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setCustomAssigneeMode(false)}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] text-slate-500 dark:border-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </form>
            ) : (
              <select
                disabled={!canEdit || !onUpdateCardDetails}
                value={cardAssigneeName}
                onChange={(e) => {
                  if (e.target.value === '__custom__') {
                    setAssigneeDraft(cardAssigneeName);
                    setCustomAssigneeMode(true);
                    return;
                  }
                  saveAssigneeName(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {mergedAssignees.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value="__custom__">{copy.customAssignee}</option>
              </select>
            )}
          </div>

          {/* Epic */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {copy.epic}
            </label>
            <input
              list="card-epic-options"
              disabled={!canEdit || !onUpdateCardDetails}
              value={epicDraft}
              onChange={(e) => setEpicDraft(e.target.value)}
              onBlur={() => {
                const next = epicDraft.trim();
                if (next && next !== card.epic) {
                  onUpdateCardDetails?.(card.id, { epic: next });
                } else {
                  setEpicDraft(card.epic);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const next = epicDraft.trim();
                  if (next && next !== card.epic) {
                    onUpdateCardDetails?.(card.id, { epic: next });
                  }
                  e.currentTarget.blur();
                }
              }}
              placeholder={copy.epicPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <datalist id="card-epic-options">
              {availableEpics.map((ep) => (
                <option key={ep} value={ep} />
              ))}
            </datalist>
          </div>

          {/* Visibility */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {copy.visibilityTitle}
            </label>
            <select
              disabled={!canEdit}
              value={card.visibility || 'internal'}
              onChange={(event) =>
                onSetVisibility(
                  card.id,
                  event.target.value as 'internal' | 'shared' | 'confidential'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-2 text-xs font-medium text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="internal">{copy.visibilities.internal}</option>
              <option value="shared">{copy.visibilities.shared}</option>
              <option value="confidential">{copy.visibilities.confidential}</option>
            </select>
            <p className="mt-1 text-[10px] text-slate-400">{copy.visibilityHint}</p>
          </div>

          {/* Schedule & Effort */}
          {onUpdateCardDetails && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {copy.planning.title}
                </span>
                {planningSaved && (
                  <span className="text-[11px] font-semibold text-emerald-600">
                    {copy.planning.saved}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[10px] text-slate-500">
                  {copy.planning.startDate}
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={startDateInput}
                    onChange={(e) => setStartDateInput(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block text-[10px] text-slate-500">
                  {copy.planning.dueDate}
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={dueDateInput}
                    onChange={(e) => setDueDateInput(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block text-[10px] text-slate-500">
                  {copy.planning.estHours}
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    step={0.5}
                    disabled={!canEdit}
                    value={estHoursInput}
                    onChange={(e) => setEstHoursInput(e.target.value)}
                    placeholder="0"
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block text-[10px] text-slate-500">
                  {copy.planning.loggedHours}
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    step={0.5}
                    disabled={!canEdit}
                    value={loggedHoursInput}
                    onChange={(e) => setLoggedHoursInput(e.target.value)}
                    placeholder="0"
                    className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCardDetails(card.id, {
                      startDate: startDateInput || undefined,
                      dueDate: dueDateInput,
                      estimatedHours: estHoursInput ? Number(estHoursInput) : 0,
                      loggedHours: loggedHoursInput ? Number(loggedHoursInput) : 0,
                      blockedBy: blockedByList,
                    });
                    setPlanningSaved(true);
                    window.setTimeout(() => setPlanningSaved(false), 1800);
                  }}
                  className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  {copy.planning.saveBtn}
                </button>
              )}

              {Number(estHoursInput) > 0 && (
                <div>
                  <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    <span>
                      Effort: {Number(loggedHoursInput) || 0}h / {Number(estHoursInput)}h
                    </span>
                    <span>
                      {Math.min(
                        100,
                        Math.round(
                          ((Number(loggedHoursInput) || 0) / Number(estHoursInput)) * 100
                        )
                      )}
                      %
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${
                        (Number(loggedHoursInput) || 0) > Number(estHoursInput)
                          ? 'bg-rose-500'
                          : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((Number(loggedHoursInput) || 0) / Number(estHoursInput)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Milestone & Recurring Schedule */}
              <div className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Flag className="h-3.5 w-3.5 text-amber-500" />
                    {copy.milestoneToggle}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={Boolean(card.isMilestone)}
                    onChange={(e) => onUpdateCardDetails(card.id, { isMilestone: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                </label>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] text-slate-500">
                    <Repeat className="h-3 w-3" />
                    {copy.recurrenceLabel}
                  </label>
                  <select
                    disabled={!canEdit}
                    value={card.recurrence?.frequency || 'none'}
                    onChange={(e) => {
                      const freq = e.target.value as RecurrenceConfig['frequency'];
                      onUpdateCardDetails(card.id, {
                        recurrence: { frequency: freq, interval: 1 },
                      });
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="none">{copy.recurrences.none}</option>
                    <option value="daily">{copy.recurrences.daily}</option>
                    <option value="weekly">{copy.recurrences.weekly}</option>
                    <option value="monthly">{copy.recurrences.monthly}</option>
                  </select>
                </div>
              </div>

              {/* Compact Worklog Stopwatch + Session Entries */}
              {canEdit && (
                <div className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formattedTimer}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((r) => !r)}
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold ${
                          timerRunning
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                            : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        }`}
                      >
                        {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        <span>{timerRunning ? copy.timerPause : copy.timerStart}</span>
                      </button>
                      {(timerSeconds > 0 || timerRunning) && (
                        <button
                          type="button"
                          onClick={() => {
                            const elapsedSec = Math.max(60, timerSeconds);
                            const minutes = Math.max(1, Math.round(elapsedSec / 60));
                            const addedHours = Math.max(
                              0.05,
                              Number((elapsedSec / 3600).toFixed(2))
                            );
                            const totalHours = Number(
                              ((Number(loggedHoursInput) || 0) + addedHours).toFixed(2)
                            );
                            const nowMs = Date.now();
                            const entry: CardTimeEntry = {
                              id: `te-${nowMs.toString(36)}`,
                              startedAt: new Date(nowMs - elapsedSec * 1000).toISOString(),
                              endedAt: new Date(nowMs).toISOString(),
                              minutes,
                              userName: userName || 'Developer',
                              note: timerNote.trim() || undefined,
                            };
                            const nextEntries = [...(card.timeEntries || []), entry];
                            setTimerRunning(false);
                            setTimerSeconds(0);
                            setTimerNote('');
                            setLoggedHoursInput(String(totalHours));
                            onUpdateCardDetails(card.id, {
                              loggedHours: totalHours,
                              timeEntries: nextEntries,
                            });
                            setPlanningSaved(true);
                            window.setTimeout(() => setPlanningSaved(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Square className="h-2.5 w-2.5" />
                          <span>{copy.timerApply}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {(timerRunning || timerSeconds > 0) && (
                    <input
                      value={timerNote}
                      onChange={(e) => setTimerNote(e.target.value)}
                      placeholder={copy.timerNotePlaceholder}
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  )}
                  {Array.isArray(card.timeEntries) && card.timeEntries.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {copy.timeEntriesHeading} ({card.timeEntries.length})
                      </span>
                      <div className="max-h-24 space-y-1 overflow-y-auto pr-0.5">
                        {card.timeEntries.slice(-4).reverse().map((te) => (
                          <div
                            key={te.id}
                            className="flex items-center justify-between gap-2 rounded border border-slate-200/80 bg-white px-2 py-1 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <span className="truncate">
                              {te.userName}
                              {te.note ? ` · ${te.note}` : ''}
                            </span>
                            <span className="shrink-0 font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                              {te.minutes}m
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Custom Fields */}
          {onUpdateCardDetails && customFieldDefinitions.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {copy.customFieldsTitle}
              </span>
              <div className="space-y-2">
                {customFieldDefinitions.map((field) => {
                  const val = card.customFields?.[field.key] ?? '';
                  const setFieldVal = (raw: string) => {
                    const nextFields = { ...(card.customFields || {}) };
                    if (!raw) {
                      delete nextFields[field.key];
                    } else {
                      nextFields[field.key] = field.type === 'number' ? Number(raw) : raw;
                    }
                    onUpdateCardDetails(card.id, { customFields: nextFields });
                  };
                  return (
                    <label key={field.id} className="block text-[10px] text-slate-500">
                      {field.label}
                      {field.type === 'select' ? (
                        <select
                          disabled={!canEdit}
                          value={String(val)}
                          onChange={(e) => setFieldVal(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">-</option>
                          {(field.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={
                            field.type === 'number'
                              ? 'number'
                              : field.type === 'date'
                                ? 'date'
                                : field.type === 'url'
                                  ? 'url'
                                  : 'text'
                          }
                          disabled={!canEdit}
                          value={String(val)}
                          onChange={(e) => setFieldVal(e.target.value)}
                          placeholder={field.type === 'url' ? 'https://...' : field.label}
                          className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Smart Blocked-By Picker */}
          {onUpdateCardDetails && (
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {copy.planning.blockedBy}
              </span>
              {blockedByList.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {blockedByList.map((bKey) => (
                    <span
                      key={bKey}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      {bKey}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBlockedBy(blockedByList.filter((item) => item !== bKey))
                          }
                          aria-label={`Remove ${bKey}`}
                          className="text-amber-600 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] italic text-slate-400">{copy.planning.noBlockedBy}</p>
              )}

              {canEdit && dependencyOptions.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const key = e.target.value;
                    if (key) updateBlockedBy([...blockedByList, key]);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">{copy.planning.blockedByPick}</option>
                  {dependencyOptions
                    .filter(
                      (opt) =>
                        opt.cardId !== card.id &&
                        opt.key !== itemKey &&
                        !blockedByList.includes(opt.key)
                    )
                    .map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.key} · {opt.title.slice(0, 40)}
                      </option>
                    ))}
                </select>
              )}

              {canEdit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parts = manualBlockerInput
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (parts.length > 0) {
                      updateBlockedBy([...blockedByList, ...parts]);
                      setManualBlockerInput('');
                    }
                  }}
                >
                  <input
                    value={manualBlockerInput}
                    onChange={(e) => setManualBlockerInput(e.target.value)}
                    placeholder={copy.planning.blockedByPh}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </form>
              )}
            </div>
          )}

          {/* Quick Developer & Ops Links */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                const branch = buildGitBranchSlug(itemKey || card.id, card.title);
                void navigator.clipboard.writeText(branch);
                setCopiedKey('branch');
                window.setTimeout(() => setCopiedKey(''), 1800);
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
            >
              {copiedKey === 'branch' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <GitBranch className="h-3.5 w-3.5 text-indigo-500" />
              )}
              <span>{copiedKey === 'branch' ? copy.copied : copy.copyBranch}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const prompt = buildAiTaskHandoffPrompt(
                  card,
                  { columns, cards: allCards.length > 0 ? allCards : [card] },
                  projectKey || 'workspace'
                );
                void navigator.clipboard.writeText(prompt);
                setCopiedKey('ai');
                window.setTimeout(() => setCopiedKey(''), 1800);
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              {copiedKey === 'ai' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              )}
              <span>{copiedKey === 'ai' ? copy.copied : copy.copyAiPrompt}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const token = itemKey ? `[[${itemKey}]]` : `[[CARD:${card.id}]]`;
                void navigator.clipboard.writeText(token);
                setCopiedKey('embed');
                window.setTimeout(() => setCopiedKey(''), 1800);
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
            >
              {copiedKey === 'embed' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>
                {copiedKey === 'embed'
                  ? copy.copied
                  : itemKey
                    ? `[[${itemKey}]]`
                    : copy.copyEmbed}
              </span>
            </button>

            {projectKey && (
              <Link
                href={`/operations?project=${encodeURIComponent(projectKey)}&tab=qa`}
                className="flex w-full items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  {copy.openInOpsBtn}
                </span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}

            {canEdit && (
              <div className="pt-1">
                {confirmDeleteCard ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 dark:border-rose-900/60 dark:bg-rose-950/30">
                    <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                      {copy.confirmDeleteCardPrefix}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCard(card.id);
                          onClose();
                        }}
                        className="rounded bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
                      >
                        {copy.bugSection.confirmYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCard(false)}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {copy.bugSection.confirmCancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCard(true)}
                    className="flex w-full items-center gap-2 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{copy.deleteCardBtn}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </Modal>
  );
}

export function CardDetailModal(props: CardDetailModalProps) {
  const resetKey = `${props.isOpen}:${props.card?.id || ''}:${props.initialTab || 'detail'}`;
  return <CardDetailModalContent key={resetKey} {...props} />;
}
