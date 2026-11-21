'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FlowBoardIcon } from './Logo';

interface LoadingScreenProps {
  progress?: number;
  message?: string;
}

const COLUMNS = ['Rencana', 'Proses', 'Selesai'] as const;

export function LoadingScreen({
  progress = 85,
  message = 'Memuat papan proyek...',
}: LoadingScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const clampedProgress = Math.min(100, Math.max(8, progress));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50/95 px-6 backdrop-blur-sm dark:bg-slate-950/95"
    >
      <div className="w-full max-w-xs text-center select-none">
        <div className="mx-auto mb-5 flex items-center justify-center gap-2.5">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            flowboard
          </span>
        </div>

        {/* Mini Kanban 3-column flow indicator */}
        <div
          aria-hidden="true"
          className="perspective-container mx-auto mb-5 grid w-44 grid-cols-3 gap-2 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          {COLUMNS.map((col, index) => (
            <div
              key={col}
              className="flex h-14 flex-col justify-between rounded-lg bg-slate-100/80 p-1.5 dark:bg-slate-800/70"
            >
              <div className="h-1 w-6 rounded-full bg-slate-300 dark:bg-slate-600" />
              {index === 0 && (
                <motion.div
                  className="h-5 w-full rounded-md bg-indigo-600 shadow-xs"
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                          x: [0, 48, 96, 0],
                          rotateY: [0, 14, 0, -14, 0],
                          scale: [1, 1.06, 1, 0.98, 1],
                        }
                  }
                  transition={{
                    duration: 2.1,
                    repeat: Infinity,
                    ease: [0.16, 1, 0.3, 1],
                    times: [0, 0.35, 0.7, 1],
                  }}
                />
              )}
              {index !== 0 && (
                <div className="h-3 w-full rounded bg-slate-200/70 dark:bg-slate-700/50" />
              )}
            </div>
          ))}
        </div>

        {/* Thin progress track */}
        <div className="mx-auto mb-3 h-1 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <motion.div
            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
            initial={{ width: '10%' }}
            animate={{ width: `${clampedProgress}%` }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          />
        </div>

        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          {message}
        </p>
      </div>
    </div>
  );
}
