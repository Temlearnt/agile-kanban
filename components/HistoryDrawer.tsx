'use client';

import React from 'react';
import { ArrowRight, Clock, Eye, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { CardHistoryItem } from '../lib/types';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  history: CardHistoryItem[];
}

export function HistoryDrawer({ isOpen, onClose, history }: HistoryDrawerProps) {
  const { lang } = useLanguage();
  if (!isOpen) return null;

  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Histori Aktivitas Papan' : 'Board Activity History'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={lang === 'id' ? 'Tutup histori' : 'Close history'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
          {history.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="line-clamp-1 font-semibold text-slate-900 dark:text-white">
                  {item.cardTitle}
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                  {new Date(item.timestamp).toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span>{item.action}</span>
                {item.fromColumn && item.toColumn && (
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                    <span>{item.fromColumn}</span>
                    <ArrowRight className="h-3 w-3" />
                    <span>{item.toColumn}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-400 dark:border-slate-700/50">
                <span className="flex items-center gap-1">
                  {item.userRole === 'admin' ? (
                    <ShieldCheck className="h-3 w-3 text-indigo-500" />
                  ) : (
                    <Eye className="h-3 w-3 text-slate-400" />
                  )}
                  {item.userName}
                </span>
                <span className="font-mono tabular-nums">
                  {new Date(item.timestamp).toLocaleDateString(locale, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </div>
            </div>
          ))}

          {history.length === 0 && (
            <p className="py-12 text-center text-xs text-slate-400">
              {lang === 'id'
                ? 'Belum ada riwayat pergerakan kartu.'
                : 'No card movement history yet.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
