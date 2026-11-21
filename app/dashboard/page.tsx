'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  CircleDashed,
  FileText,
  FolderKanban,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { Modal } from '../../components/Modal';
import { useLanguage } from '../../lib/i18n';
import { isNeonConfigured, neon } from '../../lib/neon';

type ProjectRole = 'superadmin' | 'admin' | 'developer' | 'viewer';

type Project = {
  project_key: string;
  name: string;
  role: ProjectRole;
  data: {
    cards?: Array<{ columnId?: string }>;
    columns?: Array<{ id: string; name?: string }>;
  };
  release_major: number;
  release_minor: number;
  release_patch: number;
  release_revision: number;
  updated_at: string;
};

type RoleFilter = 'all' | 'admin' | 'developer' | 'viewer';
type SortOption = 'updated' | 'name' | 'progress';

const COPY = {
  id: {
    workspaceBrand: 'Workspace FlowBoard',
    accountLabel: 'Akun aktif',
    navOverview: 'Ringkasan',
    navProjects: 'Semua proyek',
    navSuperadmin: 'Panel sistem',
    quickProjects: 'Akses cepat papan',
    noQuickProjects: 'Belum ada proyek.',
    collabTitle: 'Ruang kerja terpisah',
    collabBody:
      'Daftar ini hanya menampilkan proyek milik Anda atau proyek yang dibagikan ke email Anda.',
    signOut: 'Keluar',
    openMenu: 'Buka navigasi',
    closeMenu: 'Tutup navigasi',
    breadcrumbRoot: 'FlowBoard',
    breadcrumbCurrent: 'Workspace',
    pageTitle: 'Ruang kerja Anda',
    pageSubtitle:
      'Pantau seluruh proyek backlog, progres penyelesaian kartu, dan akses cepat ke papan tim.',
    createPlaceholder: 'Nama proyek baru...',
    createButton: 'Buat proyek',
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
    quickOps: 'Operasi',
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
    errNeon: 'Neon belum dikonfigurasi. Isi NEXT_PUBLIC_NEON_URL.',
    errInvalidServer: (status: number) =>
      `Server mengembalikan respons tidak valid (HTTP ${status}).`,
    errLoadProjects: 'Gagal memuat daftar proyek.',
    errCreateProject: 'Gagal membuat proyek baru.',
    errUpdateName: 'Nama proyek gagal diperbarui.',
    errDeleteProject: 'Proyek gagal dihapus.',
    footerHint: 'Pilih proyek untuk membuka papan Kanban, dokumen, atau pengaturan anggota.',
  },
  en: {
    workspaceBrand: 'FlowBoard Workspace',
    accountLabel: 'Signed-in account',
    navOverview: 'Overview',
    navProjects: 'All projects',
    navSuperadmin: 'System admin',
    quickProjects: 'Quick board jump',
    noQuickProjects: 'No projects yet.',
    collabTitle: 'Scoped workspace',
    collabBody:
      'This list includes projects you own and team workspaces explicitly shared with your email.',
    signOut: 'Sign out',
    openMenu: 'Open navigation',
    closeMenu: 'Close navigation',
    breadcrumbRoot: 'FlowBoard',
    breadcrumbCurrent: 'Workspace',
    pageTitle: 'Your workspace',
    pageSubtitle:
      'Monitor your project backlogs, card completion progress, and jump straight into team boards.',
    createPlaceholder: 'New project name...',
    createButton: 'Create project',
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
    quickOps: 'Operations',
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
    errNeon: 'Neon is not configured. Set NEXT_PUBLIC_NEON_URL.',
    errInvalidServer: (status: number) =>
      `Server returned an invalid response (HTTP ${status}).`,
    errLoadProjects: 'Failed to load projects.',
    errCreateProject: 'Failed to create project.',
    errUpdateName: 'Failed to update project name.',
    errDeleteProject: 'Failed to delete project.',
    footerHint: 'Select a project to open its Kanban board, docs, or team settings.',
  },
} as const;

