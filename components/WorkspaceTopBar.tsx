'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Kanban,
} from 'lucide-react';
import { FlowBoardIcon } from './Logo';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';
import type { Lang } from '../lib/i18n';

export type ProjectNavSection = 'board' | 'operations' | 'content' | 'tools' | 'import';

const LABELS = {
  id: {
    allProjects: 'Workspace',
    board: 'Papan Kanban',
    operations: 'Sprint & QA',
    content: 'Dokumen & Git',
    tools: 'Workflow & Desain',
    import: 'Impor CSV',
    backBoard: 'Ke Papan',
  },
  en: {
    allProjects: 'Workspace',
    board: 'Kanban Board',
    operations: 'Sprints & QA',
    content: 'Docs & Git',
    tools: 'Workflows & Design',
    import: 'Import CSV',
    backBoard: 'Back to board',
  },
} as const;

export function WorkspaceTopBar({
  project,
  projectName,
  activeSection,
  lang,
  onChangeLang,
  rightExtra,
}: {
  project: string;
  projectName?: string;
  activeSection: ProjectNavSection;
  lang: Lang;
  onChangeLang: (next: Lang) => void;
  rightExtra?: React.ReactNode;
}) {
  const t = LABELS[lang];
  const qs = project ? `?project=${encodeURIComponent(project)}` : '';

  const navItems: Array<{
    key: ProjectNavSection;
    label: string;
    href: string;
    Icon: typeof Kanban;
  }> = [
    { key: 'board', label: t.board, href: `/board${qs}`, Icon: Kanban },
    { key: 'operations', label: t.operations, href: `/operations${qs}`, Icon: ClipboardCheck },
    { key: 'content', label: t.content, href: `/project-content${qs}`, Icon: FileText },
    { key: 'tools', label: t.tools, href: `/project-tools${qs}`, Icon: GitMerge },
    { key: 'import', label: t.import, href: `/import${qs}`, Icon: FileSpreadsheet },
  ];

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#111827]/95 print:hidden">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Brand & Project Crumb */}
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/dashboard"
            className="flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 text-slate-900 transition-colors hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
          >
            <FlowBoardIcon size={28} />
            <span className="font-display text-base font-semibold tracking-tight">flowboard</span>
          </Link>
          <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
          <Link
            href="/dashboard"
            className="hidden text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 sm:inline whitespace-nowrap"
          >
            {t.allProjects}
          </Link>
          {(projectName || project) && (
            <>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
              <span className="hidden max-w-[160px] truncate font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 md:inline">
                {projectName || project}
              </span>
            </>
          )}
        </div>

        {/* Center: Unified Project Module Switcher */}
        {project && (
          <nav
            aria-label="Project modules"
            className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-[#F8F9FB] p-1 dark:border-slate-800 dark:bg-slate-900/70 lg:flex"
          >
            {navItems.map(({ key, label, href, Icon }) => {
              const isActive = activeSection === key;
              return (
                <Link
                  key={key}
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right: Utilities & Back Action */}
        <div className="flex shrink-0 items-center gap-2">
          {rightExtra}
          <ThemeToggle lang={lang} />
          <LanguageToggle lang={lang} onChange={onChangeLang} />
          {activeSection !== 'board' && project && (
            <Link
              href={`/board${qs}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.backBoard}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile horizontal switcher strip */}
      {project && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-1.5 dark:border-slate-800/80 lg:hidden">
          {navItems.map(({ key, label, href, Icon }) => {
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
