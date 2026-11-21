'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { useLanguage } from '../../lib/i18n';
import { isNeonConfigured, neon } from '../../lib/neon';

type DocumentRow = {
  id: string;
  title: string;
  type: string;
  status: string;
  current_version: number;
  visibility: string;
  content: string;
};

type DiagramRow = {
  id: string;
  title: string;
  kind: 'mermaid' | 'plantuml';
  source: string;
  version: number;
  visibility: string;
};

const docTypeNames: Record<string, { label: string; role: string; starter: string }> = {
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

const DIAGRAM_STARTERS = {
  flow: {
    labelId: 'Alur Fitur & QA',
    labelEn: 'Feature & QA Flow',
    code: 'flowchart TD\n  A[Usulan BA] --> B[Desain UI]\n  B --> C[Implementasi Dev]\n  C --> D[Pengujian QA]\n  D --> E[Rilis Produksi]',
  },
  api: {
    labelId: 'Alur Request API',
    labelEn: 'API Request Flow',
    code: 'flowchart LR\n  Client[Browser App] --> Auth[Verify JWT]\n  Auth --> Policy[RBAC Check]\n  Policy --> DB[Neon Postgres]',
  },
  release: {
    labelId: 'Pipeline Deployment',
    labelEn: 'Deployment Pipeline',
    code: 'flowchart LR\n  PR[Pull Request] --> Lint[Lint & Typecheck]\n  Lint --> Staging[Staging QA]\n  Staging --> Prod[Production Release]',
  },
} as const;

const COPY = {
  id: {
    defaultProject: 'Proyek',
    backBoard: 'Kembali ke papan',
    subtitle:
      'Dokumen terstruktur untuk PM, BA, dan QA, diagram alur visual, serta linimasa Git untuk developer.',
    tabDocument: 'Dokumen · PM/BA/QA',
    tabDiagram: 'Diagram · Visual/Arsitektur',
    tabGit: 'Integrasi Git · Developer',
    newDoc: 'Buat dokumen baru',
    newDiagram: 'Buat diagram baru',
    noDocs: 'Belum ada dokumen tersimpan.',
    noDiagrams: 'Belum ada diagram tersimpan.',
    titleLabel: 'Judul',
    templateLabel: 'Template & Peran',
    insertStarter: 'Isi Kerangka Template',
    formatLabel: 'Format diagram',
    statusLabel: 'Tahap Persetujuan',
    visibilityLabel: 'Visibilitas',
    visInternal: 'Internal tim',
    visShared: 'Dibagikan ke stakeholder',
    visConfidential: 'Confidential',
    modeEdit: 'Mode Tulis',
    modePreview: 'Pratinjau Rapi',
    contentDocLabel: 'Isi dokumen (Markdown)',
    contentDiagramLabel: 'Sumber diagram',
    contentPlaceholder: 'Tulis konten di sini…',
    starterDiagramLabel: 'Templat cepat:',
    visualFlowTitle: 'Pratinjau Alur Visual (Untuk Non-Developer)',
    previewLabel: 'Pratinjau teks sumber',
    previewEmpty: 'Pratinjau muncul saat sumber diagram diisi.',
    saveChanges: 'Simpan perubahan',
    createDraft: 'Buat draft',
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
      'Kaitkan GitHub atau GitLab agar commit, branch, PR, dan rilis tampil di linimasa item.',
    gitWebhookTitle: 'Endpoint Webhook',
    copyBtn: 'Salin',
    copiedBtn: 'Tersalin',
    gitProvider: 'Provider',
    gitRepoName: 'Nama repositori',
    gitRepoPlaceholder: 'organisasi/repositori',
    gitConnect: 'Hubungkan',
    gitAutoLabel: 'Otomasi event aktif',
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
    errGitMigration: 'Fitur Git memerlukan migration 006. Jalankan migration terlebih dahulu.',
    errGitConnect: 'Repositori gagal dihubungkan.',
    noticeGitConnect: 'Repositori berhasil dihubungkan.',
    errGitToggle: 'Pengaturan repositori gagal diubah.',
    errGitDisconnect: 'Repositori gagal diputuskan.',
  },
  en: {
    defaultProject: 'Project',
    backBoard: 'Back to board',
    subtitle:
      'Structured specs for PM/BA/QA, visual flow diagrams, and Git event timelines for engineers.',
    tabDocument: 'Documents · PM/BA/QA',
    tabDiagram: 'Diagrams · Flow/Arch',
    tabGit: 'Git Integration · Dev',
    newDoc: 'New document',
    newDiagram: 'New diagram',
    noDocs: 'No documents yet.',
    noDiagrams: 'No diagrams yet.',
    titleLabel: 'Title',
    templateLabel: 'Template & Role',
    insertStarter: 'Insert Starter Outline',
    formatLabel: 'Diagram format',
    statusLabel: 'Approval Stage',
    visibilityLabel: 'Visibility',
    visInternal: 'Team internal',
    visShared: 'Shared with stakeholders',
    visConfidential: 'Confidential',
    modeEdit: 'Write',
    modePreview: 'Clean Preview',
    contentDocLabel: 'Document body (Markdown)',
    contentDiagramLabel: 'Diagram source',
    contentPlaceholder: 'Write content here…',
    starterDiagramLabel: 'Quick starters:',
    visualFlowTitle: 'Visual Flow Preview (Non-Developer Friendly)',
    previewLabel: 'Raw source preview',
    previewEmpty: 'Preview appears as soon as diagram source is entered.',
    saveChanges: 'Save changes',
    createDraft: 'Create draft',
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
      'Link GitHub or GitLab so commits, branches, PRs, and releases appear on item timelines.',
    gitWebhookTitle: 'Webhook Endpoint',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    gitProvider: 'Provider',
    gitRepoName: 'Repository name',
    gitRepoPlaceholder: 'org/repository',
    gitConnect: 'Connect',
    gitAutoLabel: 'Event automation active',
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
    errGitMigration: 'Git features require migration 006.',
    errGitConnect: 'Failed to connect repository.',
    noticeGitConnect: 'Repository connected successfully.',
    errGitToggle: 'Failed to update repository setting.',
    errGitDisconnect: 'Failed to disconnect repository.',
  },
} as const;

function parseFlowEdges(src: string): Array<{ from: string; to: string }> {
  const nodeLabels = new Map<string, string>();
  const edges: Array<{ from: string; to: string }> = [];
  for (const rawLine of src.split(/\r?\n/)) {
    const line = rawLine.trim();
    const match = line.match(
      /^([A-Za-z0-9_-]+)(?:\[([^\]]+)\])?\s*--+>?\s*(?:\|[^|]+\|\s*)?([A-Za-z0-9_-]+)(?:\[([^\]]+)\])?/
    );
    if (!match) continue;
    const [, fromId, fromLabel, toId, toLabel] = match;
    if (fromLabel) nodeLabels.set(fromId, fromLabel);
    if (toLabel) nodeLabels.set(toId, toLabel);
    edges.push({
      from: nodeLabels.get(fromId) || fromLabel || fromId,
      to: nodeLabels.get(toId) || toLabel || toId,
    });
  }
  return edges;
}