export default function DashboardPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const createInputRef = useRef<HTMLInputElement>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [email, setEmail] = useState('');
  const [accountRole, setAccountRole] = useState<'superadmin' | 'user'>('user');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');

  const [editingProjectKey, setEditingProjectKey] = useState<string | null>(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  const [savingProjectKey, setSavingProjectKey] = useState<string | null>(null);
  const [pendingDeleteProject, setPendingDeleteProject] = useState<Project | null>(null);

  const loadProjects = useCallback(async () => {
    if (!neon || !isNeonConfigured) {
      setError(t.errNeon);
      setLoading(false);
      return;
    }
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
    const roleResponse = await fetch('/api/account/role', {
      headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      cache: 'no-store',
    });
    if (roleResponse.ok) {
      const roleData = await roleResponse.json();
      setAccountRole(roleData.role);
    }
    const response = await fetch('/api/projects', {
      headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      cache: 'no-store',
    });
    const result = await response
      .json()
      .catch(() => ({ error: t.errInvalidServer(response.status) }));
    if (!response.ok) {
      setError(result.error || t.errLoadProjects);
    } else {
      setProjects(result.projects || []);
      setError('');
    }
    setLoading(false);
  }, [router, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !neon) return;
    setCreating(true);
    setError('');
    try {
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
        body: JSON.stringify({ name }),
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
    if (!neon || !editingProjectName.trim()) return;
    setSavingProjectKey(projectKey);
    setError('');
    try {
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
    if (!neon || !pendingDeleteProject) return;
    const target = pendingDeleteProject;
    setSavingProjectKey(target.project_key);
    setError('');
    try {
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
    await neon?.auth.signOut();
    router.replace('/login');
  };

  const isCardComplete = useCallback((card: { columnId?: string }, project: Project) => {
    const column = project.data?.columns?.find((item) => item.id === card.columnId);
    return /done|complete|selesai/i.test(`${column?.name || ''} ${card.columnId || ''}`);
  }, []);

  const allCards = useMemo(
    () => projects.flatMap((project) => project.data?.cards || []),
    [projects]
  );

  const doneCount = useMemo(
    () =>
      projects.reduce(
        (count, project) =>
          count +
          (project.data?.cards || []).filter((card) => isCardComplete(card, project))
            .length,
        0
      ),
    [projects, isCardComplete]
  );

  const activeCount = allCards.length - doneCount;
  const percent = allCards.length ? Math.round((doneCount / allCards.length) * 100) : 0;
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
        const aCards = a.data?.cards || [];
        const bCards = b.data?.cards || [];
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

  const roleLabel = (role: ProjectRole) => {
    if (role === 'superadmin') return t.roleSuperadmin;
    if (role === 'admin') return t.roleAdmin;
    if (role === 'developer') return t.roleDeveloper;
    return t.roleViewer;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <FlowBoardIcon size={28} />
            <span className="font-display text-base font-semibold tracking-tight text-slate-900">
              flowboard
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label={t.closeMenu}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-4 mt-4 rounded-xl border border-slate-200/90 bg-[#F8F9FB] p-3">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {t.workspaceBrand}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {email || t.accountLabel}
          </p>
        </div>

        <nav className="mt-5 space-y-1 px-3 text-xs">
          <a
            href="#overview"
            onClick={() => setIsMobileNavOpen(false)}
            className="flex items-center gap-2.5 rounded-lg bg-indigo-50 px-3 py-2.5 font-semibold text-indigo-700"
          >
            <Layers className="h-4 w-4 text-indigo-600" />
            <span>{t.navOverview}</span>
          </a>
          <a
            href="#projects"
            onClick={() => setIsMobileNavOpen(false)}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <FolderKanban className="h-4 w-4 text-slate-400" />
            <span>{t.navProjects}</span>
          </a>
          {accountRole === 'superadmin' && (
            <Link
              href="/superadmin"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ShieldCheck className="h-4 w-4 text-slate-400" />
              <span>{t.navSuperadmin}</span>
            </Link>
          )}
        </nav>

        <div className="mt-7 px-4">
          <p className="px-1 text-xs font-semibold text-slate-500">
            {t.quickProjects}
          </p>
          <div className="mt-2.5 space-y-1">
            {projects.slice(0, 7).map((project) => (
              <Link
                key={project.project_key}
                href={`/board?project=${encodeURIComponent(project.project_key)}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-indigo-600"
              >
                <span className="truncate">{project.name}</span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                  {project.data?.cards?.length || 0}
                </span>
              </Link>
            ))}
            {!loading && projects.length === 0 && (
              <p className="px-2 py-1 text-xs text-slate-400">
                {t.noQuickProjects}
              </p>
            )}
          </div>
        </div>

        <div className="mx-4 mt-7 rounded-xl border border-slate-200/80 bg-[#F8F9FB] p-3.5">
          <p className="text-xs font-semibold text-slate-800">{t.collabTitle}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t.collabBody}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2.5 border-t border-slate-200/80 p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {email.split('@')[0] || 'User'}
            </p>
            <p className="truncate text-[11px] text-slate-500">{t.accountLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label={t.signOut}
          title={t.signOut}
          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <main className="flex min-h-screen bg-[#F8F9FB] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-slate-200 bg-white lg:block">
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
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs" aria-hidden="true" />
          <aside className="relative z-10 h-full w-[264px] border-r border-slate-200 bg-white shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(true)}
              aria-label={t.openMenu}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
              <Link
                href="/"
                className="font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                {t.breadcrumbRoot}
              </Link>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900">
                {t.breadcrumbCurrent}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <LanguageToggle lang={lang} onChange={setLang} />
            {accountRole === 'superadmin' && (
              <Link
                href="/superadmin"
                className="hidden whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 sm:inline-flex"
              >
                {t.navSuperadmin}
              </Link>
            )}
            <span className="hidden max-w-48 truncate text-xs text-slate-500 md:inline">
              {email}
            </span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </header>

        <div id="overview" className="mx-auto w-full max-w-[1400px] px-5 py-7 sm:px-8 sm:py-8">
          {/* Page Header & Create Project Form */}
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance">
                {t.pageTitle}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {t.pageSubtitle}
              </p>
            </div>

            <form
              onSubmit={createProject}
              className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto"
            >
              <input
                ref={createInputRef}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={120}
                placeholder={t.createPlaceholder}
                aria-label={t.createPlaceholder}
                className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 sm:w-64"
              />
              <button
                type="submit"
                disabled={creating || !isNeonConfigured}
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

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 4-Column KPI Strip */}
          <div className="mt-7 grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[
              { label: t.kpiProjects, value: projects.length, Icon: FolderKanban },
              { label: t.kpiCards, value: allCards.length, Icon: Layers },
              { label: t.kpiActive, value: activeCount, Icon: CircleDashed },
              { label: t.kpiProgress, value: `${percent}%`, Icon: BarChart3 },
            ].map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-2xl font-semibold leading-none tabular-nums text-slate-900">
                    {value}
                  </p>
                  <p className="mt-1.5 truncate text-xs text-slate-500">{label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Projects Toolbar: Segmented Filter + Search + Sort + Refresh */}
          <div
            id="projects"
            className="mt-8 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 xl:flex-row xl:items-center"
          >
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label={t.navProjects}
                className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1"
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
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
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

              <span className="text-xs tabular-nums text-slate-500">
                {t.showingCount(filteredProjects.length, projects.length)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative min-w-[210px] flex-1 sm:w-64 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-8 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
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

              {/* Sort */}
              <label className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                <span className="sr-only">{t.sortLabel}</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label={t.sortLabel}
                  className="bg-transparent text-xs font-medium text-slate-800 outline-none"
                >
                  <option value="updated">{t.sortUpdated}</option>
                  <option value="name">{t.sortName}</option>
                  <option value="progress">{t.sortProgress}</option>
                </select>
              </label>

              {/* Refresh */}
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadProjects();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{t.refresh}</span>
              </button>
            </div>
          </div>

          {/* Projects Content States */}
          {loading ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="animate-pulse rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-28 rounded bg-slate-100" />
                    <div className="h-4 w-14 rounded bg-slate-100" />
                  </div>
                  <div className="mt-4 h-5 w-48 rounded bg-slate-200/80" />
                  <div className="mt-2 h-3.5 w-36 rounded bg-slate-100" />
                  <div className="mt-6 h-2 w-full rounded-full bg-slate-100" />
                  <div className="mt-5 flex justify-between border-t border-slate-100 pt-3">
                    <div className="h-4 w-24 rounded bg-slate-100" />
                    <div className="h-4 w-20 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProjects.length > 0 ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {filteredProjects.map((project) => {
                const cards = project.data?.cards || [];
                const completed = cards.filter((card) =>
                  isCardComplete(card, project)
                ).length;
                const ratio = cards.length
                  ? Math.round((completed / cards.length) * 100)
                  : 0;
                const canManage =
                  project.role === 'admin' || project.role === 'superadmin';
                const boardHref = `/board?project=${encodeURIComponent(project.project_key)}`;

                return (
                  <article
                    key={project.project_key}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300"
                  >
                    <div>
                      {/* Card Top Row: Unboxed Metadata + Admin Controls */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">
                            {roleLabel(project.role)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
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
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={savingProjectKey === project.project_key}
                              onClick={() => setPendingDeleteProject(project)}
                              title={t.deleteTitle}
                              aria-label={`${t.deleteTitle} ${project.name}`}
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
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
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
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
                            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-500 hover:bg-slate-50"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </form>
                      ) : (
                        <Link
                          href={boardHref}
                          className="mt-3 block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <h2 className="font-display truncate text-base font-semibold text-slate-900 transition-colors group-hover:text-indigo-600">
                            {project.name}
                          </h2>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="tabular-nums">
                              {t.updatedAt}{' '}
                              {new Date(project.updated_at).toLocaleDateString(locale)}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-emerald-700">
                              {project.release_revision > 0
                                ? `${t.releasePrefix} v${project.release_major}.${project.release_minor}.${project.release_patch} (${t.releaseRev} ${project.release_revision})`
                                : t.releaseDraft}
                            </span>
                          </div>

                          {/* Progress Summary */}
                          <div className="mt-5 flex items-center justify-between text-xs text-slate-600">
                            <span className="tabular-nums">
                              {cards.length} {t.cardsLabel} · {completed} {t.doneLabel}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {ratio}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all"
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                        </Link>
                      )}
                    </div>

                    {/* Quick Sub-view Footer Links */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs">
                      <Link
                        href={boardHref}
                        className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        <span>{t.openBoard}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </Link>

                      <div className="flex items-center gap-3 text-slate-500">
                        {canManage && (
                          <Link
                            href={`/project-members?project=${encodeURIComponent(project.project_key)}`}
                            className="inline-flex items-center gap-1 transition-colors hover:text-slate-900"
                          >
                            <UsersRound className="h-3.5 w-3.5" />
                            <span>{t.quickMembers}</span>
                          </Link>
                        )}
                        <Link
                          href={`/project-content?project=${encodeURIComponent(project.project_key)}`}
                          className="inline-flex items-center gap-1 transition-colors hover:text-slate-900"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{t.quickDocs}</span>
                        </Link>
                        <Link
                          href={`/operations?project=${encodeURIComponent(project.project_key)}`}
                          className="transition-colors hover:text-slate-900"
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
            <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                <FolderKanban className="h-6 w-6" />
              </span>
              <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
                {t.emptyTitle}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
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
            <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                <Search className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
                {t.filteredEmptyTitle}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                {t.filteredEmptyDesc}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('all');
                }}
                className="mt-5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                {t.resetFilters}
              </button>
            </div>
          )}

          <p className="mt-8 text-xs text-slate-500">{t.footerHint}</p>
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
          <p className="text-sm leading-relaxed text-slate-600">
            {pendingDeleteProject ? t.deleteConfirmText(pendingDeleteProject.name) : ''}
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={Boolean(savingProjectKey)}
              onClick={() => setPendingDeleteProject(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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
    </main>
  );
}
