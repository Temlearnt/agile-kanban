'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Cloud,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Laptop,
  RefreshCw,
  Terminal,
  Upload,
  Wifi,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../lib/i18n';
import { neon, isNeonConfigured } from '../lib/neon';
import {
  buildStarterLocalProject,
  exportLanWorkspaceBundle,
  getBrowserLocalProjects,
  getConnectionMode,
  importLanWorkspaceBundle,
  setConnectionMode,
  syncCachedCloudProjectsToLocal,
  type ConnectionMode,
} from '../lib/local-store';
import { Modal } from './Modal';

interface NetworkInfoResponse {
  hostname: string;
  port: string;
  localUrl: string;
  lanUrls: Array<{ interfaceName: string; address: string; url: string }>;
  localFileMode: boolean;
}

const COPY = {
  id: {
    title: 'Unduh Aplikasi PC/Laptop, Rust Desktop & Mode Lokal',
    desc: 'Pasang versi ringan untuk Windows/macOS/Ubuntu Linux (PWA atau Rust Tauri v2), atur Mode Online vs Offline Lokal, atau bagikan lewat WiFi LAN.',
    tabApp: 'Aplikasi PC / Laptop',
    tabOffline: 'Mode Online / Offline',
    tabLan: 'Server WiFi LAN',
    pwaSectionTitle: '1. Instalasi Cepat Desktop (PWA — 1 Klik)',
    installNow: 'Instal Aplikasi ke Laptop / PC Sekarang',
    alreadyInstalled: 'FlowBoard sudah berjalan sebagai aplikasi desktop terpasang.',
    installFallback:
      'Klik ikon Instal (+) di address bar Chrome/Edge, atau di Safari macOS pilih File → Add to Dock untuk menjalankan FlowBoard di jendela mandiri.',
    rustTitle: '2. Aplikasi Native Ringan dengan Rust (Tauri v2 · ~8 MB)',
    rustDesc:
      'Menggunakan WebView bawaan OS tanpa membundel Chromium penuh sehingga hemat RAM (~40–60 MB), cepat dibuka offline, dan menyimpan workspace lokal secara atomik langsung ke disk.',
    rustBenefits: [
      'Binary installer ringkas untuk Windows (.exe/.msi), macOS (.dmg), dan Ubuntu Linux (.deb/.AppImage)',
      'Punya pengaturan Mode Online (Cloud/LAN) & Mode Offline (100% Lokal di SSD)',
      'Menyimpan workspace.json & backup harian 7 hari terakhir secara aman di komputer Anda',
    ],
    rustCmdLabel: 'Kompilasi & Jalankan dari Terminal (membutuhkan Node.js + Rust Cargo):',
    dlRustSh: 'Unduh Installer Ubuntu/Mac (.sh)',
    dlRustBat: 'Unduh Installer Windows (.bat)',
    modeHeadline: 'Pengaturan Mode Online vs Offline (Lokal)',
    modeSub:
      'Pilih cara FlowBoard menyimpan data. Dalam Mode Offline, aplikasi bekerja 100% lokal di laptop/PC tanpa internet atau akun.',
    modeOnlineBtn: 'Mode Online (Cloud & Tim)',
    modeOfflineBtn: 'Mode Offline (100% Lokal)',
    modeCurrent: (m: ConnectionMode) =>
      m === 'offline' ? 'Status saat ini: Mode Offline (Lokal)' : 'Status saat ini: Mode Online (Cloud)',
    enterLocalBtn: 'Buka Board Lokal Sekarang',
    exportLocalJson: 'Ekspor Semua Workspace Lokal (.json)',
    lanHeadline: 'Akses dari HP atau Laptop Lain lewat WiFi yang Sama',
    lanStepDesc:
      'Jalankan skrip di komputer host agar seluruh tim pada WiFi yang sama bisa membuka FlowBoard langsung lewat alamat IP lokal:',
    lanUrlsTitle: 'Alamat WiFi LAN Aktif Saat Ini',
    lanEmpty: 'Menjalankan FlowBoard di laptop lokal akan menampilkan IP WiFi aktif (mis. http://192.168.1.x:3000) di sini.',
    dlSh: 'Unduh Peluncur WiFi Mac/Linux (.sh)',
    dlBat: 'Unduh Peluncur WiFi Windows (.bat)',
    copy: 'Salin',
    copied: 'Tersalin',
    refreshLan: 'Cek ulang IP WiFi',
    tabCli: 'CLI Terminal',
    cliHeadline: '1-Klik Installer FlowBoard CLI (Otomatis Buat Folder & PATH)',
    cliSub:
      'Saat file hasil unduhan diklik (Windows) atau dijalankan (Ubuntu/Mac), folder CLI dan variabel PATH otomatis dibuat agar perintah flowboard langsung siap pakai.',
    cliWinBtn: 'Unduh Installer CLI Windows (.bat)',
    cliUnixBtn: 'Unduh Installer CLI Ubuntu/Mac (.sh)',
    cliWinDesc: 'Klik 2x file .bat -> otomatis buat %LOCALAPPDATA%\\FlowBoard, tambahkan ke PATH Windows, dan simpan URL server.',
    cliUnixDesc: 'Jalankan: bash ~/Downloads/install-flowboard-cli.sh -> otomatis buat ~/.local/share/flowboard, ~/.local/bin/flowboard, dan daftar PATH di ~/.bashrc.',
    cliOneLinerLabel: 'Atau jalankan langsung 1 baris di Terminal (membutuhkan Node.js v20+):',
  },
  en: {
    title: 'Download PC/Laptop App, Rust Desktop & Offline Mode',
    desc: 'Install lightweight desktop builds for Windows/macOS/Ubuntu Linux (PWA or Rust Tauri v2), switch between Online and Offline Local mode, or host over WiFi LAN.',
    tabApp: 'PC / Laptop App',
    tabOffline: 'Online / Offline Mode',
    tabLan: 'WiFi LAN Server',
    pwaSectionTitle: '1. Instant Desktop Install (PWA — 1 Click)',
    installNow: 'Install App to Laptop / PC Now',
    alreadyInstalled: 'FlowBoard is already running as an installed standalone desktop app.',
    installFallback:
      'Click the Install icon (+) in the Chrome/Edge address bar, or in macOS Safari choose File → Add to Dock to run FlowBoard in its own window.',
    rustTitle: '2. Lightweight Native Desktop Built with Rust (Tauri v2 · ~8 MB)',
    rustDesc:
      'Uses the OS native WebView instead of bundling Chromium—keeping RAM usage ultra-low (~40–60 MB) with atomic Rust SSD persistence and instant offline boot.',
    rustBenefits: [
      'Compact native installers for Windows (.exe/.msi), macOS (.dmg), and Ubuntu Linux (.deb/.AppImage)',
      'Built-in Online (Cloud/LAN) & Offline (100% Local SSD) mode switcher',
      'Atomic workspace.json saves + 7-day rolling daily JSON backups on your PC/laptop',
    ],
    rustCmdLabel: 'Build Native Desktop Installer (requires Node.js + Rust Cargo):',
    dlRustSh: 'Download Ubuntu/Mac Builder (.sh)',
    dlRustBat: 'Download Windows Builder (.bat)',
    modeHeadline: 'Online vs Offline (Local) Mode Setting',
    modeSub:
      'Choose how FlowBoard stores your boards. In Offline Mode, everything runs 100% locally on your PC/laptop with zero internet or login required.',
    modeOnlineBtn: 'Online Mode (Cloud & Team)',
    modeOfflineBtn: 'Offline Mode (100% Local)',
    modeCurrent: (m: ConnectionMode) =>
      m === 'offline' ? 'Current mode: Offline (Local)' : 'Current mode: Online (Cloud)',
    enterLocalBtn: 'Open Local Workspace Now',
    exportLocalJson: 'Export All Local Workspaces (.json)',
    lanHeadline: 'Open from Phones or Other Laptops on the Same WiFi',
    lanStepDesc:
      'Run the launcher script inside the FlowBoard folder on the host PC so teammates on the same WiFi can collaborate immediately:',
    lanUrlsTitle: 'Active WiFi LAN Addresses',
    lanEmpty: 'Run FlowBoard locally on your PC to detect active WiFi LAN URLs (e.g. http://192.168.1.x:3000).',
    dlSh: 'Download WiFi Launcher Mac/Linux (.sh)',
    dlBat: 'Download WiFi Launcher Windows (.bat)',
    copy: 'Copy',
    copied: 'Copied',
    refreshLan: 'Refresh WiFi IP',
    tabCli: 'CLI Terminal',
    cliHeadline: '1-Click FlowBoard CLI Installer (Auto Folder & PATH)',
    cliSub:
      'Double-click (Windows) or run (Ubuntu/Mac) the downloaded installer to automatically create the CLI folder, register PATH, and save your active server URL.',
    cliWinBtn: 'Download Windows CLI Installer (.bat)',
    cliUnixBtn: 'Download Ubuntu/Mac CLI Installer (.sh)',
    cliWinDesc: 'Double-click the .bat -> creates %LOCALAPPDATA%\\FlowBoard, appends User PATH, and saves server URL.',
    cliUnixDesc: 'Run: bash ~/Downloads/install-flowboard-cli.sh -> creates ~/.local/share/flowboard, ~/.local/bin/flowboard, and adds PATH to ~/.bashrc.',
    cliOneLinerLabel: 'Or run a 1-line terminal install directly (requires Node.js v20+):',
  },
} as const;

