'use client';

import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { getOfflineMutationQueue, isLocalModeEnabled } from '../lib/local-store';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    const syncState = () => {
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
      setPendingCount(getOfflineMutationQueue().length);
      setLocalMode(isLocalModeEnabled());
    };
    syncState();

    const handleOnline = () => {
      syncState();
      window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
    };
    const handleOffline = () => syncState();
    const handleStorage = () => syncState();

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('flowboard:connection-mode-changed', handleStorage);
    const interval = window.setInterval(syncState, 4000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('flowboard:connection-mode-changed', handleStorage);
      window.clearInterval(interval);
    };
  }, []);

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 shadow-lg dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-200 print:hidden"
    >
      {!isOnline ? (
        <>
          <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {localMode
              ? 'Mode Lokal Offline — Data tersimpan aman di perangkat'
              : 'Offline — Perubahan disimpan lokal & siap sinkron'}
          </span>
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0 text-amber-600 dark:text-amber-400" />
          <span>Menyinkronkan {pendingCount} perubahan tertunda…</span>
          <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        </>
      )}
    </div>
  );
}
