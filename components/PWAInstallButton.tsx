'use client';

import React, { useState } from 'react';
import { Download, Laptop, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../lib/i18n';
import { DownloadLocalModal } from './DownloadLocalModal';

export function PWAInstallButton({
  lang = 'id',
  variant = 'outline',
  compact = false,
}: {
  lang?: Lang;
  variant?: 'primary' | 'outline';
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showDesktopGuide, setShowDesktopGuide] = useState(false);

  const label =
    lang === 'id'
      ? isInstallable
        ? 'Instal Aplikasi'
        : 'Unduh / Lokal & WiFi'
      : isInstallable
        ? 'Install App'
        : 'Download / Local & WiFi';

  const baseClass =
    variant === 'primary'
      ? 'inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-indigo-700'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500';

  return (
    <>
      {!isInstalled && isInstallable ? (
        <button type="button" onClick={() => void install()} className={baseClass} title={label}>
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>{label}</span>
        </button>
      ) : !isInstalled && isIOS ? (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={baseClass}
          title={lang === 'id' ? 'Instal di iOS' : 'Install on iOS'}
        >
          <Share className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>
            {lang === 'id' ? 'Instal iOS' : 'Install iOS'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowDesktopGuide(true)}
          className={baseClass}
          title={label}
        >
          <Laptop className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden 2xl:inline' : ''}>
            {lang === 'id' ? 'Lokal & WiFi' : 'Local & WiFi'}
          </span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Instal di iPhone / iPad' : 'Install on iPhone / iPad'}
            </h3>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <li>
                1. {lang === 'id' ? 'Ketuk ikon Share pada bilah Safari.' : 'Tap the Share icon in the Safari toolbar.'}
              </li>
              <li>
                2. {lang === 'id' ? 'Gulir ke bawah dan pilih "Add to Home Screen".' : 'Scroll down and tap "Add to Home Screen".'}
              </li>
            </ol>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  setShowDesktopGuide(true);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {lang === 'id' ? 'Info WiFi LAN' : 'WiFi LAN Info'}
              </button>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {lang === 'id' ? 'Tutup' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      <DownloadLocalModal
        isOpen={showDesktopGuide}
        onClose={() => setShowDesktopGuide(false)}
        lang={lang}
      />
    </>
  );
}
