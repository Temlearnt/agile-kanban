'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Globe,
  Info,
  Menu,
  Monitor,
  RotateCcw,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { LanguageToggle } from '../../components/LanguageToggle';
import { ThemeToggle } from '../../components/ThemeToggle';
import {
  DOCS_CONTENT,
  type DocArticle,
  type DocGroupId,
  type DocPlatformId,
  type DocRoleId,
} from '../../lib/docs-catalog';
import { useLanguage } from '../../lib/i18n';
import { isWorkspaceLocalMode } from '../../lib/local-module-store';

const GROUP_ORDER: DocGroupId[] = [
  'getting-started',
  'platforms',
  'roles',
  'modules',
  'integrations',
];

const PLATFORM_IDS: Exclude<DocPlatformId, 'all'>[] = ['website', 'cli', 'desktop'];

const ROLE_IDS: Exclude<DocRoleId, 'all'>[] = [
  'pm_po',
  'developer',
  'qa',
  'devops',
  'security',
  'designer_analyst',
  'stakeholder',
];

const PLATFORM_PREFERRED_ARTICLE: Record<Exclude<DocPlatformId, 'all'>, string> = {
  website: 'platform-website',
  cli: 'cli-vscode',
  desktop: 'platform-desktop-lan',
};

const ROLE_PREFERRED_ARTICLE: Record<Exclude<DocRoleId, 'all'>, string> = {
  pm_po: 'role-pm-po',
  developer: 'role-developer',
  qa: 'role-qa',
  devops: 'role-devops-sre',
  security: 'role-security',
  designer_analyst: 'role-designer-analyst',
  stakeholder: 'role-stakeholder',
};

function isValidPlatformId(value: string | null): value is DocPlatformId {
  return value === 'all' || value === 'website' || value === 'cli' || value === 'desktop';
}

function isValidRoleId(value: string | null): value is DocRoleId {
  return (
    value === 'all' ||
    value === 'pm_po' ||
    value === 'developer' ||
    value === 'qa' ||
    value === 'devops' ||
    value === 'security' ||
    value === 'designer_analyst' ||
    value === 'stakeholder'
  );
}

function renderInlineProse(text: string) {
  if (!text.includes('`')) return text;
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.length >= 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.86em] font-medium text-slate-900 dark:bg-slate-800 dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function matchesPlatformAndRole(
  article: DocArticle,
  platformFilter: DocPlatformId,
  roleFilter: DocRoleId
): boolean {
  if (platformFilter !== 'all') {
    if (!article.platforms || !article.platforms.includes(platformFilter)) {
      return false;
    }
  }
  if (roleFilter !== 'all') {
    if (!article.roles || !article.roles.includes(roleFilter)) {
      return false;
    }
  }
  return true;
}

