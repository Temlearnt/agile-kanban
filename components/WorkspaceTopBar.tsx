'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FileText,
  Filter,
  GitBranch,
  GitMerge,
  Kanban,
  Layers,
  MapPin,
  Network,
  Palette,
  Rocket,
  Search,
  ShieldAlert,
  UsersRound,
  Zap,
} from 'lucide-react';
import { FlowBoardIcon } from './Logo';
import { LanguageToggle } from './LanguageToggle';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { ConnectionModeControl } from './ConnectionModeControl';
import type { Lang } from '../lib/i18n';
import { isLocalModeEnabled, listAllCachedAndLocalProjects } from '../lib/local-store';
import { isNeonConfigured, neon } from '../lib/neon';
import type { ProjectTheme } from '../lib/types';

export type ProjectNavSection =
  | 'board'
  | 'operations'
  | 'content'
  | 'diagrams'
  | 'tools'
  | 'members'
  | 'import';

type ProjectSummary = {
  project_key: string;
  name: string;
};

type SubMenuEntry = {
  label: string;
  desc?: string;
  href: string;
  Icon: typeof Kanban;
};

const LABELS = {
  id: {
    allProjects: 'Workspace',
    board: 'Board',
    operations: 'Ops & QA',
    content: 'Dokumen & Git',
    contentLocal: 'Dokumen',
    diagrams: 'Diagram & Skema',
    tools: 'Alur & Aturan',
    members: 'Anggota',
    membersLocal: 'Tim WiFi',
    import: 'Impor CSV',
    docs: 'Panduan',
    backBoard: 'Ke Board',
    switchProject: 'Ganti proyek aktif',
    cmdButton: 'Cari / Perintah',
    subOps: [
      { key: 'planning', label: 'Sprint & Backlog', desc: 'Sprint aktif & progres' },
      { key: 'qa', label: 'QA & API Tester', desc: 'Test case, run & endpoint' },
      { key: 'release', label: 'Rilis & Environment', desc: 'Versi & staging' },
      { key: 'security', label: 'Security & Insiden', desc: 'Temuan & timeline' },
    ],
    subContent: [
      { key: 'document', label: 'Dokumen Specs', desc: 'BRD, SRS, ADR & Runbook' },
      { key: 'git', label: 'Git & Webhooks', desc: 'Repo, PR & aktivitas commit' },
    ],
    subDiagrams: [
      { key: 'diagram', label: 'Diagram Alur & Arsitektur', desc: 'RAPTOR Visual, Mermaid & UML' },
      { key: 'schema', label: 'Skema Database (ERD)', desc: 'Tabel, relasi & SQL DDL' },
    ],
    subTools: [
      { key: 'workflows', label: 'Workflow & Pohon Fitur', desc: 'Tahapan, DoD & Feature Tree' },
      { key: 'automations', label: 'Aturan Otomasi (Rules)', desc: 'Trigger → Action otomatis' },
      { key: 'notifications', label: 'Notifikasi & ChatOps', desc: 'Telegram, Discord, Slack' },
      { key: 'filters', label: 'Filter Board Tersimpan', desc: 'Filter no-code untuk Kanban' },
      { key: 'tokens', label: 'Design System Tokens', desc: 'Warna, spasi & ekspor CSS' },
      { key: 'annotations', label: 'Anotasi Mockup Frame', desc: 'Pin review UI/UX' },
    ],
  },
  en: {
    allProjects: 'Workspace',
    board: 'Board',
    operations: 'Ops & QA',
    content: 'Docs & Git',
    contentLocal: 'Docs',
    diagrams: 'Diagrams & DB',
    tools: 'Workflows & Rules',
    members: 'Members',
    membersLocal: 'WiFi Team',
    import: 'Import CSV',
    docs: 'Docs',
    backBoard: 'Board',
    switchProject: 'Switch active project',
    cmdButton: 'Search / Command',
    subOps: [
      { key: 'planning', label: 'Sprints & Backlog', desc: 'Active sprint & traceability' },
      { key: 'qa', label: 'QA & API Tester', desc: 'Test cases, runs & endpoints' },
      { key: 'release', label: 'Releases & Env', desc: 'Versions & pipelines' },
      { key: 'security', label: 'Security & Incidents', desc: 'Findings & incident log' },
    ],
    subContent: [
      { key: 'document', label: 'Documents & Specs', desc: 'BRD, SRS, ADR & Runbooks' },
      { key: 'git', label: 'Git & Webhooks', desc: 'Repos, PRs & commit feed' },
    ],
    subDiagrams: [
      { key: 'diagram', label: 'Flow & Arch Diagrams', desc: 'RAPTOR Canvas, Mermaid & UML' },
      { key: 'schema', label: 'Database Schema (ERD)', desc: 'Tables, keys & SQL DDL' },
    ],
    subTools: [
      { key: 'workflows', label: 'Workflows & Feature Tree', desc: 'Stages, DoD & Epic hierarchy' },
      { key: 'automations', label: 'Automation Rules', desc: 'Trigger → Action rules' },
      { key: 'notifications', label: 'ChatOps & Alerts', desc: 'Telegram, Discord, Slack' },
      { key: 'filters', label: 'Saved Board Filters', desc: 'No-code board views' },
      { key: 'tokens', label: 'Design System Tokens', desc: 'Colors, spacing & CSS vars' },
      { key: 'annotations', label: 'Frame Annotations', desc: 'Visual UI/UX review pins' },
    ],
  },
} as const;

