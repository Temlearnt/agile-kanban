'use client';

import React from 'react';
import { CardHistoryItem } from '../lib/types';
import { X, Clock, ArrowRight, ShieldCheck, Eye } from 'lucide-react';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  history: CardHistoryItem[];
}

export function HistoryDrawer({ isOpen, onClose, history }: HistoryDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 border-l border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Histori Aktivitas Papan
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            aria-label="Tutup histori"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {history.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                  {item.cardTitle}
                </span>
                <span className="text-[10px] text-slate-400 shrink-0 ml-2">
                  {new Date(item.timestamp).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span>{item.action}</span>
                {item.fromColumn && item.toColumn && (
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                    <span>{item.fromColumn}</span>
                    <ArrowRight className="w-3 h-3" />
                    <span>{item.toColumn}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/50 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  {item.userRole === 'admin' ? (
                    <ShieldCheck className="w-3 h-3 text-indigo-500" />
                  ) : (
                    <Eye className="w-3 h-3 text-slate-400" />
                  )}
                  {item.userName}
                </span>
                <span>
                  {new Date(item.timestamp).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </div>
            </div>
          ))}

          {history.length === 0 && (
            <p className="text-xs text-slate-400 italic py-10 text-center">
              Belum ada riwayat pergerakan kartu.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
