'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Cloud,
  Download,
  HardDrive,
  Laptop,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { neon, isNeonConfigured } from '../lib/neon';
import { desktopGetInfo, isTauriDesktop, type DesktopRuntimeInfo } from '../lib/desktop-bridge';
import type { Lang } from '../lib/i18n';
import {
  getBrowserLocalProjects,
  getConnectionSettings,
  getOfflineMutationQueue,
  hydrateLocalStoreFromDesktop,
  saveConnectionSettings,
  setConnectionMode,
  type ConnectionMode,
  type ConnectionSettings,
} from '../lib/local-store';
import { Modal } from './Modal';
import { DownloadLocalModal } from './DownloadLocalModal';

const COPY = {
  id: {
    triggerOnline: 'Online',
    triggerOffline: 'Lokal',
    triggerOfflineNetwork: 'Offline',
    modalTitle: 'Mode Koneksi & Penyimpanan Lokal',
    modalDesc:
      'Atur kapan FlowBoard bekerja terhubung ke Cloud atau berjalan 100% lokal/offline di laptop maupun PC Anda.',
    modeSectionTitle: 'Pilih Mode Operasi',
    onlineTitle: 'Mode Online (Cloud & Kolaborasi)',
    onlineDesc:
      'Sinkronisasi real-time ke database cloud, webhook Git, ChatOps, serta kolaborasi tim multi-perangkat.',
    offlineTitle: 'Mode Offline (100% Lokal di Perangkat)',
    offlineDesc:
      'Semua papan Kanban, catatan Markdown, dan backup harian disimpan langsung di laptop/PC tanpa internet dan tanpa login.',
    copyCloudCheck: 'Salin proyek Cloud yang ter-cache ke penyimpanan Lokal sebelum beralih offline',
    applyOnline: 'Aktifkan Mode Online',
    applyOffline: 'Aktifkan Mode Offline Lokal',
    syncNow: 'Sinkronkan Antrean Sekarang',
    pendingQueueLabel: (n: number) => `${n} perubahan lokal menunggu dikirim ke cloud`,
    syncedAll: 'Semua perubahan lokal sudah tersinkron dengan server.',
    prefsTitle: 'Preferensi Otomatis',
    prefAutoSync: 'Kirim antrean perubahan offline otomatis saat kembali online',
    prefCache: 'Simpan cache proyek cloud untuk akses cepat saat internet terputus',
    serverUrlLabel: 'URL Server Online / WiFi LAN (untuk Aplikasi Desktop)',
    serverUrlPlaceholder: 'Kosongkan untuk host saat ini (mis. http://192.168.1.10:3000)',
    savePrefs: 'Simpan Preferensi',
    prefsSaved: 'Preferensi tersimpan',
    runtimeDesktop: (info: DesktopRuntimeInfo) =>
      `Aplikasi Desktop Ringan (${info.engine} · ${info.platform}/${info.arch})`,
    runtimeBrowser: 'Browser / Desktop PWA Standalone',
    exportLocal: 'Ekspor Backup Lokal (.json)',
    openDownloadModal: 'Unduh Versi PC / Rust Desktop',
    networkOfflineWarn:
      'Koneksi internet perangkat terdeteksi terputus. Anda tetap dapat mengaktifkan preferensi Online; sinkronisasi berjalan otomatis begitu WiFi tersambung.',
    localEngineNote: (dataDir?: string) =>
      dataDir
        ? `Lokasi file lokal native: ${dataDir}`
        : 'Data tersimpan di penyimpanan lokal browser + server WiFi LAN lokal (.flowboard-local) jika aktif.',
  },
  en: {
    triggerOnline: 'Online',
    triggerOffline: 'Local',
    triggerOfflineNetwork: 'Offline',
    modalTitle: 'Connection Mode & Local Storage',
    modalDesc:
      'Configure whether FlowBoard syncs with the Cloud or operates 100% locally/offline on your laptop or PC.',
    modeSectionTitle: 'Choose Operating Mode',
    onlineTitle: 'Online Mode (Cloud & Collaboration)',
    onlineDesc:
      'Real-time cloud sync, Git webhooks, ChatOps alerts, and multi-device team collaboration.',
    offlineTitle: 'Offline Mode (100% Local on Device)',
    offlineDesc:
      'All Kanban boards, Markdown notes, and daily JSON backups are stored directly on your PC/laptop without internet or login.',
    copyCloudCheck: 'Copy cached Cloud projects into Local storage when switching offline',
    applyOnline: 'Switch to Online Mode',
    applyOffline: 'Switch to Offline Local Mode',
    syncNow: 'Sync Pending Queue Now',
    pendingQueueLabel: (n: number) => `${n} local change(s) waiting to sync to cloud`,
    syncedAll: 'All local edits are synced with the server.',
    prefsTitle: 'Automation Preferences',
    prefAutoSync: 'Automatically flush offline edit queue when back online',
    prefCache: 'Keep offline fallback cache of Cloud projects for instant recovery',
    serverUrlLabel: 'Online / WiFi LAN Server URL (for Desktop App)',
    serverUrlPlaceholder: 'Leave empty for current origin (e.g. http://192.168.1.10:3000)',
    savePrefs: 'Save Preferences',
    prefsSaved: 'Preferences saved',
    runtimeDesktop: (info: DesktopRuntimeInfo) =>
      `Lightweight Desktop App (${info.engine} · ${info.platform}/${info.arch})`,
    runtimeBrowser: 'Browser / Installed Desktop PWA',
    exportLocal: 'Export Local Backup (.json)',
    openDownloadModal: 'Download PC / Rust Desktop App',
    networkOfflineWarn:
      'Device network appears disconnected. You can still select Online preference; edits will sync automatically once WiFi reconnects.',
    localEngineNote: (dataDir?: string) =>
      dataDir
        ? `Native local data folder: ${dataDir}`
        : 'Stored in device local storage plus local WiFi LAN file store (.flowboard-local) when running locally.',
  },
} as const;