export function WorkspaceTopBar({
  project,
  projectName,
  projectTheme,
  activeSection,
  lang,
  onChangeLang,
  rightExtra,
  onSwitchProject,
  projectsOverride,
}: {
  project: string;
  projectName?: string;
  projectTheme?: ProjectTheme;
  activeSection: ProjectNavSection;
  lang: Lang;
  onChangeLang: (next: Lang) => void;
  rightExtra?: React.ReactNode;
  onSwitchProject?: (nextProjectKey: string) => void;
  projectsOverride?: ProjectSummary[];
  fullWidth?: boolean;
}) {
  const t = LABELS[lang];
  const router = useRouter();
  const qs = project ? `?project=${encodeURIComponent(project)}` : '';
  const [fetchedProjects, setFetchedProjects] = useState<ProjectSummary[]>([]);
  const projects = projectsOverride && projectsOverride.length > 0 ? projectsOverride : fetchedProjects;
  const [openMenu, setOpenMenu] = useState<ProjectNavSection | null>(null);
  const [localMode, setLocalMode] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const syncMode = () => setLocalMode(isLocalModeEnabled());
    syncMode();
    window.addEventListener('flowboard:connection-mode-changed', syncMode);
    window.addEventListener('storage', syncMode);
    return () => {
      window.removeEventListener('flowboard:connection-mode-changed', syncMode);
      window.removeEventListener('storage', syncMode);
    };
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!project) return;
    try {
      window.localStorage.setItem('flowboard.activeProject', project);
    } catch {
      /* ignore */
    }
    if (projectsOverride && projectsOverride.length > 0) return;
    if (isLocalModeEnabled() || !isNeonConfigured || !neon || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      const timer = window.setTimeout(() => {
        const localList = listAllCachedAndLocalProjects();
        if (localList.length > 0) {
          setFetchedProjects(localList.map((p) => ({ project_key: p.project_key, name: p.name })));
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await neon?.auth.getJWTToken(false);
        if (!token || cancelled) return;
        const res = await fetch('/api/projects', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { projects?: ProjectSummary[] };
        if (!cancelled && Array.isArray(data.projects)) {
          setFetchedProjects(data.projects);
        }
      } catch {
        const fallback = listAllCachedAndLocalProjects();
        if (!cancelled && fallback.length > 0) {
          setFetchedProjects(fallback.map((p) => ({ project_key: p.project_key, name: p.name })));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [project, projectsOverride]);

  const sectionPathMap: Record<ProjectNavSection, string> = {
    board: '/board',
    operations: '/operations',
    content: '/project-content?tab=document',
    diagrams: '/project-content?tab=diagram',
    tools: '/project-tools',
    members: '/project-members',
    import: '/import',
  };

  const navItems: Array<{
    key: ProjectNavSection;
    label: string;
    href: string;
    Icon: typeof Kanban;
    submenu?: SubMenuEntry[];
  }> = [
    { key: 'board', label: t.board, href: `/board${qs}`, Icon: Kanban },
    {
      key: 'operations',
      label: t.operations,
      href: `/operations${qs}`,
      Icon: ClipboardCheck,
      submenu: [
        { label: t.subOps[0].label, desc: t.subOps[0].desc, href: `/operations${qs}&tab=planning`, Icon: Layers },
        { label: t.subOps[1].label, desc: t.subOps[1].desc, href: `/operations${qs}&tab=qa`, Icon: ClipboardCheck },
        { label: t.subOps[2].label, desc: t.subOps[2].desc, href: `/operations${qs}&tab=release`, Icon: Rocket },
        { label: t.subOps[3].label, desc: t.subOps[3].desc, href: `/operations${qs}&tab=security`, Icon: ShieldAlert },
      ],
    },
    {
      key: 'content',
      label: localMode ? t.contentLocal : t.content,
      href: `/project-content${qs}&tab=document`,
      Icon: FileText,
      submenu: [
        { label: t.subContent[0].label, desc: t.subContent[0].desc, href: `/project-content${qs}&tab=document`, Icon: FileText },
        ...(!localMode
          ? [{ label: t.subContent[1].label, desc: t.subContent[1].desc, href: `/project-content${qs}&tab=git`, Icon: GitBranch }]
          : []),
      ],
    },
    {
      key: 'diagrams',
      label: t.diagrams,
      href: `/project-content${qs}&tab=diagram`,
      Icon: Network,
      submenu: [
        { label: t.subDiagrams[0].label, desc: t.subDiagrams[0].desc, href: `/project-content${qs}&tab=diagram`, Icon: Network },
        { label: t.subDiagrams[1].label, desc: t.subDiagrams[1].desc, href: `/project-content${qs}&tab=schema`, Icon: Database },
      ],
    },
    {
      key: 'tools',
      label: t.tools,
      href: `/project-tools${qs}`,
      Icon: GitMerge,
      submenu: [
        { label: t.subTools[0].label, desc: t.subTools[0].desc, href: `/project-tools${qs}&tab=workflows`, Icon: GitMerge },
        { label: t.subTools[1].label, desc: t.subTools[1].desc, href: `/project-tools${qs}&tab=automations`, Icon: Zap },
        ...(!localMode
          ? [{ label: t.subTools[2].label, desc: t.subTools[2].desc, href: `/project-tools${qs}&tab=notifications`, Icon: Bell }]
          : []),
        { label: t.subTools[3].label, desc: t.subTools[3].desc, href: `/project-tools${qs}&tab=filters`, Icon: Filter },
        { label: t.subTools[4].label, desc: t.subTools[4].desc, href: `/project-tools${qs}&tab=tokens`, Icon: Palette },
        { label: t.subTools[5].label, desc: t.subTools[5].desc, href: `/project-tools${qs}&tab=annotations`, Icon: MapPin },
      ],
    },
    {
      key: 'members',
      label: localMode ? t.membersLocal : t.members,
      href: `/project-members${qs}`,
      Icon: UsersRound,
      submenu: [
        { label: localMode ? t.membersLocal : t.members, href: `/project-members${qs}`, Icon: UsersRound },
        { label: t.import, href: `/import${qs}`, Icon: FileSpreadsheet },
      ],
    },
  ];

  return (
    <header
      style={
        projectTheme?.accentColor
          ? { borderBottomColor: `${projectTheme.accentColor}40` }
          : undefined
      }
      className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#111827]/95 print:hidden"
    >
      <div className="mx-auto flex h-14 max-w-full items-center justify-between gap-2 px-4 sm:px-5">
        {/* Left: Brand, Workspace Crumb & Project Switcher */}
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <Link
            href="/dashboard"
            className="flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 text-slate-900 transition-colors hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
          >
            <FlowBoardIcon size={26} />
            <span className={`font-display text-base font-semibold tracking-tight ${project ? 'hidden 2xl:inline' : 'inline'}`}>
              flowboard
            </span>
          </Link>
          <span className="hidden text-slate-300 dark:text-slate-700 2xl:inline">/</span>
          <Link
            href="/dashboard"
            className="hidden whitespace-nowrap text-xs font-medium text-slate-500 hover:text-slate-900 2xl:inline dark:text-slate-400 dark:hover:text-slate-200"
          >
            {t.allProjects}
          </Link>
          {(projectName || project) && (
            <>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
              {projectTheme?.icon && (
                <span
                  aria-hidden="true"
                  className="hidden sm:inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs"
                  style={{
                    backgroundColor: projectTheme.accentColor ? `${projectTheme.accentColor}1A` : undefined,
                  }}
                >
                  {projectTheme.icon}
                </span>
              )}
              {projects.length > 1 ? (
                <select
                  aria-label={t.switchProject}
                  value={project}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    if (!nextKey || nextKey === project) return;
                    if (onSwitchProject) {
                      onSwitchProject(nextKey);
                      return;
                    }
                    const base = sectionPathMap[activeSection];
                    const sep = base.includes('?') ? '&' : '?';
                    router.push(`${base}${sep}project=${encodeURIComponent(nextKey)}`);
                  }}
                  className="max-w-[125px] xl:max-w-[145px] truncate rounded-lg border border-slate-200 bg-[#F8F9FB] px-2 py-1 font-mono text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {projects.map((p) => (
                    <option key={p.project_key} value={p.project_key}>
                      {p.name || p.project_key}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="hidden max-w-[130px] xl:max-w-[145px] truncate font-mono text-xs font-semibold text-slate-700 md:inline dark:text-slate-300">
                  {projectName || project}
                </span>
              )}
            </>
          )}
        </div>

        {/* Center: Unified Project Module Switcher with Contextual Submenus */}
        {project && (
          <nav
            ref={navRef}
            aria-label="Project modules"
            className="hidden shrink-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-[#F8F9FB] p-1 xl:flex dark:border-slate-800 dark:bg-slate-900/80"
          >
            {navItems.map(({ key, label, href, Icon, submenu }) => {
              const isActive =
                activeSection === key ||
                (activeSection === 'import' && key === 'members');
              const isOpen = openMenu === key;
              return (
                <div key={key} className="relative flex items-center">
                  <Link
                    href={href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setOpenMenu(null)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      submenu ? 'pr-1' : ''
                    } ${
                      isActive
                        ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-800 dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </Link>
                  {submenu && (
                    <button
                      type="button"
                      aria-label={`${label} menu`}
                      aria-expanded={isOpen}
                      onClick={() => setOpenMenu((cur) => (cur === key ? null : key))}
                      className={`-ml-0.5 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200 ${
                        isOpen ? 'text-indigo-600 dark:text-indigo-400' : ''
                      }`}
                    >
                      <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  )}

                  {submenu && isOpen && (
                    <div className="absolute left-0 top-10 z-50 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#111827]">
                      {submenu.map((entry) => {
                        const EntryIcon = entry.Icon;
                        return (
                          <Link
                            key={entry.href}
                            href={entry.href}
                            onClick={() => setOpenMenu(null)}
                            className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/80"
                          >
                            <EntryIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                            <div className="min-w-0">
                              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {entry.label}
                              </span>
                              {entry.desc && (
                                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        )}

        {/* Right: Cmd+K, Presence, Utilities & Back Action */}
        <div className="flex shrink-0 items-center gap-1.5">
          {rightExtra}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('flowboard:open-command-palette'))}
            title={`${t.cmdButton} (Ctrl/⌘+K)`}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 md:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <kbd className="rounded border border-slate-200 bg-white px-1 py-0.2 font-mono text-[10px] text-slate-400 dark:border-slate-600 dark:bg-slate-900">
              ⌘K
            </kbd>
          </button>
          <ConnectionModeControl lang={lang} projectKey={project} compact />
          <PWAInstallButton lang={lang} compact />
          <Link
            href="/docs"
            title={t.docs}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden 2xl:inline">{t.docs}</span>
          </Link>
          <ThemeToggle lang={lang} />
          <LanguageToggle lang={lang} onChange={onChangeLang} />
          {activeSection !== 'board' && project && (
            <Link
              href={`/board${qs}`}
              title={t.backBoard}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.backBoard}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile horizontal switcher strip */}
      {project && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-1.5 dark:border-slate-800/80 xl:hidden">
          {[
            ...navItems.map(({ key, label, href, Icon }) => ({ key, label, href, Icon })),
            { key: 'schema' as const, label: lang === 'id' ? 'Skema DB' : 'DB Schema', href: `/project-content${qs}&tab=schema`, Icon: Database },
          ].map(({ key, label, href, Icon }) => {
            const isActive = activeSection === key;
            return (
              <Link
                key={key}
                href={href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