export function DownloadLocalModal({
  isOpen,
  onClose,
  lang = 'id',
}: {
  isOpen: boolean;
  onClose: () => void;
  lang?: Lang;
}) {
  const t = COPY[lang];
  const router = useRouter();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [tab, setTab] = useState<'app' | 'cli' | 'offline' | 'lan'>('app');
  const [netInfo, setNetInfo] = useState<NetworkInfoResponse | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [mode, setMode] = useState<ConnectionMode>('online');
  const [handoverMsg, setHandoverMsg] = useState('');
  const [siteOrigin, setSiteOrigin] = useState('');

  const loadNet = async () => {
    setLoadingNet(true);
    try {
      const res = await fetch('/api/network-info', { cache: 'no-store' });
      if (res.ok) {
        setNetInfo((await res.json()) as NetworkInfoResponse);
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingNet(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!cancelled) {
        setMode(getConnectionMode());
        setSiteOrigin(window.location.origin);
        setLoadingNet(true);
      }
      try {
        const res = await fetch('/api/network-info', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          setNetInfo((await res.json()) as NetworkInfoResponse);
        }
      } catch {
        // ignore offline
      } finally {
        if (!cancelled) setLoadingNet(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 1800);
    } catch {
      // ignore
    }
  };

  const downloadFile = (filename: string, content: string, type = 'text/plain') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shScript = `#!/usr/bin/env bash
set -e
echo "Menjalankan FlowBoard di localhost & WiFi LAN..."
if [ ! -d "node_modules" ]; then
  npm install
fi
if [ ! -f ".next/BUILD_ID" ]; then
  npm run build
fi
npm run start:lan
`;

  const batScript = `@echo off
echo Menjalankan FlowBoard di localhost dan WiFi LAN...
if not exist node_modules call npm install
if not exist .next\\BUILD_ID call npm run build
call npm run start:lan
pause
`;

  const rustShScript = `#!/usr/bin/env bash
set -e
echo "Membangun FlowBoard Desktop Ringan (Rust + Tauri v2)..."
if ! command -v cargo >/dev/null 2>&1; then
  echo "Rust (cargo) belum terpasang. Pasang dari https://rustup.rs"
  exit 1
fi
npm --prefix desktop install
npm --prefix desktop run build
echo "Selesai! Installer tersedia di desktop/src-tauri/target/release/bundle/"
`;

  const rustBatScript = `@echo off
echo Membangun FlowBoard Desktop Ringan (Rust + Tauri v2)...
where cargo >nul 2>nul
if %errorlevel% neq 0 (
  echo Rust / Cargo belum terpasang. Silakan install dari https://rustup.rs
  pause
  exit /b 1
)
call npm --prefix desktop install
call npm --prefix desktop run build
echo Selesai! Installer (.exe / .msi) tersedia di desktop\\src-tauri\\target\\release\\bundle\\
pause
`;

  const rustBuildCommand = 'npm --prefix desktop install && npm run desktop:build';
  const lanCommand = 'npm install && npm run build && npm run start:lan';

  const handleSwitchMode = async (nextMode: ConnectionMode) => {
    if (nextMode === 'offline') {
      syncCachedCloudProjectsToLocal();
      setConnectionMode('offline', { syncCloudSnapshotToLocal: true });
      setMode('offline');
      const existing = getBrowserLocalProjects();
      const first = existing[0] || buildStarterLocalProject();
      onClose();
      router.push(`/board?local=1&project=${encodeURIComponent(first.project_key)}`);
      return;
    }
    setConnectionMode('online');
    setMode('online');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('local');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
      if (isNeonConfigured && neon) {
        const {
          data: { session },
        } = await neon.auth.getSession().catch(() => ({ data: { session: null } }));
        if (!session) {
          onClose();
          const nextTarget = `${url.pathname}${url.search}`;
          router.push(`/login?next=${encodeURIComponent(nextTarget)}`);
          return;
        }
      }
      window.dispatchEvent(new CustomEvent('flowboard:flush-offline-queue'));
      if (url.pathname === '/board' && url.searchParams.get('project') === 'local-workspace') {
        onClose();
        router.replace('/dashboard');
        return;
      }
    }
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t.title} description={t.desc} maxWidth="xl">
      <div className="space-y-4">
        <div className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
          {([
            ['app', t.tabApp, Laptop],
            ['cli', t.tabCli, Terminal],
            ['offline', t.tabOffline, HardDrive],
            ['lan', t.tabLan, Wifi],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab === 'app' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/25">
              <p className="mb-2 text-xs font-semibold text-slate-900 dark:text-white">
                {t.pwaSectionTitle}
              </p>
              {isInstalled ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {t.alreadyInstalled}
                </p>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.installNow}</span>
                </button>
              ) : (
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {t.installFallback}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.rustTitle}
                </h4>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.rustDesc}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {t.rustBenefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.rustCmdLabel}
                </p>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2">
                  <code className="flex items-center gap-2 overflow-x-auto font-mono text-[11px] text-slate-100">
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                    <span>{rustBuildCommand}</span>
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText('rust-cmd', rustBuildCommand)}
                    className="shrink-0 rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === 'rust-cmd' ? t.copied : t.copy}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => downloadFile('flowboard-rust-desktop.sh', rustShScript)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.dlRustSh}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile('flowboard-rust-desktop.bat', rustBatScript)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.dlRustBat}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'cli' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.cliHeadline}
                </h4>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.cliSub}
              </p>

              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                  <a
                    href="/api/cli/download?os=windows"
                    download="install-flowboard-cli.bat"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>{t.cliWinBtn}</span>
                  </a>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.cliWinDesc}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                  <a
                    href="/api/cli/download?os=ubuntu"
                    download="install-flowboard-cli.sh"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>{t.cliUnixBtn}</span>
                  </a>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.cliUnixDesc}
                  </p>
                </div>
              </div>
            </div>

            {siteOrigin && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t.cliOneLinerLabel}
                </p>
                <div className="space-y-2">
                  {[
                    {
                      id: 'cli-ps1',
                      label: 'Windows PowerShell',
                      cmd: `irm "${siteOrigin}/api/cli/download?os=ps1&inline=1" | iex`,
                    },
                    {
                      id: 'cli-sh',
                      label: 'Ubuntu / macOS Bash',
                      cmd: `curl -fsSL "${siteOrigin}/api/cli/download?os=ubuntu&inline=1" | bash`,
                    },
                  ].map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[10px] font-medium text-slate-400">
                          {entry.label}
                        </span>
                        <code className="block truncate font-mono text-[11px] text-slate-100">
                          {entry.cmd}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText(entry.id, entry.cmd)}
                        className="shrink-0 rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        {copiedId === entry.id ? t.copied : t.copy}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'offline' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.modeHeadline}
                </h4>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {t.modeCurrent(mode)}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.modeSub}
              </p>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleSwitchMode('online')}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    mode === 'online'
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/40 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{t.modeOnlineBtn}</span>
                  </span>
                  {mode === 'online' && <Check className="h-4 w-4 text-indigo-600" />}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSwitchMode('offline')}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    mode === 'offline'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t.modeOfflineBtn}</span>
                  </span>
                  {mode === 'offline' && <Check className="h-4 w-4 text-emerald-600" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleSwitchMode('offline')}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>{t.enterLocalBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const list = getBrowserLocalProjects();
                  downloadFile(
                    `flowboard-local-workspace-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify({ exportedAt: new Date().toISOString(), projects: list }, null, 2),
                    'application/json'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.exportLocalJson}</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'lan' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.lanUrlsTitle}
                </p>
                <button
                  type="button"
                  onClick={() => void loadNet()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingNet ? 'animate-spin' : ''}`} />
                  <span>{t.refreshLan}</span>
                </button>
              </div>

              {netInfo && netInfo.lanUrls.length > 0 ? (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                    <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {netInfo.localUrl} (Localhost)
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText('local', netInfo.localUrl)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      {copiedId === 'local' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedId === 'local' ? t.copied : t.copy}</span>
                    </button>
                  </div>
                  {netInfo.lanUrls.map((entry) => (
                    <div
                      key={entry.url}
                      className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2 dark:border-indigo-900 dark:bg-indigo-950/30"
                    >
                      <span className="font-mono text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                        {entry.url} ({entry.interfaceName})
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(entry.url, entry.url)}
                        className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
                      >
                        {copiedId === entry.url ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedId === entry.url ? t.copied : t.copy}</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t.lanEmpty}</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t.lanHeadline}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {t.lanStepDesc}
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2.5">
                <code className="flex items-center gap-2 overflow-x-auto font-mono text-[11px] text-slate-100">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{lanCommand}</span>
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('cmd', lanCommand)}
                  className="shrink-0 rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedId === 'cmd' ? t.copied : t.copy}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadFile('flowboard-local-wifi.sh', shScript)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.dlSh}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadFile('flowboard-local-wifi.bat', batScript)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.dlBat}</span>
              </button>
            </div>

            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Handover Host WiFi LAN (Pindah Laptop Host 1-Klik)'
                  : 'WiFi LAN Host Handover (1-Click Host Transfer)'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {lang === 'id'
                  ? 'Jika laptop host WiFi akan pulang atau diganti, ekspor bundle JSON lalu impor di laptop host baru tanpa kehilangan papan & histori.'
                  : 'If the LAN host laptop leaves, export a single bundle JSON and import it on another teammate’s laptop to resume hosting.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const bundle = exportLanWorkspaceBundle();
                    downloadFile(
                      `flowboard-lan-handover-${new Date().toISOString().slice(0, 10)}.json`,
                      bundle,
                      'application/json'
                    );
                    setHandoverMsg(
                      lang === 'id'
                        ? 'Bundle handover LAN berhasil diekspor.'
                        : 'LAN handover bundle exported.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Ekspor Bundle Host (.json)' : 'Export Host Bundle (.json)'}</span>
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Impor Bundle Host (.json)' : 'Import Host Bundle (.json)'}</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((raw) => {
                        try {
                          const res = importLanWorkspaceBundle(raw);
                          setHandoverMsg(
                            lang === 'id'
                              ? `Berhasil mengimpor ${res.importedCount} proyek (${res.projectKeys.join(', ')}).`
                              : `Imported ${res.importedCount} project(s) (${res.projectKeys.join(', ')}).`
                          );
                        } catch {
                          setHandoverMsg(
                            lang === 'id' ? 'Format file bundle tidak valid.' : 'Invalid handover bundle JSON.'
                          );
                        }
                      });
                    }}
                  />
                </label>
              </div>
              {handoverMsg && (
                <p className="mt-2 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  {handoverMsg}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
