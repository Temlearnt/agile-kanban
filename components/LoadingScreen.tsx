'use client';

import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { useHydrated, useHydratedReducedMotion } from '../hooks/useHydratedReducedMotion';
import { useLanguage } from '../lib/i18n';
import { FlowBoardIcon } from './Logo';

interface LoadingScreenProps {
  progress?: number;
  message?: string;
}

const COLUMN_LABELS = {
  id: ['Rencana', 'Proses', 'Selesai'],
  en: ['To Do', 'Doing', 'Done'],
} as const;

export function LoadingScreen({
  progress = 85,
  message,
}: LoadingScreenProps) {
  const { lang } = useLanguage();
  const hydrated = useHydrated();
  const prefersReducedMotion = useHydratedReducedMotion();
  const [activeCol, setActiveCol] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveCol((prev) => (prev + 1) % 3);
    }, 700);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion]);

  const clampedProgress = Math.min(100, Math.max(10, progress));
  const labels = COLUMN_LABELS[lang];
  const displayMessage =
    message ||
    (lang === 'id' ? 'Menyiapkan papan proyek...' : 'Loading your project board...');

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F8F9FB]/95 px-6 backdrop-blur-sm dark:bg-slate-950/95"
    >
      <div className="w-full max-w-[260px] text-center select-none">
        <div className="mx-auto mb-5 flex items-center justify-center gap-2">
          <FlowBoardIcon size={26} />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            flowboard
          </span>
        </div>

        {/* Simple Kanban board where one task card moves across columns */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 grid w-full grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          {labels.map((label, colIndex) => {
            const isActive = (prefersReducedMotion ? 1 : activeCol) === colIndex;
            const isDone = colIndex === 2;
            return (
              <div
                key={label}
                className="flex h-[68px] flex-col rounded-lg bg-slate-50 p-1.5 dark:bg-slate-800/70"
              >
                <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">
                  {label}
                </span>
                <div className="mt-1.5 flex flex-1 items-center justify-center">
                  {isActive ? (
                    <motion.div
                      layoutId={
                        hydrated && !prefersReducedMotion ? 'loading-kanban-card' : undefined
                      }
                      transition={{
                        type: 'spring',
                        stiffness: 360,
                        damping: 28,
                      }}
                      className={`flex h-9 w-full flex-col justify-center rounded-md border px-1.5 shadow-xs ${
                        isDone
                          ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-500/70 dark:bg-emerald-950/50'
                          : 'border-indigo-500 bg-white dark:border-indigo-400 dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`h-1 w-6 rounded-full ${
                            isDone
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : 'bg-indigo-600 dark:bg-indigo-400'
                          }`}
                        />
                        {isDone && (
                          <Check className="h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </div>
                      <span className="mt-1.5 h-1 w-9 rounded-full bg-slate-200 dark:bg-slate-700" />
                    </motion.div>
                  ) : (
                    <div className="h-9 w-full rounded-md border border-dashed border-slate-200/80 dark:border-slate-700/60" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mx-auto mb-2.5 h-1 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <motion.div
            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
            initial={hydrated && !prefersReducedMotion ? { width: '10%' } : false}
            animate={{ width: `${clampedProgress}%` }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          />
        </div>

        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          {displayMessage}
        </p>
      </div>
    </div>
  );
}