export function ConnectionModeControl({
  lang = 'id',
  projectKey,
  compact = false,
}: {
  lang?: Lang;
  projectKey?: string;
  compact?: boolean;
}) {
  const t = COPY[lang];
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);

  const [settings, setSettings] = useState<ConnectionSettings>({
    mode: 'online',
    autoSync: true,
    offlineFallbackCache: true,
    customServerUrl: '',
  });
  const [draftMode, setDraftMode] = useState<ConnectionMode>('online');
  const [copyCloudOnOffline, setCopyCloudOnOffline] = useState(true);
  const [serverUrlDraft, setServerUrlDraft] = useState('');
  const [navigatorOnline, setNavigatorOnline] = useState(true);
  const [queueCount, setQueueCount] = useState(0);
  const [desktopInfo, setDesktopInfo] = useState<DesktopRuntimeInfo | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [applying, setApplying] = useState(false);

  const refreshState = useCallback(() => {
    const current = getConnectionSettings();
    setSettings(current);
    setDraftMode(current.mode);
    setServerUrlDraft(current.customServerUrl || '');
    setQueueCount(getOfflineMutationQueue().length);
    setNavigatorOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      refreshState();
      if (isTauriDesktop()) {
        void hydrateLocalStoreFromDesktop().then(() => refreshState());
        void desktopGetInfo().then((info) => {
          if (info) setDesktopInfo(info);
        });
      }
    }, 0);

    const onModeEvent = () => refreshState();
    const onOnline = () => {
      setNavigatorOnline(true);
      const current = getConnectionSettings();
      if (current.mode === 'online' && current.autoSync) {
        window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
      }
      refreshState();
    };
    const onOffline = () => {
      setNavigatorOnline(false);
      refreshState();
    };
    const onStorage = () => refreshState();

    window.addEventListener('flowboard:connection-mode-changed', onModeEvent);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('flowboard:connection-mode-changed', onModeEvent);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshState]);

  const applyMode = async (nextMode: ConnectionMode) => {
    setApplying(true);
    try {
      saveConnectionSettings({ customServerUrl: serverUrlDraft.trim() });
      setConnectionMode(nextMode, { syncCloudSnapshotToLocal: copyCloudOnOffline });

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (nextMode === 'offline') {
          url.searchParams.set('local', '1');
          window.history.replaceState({}, '', `${url.pathname}${url.search}`);
          const localList = getBrowserLocalProjects();
          if (!url.searchParams.get('project') && url.pathname.includes('/board')) {
            const firstKey = localList[0]?.project_key || 'local-workspace';
            router.replace(`/board?project=${encodeURIComponent(firstKey)}&local=1`);
          }
          setIsOpen(false);
          return;
        }

        // Switching to Online Mode
        url.searchParams.delete('local');
        window.history.replaceState({}, '', `${url.pathname}${url.search}`);
        if (isNeonConfigured && neon) {
          const {
            data: { session },
          } = await neon.auth.getSession().catch(() => ({ data: { session: null } }));
          if (!session) {
            setIsOpen(false);
            router.push('/login');
            return;
          }
        }
        window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
        if (projectKey && url.pathname === '/board' && projectKey === 'local-workspace') {
          router.replace('/dashboard');
        }
      }
      setIsOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const isOfflineActive = settings.mode === 'offline';

  const exportAllLocalJson = () => {
    const projects = getBrowserLocalProjects();
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), projects }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowboard-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          refreshState();
          setIsOpen(true);
        }}
        title={t.modalTitle}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
          isOfflineActive
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
            : !navigatorOnline
              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
        }`}
      >
        {isOfflineActive ? (
          <HardDrive className="h-3.5 w-3.5 shrink-0" />
        ) : !navigatorOnline ? (
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>
          {isOfflineActive
            ? t.triggerOffline
            : !navigatorOnline
              ? t.triggerOfflineNetwork
              : t.triggerOnline}
        </span>
        {queueCount > 0 && (
          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
            {queueCount}
          </span>
        )}
      </button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t.modalTitle}
        description={t.modalDesc}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
              <Laptop className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>{desktopInfo ? t.runtimeDesktop(desktopInfo) : t.runtimeBrowser}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsDownloadOpen(true);
              }}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.openDownloadModal}</span>
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.modeSectionTitle}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDraftMode('online')}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                  draftMode === 'online'
                    ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30 dark:border-indigo-500 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <Cloud className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{t.onlineTitle}</span>
                  </span>
                  {draftMode === 'online' && <Check className="h-4 w-4 text-indigo-600" />}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {t.onlineDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDraftMode('offline')}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                  draftMode === 'offline'
                    ? 'border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500/30 dark:border-emerald-500 dark:bg-emerald-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <HardDrive className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t.offlineTitle}</span>
                  </span>
                  {draftMode === 'offline' && <Check className="h-4 w-4 text-emerald-600" />}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {t.offlineDesc}
                </p>
              </button>
            </div>
          </div>

          {draftMode === 'offline' && (
            <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 text-xs text-slate-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-slate-300">
              <input
                type="checkbox"
                checked={copyCloudOnOffline}
                onChange={(e) => setCopyCloudOnOffline(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{t.copyCloudCheck}</span>
            </label>
          )}

          {draftMode === 'online' && !navigatorOnline && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              {t.networkOfflineWarn}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t.prefsTitle}</p>
            <label className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>{t.prefAutoSync}</span>
              <input
                type="checkbox"
                checked={settings.autoSync}
                onChange={(e) =>
                  setSettings(saveConnectionSettings({ autoSync: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>{t.prefCache}</span>
              <input
                type="checkbox"
                checked={settings.offlineFallbackCache}
                onChange={(e) =>
                  setSettings(saveConnectionSettings({ offlineFallbackCache: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <div className="pt-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {t.serverUrlLabel}
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="url"
                  value={serverUrlDraft}
                  onChange={(e) => setServerUrlDraft(e.target.value)}
                  placeholder={t.serverUrlPlaceholder}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSettings(saveConnectionSettings({ customServerUrl: serverUrlDraft.trim() }));
                    setSavedNotice(true);
                    window.setTimeout(() => setSavedNotice(false), 1800);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {savedNotice ? t.prefsSaved : t.savePrefs}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{t.localEngineNote(desktopInfo?.dataDir)}</span>
            {queueCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
                  window.setTimeout(refreshState, 700);
                }}
                className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline dark:text-amber-400"
              >
                <RefreshCw className="h-3 w-3" />
                <span>{t.pendingQueueLabel(queueCount)}</span>
              </button>
            ) : (
              <span>{t.syncedAll}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={exportAllLocalJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.exportLocal}</span>
            </button>

            <button
              type="button"
              disabled={applying}
              onClick={() => void applyMode(draftMode)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                draftMode === 'offline'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {draftMode === 'offline' ? (
                <>
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>{t.applyOffline}</span>
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  <span>{t.applyOnline}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      <DownloadLocalModal
        isOpen={isDownloadOpen}
        onClose={() => setIsDownloadOpen(false)}
        lang={lang}
      />
    </>
  );
}