export default function DocsPage() {
  const { lang, setLang } = useLanguage();
  const docPack = DOCS_CONTENT[lang];

  const [activeId, setActiveId] = useState<string>(docPack.articles[0].id);
  const [platformFilter, setPlatformFilter] = useState<DocPlatformId>('all');
  const [roleFilter, setRoleFilter] = useState<DocRoleId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLocalMode(isWorkspaceLocalMode());
      try {
        const params = new URLSearchParams(window.location.search);
        const topic = params.get('topic');
        const platform = params.get('platform');
        const role = params.get('role');
        if (isValidPlatformId(platform)) {
          setPlatformFilter(platform);
        }
        if (isValidRoleId(role)) {
          setRoleFilter(role);
        }
        if (topic && DOCS_CONTENT.id.articles.some((a) => a.id === topic)) {
          setActiveId(topic);
        }
      } catch {
        // Ignore query parsing error
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const syncUrlParams = (
    nextTopic: string,
    nextPlatform: DocPlatformId,
    nextRole: DocRoleId
  ) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('topic', nextTopic);
      if (nextPlatform === 'all') url.searchParams.delete('platform');
      else url.searchParams.set('platform', nextPlatform);
      if (nextRole === 'all') url.searchParams.delete('role');
      else url.searchParams.set('role', nextRole);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore URL update failures
    }
  };

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docPack.articles.filter((article) => {
      if (!matchesPlatformAndRole(article, platformFilter, roleFilter)) {
        return false;
      }
      if (!q) return true;
      if (article.title.toLowerCase().includes(q)) return true;
      if (article.summary.toLowerCase().includes(q)) return true;
      return article.sections.some(
        (sec) =>
          sec.heading.toLowerCase().includes(q) ||
          sec.body.toLowerCase().includes(q) ||
          sec.steps?.some((s) => s.toLowerCase().includes(q)) ||
          sec.bullets?.some((b) => b.toLowerCase().includes(q)) ||
          sec.code?.snippet.toLowerCase().includes(q) ||
          sec.tip?.text.toLowerCase().includes(q) ||
          sec.table?.rows.some((row) => row.some((cell) => cell.toLowerCase().includes(q)))
      );
    });
  }, [docPack.articles, platformFilter, roleFilter, searchQuery]);

  const activeArticle: DocArticle = useMemo(() => {
    return (
      filteredArticles.find((a) => a.id === activeId) ||
      filteredArticles[0] ||
      docPack.articles.find((a) => a.id === activeId) ||
      docPack.articles[0]
    );
  }, [activeId, docPack.articles, filteredArticles]);

  const navigationPool = filteredArticles.length > 0 ? filteredArticles : docPack.articles;
  const articleIndex = navigationPool.findIndex((a) => a.id === activeArticle.id);
  const previousArticle = articleIndex > 0 ? navigationPool[articleIndex - 1] : null;
  const nextArticle =
    articleIndex >= 0 && articleIndex < navigationPool.length - 1
      ? navigationPool[articleIndex + 1]
      : null;

  const groupedArticles = useMemo(() => {
    return GROUP_ORDER.map((groupId) => ({
      groupId,
      label: docPack.groups[groupId],
      items: filteredArticles.filter((a) => a.group === groupId),
    })).filter((g) => g.items.length > 0);
  }, [docPack.groups, filteredArticles]);

  const selectArticle = (id: string) => {
    setActiveId(id);
    setIsMobileSidebarOpen(false);
    syncUrlParams(id, platformFilter, roleFilter);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore scroll failures
    }
  };

  const applyFilter = (
    nextPlatform: DocPlatformId,
    nextRole: DocRoleId,
    preferredKind?: 'platform' | 'role'
  ) => {
    setPlatformFilter(nextPlatform);
    setRoleFilter(nextRole);
    setIsMobileSidebarOpen(false);

    const nextMatches = docPack.articles.filter((article) =>
      matchesPlatformAndRole(article, nextPlatform, nextRole)
    );

    let nextTopic = activeId;
    if (preferredKind === 'role' && nextRole !== 'all') {
      const targetId = ROLE_PREFERRED_ARTICLE[nextRole];
      if (nextMatches.some((a) => a.id === targetId)) {
        nextTopic = targetId;
      }
    } else if (preferredKind === 'platform' && nextPlatform !== 'all') {
      const targetId = PLATFORM_PREFERRED_ARTICLE[nextPlatform];
      if (nextMatches.some((a) => a.id === targetId)) {
        nextTopic = targetId;
      }
    }

    if (!nextMatches.some((a) => a.id === nextTopic) && nextMatches[0]) {
      nextTopic = nextMatches[0].id;
    }

    setActiveId(nextTopic);
    syncUrlParams(nextTopic, nextPlatform, nextRole);
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    applyFilter('all', 'all');
  };

  const hasActiveFilter =
    platformFilter !== 'all' || roleFilter !== 'all' || searchQuery.trim().length > 0;

  const resolveTryHref = (href: string) => {
    if (!localMode) return href;
    return href.includes('?') ? `${href}&local=1` : `${href}?local=1`;
  };

  const handleCopySnippet = async (key: string, snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard not available
    }
  };

  const getPlatformIcon = (platform: Exclude<DocPlatformId, 'all'>) => {
    if (platform === 'cli') return <Terminal className="h-3.5 w-3.5 shrink-0" />;
    if (platform === 'desktop') return <Monitor className="h-3.5 w-3.5 shrink-0" />;
    return <Globe className="h-3.5 w-3.5 shrink-0" />;
  };

  const renderSidebarNav = () => (
    <nav aria-label={docPack.menuTitle} className="space-y-7">
      {groupedArticles.length === 0 ? (
        <div className="space-y-3 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <p>{docPack.noSearchResults}</p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {docPack.resetFilterLabel}
            </button>
          )}
        </div>
      ) : (
        groupedArticles.map((group) => (
          <div key={group.groupId}>
            <p className="mb-2 px-2 text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-200">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = item.id === activeArticle.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectArticle(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] transition-colors ${
                        isActive
                          ? 'bg-indigo-50/90 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'font-normal text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/70 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="leading-snug">{item.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </nav>
  );

  const showQuickDirectory =
    activeArticle.id === 'getting-started' && !hasActiveFilter;

  const activePlatformsText =
    activeArticle.platforms && activeArticle.platforms.length > 0
      ? activeArticle.platforms.map((p) => docPack.platforms[p]).join(', ')
      : null;

  const activeRolesText =
    activeArticle.roles && activeArticle.roles.length > 0
      ? activeArticle.roles.length === ROLE_IDS.length
        ? docPack.allRolesLabel
        : activeArticle.roles.map((r) => docPack.roles[r]).join(', ')
      : null;

  return (
    <div className="min-h-screen bg-white text-slate-900 antialiased dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Primary Top Bar + Architectural Platform/Role Sub-Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0B0F17]/95">
        <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen((v) => !v)}
              aria-label={docPack.menuTitle}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isMobileSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <FlowBoardIcon size={26} />
              <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                flowboard
              </span>
            </Link>
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>
            <span className="hidden items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600 sm:inline-flex dark:text-slate-300">
              <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {docPack.brandTag}
            </span>
          </div>

          <div className="hidden max-w-md flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={docPack.searchPlaceholder}
                aria-label={docPack.searchPlaceholder}
                className="w-full rounded-md border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <Link
              href={resolveTryHref('/dashboard')}
              className="hidden whitespace-nowrap shrink-0 text-xs font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline sm:inline-flex dark:text-slate-300 dark:hover:text-white"
            >
              {docPack.workspaceLink}
            </Link>
            <Link
              href={resolveTryHref('/board')}
              className="hidden items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-600 sm:inline-flex dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <span>{docPack.boardLink}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3 dark:border-slate-800">
              <ThemeToggle lang={lang} />
              <LanguageToggle lang={lang} onChange={setLang} />
            </div>
          </div>
        </div>

        {/* Clean Underline Platform Tabs + Compact Role Lens Bar */}
        <div className="border-t border-slate-100 dark:border-slate-800/80">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div
              role="tablist"
              aria-label={docPack.platformFilterLabel}
              className="no-scrollbar flex items-center gap-5 overflow-x-auto overflow-y-hidden sm:overflow-visible"
            >
              <button
                type="button"
                role="tab"
                aria-selected={platformFilter === 'all'}
                onClick={() => applyFilter('all', roleFilter, 'platform')}
                className={`whitespace-nowrap shrink-0 border-b-2 py-2.5 text-xs font-medium transition-colors ${
                  platformFilter === 'all'
                    ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {docPack.allPlatformsLabel}
              </button>
              {PLATFORM_IDS.map((pid) => {
                const isSelected = platformFilter === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => applyFilter(pid, roleFilter, 'platform')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 py-2.5 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {getPlatformIcon(pid)}
                    <span>{docPack.platforms[pid]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 py-1.5">
              <label
                htmlFor="docs-role-filter"
                className="text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                {docPack.roleFilterLabel}
              </label>
              <div className="relative">
                <select
                  id="docs-role-filter"
                  value={roleFilter}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (isValidRoleId(nextVal)) {
                      applyFilter(platformFilter, nextVal, 'role');
                    }
                  }}
                  className="appearance-none rounded-md border border-slate-200 bg-white py-1 pl-2.5 pr-8 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600"
                >
                  <option value="all">{docPack.allRolesLabel}</option>
                  {ROLE_IDS.map((rid) => (
                    <option key={rid} value={rid}>
                      {docPack.roles[rid]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              </div>

              <span className="hidden text-xs tabular-nums text-slate-400 sm:inline dark:text-slate-500">
                {filteredArticles.length}/{docPack.articles.length}
              </span>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{docPack.resetFilterLabel}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile search input */}
        <div className="border-t border-slate-100 px-4 py-2 md:hidden dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={docPack.searchPlaceholder}
              className="w-full rounded-md border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100"
            />
          </div>
        </div>
      </header>

      {/* Mobile Drawer Sidebar */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 top-[106px] z-30 bg-slate-950/30 backdrop-blur-xs lg:hidden">
          <div className="h-full w-72 overflow-y-auto border-r border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B0F17]">
            {renderSidebarNav()}
          </div>
        </div>
      )}

      {/* 3-Column Editorial Documentation Layout */}
      <div className="mx-auto flex max-w-[1440px] gap-12 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Left Navigation Sidebar */}
        <aside className="sticky top-32 hidden h-[calc(100vh-9rem)] w-[268px] shrink-0 overflow-y-auto pr-4 lg:block">
          {renderSidebarNav()}
        </aside>

        {/* Center Editorial Reading Column */}
        <main className="min-w-0 max-w-3xl flex-1 pb-24">
          {/* Breadcrumb, Title & Clean Unboxed Metadata */}
          <header className="border-b border-slate-200/80 pb-7 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{docPack.groups[activeArticle.group]}</span>
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">
                /
              </span>
              <span className="text-indigo-600 dark:text-indigo-400">
                {activeArticle.title}
              </span>
            </p>

            <h1 className="mt-3 text-balance font-display text-3xl font-bold tracking-[-0.025em] text-slate-900 sm:text-[2.25rem] sm:leading-[1.15] dark:text-white">
              {activeArticle.title}
            </h1>

            <p className="mt-3.5 text-[16.5px] leading-relaxed text-slate-600 dark:text-slate-300">
              {renderInlineProse(activeArticle.summary)}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={
                    activeArticle.modeScope === 'online'
                      ? 'font-medium text-amber-700 dark:text-amber-400'
                      : 'font-medium text-slate-700 dark:text-slate-300'
                  }
                >
                  {activeArticle.modeScope === 'online'
                    ? docPack.scopeOnline
                    : docPack.scopeBoth}
                </span>

                {activePlatformsText && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span>{activePlatformsText}</span>
                  </>
                )}

                {activeRolesText && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span>{activeRolesText}</span>
                  </>
                )}

                {activeArticle.readMinutes && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className="font-mono tabular-nums">
                      ~{activeArticle.readMinutes} {docPack.readTimeUnit}
                    </span>
                  </>
                )}
              </div>

              {activeArticle.tryHref && (
                <div className="flex flex-wrap items-center gap-3">
                  {(activeArticle.id === 'cli-vscode' ||
                    activeArticle.id === 'kanban-folder-ai') && (
                    <>
                      <a
                        href="/api/cli/download?os=windows"
                        download="install-flowboard-cli.bat"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'id' ? 'Unduh CLI Windows (.bat)' : 'Windows CLI (.bat)'}
                        </span>
                      </a>
                      <a
                        href="/api/cli/download?os=ubuntu"
                        download="install-flowboard-cli.sh"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'id' ? 'Unduh CLI Ubuntu/Mac (.sh)' : 'Ubuntu/Mac CLI (.sh)'}
                        </span>
                      </a>
                    </>
                  )}
                  <Link
                    href={resolveTryHref(activeArticle.tryHref)}
                    className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-semibold text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-400"
                  >
                    <span>{activeArticle.tryLabel || docPack.boardLink}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </header>

          {/* Architectural Hairline Index Directory (Shown on Getting Started Overview) */}
          {showQuickDirectory && (
            <section className="mt-10 border-b border-slate-200/80 pb-10 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {docPack.quickDirectoryTitle}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {docPack.quickDirectorySubtitle}
              </p>

              <div className="mt-6 grid gap-10 md:grid-cols-12">
                {/* Column 1: By Platform (01 - 03) */}
                <div className="md:col-span-5">
                  <p className="border-b border-slate-200 pb-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-200">
                    {docPack.platformFilterLabel}
                  </p>
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {PLATFORM_IDS.map((pid, idx) => {
                      const targetId = PLATFORM_PREFERRED_ARTICLE[pid];
                      const targetArticle = docPack.articles.find((a) => a.id === targetId);
                      if (!targetArticle) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => applyFilter(pid, 'all', 'platform')}
                          className="group flex w-full items-start justify-between gap-3 py-3 text-left transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                              0{idx + 1}.
                            </span>
                            <div>
                              <span className="block text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                                {docPack.platforms[pid]}
                              </span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                {targetArticle.title}
                              </span>
                            </div>
                          </div>
                          <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600 dark:text-slate-700 dark:group-hover:text-indigo-400" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Column 2: By Role (01 - 07) */}
                <div className="md:col-span-7">
                  <p className="border-b border-slate-200 pb-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-200">
                    {docPack.roleFilterLabel}
                  </p>
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {ROLE_IDS.map((rid, idx) => {
                      const targetId = ROLE_PREFERRED_ARTICLE[rid];
                      const targetArticle = docPack.articles.find((a) => a.id === targetId);
                      if (!targetArticle) return null;
                      return (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => applyFilter('all', rid, 'role')}
                          className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors"
                        >
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                              0{idx + 1}.
                            </span>
                            <span className="w-32 shrink-0 text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                              {docPack.roles[rid]}
                            </span>
                            <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {targetArticle.title}
                            </span>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600 dark:text-slate-700 dark:group-hover:text-indigo-400" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Article Sections */}
          <div className="mt-10 space-y-12">
            {activeArticle.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-32">
                <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  <a
                    href={`#${section.id}`}
                    className="group inline-flex items-center gap-2 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span>{renderInlineProse(section.heading)}</span>
                    <span
                      aria-hidden="true"
                      className="text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-600"
                    >
                      #
                    </span>
                  </a>
                </h2>

                <p className="mt-3 text-[15.5px] leading-[1.7] text-slate-700 dark:text-slate-300">
                  {renderInlineProse(section.body)}
                </p>

                {section.steps && section.steps.length > 0 && (
                  <ol className="mt-5 divide-y divide-slate-100 border-y border-slate-200/80 dark:divide-slate-800/70 dark:border-slate-800">
                    {section.steps.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-baseline gap-4 py-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{renderInlineProse(step)}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="mt-4 space-y-2.5">
                    {section.bullets.map((bullet, idx) => {
                      const colonIndex = bullet.indexOf(':');
                      const hasLead = colonIndex > 0 && colonIndex < 48;
                      return (
                        <li
                          key={idx}
                          className="flex items-start gap-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 select-none font-mono text-slate-400 dark:text-slate-500"
                          >
                            —
                          </span>
                          <span>
                            {hasLead ? (
                              <>
                                <strong className="font-semibold text-slate-900 dark:text-white">
                                  {renderInlineProse(bullet.slice(0, colonIndex + 1))}
                                </strong>
                                {renderInlineProse(bullet.slice(colonIndex + 1))}
                              </>
                            ) : (
                              renderInlineProse(bullet)
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {section.table && section.table.rows.length > 0 && (
                  <div className="mt-6 overflow-x-auto border-y border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                          {section.table.headers.map((header) => (
                            <th key={header} className="px-3.5 py-2.5">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                        {section.table.rows.map((row, rowIdx) => (
                          <tr
                            key={rowIdx}
                            className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-900/40"
                          >
                            {row.map((cell, cellIdx) => (
                              <td
                                key={cellIdx}
                                className={`px-3.5 py-2.5 align-top leading-relaxed ${
                                  cellIdx === 0
                                    ? 'font-mono text-xs font-semibold text-slate-900 dark:text-indigo-300'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {renderInlineProse(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {section.code && (
                  <div className="mt-5 overflow-hidden rounded-lg border border-slate-800 bg-[#0D1117] text-slate-100">
                    <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/70 px-4 py-2 text-xs text-slate-400">
                      <span className="font-mono font-medium text-slate-300">
                        {section.code.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopySnippet(`${section.id}-code`, section.code!.snippet)
                        }
                        className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                      >
                        {copiedKey === `${section.id}-code` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{docPack.copiedLabel}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>{docPack.copyLabel}</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-200 sm:text-[13px]">
                      <code>{section.code.snippet}</code>
                    </pre>
                  </div>
                )}

                {section.tip && (
                  <div
                    className={`mt-5 flex items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed ${
                      section.tip.tone === 'warn'
                        ? 'border-amber-200 bg-amber-50/50 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50/80 text-slate-800 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200'
                    }`}
                  >
                    {section.tip.tone === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <p>{renderInlineProse(section.tip.text)}</p>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Previous / Next Module Navigation */}
          <div className="mt-16 grid gap-6 border-t border-slate-200/80 pt-8 sm:grid-cols-2 dark:border-slate-800">
            {previousArticle ? (
              <button
                type="button"
                onClick={() => selectArticle(previousArticle.id)}
                className="group flex flex-col items-start text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 group-hover:text-indigo-600 dark:text-slate-400 dark:group-hover:text-indigo-400">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {docPack.previousLabel}
                </span>
                <span className="mt-1 text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                  {previousArticle.title}
                </span>
              </button>
            ) : (
              <div />
            )}

            {nextArticle && (
              <button
                type="button"
                onClick={() => selectArticle(nextArticle.id)}
                className="group flex flex-col items-end text-right"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 group-hover:text-indigo-600 dark:text-slate-400 dark:group-hover:text-indigo-400">
                  {docPack.nextLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
                <span className="mt-1 text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                  {nextArticle.title}
                </span>
              </button>
            )}
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 text-xs text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
            <span>
              © 2026 Putu Sutha Satyawan · FlowBoard · MIT License
            </span>
            <div className="flex items-center gap-4">
              <a
                href="https://github.com/Temlearnt"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 dark:hover:text-white"
              >
                @Temlearnt
              </a>
              <a
                href="https://github.com/Temlearnt/agile-kanban"
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 dark:hover:text-white"
              >
                GitHub
              </a>
            </div>
          </footer>
        </main>

        {/* Right Sticky Table of Contents ("On This Page") */}
        <aside className="sticky top-32 hidden h-[calc(100vh-9rem)] w-[216px] shrink-0 overflow-y-auto border-l border-slate-100 pl-5 xl:block dark:border-slate-800/70">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-200">
            {docPack.onThisPage}
          </p>
          <ul className="mt-3 space-y-2 text-xs">
            {activeArticle.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block leading-snug text-slate-500 transition-colors hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
                >
                  {renderInlineProse(section.heading)}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