function SafeMarkdownView({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8F9FB] p-5 text-sm leading-relaxed text-slate-800">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={index} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={index} className="font-display text-sm font-semibold text-slate-900">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3
              key={index}
              className="border-b border-slate-200 pt-2 pb-1 font-display text-base font-semibold text-slate-900"
            >
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={index} className="font-display text-lg font-semibold text-slate-900">
              {trimmed.slice(2)}
            </h2>
          );
        }
        if (trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
          return (
            <p key={index} className="flex items-center gap-2 text-xs text-slate-500 line-through">
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span>{trimmed.slice(6)}</span>
            </p>
          );
        }
        if (trimmed.startsWith('- [ ] ')) {
          return (
            <p key={index} className="flex items-center gap-2 text-xs text-slate-700">
              <span className="h-3.5 w-3.5 rounded border border-slate-300 bg-white" />
              <span>{trimmed.slice(6)}</span>
            </p>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <p key={index} className="pl-3 text-xs text-slate-700">
              • {trimmed.slice(2)}
            </p>
          );
        }
        return (
          <p key={index} className="text-xs leading-relaxed text-slate-700">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}

export default function ProjectContentPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [project, setProject] = useState('');
  const [projectName, setProjectName] = useState<string>(t.defaultProject);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramRow[]>([]);
  const [activeTab, setActiveTab] = useState<'document' | 'diagram' | 'git'>('document');
  const [docMode, setDocMode] = useState<'write' | 'preview'>('write');
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('user_story');
  const [status, setStatus] = useState('draft');
  const [version, setVersion] = useState(0);
  const [visibility, setVisibility] = useState('internal');
  const [diagramKind, setDiagramKind] = useState<'mermaid' | 'plantuml'>('mermaid');
  const [source, setSource] = useState<string>(DIAGRAM_STARTERS.flow.code);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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

  const load = useCallback(
    async (key: string) => {
      if (!isNeonConfigured) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      try {
        const response = await fetch(
          `/api/project-content?project=${encodeURIComponent(key)}`,
          { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t.errLoadDocs);
        setProjectName(result.project.name);
        setDocuments(result.documents);
        setDiagrams(result.diagrams);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoadDocs);
      } finally {
        setLoading(false);
      }
    },
    [token, t.errLoadDocs, t.errNeon]
  );

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const projectTimer = window.setTimeout(() => {
      setProject(key);
      if (!key) {
        setError(t.errMissingKey);
        setLoading(false);
      } else void load(key);
    }, 0);
    return () => window.clearTimeout(projectTimer);
  }, [load, t.errMissingKey]);

  const parsedEdges = useMemo(() => parseFlowEdges(source), [source]);

  const selectDocument = (document: DocumentRow) => {
    setActiveTab('document');
    setSelectedId(document.id);
    setTitle(document.title);
    setDocType(document.type);
    setStatus(document.status);
    setVersion(Number(document.current_version));
    setVisibility(document.visibility);
    setContent(document.content || '');
    setNotice('');
    setError('');
  };

  const selectDiagram = (diagram: DiagramRow) => {
    setActiveTab('diagram');
    setSelectedId(diagram.id);
    setTitle(diagram.title);
    setDiagramKind(diagram.kind);
    setVersion(Number(diagram.version));
    setVisibility(diagram.visibility);
    setSource(diagram.source);
    setNotice('');
    setError('');
  };

  const create = async () => {
    setError('');
    setNotice('');
    setSaving(true);
    try {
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
              title: title || 'New diagram',
              diagramKind,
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
    setError('');
    setNotice('');
    setSaving(true);
    try {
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
      await load(project);
      if (result.document) selectDocument({ ...result.document, content });
      if (result.diagram) selectDiagram(result.diagram);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900">
            flowboard
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <LanguageToggle lang={lang} onChange={setLang} />
          <Link
            href={`/board?project=${encodeURIComponent(project)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.backBoard}</span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          {projectName}
        </h1>
        <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>

        <div className="mt-6 inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('document');
              setSelectedId('');
              setTitle('');
              setContent('');
              setStatus('draft');
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'document'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t.tabDocument}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('diagram');
              setSelectedId('');
              setTitle('');
              setSource(DIAGRAM_STARTERS.flow.code);
            }}
            className={`min-h-[36px] rounded-md px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'diagram'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.tabDiagram}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('git');
              setError('');
              setNotice('');
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'git'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>{t.tabGit}</span>
          </button>
        </div>

        {activeTab === 'git' ? (
          <GitTimeline project={project} token={token} lang={lang} />
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-[280px_1fr]">
            <aside className="rounded-xl border border-slate-200 bg-white p-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedId('');
                  setTitle('');
                  setContent('');
                  setNotice('');
                  setError('');
                }}
                className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
              >
                <Plus className="h-4 w-4" />
                <span>{activeTab === 'document' ? t.newDoc : t.newDiagram}</span>
              </button>

              {loading ? (
                <div className="p-8 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                </div>
              ) : (
                <ul className="mt-3 space-y-1">
                  {(activeTab === 'document' ? documents : diagrams).map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() =>
                          activeTab === 'document'
                            ? selectDocument(entry as DocumentRow)
                            : selectDiagram(entry as DiagramRow)
                        }
                        className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                          selectedId === entry.id
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block truncate text-xs font-semibold">
                          {entry.title}
                        </span>
                        <span className="mt-1 block font-mono text-[11px] tabular-nums text-slate-400">
                          {activeTab === 'document'
                            ? `${docTypeNames[(entry as DocumentRow).type]?.label || (entry as DocumentRow).type} · ${(entry as DocumentRow).status} · v${(entry as DocumentRow).current_version}`
                            : `${(entry as DiagramRow).kind} · v${(entry as DiagramRow).version}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {!loading &&
                (activeTab === 'document'
                  ? documents.length === 0
                  : diagrams.length === 0) && (
                  <p className="px-3 py-8 text-center text-xs text-slate-400">
                    {activeTab === 'document' ? t.noDocs : t.noDiagrams}
                  </p>
                )}
            </aside>

            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {t.titleLabel}
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={180}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                  />
                </label>

                {activeTab === 'document' ? (
                  <label className="text-xs font-semibold text-slate-700">
                    {t.templateLabel}
                    <select
                      disabled={Boolean(selectedId)}
                      value={docType}
                      onChange={(event) => setDocType(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"
                    >
                      {Object.entries(docTypeNames).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label} · {meta.role}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="text-xs font-semibold text-slate-700">
                    {t.formatLabel}
                    <select
                      disabled={Boolean(selectedId)}
                      value={diagramKind}
                      onChange={(event) =>
                        setDiagramKind(event.target.value as 'mermaid' | 'plantuml')
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"
                    >
                      <option value="mermaid">Mermaid</option>
                      <option value="plantuml">PlantUML</option>
                    </select>
                  </label>
                )}
              </div>

              {/* Document Approval Stepper & Visibility */}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {activeTab === 'document' && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700">
                      {t.statusLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] p-1">
                      {(['draft', 'review', 'approved', 'archived'] as const).map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => setStatus(step)}
                          className={`rounded-md py-1.5 text-[11px] font-semibold capitalize transition-colors ${
                            status === step
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 hover:bg-white hover:text-slate-900'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label className="text-xs font-semibold text-slate-700">
                  {t.visibilityLabel}
                  <select
                    disabled={Boolean(selectedId)}
                    value={visibility}
                    onChange={(event) => setVisibility(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                  >
                    <option value="internal">{t.visInternal}</option>
                    <option value="shared">{t.visShared}</option>
                    <option value="confidential">{t.visConfidential}</option>
                  </select>
                </label>
              </div>

              {activeTab === 'document' ? (
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {t.contentDocLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {!content.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            setContent(docTypeNames[docType]?.starter || '')
                          }
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300"
                        >
                          {t.insertStarter}
                        </button>
                      )}
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setDocMode('write')}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                            docMode === 'write'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{t.modeEdit}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocMode('preview')}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                            docMode === 'preview'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          <span>{t.modePreview}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  {docMode === 'write' ? (
                    <textarea
                      value={content}
                      onChange={(event) => setContent(event.target.value)}
                      rows={15}
                      className="mt-2 w-full rounded-lg border border-slate-200 px-3.5 py-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                      placeholder={t.contentPlaceholder}
                    />
                  ) : (
                    <div className="mt-2">
                      <SafeMarkdownView text={content || t.contentPlaceholder} />
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      {t.starterDiagramLabel}
                    </span>
                    {Object.entries(DIAGRAM_STARTERS).map(([key, item]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSource(item.code)}
                        className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
                      >
                        {lang === 'id' ? item.labelId : item.labelEn}
                      </button>
                    ))}
                  </div>

                  {parsedEdges.length > 0 && (
                    <div className="mt-4 rounded-xl border border-indigo-200/80 bg-[#F8F9FB] p-4">
                      <p className="text-xs font-semibold text-slate-800">
                        {t.visualFlowTitle}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {parsedEdges.map((edge, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800">
                              {edge.from}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                            <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800">
                              {edge.to}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="mt-4 block text-xs font-semibold text-slate-700">
                    {t.contentDiagramLabel}
                    <textarea
                      value={source}
                      onChange={(event) => setSource(event.target.value)}
                      rows={10}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                      placeholder={t.contentPlaceholder}
                    />
                  </label>

                  <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                    <p className="text-xs font-semibold text-slate-600">{t.previewLabel}</p>
                    <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-xs text-slate-700">
                      {source || t.previewEmpty}
                    </pre>
                  </div>
                </>
              )}

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
                >
                  {notice}
                </p>
              )}

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  disabled={saving || !title.trim()}
                  onClick={() => void (selectedId ? save() : create())}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{selectedId ? t.saveChanges : t.createDraft}</span>
                </button>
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

  const [repos, setRepos] = useState<GitRepoRow[]>([]);
  const [events, setEvents] = useState<GitEventRow[]>([]);
  const [eventFilter, setEventFilter] = useState('all');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [provider, setProvider] = useState<'github' | 'gitlab'>('github');
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    try {
      const response = await fetch(
        `/api/git?project=${encodeURIComponent(project)}`,
        { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' }
      );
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

  const webhookPath =
    typeof window !== 'undefined'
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
    <div className="mt-5 grid gap-5 lg:grid-cols-[320px_1fr]">
      <aside className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          {t.gitReposTitle}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.gitReposDesc}</p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">
              {t.gitWebhookTitle}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(webhookPath);
                setCopiedWebhook(true);
                window.setTimeout(() => setCopiedWebhook(false), 1800);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
            >
              {copiedWebhook ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedWebhook ? t.copiedBtn : t.copyBtn}</span>
            </button>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
            /api/git/webhook
          </p>
        </div>

        <form onSubmit={(event) => void connect(event)} className="mt-4 space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            {t.gitProvider}
            <select
              value={provider}
              onChange={(event) =>
                setProvider(event.target.value as 'github' | 'gitlab')
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="github">GitHub</option>
              <option value="gitlab">GitLab</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            {t.gitRepoName}
            <input
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder={t.gitRepoPlaceholder}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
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
            <li key={repo.id} className="rounded-xl border border-slate-200 p-3.5">
              <p className="truncate text-xs font-semibold text-slate-900">
                {repo.full_name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                {repo.provider} · {repo.default_branch}
              </p>
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={repo.automation_enabled}
                  disabled={saving}
                  onChange={() => void toggleAutomation(repo)}
                />
                <span>{t.gitAutoLabel}</span>
              </label>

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
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {t.gitCancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDisconnectId(repo.id)}
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.gitDisconnect}</span>
                </button>
              )}
            </li>
          ))}
          {!repos.length && !loading && (
            <li className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
              {t.gitEmptyRepos}
            </li>
          )}
        </ul>
      </aside>

      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {t.gitTimelineTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{t.gitTimelineDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label={t.gitFilterAll}
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t.gitRefresh}</span>
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
          >
            {notice}
          </p>
        )}

        <ol className="mt-5 space-y-3">
          {filteredEvents.map((event) => (
            <li
              key={event.id}
              className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">
                  {event.event_type}
                </span>
                {event.status && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span>{event.status}</span>
                  </>
                )}
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {new Date(event.occurred_at).toLocaleString(locale)}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="truncate font-mono text-[11px]">
                  {event.repo_full_name}
                </span>
              </div>

              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                {event.item_key ? `${event.item_key} · ` : ''}
                {event.item_title || event.title || event.external_id}
              </p>

              {event.branch_name && (
                <p className="mt-1 font-mono text-xs text-slate-500">
                  Branch: {event.branch_name}
                </p>
              )}

              {event.url && (
                <a
                  href={event.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  <span>{t.gitOpenProvider}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </li>
          ))}

          {!filteredEvents.length && !loading && (
            <li className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              {t.gitEmptyEvents}
            </li>
          )}
        </ol>
      </section>
    </div>
  );
}
