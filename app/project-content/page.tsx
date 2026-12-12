'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  FileText,
  GitBranch,
  History,
  ListFilter,
  Loader2,
  MessageSquare,
  PanelLeft,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { DbSchemaEditor, getDbSchemaPreset } from '../../components/DbSchemaEditor';
import {
  getRaptorPresets,
  RaptorFlowchartEditor,
  raptorNodesToMermaid,
} from '../../components/RaptorFlowchartEditor';
import { ImpactSimulatorPanel } from '../../components/ImpactSimulatorPanel';
import { WordDocumentEditor, type EmbeddedCardRef } from '../../components/WordDocumentEditor';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useHydrated } from '../../hooks/useHydratedReducedMotion';
import { useLanguage, type Lang } from '../../lib/i18n';
import {
  isWorkspaceLocalMode,
  loadLocalModuleProject,
  mutateLocalModuleProject,
} from '../../lib/local-module-store';
import { isNeonConfigured, neon } from '../../lib/neon';
import type { KanbanCard } from '../../lib/types';
import { useProjectLive } from '../../lib/use-project-live';
import { generateId, getNowIso } from '../../lib/utils';

type ContentTab = 'document' | 'diagram' | 'schema' | 'git';

type DocumentRow = {
  id: string;
  title: string;
  type: string;
  status: string;
  current_version: number;
  visibility: string;
  content: string;
  updated_at?: string;
};

type DiagramRow = {
  id: string;
  title: string;
  kind: 'mermaid' | 'plantuml';
  source: string;
  version: number;
  visibility: string;
  updated_at?: string;
};

type DocVersionRow = {
  version: number;
  content: string;
  created_by: string | null;
  created_at: string;
};

type DocCommentRow = {
  id: string;
  document_id: string;
  block_hint: string | null;
  body: string;
  author_email: string;
  resolved_at: string | null;
  created_at: string;
};

function computeLineDiff(oldText: string, newText: string) {
  const oldLines = oldText.split(/\r?\n/);
  const newLines = newText.split(/\r?\n/);
  const m = oldLines.length;
  const n = newLines.length;
  if (m * n > 160_000) {
    return [
      ...oldLines.map((line) => ({ kind: 'removed' as const, line })),
      ...newLines.map((line) => ({ kind: 'added' as const, line })),
    ];
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: Array<{ kind: 'same' | 'added' | 'removed'; line: string }> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      out.push({ kind: 'same', line: oldLines[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'removed', line: oldLines[i] });
      i += 1;
    } else {
      out.push({ kind: 'added', line: newLines[j] });
      j += 1;
    }
  }
  while (i < m) out.push({ kind: 'removed', line: oldLines[i++] });
  while (j < n) out.push({ kind: 'added', line: newLines[j++] });
  return out;
}

function getDocTypeNames(
  lang: Lang
): Record<string, { label: string; role: string; starter: string }> {
  if (lang === 'en') {
    return {
      brd: {
        label: 'BRD',
        role: 'BA & PM',
        starter:
          '# Business Requirements Document\n\n## Background & Objective\n- Define the business problem and measurable outcomes.\n\n## Scope\n- [ ] Core deliverables\n- [ ] Success metrics\n',
      },
      srs: {
        label: 'SRS',
        role: 'Architect & Tech Lead',
        starter:
          '# Software Requirements Specification\n\n## System Architecture\n- Frontend, API, and relational schema boundaries.\n\n## Non-Functional Requirements\n- Target p95 latency < 200ms\n- Project-scoped RBAC authorization\n',
      },
      user_story: {
        label: 'User Story',
        role: 'PM & BA',
        starter:
          '# User Story\n\nAs a **user role**, I want **action**, so that **measurable value**.\n\n## Acceptance Criteria\n- [ ] Happy path completes cleanly\n- [ ] Clear validation error shown on invalid input\n',
      },
      test_plan: {
        label: 'Test Plan',
        role: 'QA Engineer',
        starter:
          '# QA Test Plan\n\n## Test Coverage\n- [ ] Functional & Regression\n- [ ] Security & Negative Cases\n\n## Exit Criteria\n- Zero open critical/blocker bugs\n',
      },
      adr: {
        label: 'ADR',
        role: 'Tech Lead',
        starter:
          '# Architecture Decision Record\n\n## Context\nTechnical drivers behind this architecture decision.\n\n## Decision & Consequences\nImpact on maintainability, performance, and security.\n',
      },
      runbook: {
        label: 'Runbook',
        role: 'DevOps & SRE',
        starter:
          '# Operational Runbook\n\n## Mitigation Procedure\n1. Inspect error metrics and structured logs\n2. Execute safe rollback or mitigation command\n3. Record timeline and post-mortem action items\n',
      },
    };
  }

  return {
    brd: {
      label: 'BRD',
      role: 'BA & PM',
      starter:
        '# Business Requirements Document\n\n## Latar Belakang & Tujuan\n- Menjelaskan masalah bisnis yang ingin diselesaikan.\n\n## Ruang Lingkup\n- [ ] Fitur utama\n- [ ] Kriteria keberhasilan\n',
    },
    srs: {
      label: 'SRS',
      role: 'Architect & Tech Lead',
      starter:
        '# Software Requirements Specification\n\n## Arsitektur Sistem\n- Komponen frontend, API, dan database.\n\n## Kebutuhan Non-Fungsional\n- Latensi target < 200ms\n- Otorisasi berbasis peran proyek\n',
    },
    user_story: {
      label: 'User Story',
      role: 'PM & BA',
      starter:
        '# User Story\n\nSebagai **peran pengguna**, saya ingin **melakukan aksi**, agar **mendapatkan manfaat**.\n\n## Acceptance Criteria\n- [ ] Skenario sukses berjalan\n- [ ] Pesan error tampil jelas saat validasi gagal\n',
    },
    test_plan: {
      label: 'Test Plan',
      role: 'QA Engineer',
      starter:
        '# QA Test Plan\n\n## Cakupan Pengujian\n- [ ] Functional & Regression\n- [ ] Security & Negative Cases\n\n## Kriteria Keluar (Exit Criteria)\n- Zero blocker & critical bugs\n',
    },
    adr: {
      label: 'ADR',
      role: 'Tech Lead',
      starter:
        '# Architecture Decision Record\n\n## Konteks\nAlasan teknis di balik keputusan ini.\n\n## Keputusan & Konsekuensi\nDampak ke maintainability, performa, dan keamanan.\n',
    },
    runbook: {
      label: 'Runbook',
      role: 'DevOps & SRE',
      starter:
        '# Operational Runbook\n\n## Prosedur Penanganan\n1. Periksa metrik & log error\n2. Jalankan langkah mitigasi aman\n3. Dokumentasikan post-mortem\n',
    },
  };
}

function getDefaultFlowSource(lang: Lang): string {
  return raptorNodesToMermaid(getRaptorPresets(lang).feature, lang);
}

function formatRelativeTime(iso: string | undefined, lang: Lang, hydrated: boolean): string {
  if (!iso) return lang === 'id' ? 'baru saja' : 'just now';
  if (!hydrated) return iso.slice(0, 10);
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return lang === 'id' ? 'baru saja' : 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return lang === 'id' ? `${mins}m lalu` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'id' ? `${hrs}j lalu` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === 'id' ? `${days}h lalu` : `${days}d ago`;
}

