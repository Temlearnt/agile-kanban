'use client';

import React from 'react';
import { FlowBoardIcon } from './Logo';

interface LoadingScreenProps {
  progress?: number;
  message?: string;
}

export function LoadingScreen({
  progress = 85,
  message = 'Menyiapkan papan Kanban & sinkronisasi alur kerja...',
}: LoadingScreenProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/95 backdrop-blur-md transition-opacity duration-300">
      <div className="flex flex-col items-center max-w-sm w-full mx-auto p-6 text-center select-none animate-in zoom-in-95 duration-200">
        {/* Subtle glowing halo behind logo */}
        <div className="relative mb-6">
          <div className="absolute -inset-4 bg-indigo-500/20 rounded-full blur-xl animate-pulse" />
          <div className="relative transform-style-3d hover:rotate-6 transition-transform duration-300">
            <FlowBoardIcon size={56} className="shadow-2xl rounded-2xl" />
          </div>
        </div>

        {/* Brand name */}
        <h2 className="text-xl font-bold tracking-tight text-white mb-1">
          Flow<span className="text-indigo-400">Board</span>
        </h2>
        <p className="text-xs text-slate-400 font-medium mb-6">
          Alur kerja yang terlihat, perubahan yang terkendali
        </p>

        {/* Symmetrical Precision Progress Bar */}
        <div className="w-64 h-1.5 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/50 relative mb-3">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-indigo-400 to-indigo-500 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${Math.min(100, Math.max(10, progress))}%` }}
          />
        </div>

        {/* Status message */}
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
          <span>{message}</span>
        </div>
      </div>
    </div>
  );
}
