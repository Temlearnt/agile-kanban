'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Info,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { LanguageToggle } from '../../components/LanguageToggle';
import { ThemeToggle } from '../../components/ThemeToggle';
import {
  DOCS_CONTENT,
  type DocArticle,
  type DocGroupId,
} from '../../lib/docs-catalog';
import { useLanguage } from '../../lib/i18n';
import { isWorkspaceLocalMode } from '../../lib/local-module-store';

const GROUP_ORDER: DocGroupId[] = ['getting-started', 'modules', 'integrations'];

export default function DocsPage() {
  const { lang, setLang } = useLanguage();
  const docPack = DOCS_CONTENT[lang];

  const [activeId, setActiveId] = useState<string>(docPack.articles[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLocalMode(isWorkspaceLocalMode());
      try {
        const topic = new URLSearchParams(window.location.search).get('topic');
        if (topic && DOCS_CONTENT.id.articles.some((a) => a.id === topic)) {
          setActiveId(topic);
        }
      } catch {
        // Ignore query parsing error
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return docPack.articles;
    return docPack.articles.filter((article) => {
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
  }, [docPack.articles, searchQuery]);

  const activeArticle: DocArticle = useMemo(() => {
    return (
      filteredArticles.find((a) => a.id === activeId) ||
      filteredArticles[0] ||
      docPack.articles.find((a) => a.id === activeId) ||
      docPack.articles[0]
    );
  }, [activeId, docPack.articles, filteredArticles]);

  const articleIndex = docPack.articles.findIndex((a) => a.id === activeArticle.id);
  const previousArticle = articleIndex > 0 ? docPack.articles[articleIndex - 1] : null;
  const nextArticle =
    articleIndex >= 0 && articleIndex < docPack.articles.length - 1
      ? docPack.articles[articleIndex + 1]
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
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('topic', id);
      window.history.replaceState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore URL update failures
    }
  };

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

  const renderSidebarNav = () => (
    <nav aria-label={docPack.menuTitle} className="space-y-6">
      {groupedArticles.length === 0 ? (
        <p className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-3 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          {docPack.noSearchResults}
        </p>
      ) : (
        groupedArticles.map((group) => (
          <div key={group.groupId}>
            <p className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            <ul className="space-y-0.5 border-l border-slate-200 dark:border-slate-800">
              {group.items.map((item) => {
                const isActive = item.id === activeArticle.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectArticle(item.id)}
                      className={`-ml-px flex w-full items-center justify-between gap-2 border-l py-1.5 pl-3.5 pr-2 text-left text-sm transition-colors ${
                        isActive
                          ? 'border-indigo-600 font-semibold text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                          : 'border-transparent font-normal text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200'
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

  return (
    <div className="min-h-screen bg-white text-slate-900 antialiased dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Top Documentation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0B0F17]/95">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen((v) => !v)}
              aria-label={docPack.menuTitle}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isMobileSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <FlowBoardIcon size={28} />
              <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                flowboard
              </span>
            </Link>
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>
            <span className="hidden items-center gap-1.5 text-sm font-medium text-indigo-600 sm:inline-flex dark:text-indigo-400">
              <BookOpen className="h-4 w-4" />
              {docPack.brandTag}
            </span>
          </div>

          <div className="hidden max-w-sm flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={docPack.searchPlaceholder}
                aria-label={docPack.searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={resolveTryHref('/dashboard')}
              className="hidden whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-500"
            >
              {docPack.workspaceLink}
            </Link>
            <Link
              href={resolveTryHref('/board')}
              className="hidden whitespace-nowrap rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 sm:inline-flex"
            >
              {docPack.boardLink}
            </Link>
            <ThemeToggle lang={lang} />
            <LanguageToggle lang={lang} onChange={setLang} />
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
              className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </header>

      {/* Mobile Drawer Sidebar */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 top-16 z-30 bg-slate-950/30 backdrop-blur-xs lg:hidden">
          <div className="h-full w-72 overflow-y-auto border-r border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B0F17]">
            {renderSidebarNav()}
          </div>
        </div>
      )}

      {/* 3-Column Laravel Docs Reading Layout */}
      <div className="mx-auto flex max-w-[1440px] gap-10 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Left Navigation Sidebar */}
        <aside className="sticky top-24 hidden h-[calc(100vh-7rem)] w-[264px] shrink-0 overflow-y-auto pr-4 lg:block">
          {renderSidebarNav()}
        </aside>

        {/* Center Documentation Content */}
        <main className="min-w-0 max-w-3xl flex-1 pb-20">
          {/* Breadcrumb & Title Header */}
          <div className="border-b border-slate-200/80 pb-6 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              <span>{docPack.groups[activeArticle.group]}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">{activeArticle.title}</span>
            </div>

            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              {activeArticle.title}
            </h1>

            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {activeArticle.summary}
            </p>

            {/* Unboxed Availability Indicator & Direct Module Link */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    activeArticle.modeScope === 'online'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>
                  {activeArticle.modeScope === 'online'
                    ? docPack.scopeOnline
                    : docPack.scopeBoth}
                </span>
              </div>

              {activeArticle.tryHref && (
                <Link
                  href={resolveTryHref(activeArticle.tryHref)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                >
                  <span>{activeArticle.tryLabel || docPack.boardLink}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>

          {/* Sections */}
          <div className="mt-8 space-y-12">
            {activeArticle.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  <a
                    href={`#${section.id}`}
                    className="group inline-flex items-center gap-2 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-indigo-500 opacity-60 transition-opacity group-hover:opacity-100">
                      #
                    </span>
                    <span>{section.heading}</span>
                  </a>
                </h2>

                <p className="mt-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                  {section.body}
                </p>

                {section.steps && section.steps.length > 0 && (
                  <ol className="mt-4 space-y-2.5">
                    {section.steps.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-indigo-200 bg-indigo-50/70 font-mono text-xs font-semibold tabular-nums text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="mt-4 space-y-2.5 pl-1">
                    {section.bullets.map((bullet, idx) => {
                      const colonIndex = bullet.indexOf(':');
                      const hasLead = colonIndex > 0 && colonIndex < 42;
                      return (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                        >
                          <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                          <span>
                            {hasLead ? (
                              <>
                                <strong className="font-semibold text-slate-900 dark:text-white">
                                  {bullet.slice(0, colonIndex + 1)}
                                </strong>
                                {bullet.slice(colonIndex + 1)}
                              </>
                            ) : (
                              bullet
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {section.table && section.table.rows.length > 0 && (
                  <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-900/90 dark:text-slate-300">
                        <tr>
                          {section.table.headers.map((header) => (
                            <th
                              key={header}
                              className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800"
                            >
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-slate-800/80 dark:bg-slate-950/40">
                        {section.table.rows.map((row, rowIdx) => (
                          <tr key={rowIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                            {row.map((cell, cellIdx) => (
                              <td
                                key={cellIdx}
                                className={`px-4 py-2.5 align-top leading-relaxed ${
                                  cellIdx === 0
                                    ? 'font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {section.code && (
                  <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
                      <span className="font-medium">{section.code.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopySnippet(`${section.id}-code`, section.code!.snippet)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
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
                    className={`mt-5 flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${
                      section.tip.tone === 'warn'
                        ? 'border-amber-200/90 bg-amber-50/50 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
                        : 'border-indigo-200/90 bg-indigo-50/50 text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200'
                    }`}
                  >
                    {section.tip.tone === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <p>{section.tip.text}</p>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Previous / Next Module Navigation */}
          <div className="mt-14 grid gap-4 border-t border-slate-200/80 pt-8 sm:grid-cols-2 dark:border-slate-800">
            {previousArticle ? (
              <button
                type="button"
                onClick={() => selectArticle(previousArticle.id)}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-indigo-500"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {docPack.previousLabel}
                </span>
                <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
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
                className="flex flex-col items-end rounded-xl border border-slate-200 bg-white p-4 text-right transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-indigo-500"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {docPack.nextLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
                <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {nextArticle.title}
                </span>
              </button>
            )}
          </div>
        </main>

        {/* Right Sticky Table of Contents ("On This Page") */}
        <aside className="sticky top-24 hidden h-[calc(100vh-7rem)] w-[220px] shrink-0 overflow-y-auto xl:block">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {docPack.onThisPage}
          </p>
          <ul className="mt-3 space-y-2 text-xs">
            {activeArticle.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block leading-snug text-slate-600 transition-colors hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
                >
                  {section.heading}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