const COPY = {
  id: {
    defaultProject: 'Proyek',
    subtitle: 'Dokumen spesifikasi, diagram alur visual, skema DB (ERD), dan linimasa Git.',
    subtitleLocal: 'Dokumen spesifikasi, diagram alur visual, dan skema DB (ERD) tersimpan lokal.',
    tabDocument: 'Dokumen & Specs',
    tabDiagram: 'Diagram Alur',
    tabSchema: 'Skema DB (ERD)',
    tabGit: 'Git & Webhook',
    newDoc: 'Dokumen Baru',
    newDiagram: 'Diagram Baru',
    newSchema: 'Skema DB Baru',
    noDocs: 'Belum ada dokumen yang cocok.',
    noDiagrams: 'Belum ada diagram alur yang cocok.',
    noSchemas: 'Belum ada skema DB (ERD) tersimpan.',
    assetSearchPh: 'Cari judul aset…',
    filterAll: 'Semua',
    toggleAssets: 'Daftar Aset',
    titlePlaceholderDoc: 'Judul dokumen (mis. BRD Checkout V2)…',
    titlePlaceholderDiagram: 'Judul diagram alur (mis. Alur Validasi Pembayaran)…',
    titlePlaceholderSchema: 'Judul skema DB (mis. Skema Core Billing)…',
    propertiesBtn: 'Properti',
    templateLabel: 'Template & Peran',
    formatLabel: 'Format Sintaks',
    schemaFormatLabel: 'Format: Mermaid erDiagram',
    statusLabel: 'Tahap Persetujuan',
    visibilityLabel: 'Visibilitas',
    visInternal: 'Internal tim',
    visShared: 'Dibagikan ke stakeholder',
    visConfidential: 'Confidential',
    approvalLabels: {
      draft: 'Draft',
      review: 'Review',
      approved: 'Disetujui',
      archived: 'Arsip',
    },
    saveChanges: 'Simpan',
    createDraft: 'Buat Draft',
    errNeon: 'Neon belum dikonfigurasi.',
    errSignin: 'Silakan masuk kembali.',
    errLoadDocs: 'Gagal memuat dokumen proyek.',
    errMissingKey: 'Project key tidak ditemukan.',
    errCreate: 'Konten gagal dibuat.',
    errSave: 'Perubahan gagal disimpan.',
    noticeDraft: 'Konten disimpan sebagai draft.',
    noticeSaved: 'Perubahan berhasil disimpan.',
    gitReposTitle: 'Repositori Terhubung',
    gitReposDesc:
      'Kaitkan GitHub, GitLab, atau Bitbucket agar commit, branch, PR, dan rilis tampil di linimasa item.',
    gitWebhookTitle: 'Endpoint Webhook',
    gitWebhookDesc: 'Atur secret minimal 16 karakter yang sama pada webhook provider dan repositori di bawah.',
    copyBtn: 'Salin',
    copiedBtn: 'Tersalin',
    gitProvider: 'Provider',
    gitRepoName: 'Nama repositori',
    gitRepoPlaceholder: 'organisasi/repositori',
    gitConnect: 'Hubungkan',
    gitAutoLabel: 'Otomasi event aktif',
    gitWebhookSecret: 'Secret webhook',
    gitWebhookSecretPlaceholder: 'Secret baru untuk repositori ini',
    gitWebhookSecretReady: 'Secret sudah diatur',
    gitWebhookSecretMissing: 'Secret belum diatur',
    gitSaveWebhookSecret: 'Simpan secret',
    gitDisconnect: 'Putuskan',
    gitConfirmDisconnect: 'Konfirmasi putus?',
    gitCancel: 'Batal',
    gitEmptyRepos: 'Belum ada repositori terhubung.',
    gitTimelineTitle: 'Linimasa Aktivitas Git',
    gitTimelineDesc:
      'Event diambil dari webhook berdasarkan key item (mis. FB-123) pada pesan commit, branch, atau PR.',
    gitFilterAll: 'Semua event',
    gitRefresh: 'Muat ulang',
    gitOpenProvider: 'Buka di provider',
    gitEmptyEvents:
      'Belum ada event Git yang cocok. Pastikan webhook mengarah ke endpoint dan pesan commit menyertakan key item.',
    errGitLoad: 'Gagal memuat integrasi Git.',
    errGitMigration: 'Webhook per repositori memerlukan migration 016. Jalankan migration terlebih dahulu.',
    errGitConnect: 'Repositori gagal dihubungkan.',
    noticeGitConnect: 'Repositori berhasil dihubungkan.',
    errGitToggle: 'Pengaturan repositori gagal diubah.',
    errGitSecret: 'Secret webhook gagal disimpan.',
    errGitSecretLength: 'Secret webhook harus berisi 16 sampai 255 karakter.',
    noticeGitSecret: 'Secret webhook repositori berhasil disimpan.',
    errGitDisconnect: 'Repositori gagal diputuskan.',
    btnHistoryDiff: 'Riwayat & Diff',
    btnDocComments: 'Review',
    diffModalTitle: 'Riwayat Versi & Perbandingan (Diff)',
    diffSelectVersion: 'Bandingkan dengan versi:',
    diffRestoreBtn: 'Pulihkan ke Editor',
    diffNoVersions: 'Belum ada riwayat versi tersimpan.',
    diffComparing: (v: number) => `Versi ${v} vs Draft Editor Saat Ini`,
    commentsPanelTitle: 'Catatan Review Dokumen',
    commentsEmpty: 'Belum ada catatan review pada dokumen ini.',
    commentHintPh: 'Bagian / blok (opsional, mis. Acceptance Criteria)',
    commentBodyPh: 'Tulis masukan untuk BA/PM atau QA…',
    commentPostBtn: 'Kirim Catatan',
    commentResolve: 'Selesai',
    commentReopen: 'Buka Lagi',
    commentResolvedTag: 'Selesai ditinjau',
    noticeCardCreated: (cardTitle: string) =>
      `Kartu Kanban "${cardTitle}" berhasil dibuat dari blok dokumen.`,
    errCardCreate: 'Gagal membuat kartu Kanban dari blok dokumen.',
    errCommentSave: 'Gagal menyimpan catatan review.',
  },
  en: {
    defaultProject: 'Project',
    subtitle: 'Structured specs, visual flowcharts, DB Schema (ERD), and Git activity timelines.',
    subtitleLocal: 'Structured specs, visual flowcharts, and DB Schema (ERD) stored locally.',
    tabDocument: 'Docs & Specs',
    tabDiagram: 'Flow Diagrams',
    tabSchema: 'DB Schema (ERD)',
    tabGit: 'Git & Webhooks',
    newDoc: 'New Document',
    newDiagram: 'New Diagram',
    newSchema: 'New DB Schema',
    noDocs: 'No matching documents found.',
    noDiagrams: 'No matching flow diagrams found.',
    noSchemas: 'No database schemas saved yet.',
    assetSearchPh: 'Search asset title…',
    filterAll: 'All',
    toggleAssets: 'Assets',
    titlePlaceholderDoc: 'Document title (e.g. Checkout V2 BRD)…',
    titlePlaceholderDiagram: 'Flow diagram title (e.g. Payment Verification Flow)…',
    titlePlaceholderSchema: 'DB schema title (e.g. Core Billing ERD)…',
    propertiesBtn: 'Properties',
    templateLabel: 'Template & Role',
    formatLabel: 'Syntax Format',
    schemaFormatLabel: 'Format: Mermaid erDiagram',
    statusLabel: 'Approval Stage',
    visibilityLabel: 'Visibility',
    visInternal: 'Team internal',
    visShared: 'Shared with stakeholders',
    visConfidential: 'Confidential',
    approvalLabels: {
      draft: 'Draft',
      review: 'In Review',
      approved: 'Approved',
      archived: 'Archived',
    },
    saveChanges: 'Save',
    createDraft: 'Create Draft',
    errNeon: 'Neon is not configured.',
    errSignin: 'Please sign in again.',
    errLoadDocs: 'Failed to load project documents.',
    errMissingKey: 'Project key was not found.',
    errCreate: 'Failed to create content.',
    errSave: 'Failed to save changes.',
    noticeDraft: 'Content saved as draft.',
    noticeSaved: 'Changes saved successfully.',
    gitReposTitle: 'Connected Repositories',
    gitReposDesc:
      'Link GitHub, GitLab, or Bitbucket so commits, branches, PRs, and releases appear on item timelines.',
    gitWebhookTitle: 'Webhook Endpoint',
    gitWebhookDesc: 'Set the same secret (at least 16 characters) in the provider webhook and repository below.',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    gitProvider: 'Provider',
    gitRepoName: 'Repository name',
    gitRepoPlaceholder: 'org/repository',
    gitConnect: 'Connect',
    gitAutoLabel: 'Event automation active',
    gitWebhookSecret: 'Webhook secret',
    gitWebhookSecretPlaceholder: 'New secret for this repository',
    gitWebhookSecretReady: 'Secret is configured',
    gitWebhookSecretMissing: 'Secret is not configured',
    gitSaveWebhookSecret: 'Save secret',
    gitDisconnect: 'Disconnect',
    gitConfirmDisconnect: 'Confirm disconnect?',
    gitCancel: 'Cancel',
    gitEmptyRepos: 'No connected repositories yet.',
    gitTimelineTitle: 'Git Activity Timeline',
    gitTimelineDesc:
      'Events arrive from webhooks matching item keys (e.g. FB-123) in commits, branches, or PRs.',
    gitFilterAll: 'All events',
    gitRefresh: 'Refresh',
    gitOpenProvider: 'Open in provider',
    gitEmptyEvents:
      'No matching Git events yet. Point your webhook to the endpoint and include item keys in commits.',
    errGitLoad: 'Failed to load Git integration.',
    errGitMigration: 'Per-repository webhooks require migration 016.',
    errGitConnect: 'Failed to connect repository.',
    noticeGitConnect: 'Repository connected successfully.',
    errGitToggle: 'Failed to update repository setting.',
    errGitSecret: 'Failed to save webhook secret.',
    errGitSecretLength: 'Webhook secret must contain 16 to 255 characters.',
    noticeGitSecret: 'Repository webhook secret saved successfully.',
    errGitDisconnect: 'Failed to disconnect repository.',
    btnHistoryDiff: 'History & Diff',
    btnDocComments: 'Review',
    diffModalTitle: 'Version History & Line Diff',
    diffSelectVersion: 'Compare against version:',
    diffRestoreBtn: 'Restore to Editor',
    diffNoVersions: 'No saved versions yet.',
    diffComparing: (v: number) => `Version ${v} vs Current Editor`,
    commentsPanelTitle: 'Inline Review Comments',
    commentsEmpty: 'No review comments on this document yet.',
    commentHintPh: 'Section / block hint (optional, e.g. Acceptance Criteria)',
    commentBodyPh: 'Write feedback for BA/PM or QA…',
    commentPostBtn: 'Post Comment',
    commentResolve: 'Resolve',
    commentReopen: 'Reopen',
    commentResolvedTag: 'Resolved',
    noticeCardCreated: (cardTitle: string) =>
      `Kanban card "${cardTitle}" created from document block.`,
    errCardCreate: 'Failed to create Kanban card from block.',
    errCommentSave: 'Failed to save review comment.',
  },
} as const;

