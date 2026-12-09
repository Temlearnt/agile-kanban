'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Cloud,
  Database,
  Download,
  HardDrive,
  Laptop,
  RefreshCw,
  Upload,
  Users,
  WifiOff,
} from 'lucide-react';
import { neon, isNeonConfigured } from '../lib/neon';
import { desktopGetInfo, isTauriDesktop, type DesktopRuntimeInfo } from '../lib/desktop-bridge';
import type { Lang } from '../lib/i18n';
import { ensureLanSessionToken, lanAuthHeaders } from '../lib/lan-session';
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
import { LanCollaborationModal } from './LanCollaborationModal';

type CustomDbProvider = 'local_file' | 'local_postgres' | 'custom_neon';

interface RedactedDbConfig {
  provider: CustomDbProvider;
  hasDatabaseUrl: boolean;
  maskedDatabaseUrl: string;
  neonAuthUrl: string;
  lastCheckedAt?: string;
  lastStatus?: 'ok' | 'error';
  lastMessage?: string;
}

const COPY = {
  id: {
    triggerOnline: 'Online',
    triggerOffline: 'Lokal',
    triggerOfflineNetwork: 'Offline',
    modalTitle: 'Mode Koneksi, Database & Kolaborasi WiFi',
    modalDesc:
      'Atur Mode Online vs Offline Lokal, sambungkan PostgreSQL lokal atau database Neon milik Anda sendiri, atau kelola kolaborasi tim via WiFi.',
    tabMode: 'Mode Online / Offline',
    tabDatabase: 'Database Lokal / Neon',
    modeSectionTitle: 'Pilih Mode Operasi',
    onlineTitle: 'Mode Online (Cloud & Kolaborasi)',
    onlineDesc:
      'Sinkronisasi real-time ke server cloud, Git webhook, ChatOps, serta kolaborasi tim multi-perangkat.',
    offlineTitle: 'Mode Offline (100% Lokal di Perangkat)',
    offlineDesc:
      'Semua papan Kanban, catatan Markdown, dan backup harian tersimpan di perangkat tanpa internet. Bisa berbagi via WiFi LAN.',
    copyCloudCheck: 'Salin proyek Cloud yang ter-cache ke penyimpanan Lokal sebelum beralih offline',
    applyOnline: 'Aktifkan Mode Online',
    applyOffline: 'Aktifkan Mode Offline Lokal',
    syncNow: 'Sinkronkan Antrean Sekarang',
    pendingQueueLabel: (n: number) => `${n} perubahan lokal menunggu dikirim ke cloud`,
    syncedAll: 'Semua perubahan lokal sudah tersinkron.',
    prefsTitle: 'Preferensi & Server Desktop',
    prefAutoSync: 'Kirim antrean perubahan offline otomatis saat kembali online',
    prefCache: 'Simpan cache proyek cloud untuk akses cepat saat internet terputus',
    serverUrlLabel: 'URL Server Online / WiFi LAN (untuk Aplikasi Desktop)',
    serverUrlPlaceholder: 'Kosongkan untuk host saat ini (mis. http://192.168.1.10:3000)',
    savePrefs: 'Simpan',
    prefsSaved: 'Tersimpan',
    runtimeDesktop: (info: DesktopRuntimeInfo) =>
      `Desktop Ringan (${info.engine} · ${info.platform}/${info.arch})`,
    runtimeBrowser: 'Browser / Desktop PWA Standalone',
    exportLocal: 'Ekspor Backup (.json)',
    openDownloadModal: 'Unduh Versi PC / Rust',
    openLanModal: 'Kolaborasi & Role WiFi',
    networkOfflineWarn:
      'Koneksi internet perangkat terdeteksi terputus. Anda tetap dapat mengaktifkan preferensi Online; sinkronisasi berjalan otomatis begitu WiFi tersambung.',
    dbTitle: 'Sumber Database Kustom (Input User)',
    dbDesc:
      'Sambungkan aplikasi lokal/offline Anda ke database PostgreSQL lokal atau database Neon Cloud milik Anda sendiri. Kredensial disimpan aman hanya di host lokal.',
    dbLocalFile: 'File Lokal Perangkat',
    dbLocalFileDesc: 'Tanpa setup database (workspace.json + backup harian otomatis).',
    dbLocalPg: 'PostgreSQL Lokal',
    dbLocalPgDesc: 'Hubungkan ke Postgres di laptop/LAN (mis. localhost:5432).',
    dbCustomNeon: 'Neon Cloud Sendiri',
    dbCustomNeonDesc: 'Masukkan URL Neon PostgreSQL & Neon Auth proyek Anda sendiri.',
    dbUrlLabel: 'String Koneksi PostgreSQL / Neon (DATABASE_URL)',
    dbUrlSavedMask: 'Tersimpan aman saat ini:',
    dbNeonAuthLabel: 'URL Neon Auth (opsional, https://...)',
    dbTestSaveBtn: 'Tes Koneksi & Simpan',
    dbPushBtn: 'Kirim Lokal → DB',
    dbPullBtn: 'Tarik DB → Lokal',
    dbResetBtn: 'Kembali ke File Lokal',
    dbUnavailable:
      'Konfigurasi database kustom aktif saat FlowBoard dijalankan secara lokal (Desktop atau `npm run start:lan`).',
  },
  en: {
    triggerOnline: 'Online',
    triggerOffline: 'Local',
    triggerOfflineNetwork: 'Offline',
    modalTitle: 'Connection Mode, Database & WiFi Sync',
    modalDesc:
      'Switch between Online and Offline Local mode, connect your own local PostgreSQL or Neon Cloud database, or manage WiFi LAN team roles.',
    tabMode: 'Online / Offline Mode',
    tabDatabase: 'Local DB / Neon',
    modeSectionTitle: 'Choose Operating Mode',
    onlineTitle: 'Online Mode (Cloud & Collaboration)',
    onlineDesc:
      'Real-time cloud sync, Git webhooks, ChatOps alerts, and multi-device team collaboration.',
    offlineTitle: 'Offline Mode (100% Local on Device)',
    offlineDesc:
      'All Kanban boards, Markdown notes, and daily backups stay directly on your PC/laptop without internet. Shareable over WiFi LAN.',
    copyCloudCheck: 'Copy cached Cloud projects into Local storage when switching offline',
    applyOnline: 'Switch to Online Mode',
    applyOffline: 'Switch to Offline Local Mode',
    syncNow: 'Sync Pending Queue Now',
    pendingQueueLabel: (n: number) => `${n} local change(s) waiting to sync to cloud`,
    syncedAll: 'All local edits are synced.',
    prefsTitle: 'Preferences & Desktop Server',
    prefAutoSync: 'Automatically flush offline edit queue when back online',
    prefCache: 'Keep offline fallback cache of Cloud projects for instant recovery',
    serverUrlLabel: 'Online / WiFi LAN Server URL (for Desktop App)',
    serverUrlPlaceholder: 'Leave empty for current origin (e.g. http://192.168.1.10:3000)',
    savePrefs: 'Save',
    prefsSaved: 'Saved',
    runtimeDesktop: (info: DesktopRuntimeInfo) =>
      `Lightweight Desktop (${info.engine} · ${info.platform}/${info.arch})`,
    runtimeBrowser: 'Browser / Installed Desktop PWA',
    exportLocal: 'Export Backup (.json)',
    openDownloadModal: 'Download PC / Rust App',
    openLanModal: 'WiFi Collab & Roles',
    networkOfflineWarn:
      'Device network appears disconnected. You can still select Online preference; edits will sync automatically once WiFi reconnects.',
    dbTitle: 'User-Configured Database Source',
    dbDesc:
      'Connect your local/offline app to a local PostgreSQL instance or your own Neon Cloud database URL. Credentials remain safely on your local host.',
    dbLocalFile: 'Device Local Files',
    dbLocalFileDesc: 'Zero-setup workspace.json storage + daily JSON backups.',
    dbLocalPg: 'Local PostgreSQL',
    dbLocalPgDesc: 'Connect to Postgres running on localhost or LAN (:5432).',
    dbCustomNeon: 'Your Own Neon Cloud',
    dbCustomNeonDesc: 'Enter your own Neon PostgreSQL URL and optional Neon Auth URL.',
    dbUrlLabel: 'PostgreSQL / Neon Connection String (DATABASE_URL)',
    dbUrlSavedMask: 'Currently stored:',
    dbNeonAuthLabel: 'Neon Auth URL (optional, https://...)',
    dbTestSaveBtn: 'Test & Save Connection',
    dbPushBtn: 'Push Local → DB',
    dbPullBtn: 'Pull DB → Local',
    dbResetBtn: 'Use Local Files',
    dbUnavailable:
      'Custom database configuration is available when running FlowBoard locally (Desktop App or `npm run start:lan`).',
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
  const [activeTab, setActiveTab] = useState<'mode' | 'database'>('mode');
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isLanOpen, setIsLanOpen] = useState(false);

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

  // Custom Local Postgres / User Neon DB config state
  const [dbAvailable, setDbAvailable] = useState(true);
  const [dbConfig, setDbConfig] = useState<RedactedDbConfig | null>(null);
  const [dbProviderDraft, setDbProviderDraft] = useState<CustomDbProvider>('local_file');
  const [dbUrlInput, setDbUrlInput] = useState('');
  const [neonAuthInput, setNeonAuthInput] = useState('');
  const [dbBusy, setDbBusy] = useState(false);
  const [dbError, setDbError] = useState('');
  const [dbNotice, setDbNotice] = useState('');

  const refreshState = useCallback(() => {
    const current = getConnectionSettings();
    setSettings(current);
    setDraftMode(current.mode);
    setServerUrlDraft(current.customServerUrl || '');
    setQueueCount(getOfflineMutationQueue().length);
    setNavigatorOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
  }, []);

  const loadDbConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/local/db-config', { cache: 'no-store' });
      if (res.status === 403) {
        setDbAvailable(false);
        return;
      }
      if (!res.ok) return;
      const body = (await res.json()) as { config?: RedactedDbConfig };
      if (body.config) {
        setDbAvailable(true);
        setDbConfig(body.config);
        setDbProviderDraft(body.config.provider);
        setNeonAuthInput(body.config.neonAuthUrl || '');
      }
    } catch {
      // Offline browser-only fallback
    }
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

        url.searchParams.delete('local');
        window.history.replaceState({}, '', `${url.pathname}${url.search}`);
        if (isNeonConfigured && neon) {
          const {
            data: { session },
          } = await neon.auth.getSession().catch(() => ({ data: { session: null } }));
          if (!session) {
            setIsOpen(false);
            const nextTarget = `${url.pathname}${url.search}`;
            router.push(`/login?next=${encodeURIComponent(nextTarget)}`);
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

  const runDbAction = async (
    action: 'save_and_test' | 'sync_up' | 'sync_down' | 'reset'
  ) => {
    setDbBusy(true);
    setDbError('');
    setDbNotice('');
    try {
      await ensureLanSessionToken();
      const res = await fetch('/api/local/db-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
        body: JSON.stringify({
          action,
          provider: action === 'reset' ? 'local_file' : dbProviderDraft,
          databaseUrl: dbUrlInput.trim() || undefined,
          neonAuthUrl: neonAuthInput.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDbError(body.error || 'Gagal memperbarui konfigurasi database.');
        return;
      }
      if (body.config) {
        setDbConfig(body.config);
        setDbProviderDraft(body.config.provider);
      }
      setDbNotice(body.message || 'Berhasil.');
      if (action === 'save_and_test') setDbUrlInput('');
      if (action === 'sync_down') {
        window.dispatchEvent(new CustomEvent('flowboard:connection-mode-changed'));
      }
    } catch {
      setDbError('Server lokal tidak terjangkau.');
    } finally {
      setDbBusy(false);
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
          void loadDbConfig();
          setIsOpen(true);
        }}
        title={t.modalTitle}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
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
        maxWidth="xl"
      >
        <div className="space-y-4">
          {/* Tabs */}
          <div className="inline-flex w-full gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={() => setActiveTab('mode')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'mode'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>{t.tabMode}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('database');
                void loadDbConfig();
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'database'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t.tabDatabase}</span>
            </button>
          </div>

          {activeTab === 'mode' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <Laptop className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{desktopInfo ? t.runtimeDesktop(desktopInfo) : t.runtimeBrowser}</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      setIsLanOpen(true);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{t.openLanModal}</span>
                  </button>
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
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t.prefsTitle}
                </p>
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={exportAllLocalJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.exportLocal}</span>
                  </button>
                  {queueCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
                        window.setTimeout(refreshState, 700);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{queueCount}</span>
                    </button>
                  )}
                </div>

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
            </>
          )}

          {activeTab === 'database' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{t.dbTitle}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t.dbDesc}
                </p>
              </div>

              {!dbAvailable ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  {t.dbUnavailable}
                </div>
              ) : (
                <>
                  {dbError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                      {dbError}
                    </div>
                  )}
                  {dbNotice && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                      {dbNotice}
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-3">
                    {([
                      ['local_file', t.dbLocalFile, t.dbLocalFileDesc],
                      ['local_postgres', t.dbLocalPg, t.dbLocalPgDesc],
                      ['custom_neon', t.dbCustomNeon, t.dbCustomNeonDesc],
                    ] as const).map(([key, label, desc]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setDbProviderDraft(key)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                          dbProviderDraft === key
                            ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-500 dark:bg-indigo-950/30'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {label}
                        </span>
                        <span className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                          {desc}
                        </span>
                      </button>
                    ))}
                  </div>

                  {dbProviderDraft !== 'local_file' && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {t.dbUrlLabel}
                        </label>
                        <input
                          type="password"
                          value={dbUrlInput}
                          onChange={(e) => setDbUrlInput(e.target.value)}
                          placeholder={
                            dbProviderDraft === 'custom_neon'
                              ? 'postgresql://user:pass@ep-xxxx.neon.tech/neondb?sslmode=require'
                              : 'postgresql://postgres:password@localhost:5432/flowboard'
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        {dbConfig?.hasDatabaseUrl && (
                          <p className="mt-1 font-mono text-[11px] text-slate-500">
                            {t.dbUrlSavedMask} {dbConfig.maskedDatabaseUrl}
                          </p>
                        )}
                      </div>

                      {dbProviderDraft === 'custom_neon' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            {t.dbNeonAuthLabel}
                          </label>
                          <input
                            type="url"
                            value={neonAuthInput}
                            onChange={(e) => setNeonAuthInput(e.target.value)}
                            placeholder="https://ep-xxxx.neonauth.ap-southeast-1.aws.neon.tech/neondb/auth"
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      {dbConfig?.provider && dbConfig.provider !== 'local_file' && (
                        <>
                          <button
                            type="button"
                            disabled={dbBusy}
                            onClick={() => void runDbAction('sync_up')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Upload className="h-3.5 w-3.5 text-indigo-600" />
                            <span>{t.dbPushBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={dbBusy}
                            onClick={() => void runDbAction('sync_down')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Download className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{t.dbPullBtn}</span>
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {dbConfig?.provider && dbConfig.provider !== 'local_file' && (
                        <button
                          type="button"
                          disabled={dbBusy}
                          onClick={() => void runDbAction('reset')}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          {t.dbResetBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={dbBusy}
                        onClick={() => void runDbAction('save_and_test')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        <Database className="h-3.5 w-3.5" />
                        <span>{t.dbTestSaveBtn}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </Modal>

      <DownloadLocalModal
        isOpen={isDownloadOpen}
        onClose={() => setIsDownloadOpen(false)}
        lang={lang}
      />
      <LanCollaborationModal
        isOpen={isLanOpen}
        onClose={() => setIsLanOpen(false)}
        lang={lang}
      />
    </>
  );
}
