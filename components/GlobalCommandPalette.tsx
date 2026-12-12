'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  Clock,
  ClipboardCheck,
  Command,
  Database,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Home,
  Kanban,
  LayoutDashboard,
  Moon,
  Network,
  Palette,
  Pin,
  PlayCircle,
  Rocket,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  UsersRound,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  computeHomeSummary,
  isLocalModeEnabled,
  listAllCachedAndLocalProjects,
  searchProjectsLocally,
  type HomeSummaryCard,
} from '../lib/local-store';
import { isNeonConfigured, neon } from '../lib/neon';

type SearchHit = {
  kind: string;
  id: string;
  key?: string;
  projectKey: string;
  projectName: string;
  title: string;
  subtitle: string;
  href: string;
};

type PaletteAction = {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  Icon: typeof Kanban;
  run: () => void;
};

export function GlobalCommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [homeOpen, setHomeOpen] = useState(false);
  const [homeProjects, setHomeProjects] = useState<ReturnType<typeof listAllCachedAndLocalProjects>>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeProject, setActiveProject] = useState('');
  const [chordArmed, setChordArmed] = useState(false);
  const chordTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openHomeSummary = useCallback(() => {
    setHomeProjects(listAllCachedAndLocalProjects());
    setOpen(false);
    setHomeOpen(true);
    if (isNeonConfigured && neon && navigator.onLine) {
      void (async () => {
        try {
          const token = await neon?.auth.getJWTToken(false);
          if (!token) return;
          const res = await fetch('/api/projects', {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (!res.ok) return;
          const body = (await res.json()) as { projects?: ReturnType<typeof listAllCachedAndLocalProjects> };
          if (Array.isArray(body.projects) && body.projects.length > 0) {
            setHomeProjects((prev) => {
              const map = new Map(prev.map((p) => [p.project_key, p]));
              for (const p of body.projects || []) {
                if (p?.project_key) map.set(p.project_key, p);
              }
              return Array.from(map.values());
            });
          }
        } catch {
          /* ignore */
        }
      })();
    }
  }, []);

  const resolveProjectKey = useCallback(() => {
    if (typeof window === 'undefined') return '';
    const fromUrl = new URLSearchParams(window.location.search).get('project');
    if (fromUrl) return fromUrl;
    try {
      return window.localStorage.getItem('flowboard.activeProject') || '';
    } catch {
      return '';
    }
  }, []);

  const openPalette = useCallback(() => {
    setActiveProject(resolveProjectKey());
    setQuery('');
    setSelectedIndex(0);
    setOpen(true);
  }, [resolveProjectKey]);

  const toggleTheme = useCallback(() => {
    if (typeof document === 'undefined') return;
    const isDark = document.documentElement.classList.contains('dark');
    const next = isDark ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem('flowboard.theme', next);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  useEffect(() => {
    const onCustomOpen = () => openPalette();
    const onCustomHome = () => openHomeSummary();
    window.addEventListener('flowboard:open-command-palette', onCustomOpen);
    window.addEventListener('flowboard:open-home-summary', onCustomHome);
    return () => {
      window.removeEventListener('flowboard:open-command-palette', onCustomOpen);
      window.removeEventListener('flowboard:open-home-summary', onCustomHome);
    };
  }, [openHomeSummary, openPalette]);

  // Global Cmd/Ctrl+K everywhere, Cmd/Ctrl+0 Home Summary, Alt+1..9 project switch, and G-chord navigation
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setHomeOpen(false);
        setOpen((prev) => {
          if (!prev) {
            setActiveProject(resolveProjectKey());
            setQuery('');
            setSelectedIndex(0);
          }
          return !prev;
        });
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key === '0') {
        event.preventDefault();
        if (homeOpen) {
          setHomeOpen(false);
        } else {
          openHomeSummary();
        }
        return;
      }

      if (
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        event.key >= '1' &&
        event.key <= '9'
      ) {
        const list = listAllCachedAndLocalProjects();
        const targetProj = list[Number(event.key) - 1];
        if (targetProj) {
          event.preventDefault();
          const localFlag = isLocalModeEnabled() ? '&local=1' : '';
          router.push(`/board?project=${encodeURIComponent(targetProj.project_key)}${localFlag}`);
          return;
        }
      }

      if (event.key === 'Escape') {
        setOpen(false);
        setHomeOpen(false);
        setChordArmed(false);
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey || open || homeOpen) return;

      const key = event.key.toLowerCase();
      if (chordArmed) {
        event.preventDefault();
        setChordArmed(false);
        if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
        const pk = resolveProjectKey();
        const q = pk ? `?project=${encodeURIComponent(pk)}` : '';
        const chordRoutes: Record<string, string> = {
          h: '/dashboard',
          b: pk ? `/board${q}` : '/dashboard',
          o: pk ? `/operations${q}` : '/dashboard',
          q: pk ? `/operations${q}&tab=qa` : '/dashboard',
          r: pk ? `/operations${q}&tab=release` : '/dashboard',
          d: pk ? `/project-content${q}&tab=document` : '/dashboard',
          f: pk ? `/project-content${q}&tab=diagram` : '/dashboard',
          e: pk ? `/project-content${q}&tab=schema` : '/dashboard',
          g: pk ? `/project-content${q}&tab=git` : '/dashboard',
          a: pk ? `/project-tools${q}&tab=automations` : '/dashboard',
          t: pk ? `/project-tools${q}&tab=workflows` : '/dashboard',
          u: pk ? `/project-tools${q}&tab=tokens` : '/dashboard',
          m: pk ? `/project-members${q}` : '/dashboard',
        };
        if (chordRoutes[key]) {
          router.push(chordRoutes[key]);
        }
        return;
      }

      if (key === 'g') {
        setChordArmed(true);
        if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = window.setTimeout(() => setChordArmed(false), 1200);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, homeOpen, chordArmed, openHomeSummary, resolveProjectKey, router]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  // Live search across tasks, docs, diagrams, test cases, Git events, and offline/local boards
  useEffect(() => {
    const trimmed = query.trim().replace(/^>\s*/, '');
    if (!open || trimmed.length < 2) {
      const clearTimer = window.setTimeout(() => {
        setResults([]);
        setSearching(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    const useLocalOnly =
      isLocalModeEnabled() ||
      !isNeonConfigured ||
      !neon ||
      (typeof navigator !== 'undefined' && !navigator.onLine);

    if (useLocalOnly) {
      const localTimer = window.setTimeout(() => {
        const localHits = searchProjectsLocally(listAllCachedAndLocalProjects(), trimmed);
        setResults(localHits);
        setSearching(false);
      }, 0);
      return () => window.clearTimeout(localTimer);
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!cancelled) setSearching(true);
      try {
        const token = await neon?.auth.getJWTToken(false);
        if (!token || cancelled) {
          if (!cancelled) {
            setResults(searchProjectsLocally(listAllCachedAndLocalProjects(), trimmed));
          }
          return;
        }
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}${activeProject ? `&project=${encodeURIComponent(activeProject)}` : ''}`,
          { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
        );
        if (!res.ok || cancelled) return;
        const body = (await res.json()) as { results?: SearchHit[] };
        if (!cancelled) setResults(Array.isArray(body.results) ? body.results : []);
      } catch {
        if (!cancelled) {
          setResults(searchProjectsLocally(listAllCachedAndLocalProjects(), trimmed));
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, activeProject]);

  const isBoardRoute = pathname === '/board';

  const actions = useMemo<PaletteAction[]>(() => {
    const pk = activeProject;
    const qs = pk ? `?project=${encodeURIComponent(pk)}` : '';
    const go = (href: string) => {
      setOpen(false);
      router.push(href);
    };
    const triggerBoard = (action: 'new-card' | 'history' | 'filter', extra?: string) => {
      setOpen(false);
      window.dispatchEvent(new CustomEvent('flowboard:board-action', { detail: { action, value: extra } }));
    };

    const list: PaletteAction[] = [
      ...(isBoardRoute
        ? [
            {
              id: 'board-new-card',
              label: lang === 'id' ? 'Buat Kartu Baru di Papan' : 'Create New Board Card',
              hint: 'N',
              keywords: 'new card create task tambah kartu',
              Icon: Kanban,
              run: () => triggerBoard('new-card'),
            },
            {
              id: 'board-history',
              label: lang === 'id' ? 'Buka Histori Aktivitas Papan' : 'Open Board Activity History',
              hint: 'Board',
              keywords: 'history log activity riwayat',
              Icon: ClipboardCheck,
              run: () => triggerBoard('history'),
            },
            ...(query.trim()
              ? [
                  {
                    id: 'board-filter-query',
                    label:
                      lang === 'id'
                        ? `Filter papan dengan "${query.trim()}"`
                        : `Filter board by "${query.trim()}"`,
                    hint: 'F',
                    keywords: 'filter search board',
                    Icon: Search,
                    run: () => triggerBoard('filter', query.trim()),
                  },
                ]
              : []),
          ]
        : []),
      {
        id: 'home-summary',
        label: lang === 'id' ? 'Ringkasan Home (Overdue, Minggu Ini, Aktif)' : 'Home Summary (Overdue, Due This Week, Active)',
        hint: '⌘0',
        keywords: 'home summary overdue deadline urgent pinned semua proyek',
        Icon: Home,
        run: () => openHomeSummary(),
      },
      {
        id: 'dash',
        label: lang === 'id' ? 'Ke Workspace & Tugas Saya' : 'Go to Workspace & My Tasks',
        hint: 'G then H',
        keywords: 'dashboard home workspace pat token',
        Icon: LayoutDashboard,
        run: () => go('/dashboard'),
      },
      ...(pk
        ? [
            {
              id: 'board',
              label: lang === 'id' ? `Buka Papan Kanban (${pk})` : `Open Kanban Board (${pk})`,
              hint: 'G then B',
              keywords: 'kanban board cards sprint',
              Icon: Kanban,
              run: () => go(`/board${qs}`),
            },
            {
              id: 'ops-qa',
              label: lang === 'id' ? 'QA, Test Cases & API Tester' : 'QA, Test Cases & API Tester',
              hint: 'G then Q',
              keywords: 'qa test case api tester postman',
              Icon: ClipboardCheck,
              run: () => go(`/operations${qs}&tab=qa`),
            },
            {
              id: 'ops-release',
              label: lang === 'id' ? 'Releases, Environments & DevOps CI/CD' : 'Releases, Environments & DevOps CI/CD',
              hint: 'G then R',
              keywords: 'release deploy devops environment ci cd',
              Icon: Rocket,
              run: () => go(`/operations${qs}&tab=release`),
            },
            {
              id: 'ops-sec',
              label: lang === 'id' ? 'Security Findings & Incidents' : 'Security Findings & Incidents',
              hint: 'Operations',
              keywords: 'security incident alert sre',
              Icon: ShieldAlert,
              run: () => go(`/operations${qs}&tab=security`),
            },
            {
              id: 'intake-portal',
              label: lang === 'id' ? 'Form Intake & Portal UAT Klien' : 'Intake Form & Shared UAT Portal',
              hint: 'Intake',
              keywords: 'intake form request bug uat client stakeholder public',
              Icon: ClipboardCheck,
              run: () => go(`/intake${qs}`),
            },
            {
              id: 'docs',
              label: lang === 'id' ? 'Dokumen Specs (BRD, SRS, ADR)' : 'Documents & Specs (BRD, SRS, ADR)',
              hint: 'G then D',
              keywords: 'docs brd srs adr runbook specs',
              Icon: FileText,
              run: () => go(`/project-content${qs}&tab=document`),
            },
            {
              id: 'diagrams',
              label: lang === 'id' ? 'Diagram Alur & Arsitektur (RAPTOR / Mermaid)' : 'Flow & Architecture Diagrams (RAPTOR / Mermaid)',
              hint: 'G then F',
              keywords: 'diagram flowchart raptor mermaid plantuml architecture',
              Icon: Network,
              run: () => go(`/project-content${qs}&tab=diagram`),
            },
            {
              id: 'schema',
              label: lang === 'id' ? 'Skema Database & ERD' : 'Database Schema & ERD',
              hint: 'G then E',
              keywords: 'db database schema erd sql tables relations',
              Icon: Database,
              run: () => go(`/project-content${qs}&tab=schema`),
            },
            {
              id: 'git',
              label: lang === 'id' ? 'Git Repositories & Webhook' : 'Git Repositories & Webhooks',
              hint: 'G then G',
              keywords: 'git github gitlab pr commit webhook',
              Icon: GitBranch,
              run: () => go(`/project-content${qs}&tab=git`),
            },
            {
              id: 'automations',
              label: lang === 'id' ? 'Aturan Otomasi (Rules Trigger → Action)' : 'Automation Rules (Trigger → Action)',
              hint: 'G then A',
              keywords: 'automation rules trigger action',
              Icon: Zap,
              run: () => go(`/project-tools${qs}&tab=automations`),
            },
            {
              id: 'workflows',
              label: lang === 'id' ? 'Workflow Gates & Pohon Fitur' : 'Workflow Gates & Feature Tree',
              hint: 'G then T',
              keywords: 'workflow gates feature tree stages',
              Icon: Workflow,
              run: () => go(`/project-tools${qs}&tab=workflows`),
            },
            {
              id: 'design-tokens',
              label: lang === 'id' ? 'Design System Tokens & Mockup' : 'Design System Tokens & Mockups',
              hint: 'G then U',
              keywords: 'design tokens figma ui ux mockup annotation',
              Icon: Palette,
              run: () => go(`/project-tools${qs}&tab=tokens`),
            },
            {
              id: 'channels',
              label: lang === 'id' ? 'Kanal ChatOps (Telegram, Discord, Slack)' : 'ChatOps Channels (Telegram, Discord, Slack)',
              hint: 'Notifications',
              keywords: 'telegram discord slack webhook notification',
              Icon: Bell,
              run: () => go(`/project-tools${qs}&tab=notifications`),
            },
            {
              id: 'members',
              label: lang === 'id' ? 'Kelola Anggota & Peran Proyek' : 'Manage Project Members & Roles',
              hint: 'G then M',
              keywords: 'members roles invite team permissions',
              Icon: UsersRound,
              run: () => go(`/project-members${qs}`),
            },
            {
              id: 'import',
              label: lang === 'id' ? 'Impor Backlog CSV' : 'Import CSV Backlog',
              hint: 'Import',
              keywords: 'csv import jira linear',
              Icon: FileSpreadsheet,
              run: () => go(`/import${qs}`),
            },
          ]
        : []),
      {
        id: 'theme',
        label: lang === 'id' ? 'Ganti Tema Gelap / Terang' : 'Toggle Dark / Light Theme',
        hint: '> theme',
        keywords: 'dark light theme mode',
        Icon: Moon,
        run: () => {
          toggleTheme();
          setOpen(false);
        },
      },
    ];

    const qLower = query.trim().replace(/^>\s*/, '').toLowerCase();
    if (!qLower) return list;
    return list.filter(
      (item) =>
        item.id === 'board-filter-query' ||
        item.label.toLowerCase().includes(qLower) ||
        item.keywords.toLowerCase().includes(qLower)
    );
  }, [activeProject, isBoardRoute, lang, openHomeSummary, query, router, toggleTheme]);

  const combinedCount = actions.length + results.length;
  const homeSummary = useMemo(
    () => (homeOpen ? computeHomeSummary(homeProjects) : { overdue: [], dueThisWeek: [], inProgress: [], pinned: [] }),
    [homeOpen, homeProjects]
  );

  const navigateSummaryCard = (item: HomeSummaryCard) => {
    setHomeOpen(false);
    const localSuffix = isLocalModeEnabled() ? '&local=1' : '';
    router.push(`/board?project=${encodeURIComponent(item.projectKey)}&item=${encodeURIComponent(item.card.id)}${localSuffix}`);
  };

  return (
    <>
      {chordArmed && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-indigo-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-lg backdrop-blur-xs dark:border-indigo-800 dark:bg-slate-900/95 dark:text-slate-200">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span>
            {lang === 'id'
              ? 'Chord G: B Board · O Ops · Q QA · D Dok · F Diagram · E Skema DB · A Rules · M Anggota'
              : 'G-chord: B Board · O Ops · Q QA · D Docs · F Diagram · E DB Schema · A Rules · M Members'}
          </span>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[95] flex items-start justify-center bg-slate-950/55 px-4 pt-[14vh] backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && combinedCount > 0) {
                    e.preventDefault();
                    setSelectedIndex((prev) => (prev + 1) % combinedCount);
                  } else if (e.key === 'ArrowUp' && combinedCount > 0) {
                    e.preventDefault();
                    setSelectedIndex((prev) => (prev - 1 + combinedCount) % combinedCount);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (selectedIndex < actions.length) {
                      actions[selectedIndex]?.run();
                    } else {
                      const hit = results[selectedIndex - actions.length];
                      if (hit) {
                        setOpen(false);
                        if (isBoardRoute && hit.kind === 'item' && hit.projectKey === activeProject) {
                          window.dispatchEvent(new CustomEvent('flowboard:open-board-card', { detail: { id: hit.id, key: hit.key } }));
                        } else {
                          router.push(hit.href);
                        }
                      }
                    }
                  }
                }}
                placeholder={
                  lang === 'id'
                    ? 'Ketik perintah, menu, key tiket (FB-12), dokumen, atau API...'
                    : 'Type command, module, item key (FB-12), doc, or endpoint...'
                }
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[56vh] overflow-y-auto p-2">
              {actions.length > 0 && (
                <div className="mb-2">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Navigasi & Aksi Cepat' : 'Quick Navigation & Actions'}
                  </p>
                  {actions.map((action, idx) => {
                    const Icon = action.Icon;
                    const active = selectedIndex === idx;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        onClick={action.run}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {action.id === 'theme' ? (
                            <Sun className="h-4 w-4 shrink-0 text-amber-500" />
                          ) : (
                            <Icon className="h-4 w-4 shrink-0 text-indigo-500" />
                          )}
                          <span className="truncate font-medium">{action.label}</span>
                        </span>
                        <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                          {action.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {(searching || results.length > 0) && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {searching
                      ? lang === 'id'
                        ? 'Mencari lintas proyek...'
                        : 'Searching across projects...'
                      : lang === 'id'
                        ? 'Hasil Pencarian Lintas Modul'
                        : 'Cross-Module Results'}
                  </p>
                  {results.map((hit, idx) => {
                    const flatIdx = actions.length + idx;
                    const active = selectedIndex === flatIdx;
                    return (
                      <button
                        key={`${hit.kind}:${hit.id}`}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          if (isBoardRoute && hit.kind === 'item' && hit.projectKey === activeProject) {
                            window.dispatchEvent(new CustomEvent('flowboard:open-board-card', { detail: { id: hit.id, key: hit.key } }));
                          } else {
                            router.push(hit.href);
                          }
                        }}
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">
                            {hit.key ? `${hit.key} · ` : ''}
                            {hit.title}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {hit.projectName} · {hit.subtitle}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] uppercase text-slate-400">
                          {hit.kind}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!actions.length && !results.length && !searching && (
                <p className="py-8 text-center text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Tidak ada perintah atau item yang cocok.'
                    : 'No matching commands or items.'}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Command className="h-3 w-3" />
                <span>
                  {lang === 'id'
                    ? '↑↓ pilih · Enter buka · Esc tutup'
                    : '↑↓ select · Enter open · Esc close'}
                </span>
              </span>
              <span className="hidden sm:inline font-mono">
                {lang === 'id' ? '⌘0 Ringkasan · Alt+1..9 Proyek · G lalu B/O/Q' : '⌘0 Summary · Alt+1..9 Switch · G then B/O/Q'}
              </span>
            </div>
          </div>
        </div>
      )}

      {homeOpen && (
        <div
          className="fixed inset-0 z-[96] flex items-start justify-center bg-slate-950/60 px-4 pt-[10vh] backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHomeOpen(false);
          }}
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Home className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Ringkasan Home Lintas Proyek' : 'Cross-Project Home Summary'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? `${homeProjects.length} proyek terpantau · Tekan Alt+1..9 untuk pindah cepat`
                      : `${homeProjects.length} tracked projects · Press Alt+1..9 to switch quickly`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHomeOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
              {(
                [
                  {
                    key: 'overdue',
                    title: lang === 'id' ? 'Terlambat (Overdue)' : 'Overdue',
                    items: homeSummary.overdue,
                    Icon: AlertTriangle,
                    accent: 'text-rose-600 dark:text-rose-400',
                  },
                  {
                    key: 'week',
                    title: lang === 'id' ? 'Tenggat Minggu Ini' : 'Due This Week',
                    items: homeSummary.dueThisWeek,
                    Icon: Clock,
                    accent: 'text-amber-600 dark:text-amber-400',
                  },
                  {
                    key: 'progress',
                    title: lang === 'id' ? 'Sedang Dikerjakan' : 'In Progress',
                    items: homeSummary.inProgress,
                    Icon: PlayCircle,
                    accent: 'text-indigo-600 dark:text-indigo-400',
                  },
                  {
                    key: 'pinned',
                    title: lang === 'id' ? 'Kartu Disematkan' : 'Pinned Cards',
                    items: homeSummary.pinned,
                    Icon: Pin,
                    accent: 'text-emerald-600 dark:text-emerald-400',
                  },
                ] as const
              ).map((group) => {
                const GroupIcon = group.Icon;
                return (
                  <div
                    key={group.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                        <GroupIcon className={`h-3.5 w-3.5 ${group.accent}`} />
                        {group.title}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {group.items.length}
                      </span>
                    </div>
                    {group.items.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-400">
                        {lang === 'id' ? 'Tidak ada item.' : 'No items.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {group.items.slice(0, 6).map((item) => (
                          <button
                            key={`${item.projectKey}:${item.card.id}`}
                            type="button"
                            onClick={() => navigateSummaryCard(item)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition-colors hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {item.projectIcon} {item.card.title}
                              </span>
                              <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400">
                                {item.projectName} · {item.columnName}
                                {item.card.dueDate ? ` · ${item.card.dueDate}` : ''}
                              </span>
                            </span>
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: item.projectAccent }}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
