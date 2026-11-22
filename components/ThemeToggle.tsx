'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';
import type { Lang } from '../lib/i18n';

export function ThemeToggle({ lang = 'id' }: { lang?: Lang }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark
    ? lang === 'id'
      ? 'Beralih ke mode terang'
      : 'Switch to light mode'
    : lang === 'id'
    ? 'Beralih ke mode gelap'
    : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      className="inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-[#F8F9FB] px-2 text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