export default function ProjectContentPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const hydrated = useHydrated();
  const t = COPY[lang];
  const docTypeNames = useMemo(() => getDocTypeNames(lang), [lang]);

  const [localMode, setLocalMode] = useState(false);
  const [project, setProject] = useState('');
  const [projectName, setProjectName] = useState<string>(t.defaultProject);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramRow[]>([]);
  const [activeTab, setActiveTab] = useState<ContentTab>('document');
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('user_story');
  const [status, setStatus] = useState('draft');
  const [version, setVersion] = useState(0);
  const [visibility, setVisibility] = useState('internal');
  const [diagramKind, setDiagramKind] = useState<'mermaid' | 'plantuml'>('mermaid');
  const [source, setSource] = useState<string>(() => getDefaultFlowSource(lang));
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [versions, setVersions] = useState<DocVersionRow[]>([]);
  const [docComments, setDocComments] = useState<DocCommentRow[]>([]);
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [compareVersion, setCompareVersion] = useState<number | null>(null);
  const [showCommentsPanel, setShowCommentsPanel] = useState(false);
  const [commentHint, setCommentHint] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [boardCards, setBoardCards] = useState<EmbeddedCardRef[]>([]);
  const [impactCards, setImpactCards] = useState<KanbanCard[]>([]);
  const [impactTests, setImpactTests] = useState<Array<Record<string, unknown>>>([]);
  const [userName, setUserName] = useState('');
  const [userId, setUserId] = useState('');

  // Sidebar search, filter & compact popovers
  const [assetSearch, setAssetSearch] = useState('');
  const [assetFilter, setAssetFilter] = useState('all');
  const [showAssetsMobile, setShowAssetsMobile] = useState(false);
  const [showPropertiesPopover, setShowPropertiesPopover] = useState(false);

  const [savedBaseline, setSavedBaseline] = useState(() => ({
    title: '',
    status: 'draft',
    content: '',
    source: getDefaultFlowSource(lang),
  }));
  const [pendingLocalDraft, setPendingLocalDraft] = useState<{
    title: string;
    content: string;
    savedAt: string;
  } | null>(null);
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false);

  const isDirty =
    activeTab === 'document'
      ? title !== savedBaseline.title ||
        status !== savedBaseline.status ||
        content !== savedBaseline.content
      : activeTab === 'diagram' || activeTab === 'schema'
        ? title !== savedBaseline.title || source !== savedBaseline.source
        : false;
  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const handleLangChange = (nextLang: Lang) => {
    // Keep untouched built-in starter diagrams/schemas synced with selected language
    if (!selectedId) {
      if (activeTab === 'diagram' && source === getDefaultFlowSource(lang)) {
        const nextSrc = getDefaultFlowSource(nextLang);
        setSource(nextSrc);
        setSavedBaseline((prev) => ({ ...prev, source: nextSrc }));
      } else if (activeTab === 'schema' && source === getDbSchemaPreset('saas', lang)) {
        const nextSchema = getDbSchemaPreset('saas', nextLang);
        setSource(nextSchema);
        setSavedBaseline((prev) => ({ ...prev, source: nextSchema }));
      }
    }
    setLang(nextLang);
  };

  // Separate regular flow diagrams from database ER schemas without requiring backend changes
  const flowDiagrams = useMemo(
    () => diagrams.filter((d) => !d.source.trim().startsWith('erDiagram')),
    [diagrams]
  );
  const schemaDiagrams = useMemo(
    () => diagrams.filter((d) => d.source.trim().startsWith('erDiagram')),
    [diagrams]
  );

  const filteredSidebarItems = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    if (activeTab === 'document') {
      return documents.filter((d) => {
        if (assetFilter !== 'all' && d.status !== assetFilter && d.type !== assetFilter) {
          return false;
        }
        if (q && !d.title.toLowerCase().includes(q) && !d.type.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
    }
    if (activeTab === 'diagram') {
      return flowDiagrams.filter((d) => {
        if (assetFilter !== 'all' && d.kind !== assetFilter) return false;
        if (q && !d.title.toLowerCase().includes(q)) return false;
        return true;
      });
    }
    if (activeTab === 'schema') {
      return schemaDiagrams.filter((d) => {
        if (q && !d.title.toLowerCase().includes(q)) return false;
        return true;
      });
    }
    return [];
  }, [activeTab, assetFilter, assetSearch, documents, flowDiagrams, schemaDiagrams]);

  const token = useCallback(async () => {
    if (!neon) throw new Error(t.errNeon);
    const {
      data: { session },
    } = await neon.auth.getSession();
    if (!session) {
      router.replace('/login');
      throw new Error(t.errSignin);
    }
    return neon.auth.getJWTToken(false);
  }, [router, t.errNeon, t.errSignin]);

  const loadDocMeta = useCallback(
    async (key: string, docId: string) => {
      if (!key || !docId) {
        setVersions([]);
        setDocComments([]);
        return;
      }
      if (isWorkspaceLocalMode()) {
        try {
          const { extra } = await loadLocalModuleProject(key);
          const vList = Array.isArray(extra.docVersions?.[docId])
            ? ([...(extra.docVersions[docId] as DocVersionRow[])].sort(
                (a, b) => Number(b.version) - Number(a.version)
              ))
            : [];
          setVersions(vList);
          setCompareVersion(vList[1]?.version ?? vList[0]?.version ?? null);
          const comments = (extra.docComments as DocCommentRow[])
            .filter((c) => c.document_id === docId)
            .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
          setDocComments(comments);
        } catch {
          // ignore local metadata read error
        }
        return;
      }
      try {
        const res = await fetch(
          `/api/project-content?project=${encodeURIComponent(key)}&docId=${encodeURIComponent(docId)}`,
          { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' }
        );
        if (!res.ok) return;
        const body = await res.json();
        const vList = Array.isArray(body.versions) ? (body.versions as DocVersionRow[]) : [];
        setVersions(vList);
        setCompareVersion(vList[1]?.version ?? vList[0]?.version ?? null);
        setDocComments(Array.isArray(body.docComments) ? (body.docComments as DocCommentRow[]) : []);
      } catch {
        // Ignore transient metadata errors
      }
    },
    [token]
  );

  const initialDocParamRef = useRef<string>('');
  const selectDocumentRef = useRef<((doc: DocumentRow) => void) | null>(null);
  const selectDiagramRef = useRef<((diag: DiagramRow) => void) | null>(null);

  const syncUrlParams = useCallback((nextTab: ContentTab, docId?: string) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextTab);
      if (docId) url.searchParams.set('doc', docId);
      else url.searchParams.delete('doc');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const load = useCallback(
    async (key: string) => {
      if (isWorkspaceLocalMode()) {
        try {
          const { project: localProj, extra } = await loadLocalModuleProject(key);
          const docs = extra.documents as DocumentRow[];
          const diags = extra.diagrams as DiagramRow[];
          setProjectName(localProj.name || key);
          setDocuments(docs);
          setDiagrams(diags);
          setError('');
          if (initialDocParamRef.current) {
            const targetId = initialDocParamRef.current;
            initialDocParamRef.current = '';
            const matchedDoc = docs.find((d) => d.id === targetId);
            const matchedDiag = diags.find((d) => d.id === targetId);
            if (matchedDoc && selectDocumentRef.current) {
              selectDocumentRef.current(matchedDoc);
            } else if (matchedDiag && selectDiagramRef.current) {
              selectDiagramRef.current(matchedDiag);
            }
          }
          const cols = Array.isArray(localProj.data?.columns) ? localProj.data.columns : [];
          const colNames = new Map<string, string>(
            cols.map((c) => [c.id, c.name || c.id])
          );
          const rawCards = Array.isArray(localProj.data?.cards) ? localProj.data.cards : [];
          setImpactCards(rawCards);
          setImpactTests(Array.isArray(extra.testCases) ? extra.testCases : []);
          setBoardCards(
            rawCards.map((c) => ({
              id: c.id,
              title: c.title,
              columnName: colNames.get(c.columnId) || c.columnId,
              priority: c.priority,
              assigneeName: c.assignee?.name,
            }))
          );
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : t.errLoadDocs);
        } finally {
          setLoading(false);
        }
        return;
      }
      if (!isNeonConfigured) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      try {
        const auth = `Bearer ${await token()}`;
        const [response, boardResponse] = await Promise.all([
          fetch(`/api/project-content?project=${encodeURIComponent(key)}`, {
            headers: { Authorization: auth },
            cache: 'no-store',
          }),
          fetch(`/api/board?project=${encodeURIComponent(key)}`, {
            headers: { Authorization: auth },
            cache: 'no-store',
          }).catch(() => null),
        ]);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t.errLoadDocs);
        setProjectName(result.project.name);
        setDocuments(result.documents);
        setDiagrams(result.diagrams);
        if (initialDocParamRef.current) {
          const targetId = initialDocParamRef.current;
          initialDocParamRef.current = '';
          const matchedDoc = Array.isArray(result.documents)
            ? (result.documents as DocumentRow[]).find((d) => d.id === targetId)
            : undefined;
          const matchedDiag = Array.isArray(result.diagrams)
            ? (result.diagrams as DiagramRow[]).find((d) => d.id === targetId)
            : undefined;
          if (matchedDoc && selectDocumentRef.current) {
            selectDocumentRef.current(matchedDoc);
          } else if (matchedDiag && selectDiagramRef.current) {
            selectDiagramRef.current(matchedDiag);
          }
        }
        if (boardResponse && boardResponse.ok) {
          const boardJson = await boardResponse.json();
          const cols = Array.isArray(boardJson.project?.data?.columns) ? boardJson.project.data.columns : [];
          const colNames = new Map<string, string>(
            cols.map((c: { id: string; name: string }) => [c.id, c.name])
          );
          const rawCards = Array.isArray(boardJson.project?.data?.cards) ? boardJson.project.data.cards : [];
          setImpactCards(rawCards as KanbanCard[]);
          setBoardCards(
            rawCards.map(
              (c: {
                id: string;
                title: string;
                columnId: string;
                priority?: string;
                assignee?: { name?: string };
              }) => ({
                id: c.id,
                title: c.title,
                columnName: colNames.get(c.columnId) || c.columnId,
                priority: c.priority,
                assigneeName: c.assignee?.name,
              })
            )
          );
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoadDocs);
      } finally {
        setLoading(false);
      }
    },
    [token, t.errLoadDocs, t.errNeon]
  );

  useEffect(() => {
    const syncMode = () => {
      const isLoc = isWorkspaceLocalMode();
      setLocalMode(isLoc);
      if (isLoc) {
        setActiveTab((prev) => (prev === 'git' ? 'document' : prev));
      }
    };
    syncMode();
    window.addEventListener('flowboard:connection-mode-changed', syncMode);
    window.addEventListener('storage', syncMode);
    return () => {
      window.removeEventListener('flowboard:connection-mode-changed', syncMode);
      window.removeEventListener('storage', syncMode);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isLoc = isWorkspaceLocalMode();
    const key = params.get('project') || (isLoc ? 'local-workspace' : '');
    const tabParam = params.get('tab');
    const docParam = params.get('doc') || '';
    initialDocParamRef.current = docParam;
    const projectTimer = window.setTimeout(() => {
      setLocalMode(isLoc);
      setProject(key);
      if (
        tabParam === 'document' ||
        tabParam === 'diagram' ||
        tabParam === 'schema' ||
        (tabParam === 'git' && !isLoc)
      ) {
        setActiveTab(tabParam);
        if (tabParam === 'schema') {
          const defaultEr = getDbSchemaPreset('saas', lang);
          setSource(defaultEr);
          setSavedBaseline((prev) => ({ ...prev, source: defaultEr }));
        }
      } else if (tabParam === 'git' && isLoc) {
        setActiveTab('document');
      }
      if (!key) {
        setError(t.errMissingKey);
        setLoading(false);
      } else {
        if (!isLoc && neon) {
          void neon.auth.getSession().then(({ data }) => {
            if (data.session?.user) {
              setUserId(data.session.user.id);
              setUserName(data.session.user.email?.split('@')[0] || data.session.user.email || '');
            }
          });
        }
        void load(key);
      }
    }, 0);
    return () => window.clearTimeout(projectTimer);
  }, [load, t.errMissingKey, lang]);

  const { peers: livePeers, connected: liveConnected } = useProjectLive({
    projectKey: project,
    activeView: 'docs',
    activeTargetId: selectedId,
    userName,
    enabled: !localMode && Boolean(project) && isNeonConfigured && Boolean(neon),
    getToken: async () => {
      try {
        return await token();
      } catch {
        return null;
      }
    },
    onDocUpdated: () => {
      if (!isDirtyRef.current) {
        void load(project);
      } else {
        setRemoteUpdatePending(true);
      }
    },
  });

  const activeTeammates = livePeers.filter((peer) => peer.userId !== userId);

  const draftStorageKey = useMemo(
    () => (project ? `flowboard:docDraft:${project}:${selectedId || 'new'}` : ''),
    [project, selectedId]
  );

  useEffect(() => {
    if (!draftStorageKey || activeTab !== 'document') return;
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({ title, content, savedAt: new Date().toISOString() })
        );
      } catch {
        // ignore storage quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draftStorageKey, activeTab, isDirty, title, content]);

  const selectDocument = (document: DocumentRow) => {
    const docContent = document.content || '';
    setActiveTab('document');
    setSelectedId(document.id);
    syncUrlParams('document', document.id);
    setTitle(document.title);
    setDocType(document.type);
    setStatus(document.status);
    setVersion(Number(document.current_version));
    setVisibility(document.visibility);
    setContent(docContent);
    setSavedBaseline({
      title: document.title,
      status: document.status,
      content: docContent,
      source: getDefaultFlowSource(lang),
    });
    setShowPropertiesPopover(false);
    setShowAssetsMobile(false);
    setRemoteUpdatePending(false);
    setNotice('');
    setError('');
    try {
      const raw = project
        ? window.localStorage.getItem(`flowboard:docDraft:${project}:${document.id}`)
        : null;
      if (raw) {
        const parsed = JSON.parse(raw) as { title?: string; content?: string; savedAt?: string };
        if (parsed && typeof parsed.content === 'string' && parsed.content !== docContent) {
          setPendingLocalDraft({
            title: parsed.title || document.title,
            content: parsed.content,
            savedAt: parsed.savedAt || '',
          });
        } else {
          setPendingLocalDraft(null);
        }
      } else {
        setPendingLocalDraft(null);
      }
    } catch {
      setPendingLocalDraft(null);
    }
    void loadDocMeta(project, document.id);
  };

  const selectDiagram = (diagram: DiagramRow) => {
    const isErSchema = diagram.source.trim().startsWith('erDiagram');
    const targetTab: ContentTab = isErSchema ? 'schema' : 'diagram';
    setActiveTab(targetTab);
    setSelectedId(diagram.id);
    syncUrlParams(targetTab, diagram.id);
    setTitle(diagram.title);
    setDiagramKind(diagram.kind);
    setVersion(Number(diagram.version));
    setVisibility(diagram.visibility);
    setSource(diagram.source);
    setSavedBaseline({
      title: diagram.title,
      status: 'draft',
      content: '',
      source: diagram.source,
    });
    setShowPropertiesPopover(false);
    setShowAssetsMobile(false);
    setPendingLocalDraft(null);
    setRemoteUpdatePending(false);
    setVersions([]);
    setDocComments([]);
    setNotice('');
    setError('');
  };

  useEffect(() => {
    selectDocumentRef.current = selectDocument;
    selectDiagramRef.current = selectDiagram;
  });

  const switchMainTab = (nextTab: ContentTab) => {
    setActiveTab(nextTab);
    setSelectedId('');
    setTitle('');
    setAssetFilter('all');
    setAssetSearch('');
    setShowPropertiesPopover(false);
    setError('');
    setNotice('');
    if (nextTab === 'document') {
      setContent('');
      setStatus('draft');
      setSavedBaseline({
        title: '',
        status: 'draft',
        content: '',
        source: getDefaultFlowSource(lang),
      });
    } else if (nextTab === 'diagram') {
      const flowSrc = getDefaultFlowSource(lang);
      setDiagramKind('mermaid');
      setSource(flowSrc);
      setSavedBaseline({ title: '', status: 'draft', content: '', source: flowSrc });
    } else if (nextTab === 'schema') {
      const erSrc = getDbSchemaPreset('saas', lang);
      setDiagramKind('mermaid');
      setSource(erSrc);
      setSavedBaseline({ title: '', status: 'draft', content: '', source: erSrc });
    }
    syncUrlParams(nextTab);
  };

  const startNewAsset = () => {
    setSelectedId('');
    setTitle('');
    setShowPropertiesPopover(false);
    setShowAssetsMobile(false);
    setNotice('');
    setError('');
    if (activeTab === 'document') {
      setContent('');
      setStatus('draft');
      setSavedBaseline({
        title: '',
        status: 'draft',
        content: '',
        source: getDefaultFlowSource(lang),
      });
    } else if (activeTab === 'schema') {
      const erSrc = getDbSchemaPreset('saas', lang);
      setDiagramKind('mermaid');
      setSource(erSrc);
      setSavedBaseline({ title: '', status: 'draft', content: '', source: erSrc });
    } else {
      const flowSrc = getDefaultFlowSource(lang);
      setDiagramKind('mermaid');
      setSource(flowSrc);
      setSavedBaseline({ title: '', status: 'draft', content: '', source: flowSrc });
    }
  };

  const diffRows = useMemo(() => {
    const target = versions.find((v) => v.version === compareVersion);
    if (!target) return [];
    return computeLineDiff(target.content || '', content || '');
  }, [versions, compareVersion, content]);

  const postDocComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !commentBody.trim()) return;
    setCommentBusy(true);
    setError('');
    try {
      if (isWorkspaceLocalMode()) {
        const newComment: DocCommentRow = {
          id: generateId('dc'),
          document_id: selectedId,
          block_hint: commentHint.trim() || null,
          body: commentBody.trim(),
          author_email: userName || 'Local Member',
          resolved_at: null,
          created_at: getNowIso(),
        };
        await mutateLocalModuleProject(project, (_cur, extra) => ({
          extra: {
            ...extra,
            docComments: [newComment, ...(extra.docComments as DocCommentRow[])],
          },
        }));
        setCommentHint('');
        setCommentBody('');
        await loadDocMeta(project, selectedId);
        return;
      }
      const res = await fetch('/api/project-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify({
          project,
          kind: 'doc_comment',
          title: title || 'Document',
          documentId: selectedId,
          blockHint: commentHint,
          commentBody,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errCommentSave);
      setCommentHint('');
      setCommentBody('');
      await loadDocMeta(project, selectedId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errCommentSave);
    } finally {
      setCommentBusy(false);
    }
  };

  const toggleDocCommentResolved = async (commentId: string, resolved: boolean) => {
    setCommentBusy(true);
    setError('');
    try {
      if (isWorkspaceLocalMode()) {
        await mutateLocalModuleProject(project, (_cur, extra) => ({
          extra: {
            ...extra,
            docComments: (extra.docComments as DocCommentRow[]).map((c) =>
              c.id === commentId ? { ...c, resolved_at: resolved ? getNowIso() : null } : c
            ),
          },
        }));
        await loadDocMeta(project, selectedId);
        return;
      }
      const res = await fetch('/api/project-content', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify({
          project,
          kind: 'doc_comment_resolve',
          id: commentId,
          resolved,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t.errCommentSave);
      await loadDocMeta(project, selectedId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errCommentSave);
    } finally {
      setCommentBusy(false);
    }
  };

  const convertBlockToCard = async (blockText: string) => {
    const cleanTitle =
      blockText.replace(/^[-*#\d.\[\]x ]+/i, '').trim().slice(0, 140) || blockText.slice(0, 140);
    if (!cleanTitle || !project) return;
    setError('');
    setNotice('');
    try {
      if (isWorkspaceLocalMode()) {
        await mutateLocalModuleProject(project, (cur) => {
          const cols = cur.data.columns || [];
          const targetColId = cols[0]?.id || 'backlog';
          const now = getNowIso();
          const newCard = {
            id: generateId('card'),
            columnId: targetColId,
            title: cleanTitle,
            description: `Dibuat dari dokumen "${title || docType}":\n${blockText}`,
            workType: 'task' as const,
            labels: [],
            epic: title || docTypeNames[docType]?.label || 'Docs',
            priority: 'medium' as const,
            assignee: { name: 'Team', initials: 'TM' },
            checklist: [],
            createdAt: now,
            updatedAt: now,
          };
          return {
            project: {
              ...cur,
              data: {
                ...cur.data,
                cards: [newCard, ...cur.data.cards],
              },
            },
          };
        });
        setNotice(t.noticeCardCreated(cleanTitle));
        await load(project);
        return;
      }
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await token()}`,
      };
      const boardRes = await fetch(`/api/board?project=${encodeURIComponent(project)}`, {
        headers: { Authorization: authHeaders.Authorization },
        cache: 'no-store',
      });
      const boardJson = await boardRes.json();
      if (!boardRes.ok || !boardJson.project) throw new Error(boardJson.error || t.errCardCreate);
      const boardData = boardJson.project.data || {};
      const cols = Array.isArray(boardData.columns) ? boardData.columns : [];
      const existingCards = Array.isArray(boardData.cards) ? boardData.cards : [];
      const targetColId = cols[0]?.id || 'backlog';
      const newCardId = generateId('card');
      const newCard = {
        id: newCardId,
        columnId: targetColId,
        title: cleanTitle,
        description: `Dibuat dari dokumen "${title || docType}":\n${blockText}`,
        epic: title || docTypeNames[docType]?.label || 'Docs',
        priority: 'medium',
        assignee: { name: 'Team', initials: 'TM' },
        dueDate: '',
        checklist: [],
        createdAt: getNowIso(),
        updatedAt: getNowIso(),
        visibility: visibility === 'shared' || visibility === 'confidential' ? visibility : 'internal',
      };
      const putRes = await fetch(`/api/board?project=${encodeURIComponent(project)}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          data: {
            ...boardData,
            cards: [newCard, ...existingCards],
          },
          expectedRevision: boardJson.project.revision,
          changedCardIds: [newCardId],
          baseItemRevisions: boardJson.project.itemRevisions || {},
        }),
      });
      const putJson = await putRes.json();
      if (!putRes.ok) throw new Error(putJson.error || t.errCardCreate);
      setNotice(t.noticeCardCreated(cleanTitle));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errCardCreate);
    }
  };

  const create = async () => {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (isWorkspaceLocalMode()) {
        const now = getNowIso();
        let createdDoc: DocumentRow | null = null;
        let createdDiag: DiagramRow | null = null;
        await mutateLocalModuleProject(project, (_cur, extra) => {
          if (activeTab === 'document') {
            createdDoc = {
              id: generateId('doc'),
              title: title || 'New document',
              type: docType,
              status: 'draft',
              current_version: 1,
              visibility,
              content,
              updated_at: now,
            };
            const initialVer: DocVersionRow = {
              version: 1,
              content,
              created_by: userName || 'Local Member',
              created_at: now,
            };
            return {
              extra: {
                ...extra,
                documents: [createdDoc, ...(extra.documents as DocumentRow[])],
                docVersions: {
                  ...extra.docVersions,
                  [createdDoc.id]: [initialVer],
                },
              },
            };
          }
          createdDiag = {
            id: generateId('diag'),
            title: title || (activeTab === 'schema' ? 'New DB Schema' : 'New diagram'),
            kind: activeTab === 'schema' ? 'mermaid' : diagramKind,
            source,
            version: 1,
            visibility,
            updated_at: now,
          };
          return {
            extra: {
              ...extra,
              diagrams: [createdDiag, ...(extra.diagrams as DiagramRow[])],
            },
          };
        });
        setNotice(t.noticeDraft);
        if (draftStorageKey) {
          try {
            window.localStorage.removeItem(draftStorageKey);
          } catch {
            // ignore
          }
        }
        setPendingLocalDraft(null);
        await load(project);
        if (createdDoc) selectDocument(createdDoc);
        if (createdDiag) selectDiagram(createdDiag);
        return;
      }

      const body =
        activeTab === 'document'
          ? {
              project,
              kind: 'document',
              title: title || 'New document',
              type: docType,
              status: 'draft',
              visibility,
              content,
            }
          : {
              project,
              kind: 'diagram',
              title: title || (activeTab === 'schema' ? 'New DB Schema' : 'New diagram'),
              diagramKind: activeTab === 'schema' ? 'mermaid' : diagramKind,
              visibility,
              source,
            };
      const response = await fetch('/api/project-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errCreate);
      setSelectedId(result.document?.id || result.diagram?.id);
      setNotice(t.noticeDraft);
      if (draftStorageKey) {
        try {
          window.localStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
      }
      setPendingLocalDraft(null);
      await load(project);
      if (result.document) selectDocument(result.document);
      if (result.diagram) selectDiagram(result.diagram);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errCreate);
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!selectedId || !title.trim() || saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (isWorkspaceLocalMode()) {
        const now = getNowIso();
        let nextDocVersion = version + 1;
        let nextDiagVersion = version + 1;
        await mutateLocalModuleProject(project, (_cur, extra) => {
          if (activeTab === 'document') {
            const existingDocs = extra.documents as DocumentRow[];
            const currentDoc = existingDocs.find((d) => d.id === selectedId);
            nextDocVersion = Number(currentDoc?.current_version || version || 1) + 1;
            const prevVersions = Array.isArray(extra.docVersions?.[selectedId])
              ? (extra.docVersions[selectedId] as DocVersionRow[])
              : [];
            const nextVerRow: DocVersionRow = {
              version: nextDocVersion,
              content,
              created_by: userName || 'Local Member',
              created_at: now,
            };
            return {
              extra: {
                ...extra,
                documents: existingDocs.map((d) =>
                  d.id === selectedId
                    ? { ...d, title, status, content, current_version: nextDocVersion, updated_at: now }
                    : d
                ),
                docVersions: {
                  ...extra.docVersions,
                  [selectedId]: [nextVerRow, ...prevVersions].slice(0, 30),
                },
              },
            };
          }
          const existingDiags = extra.diagrams as DiagramRow[];
          const currentDiag = existingDiags.find((d) => d.id === selectedId);
          nextDiagVersion = Number(currentDiag?.version || version || 1) + 1;
          return {
            extra: {
              ...extra,
              diagrams: existingDiags.map((d) =>
                d.id === selectedId
                  ? { ...d, title, source, version: nextDiagVersion, updated_at: now }
                  : d
              ),
            },
          };
        });
        setNotice(t.noticeSaved);
        setRemoteUpdatePending(false);
        setPendingLocalDraft(null);
        if (draftStorageKey) {
          try {
            window.localStorage.removeItem(draftStorageKey);
          } catch {
            // ignore
          }
        }
        if (activeTab === 'document') {
          setVersion(nextDocVersion);
          setSavedBaseline({ title, status, content, source: getDefaultFlowSource(lang) });
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === selectedId
                ? { ...d, title, status, current_version: nextDocVersion, content, updated_at: now }
                : d
            )
          );
          void loadDocMeta(project, selectedId);
        } else {
          setVersion(nextDiagVersion);
          setSavedBaseline({ title, status: 'draft', content: '', source });
          setDiagrams((prev) =>
            prev.map((d) =>
              d.id === selectedId ? { ...d, title, source, version: nextDiagVersion, updated_at: now } : d
            )
          );
        }
        return;
      }

      const body =
        activeTab === 'document'
          ? {
              project,
              kind: 'document',
              id: selectedId,
              title,
              content,
              status,
              expectedVersion: version,
            }
          : {
              project,
              kind: 'diagram',
              id: selectedId,
              title,
              source,
              expectedVersion: version,
            };
      const response = await fetch('/api/project-content', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errSave);
      setNotice(t.noticeSaved);
      setRemoteUpdatePending(false);
      setPendingLocalDraft(null);
      if (draftStorageKey) {
        try {
          window.localStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
      }
      if (result.document) {
        const nextVer = Number(result.document.current_version);
        setVersion(nextVer);
        setSavedBaseline({
          title,
          status,
          content,
          source: getDefaultFlowSource(lang),
        });
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === result.document.id
              ? {
                  ...d,
                  title,
                  status,
                  current_version: nextVer,
                  content,
                  updated_at: result.document.updated_at || new Date().toISOString(),
                }
              : d
          )
        );
        void loadDocMeta(project, result.document.id);
      }
      if (result.diagram) {
        const nextVer = Number(result.diagram.version);
        setVersion(nextVer);
        setSavedBaseline({
          title,
          status: 'draft',
          content: '',
          source,
        });
        setDiagrams((prev) =>
          prev.map((d) =>
            d.id === result.diagram.id
              ? {
                  ...d,
                  title,
                  source,
                  version: nextVer,
                  updated_at: result.diagram.updated_at || new Date().toISOString(),
                }
              : d
          )
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        if (activeTab === 'git') return;
        event.preventDefault();
        if (title.trim() && !saving) {
          void (selectedId ? save() : create());
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const topbarSection = activeTab === 'diagram' || activeTab === 'schema' ? 'diagrams' : 'content';

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection={topbarSection}
        project={project}
        projectName={projectName}
        lang={lang}
        onChangeLang={handleLangChange}
        rightExtra={
          activeTeammates.length > 0 ? (
            <span
              title={activeTeammates.map((p) => `${p.userName || 'Rekan'} (${p.activeView})`).join(', ')}
              className="hidden items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-700 sm:inline-flex dark:text-emerald-300"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <Users className="h-3 w-3" />
              <span>{activeTeammates.length + 1} online</span>
            </span>
          ) : null
        }
      />

      <section className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        {/* Compact Workspace Header + Module Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              {projectName}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {localMode ? t.subtitleLocal : t.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'git' && (
              <button
                type="button"
                onClick={() => setShowAssetsMobile((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <PanelLeft className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>
                  {t.toggleAssets} ({filteredSidebarItems.length})
                </span>
              </button>
            )}

            <nav
              aria-label="Content workspace modules"
              className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
            >
              {(
                [
                  ['document', t.tabDocument, FileText, documents.length],
                  ['diagram', t.tabDiagram, Workflow, flowDiagrams.length],
                  ['schema', t.tabSchema, Database, schemaDiagrams.length],
                  ...(!localMode ? ([['git', t.tabGit, GitBranch, null]] as const) : []),
                ] as const
              ).map(([tabId, label, Icon, count]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => switchMainTab(tabId)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === tabId
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>{label}</span>
                  {count !== null && (
                    <span className="font-mono text-[10px] tabular-nums text-slate-400">
                      {count}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>

        {activeTab === 'git' && !localMode ? (
          <GitTimeline project={project} token={token} lang={lang} />
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-[272px_1fr]">
            {/* Asset Browser Sidebar with Search, Filter & Compact Metadata */}
            <aside
              className={`${
                showAssetsMobile ? 'block' : 'hidden lg:block'
              } rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]`}
            >
              <button
                type="button"
                onClick={startNewAsset}
                className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {activeTab === 'document'
                    ? t.newDoc
                    : activeTab === 'schema'
                      ? t.newSchema
                      : t.newDiagram}
                </span>
              </button>

              <div className="mt-2.5 flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder={t.assetSearchPh}
                    className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-7 pr-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                {activeTab !== 'schema' && (
                  <div className="relative shrink-0">
                    <ListFilter className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-slate-400" />
                    <select
                      aria-label={t.filterAll}
                      value={assetFilter}
                      onChange={(e) => setAssetFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-6 pr-2 text-[11px] font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="all">{t.filterAll}</option>
                      {activeTab === 'document' ? (
                        <>
                          <option value="draft">{t.approvalLabels.draft}</option>
                          <option value="review">{t.approvalLabels.review}</option>
                          <option value="approved">{t.approvalLabels.approved}</option>
                          <option value="archived">{t.approvalLabels.archived}</option>
                        </>
                      ) : (
                        <>
                          <option value="mermaid">Mermaid</option>
                          <option value="plantuml">PlantUML</option>
                        </>
                      )}
                    </select>
                  </div>
                )}
              </div>

              {loading ? (
                <div className="p-8 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                </div>
              ) : (
                <ul className="mt-3 max-h-[calc(100vh-300px)] space-y-1 overflow-y-auto pr-0.5">
                  {filteredSidebarItems.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() =>
                          activeTab === 'document'
                            ? selectDocument(entry as DocumentRow)
                            : selectDiagram(entry as DiagramRow)
                        }
                        className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                          selectedId === entry.id
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="block truncate text-xs font-semibold">{entry.title}</span>
                        <span className="mt-0.5 block truncate font-mono text-[10px] tabular-nums text-slate-400">
                          {activeTab === 'document'
                            ? `${
                                docTypeNames[(entry as DocumentRow).type]?.label ||
                                (entry as DocumentRow).type
                              } · ${
                                t.approvalLabels[
                                  (entry as DocumentRow).status as keyof typeof t.approvalLabels
                                ] || (entry as DocumentRow).status
                              } · v${(entry as DocumentRow).current_version} · ${formatRelativeTime(
                                entry.updated_at,
                                lang,
                                hydrated
                              )}`
                            : `${
                                activeTab === 'schema' ? 'erDiagram' : (entry as DiagramRow).kind
                              } · v${(entry as DiagramRow).version} · ${formatRelativeTime(
                                entry.updated_at,
                                lang,
                                hydrated
                              )}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {!loading && filteredSidebarItems.length === 0 && (
                <p className="px-3 py-8 text-center text-xs text-slate-400">
                  {activeTab === 'document'
                    ? t.noDocs
                    : activeTab === 'schema'
                      ? t.noSchemas
                      : t.noDiagrams}
                </p>
              )}
            </aside>

            {/* Primary Spacious Editor Surface */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
              {/* Single-Row Asset Command Bar */}
              <div className="relative flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={180}
                  aria-label="Title"
                  placeholder={
                    activeTab === 'document'
                      ? t.titlePlaceholderDoc
                      : activeTab === 'schema'
                        ? t.titlePlaceholderSchema
                        : t.titlePlaceholderDiagram
                  }
                  className="min-w-[200px] flex-1 rounded-lg border border-slate-200/80 bg-[#F8F9FB] px-3 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-950"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  {activeTab === 'document' && (
                    <select
                      disabled={Boolean(selectedId)}
                      aria-label={t.templateLabel}
                      value={docType}
                      onChange={(event) => setDocType(event.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {Object.entries(docTypeNames).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label} · {meta.role}
                        </option>
                      ))}
                    </select>
                  )}

                  {activeTab === 'diagram' && (
                    <select
                      disabled={Boolean(selectedId)}
                      aria-label={t.formatLabel}
                      value={diagramKind}
                      onChange={(event) =>
                        setDiagramKind(event.target.value as 'mermaid' | 'plantuml')
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="mermaid">Mermaid (RAPTOR 2-Way)</option>
                      <option value="plantuml">PlantUML (Code)</option>
                    </select>
                  )}

                  {activeTab === 'schema' && (
                    <span className="hidden sm:inline font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.schemaFormatLabel}
                    </span>
                  )}

                  {/* Popover for Properties (Visibility + Approval Stage) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowPropertiesPopover((v) => !v)}
                      aria-expanded={showPropertiesPopover}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                      <span>{t.propertiesBtn}</span>
                      <ChevronDown className="h-3 w-3 text-slate-400" />
                    </button>

                    {showPropertiesPopover && (
                      <div className="absolute right-0 top-10 z-30 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        {activeTab === 'document' && (
                          <div>
                            <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {t.statusLabel}
                            </span>
                            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] p-1 dark:border-slate-700 dark:bg-slate-950">
                              {(['draft', 'review', 'approved', 'archived'] as const).map((step) => (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() => setStatus(step)}
                                  className={`rounded-md py-1 text-[11px] font-semibold transition-colors ${
                                    status === step
                                      ? 'bg-indigo-600 text-white'
                                      : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                                  }`}
                                >
                                  {t.approvalLabels[step]}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {t.visibilityLabel}
                          <select
                            disabled={Boolean(selectedId)}
                            value={visibility}
                            onChange={(event) => setVisibility(event.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            <option value="internal">{t.visInternal}</option>
                            <option value="shared">{t.visShared}</option>
                            <option value="confidential">{t.visConfidential}</option>
                          </select>
                        </label>
                      </div>
                    )}
                  </div>

                  {activeTab === 'document' && selectedId && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDiffModal(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span className="hidden sm:inline">{t.btnHistoryDiff}</span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {versions.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCommentsPanel((open) => !open)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          showCommentsPanel
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span className="hidden sm:inline">{t.btnDocComments}</span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {docComments.filter((c) => !c.resolved_at).length}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={saving || !title.trim()}
                    onClick={() => void (selectedId ? save() : create())}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>{selectedId ? t.saveChanges : t.createDraft}</span>
                  </button>
                </div>
              </div>

              {activeTab === 'document' && selectedId && showCommentsPanel && (
                <div className="mt-3 rounded-xl border border-indigo-200/80 bg-[#F8F9FB] p-3.5 dark:border-indigo-900/60 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      {t.commentsPanelTitle}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowCommentsPanel(false)}
                      className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => void postDocComment(e)}
                    className="mt-2.5 grid gap-2 sm:grid-cols-[190px_1fr_auto]"
                  >
                    <input
                      value={commentHint}
                      onChange={(e) => setCommentHint(e.target.value)}
                      maxLength={120}
                      placeholder={t.commentHintPh}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      required
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      maxLength={3000}
                      placeholder={t.commentBodyPh}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={commentBusy || !commentBody.trim()}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {t.commentPostBtn}
                    </button>
                  </form>

                  <ul className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
                    {docComments.map((c) => (
                      <li
                        key={c.id}
                        className={`rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#111827] ${
                          c.resolved_at ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {c.author_email}
                            </span>
                            {c.block_hint && (
                              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                · {c.block_hint}
                              </span>
                            )}
                            {c.resolved_at && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                · {t.commentResolvedTag}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={commentBusy}
                            onClick={() => void toggleDocCommentResolved(c.id, !c.resolved_at)}
                            className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {c.resolved_at ? t.commentReopen : t.commentResolve}
                          </button>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                          {c.body}
                        </p>
                      </li>
                    ))}
                    {docComments.length === 0 && (
                      <li className="py-2 text-center text-xs text-slate-400">{t.commentsEmpty}</li>
                    )}
                  </ul>
                </div>
              )}

              {pendingLocalDraft && activeTab === 'document' && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>
                    {lang === 'id'
                      ? 'Ditemukan draft lokal yang belum disimpan ke server.'
                      : 'An unsaved local draft was found for this document.'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(pendingLocalDraft.title);
                        setContent(pendingLocalDraft.content);
                        setPendingLocalDraft(null);
                      }}
                      className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                    >
                      {lang === 'id' ? 'Pulihkan Draft' : 'Restore Draft'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingLocalDraft(null);
                        if (draftStorageKey) {
                          try {
                            window.localStorage.removeItem(draftStorageKey);
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                    >
                      {lang === 'id' ? 'Abaikan' : 'Dismiss'}
                    </button>
                  </div>
                </div>
              )}

              {remoteUpdatePending && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
                  <span>
                    {lang === 'id'
                      ? 'Rekan tim baru saja memperbarui aset proyek. Muat ulang untuk versi terbaru.'
                      : 'A teammate updated project assets. Refresh to view the latest server version.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoteUpdatePending(false);
                      void load(project);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{lang === 'id' ? 'Muat Ulang' : 'Refresh'}</span>
                  </button>
                </div>
              )}

              {activeTab === 'document' ? (
                <WordDocumentEditor
                  title={title}
                  docTypeLabel={docTypeNames[docType]?.label || docType}
                  status={status}
                  version={version}
                  content={content}
                  onChangeContent={setContent}
                  onInsertTemplate={() => setContent(docTypeNames[docType]?.starter || '')}
                  onConvertBlockToCard={(blockText) => void convertBlockToCard(blockText)}
                  onSave={() => void (selectedId ? save() : create())}
                  cards={boardCards}
                  lang={lang}
                />
              ) : activeTab === 'schema' ? (
                <DbSchemaEditor
                  source={source}
                  onChangeSource={setSource}
                  title={title}
                  lang={lang}
                />
              ) : (
                <RaptorFlowchartEditor
                  source={source}
                  onChangeSource={setSource}
                  diagramKind={diagramKind}
                  onSwitchToMermaid={() => setDiagramKind('mermaid')}
                  title={title}
                  lang={lang}
                />
              )}

              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  {notice}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>
                  {isDirty
                    ? lang === 'id'
                      ? 'Perubahan belum disimpan (tekan Ctrl/Cmd+S untuk simpan cepat)'
                      : 'Unsaved changes (press Ctrl/Cmd+S to save)'
                    : selectedId
                      ? lang === 'id'
                        ? `Tersimpan · v${version}`
                        : `Saved · v${version}`
                      : lang === 'id'
                        ? 'Draft baru belum disimpan ke server'
                        : 'New unsaved draft'}
                </span>
                <span className="font-mono text-[10px]">
                  {t.visibilityLabel}: {visibility}
                  {activeTab === 'document'
                    ? ` · ${t.approvalLabels[status as keyof typeof t.approvalLabels] || status}`
                    : ''}
                </span>
              </div>

              {(activeTab === 'schema' || activeTab === 'document') && (
                <ImpactSimulatorPanel
                  initialQuery={activeTab === 'schema' ? `${title}\n${source}` : `${title}\n${content.slice(0, 1200)}`}
                  cards={impactCards}
                  testCases={impactTests}
                  projectKey={project}
                  lang={lang}
                />
              )}
            </section>
          </div>
        )}

        {showDiffModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowDiffModal(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.diffModalTitle}
                  </h2>
                  {compareVersion !== null && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t.diffComparing(compareVersion)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiffModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#F8F9FB] px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>{t.diffSelectVersion}</span>
                  <select
                    value={compareVersion ?? ''}
                    onChange={(e) => setCompareVersion(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {versions.map((v) => (
                      <option key={v.version} value={v.version}>
                        v{v.version} ·{' '}
                        {new Date(v.created_at).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')}
                      </option>
                    ))}
                  </select>
                </label>

                {compareVersion !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = versions.find((v) => v.version === compareVersion);
                      if (chosen) {
                        setContent(chosen.content);
                        setShowDiffModal(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.diffRestoreBtn}</span>
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 font-mono text-xs">
                {versions.length === 0 ? (
                  <p className="py-8 text-center text-slate-400">{t.diffNoVersions}</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {diffRows.map((row, idx) => (
                      <div
                        key={idx}
                        className={`flex gap-3 whitespace-pre-wrap px-3 py-1 ${
                          row.kind === 'added'
                            ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : row.kind === 'removed'
                              ? 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                              : 'bg-white text-slate-600 dark:bg-[#111827] dark:text-slate-300'
                        }`}
                      >
                        <span className="w-4 shrink-0 select-none font-bold">
                          {row.kind === 'added' ? '+' : row.kind === 'removed' ? '-' : ' '}
                        </span>
                        <span className="min-w-0 flex-1 break-words">{row.line || ' '}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

type GitRepoRow = {
  id: string;
  provider: string;
  full_name: string;
  default_branch: string;
  automation_enabled: boolean;
  webhook_secret_configured: boolean;
  connected_at: string;
};

type GitEventRow = {
  id: string;
  item_id: string | null;
  event_type: string;
  external_id: string;
  branch_name: string | null;
  title: string;
  url: string | null;
  status: string;
  occurred_at: string;
  item_key: string | null;
  item_title: string | null;
  repo_full_name: string;
};

function GitTimeline({
  project,
  token,
  lang,
}: {
  project: string;
  token: () => Promise<string | null>;
  lang: 'id' | 'en';
}) {
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  const hydrated = useHydrated();

  const [repos, setRepos] = useState<GitRepoRow[]>([]);
  const [events, setEvents] = useState<GitEventRow[]>([]);
  const [eventFilter, setEventFilter] = useState('all');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [provider, setProvider] = useState<'github' | 'gitlab' | 'bitbucket'>('github');
  const [fullName, setFullName] = useState('');
  const [webhookSecretDrafts, setWebhookSecretDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/git?project=${encodeURIComponent(project)}`, {
        headers: { Authorization: `Bearer ${await token()}` },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errGitLoad);
      setRepos(result.repos || []);
      setEvents(result.events || []);
      if (result.migrationRequired) setError(t.errGitMigration);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errGitLoad);
    } finally {
      setLoading(false);
    }
  }, [project, token, t.errGitLoad, t.errGitMigration]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const webhookPath = hydrated
    ? `${window.location.origin}/api/git/webhook`
    : '/api/git/webhook';

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'all') return events;
    return events.filter((ev) => ev.event_type.toLowerCase().includes(eventFilter));
  }, [events, eventFilter]);

  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/git', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify({ project, provider, fullName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errGitConnect);
      setFullName('');
      setNotice(t.noticeGitConnect);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errGitConnect);
    } finally {
      setSaving(false);
    }
  };

  const toggleAutomation = async (repo: GitRepoRow) => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/git', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify({
          project,
          id: repo.id,
          automationEnabled: !repo.automation_enabled,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errGitToggle);
      setRepos((current) =>
        current.map((entry) =>
          entry.id === repo.id
            ? { ...entry, automation_enabled: !repo.automation_enabled }
            : entry
        )
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errGitToggle);
    } finally {
      setSaving(false);
    }
  };

  const saveWebhookSecret = async (repo: GitRepoRow) => {
    const webhookSecret = (webhookSecretDrafts[repo.id] || '').trim();
    if (webhookSecret.length < 16 || webhookSecret.length > 255) {
      setError(t.errGitSecretLength);
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/git', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await token()}`,
        },
        body: JSON.stringify({ project, id: repo.id, webhookSecret }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errGitSecret);
      setRepos((current) =>
        current.map((entry) =>
          entry.id === repo.id ? { ...entry, webhook_secret_configured: true } : entry
        )
      );
      setWebhookSecretDrafts((current) => ({ ...current, [repo.id]: '' }));
      setNotice(t.noticeGitSecret);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errGitSecret);
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async (repo: GitRepoRow) => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(
        `/api/git?project=${encodeURIComponent(project)}&id=${encodeURIComponent(repo.id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${await token()}` } }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errGitDisconnect);
      setConfirmDisconnectId(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errGitDisconnect);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
      <aside className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          {t.gitReposTitle}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t.gitReposDesc}
        </p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {t.gitWebhookTitle}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(webhookPath);
                setCopiedWebhook(true);
                window.setTimeout(() => setCopiedWebhook(false), 1800);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {copiedWebhook ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedWebhook ? t.copiedBtn : t.copyBtn}</span>
            </button>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            /api/git/webhook
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t.gitWebhookDesc}
          </p>
        </div>

        <form onSubmit={(event) => void connect(event)} className="mt-4 space-y-3">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.gitProvider}
            <select
              value={provider}
              onChange={(event) =>
                setProvider(event.target.value as 'github' | 'gitlab' | 'bitbucket')
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="github">GitHub</option>
              <option value="gitlab">GitLab</option>
              <option value="bitbucket">Bitbucket</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.gitRepoName}
            <input
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder={t.gitRepoPlaceholder}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <button
            type="submit"
            disabled={saving || !fullName.trim()}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GitBranch className="h-4 w-4" />
            )}
            <span>{t.gitConnect}</span>
          </button>
        </form>

        <ul className="mt-5 space-y-2.5">
          {repos.map((repo) => (
            <li
              key={repo.id}
              className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {repo.full_name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {repo.provider} · {repo.default_branch}
              </p>
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={repo.automation_enabled}
                  disabled={saving}
                  onChange={() => void toggleAutomation(repo)}
                />
                <span>{t.gitAutoLabel}</span>
              </label>
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label
                    htmlFor={`git-webhook-secret-${repo.id}`}
                    className="font-medium text-slate-600 dark:text-slate-300"
                  >
                    {t.gitWebhookSecret}
                  </label>
                  <span
                    className={
                      repo.webhook_secret_configured
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    {repo.webhook_secret_configured
                      ? t.gitWebhookSecretReady
                      : t.gitWebhookSecretMissing}
                  </span>
                </div>
                <input
                  id={`git-webhook-secret-${repo.id}`}
                  type="password"
                  autoComplete="new-password"
                  maxLength={255}
                  value={webhookSecretDrafts[repo.id] || ''}
                  onChange={(event) =>
                    setWebhookSecretDrafts((current) => ({
                      ...current,
                      [repo.id]: event.target.value,
                    }))
                  }
                  placeholder={t.gitWebhookSecretPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={saving || !(webhookSecretDrafts[repo.id] || '').trim()}
                  onClick={() => void saveWebhookSecret(repo)}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-slate-800"
                >
                  {t.gitSaveWebhookSecret}
                </button>
              </div>

              {confirmDisconnectId === repo.id ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void disconnect(repo)}
                    className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {t.gitConfirmDisconnect}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDisconnectId(null)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {t.gitCancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDisconnectId(repo.id)}
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.gitDisconnect}</span>
                </button>
              )}
            </li>
          ))}
          {!repos.length && !loading && (
            <li className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {t.gitEmptyRepos}
            </li>
          )}
        </ul>
      </aside>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t.gitTimelineTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.gitTimelineDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label={t.gitFilterAll}
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">{t.gitFilterAll}</option>
              <option value="commit">Commit</option>
              <option value="pull">PR / MR</option>
              <option value="branch">Branch</option>
              <option value="release">Release</option>
            </select>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t.gitRefresh}</span>
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {notice}
          </p>
        )}

        <ol className="mt-4 space-y-3">
          {filteredEvents.map((event) => (
            <li
              key={event.id}
              className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {event.event_type}
                </span>
                {event.status && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span>{event.status}</span>
                  </>
                )}
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {new Date(event.occurred_at).toLocaleString(locale)}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="truncate font-mono text-[11px]">{event.repo_full_name}</span>
              </div>

              <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                {event.item_key ? `${event.item_key} · ` : ''}
                {event.item_title || event.title || event.external_id}
              </p>

              {event.branch_name && (
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  Branch: {event.branch_name}
                </p>
              )}

              {event.url && (
                <a
                  href={event.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <span>{t.gitOpenProvider}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </li>
          ))}

          {!filteredEvents.length && !loading && (
            <li className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {t.gitEmptyEvents}
            </li>
          )}
        </ol>
      </section>
    </div>
  );
}
