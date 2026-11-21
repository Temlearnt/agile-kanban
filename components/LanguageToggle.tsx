'use client';

import React from 'react';
import type { Lang } from '../lib/i18n';

interface LanguageToggleProps {
  lang: Lang;
  onChange: (lang: Lang) => void;
  variant?: 'light' | 'subtle';
}

export function LanguageToggle({
  lang,
  onChange,
  variant = 'light',
}: LanguageToggleProps) {
  return (
    <div
      role="group"
      aria-label={lang === 'id' ? 'Pilih bahasa' : 'Select language'}
      className={`inline-flex shrink-0 items-center rounded-lg border p-0.5 text-xs font-semibold ${
        variant === 'light'
          ? 'border-slate-200 bg-[#F8F9FB] dark:border-slate-700 dark:bg-slate-800/80'
          : 'border-slate-200/80 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-800/80'
      }`}
    >
      {(['id', 'en'] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => onChange(code)}
            aria-pressed={active}
            className={`min-h-[32px] whitespace-nowrap rounded-md px-2.5 py-1 uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              active
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
