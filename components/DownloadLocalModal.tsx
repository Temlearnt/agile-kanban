'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  Download,
  HardDrive,
  Laptop,
  RefreshCw,
  Terminal,
  Wifi,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../lib/i18n';
import {
  buildStarterLocalProject,
  getBrowserLocalProjects,
  setLocalModeEnabled,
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
    title: 'Unduh, Jalankan Lokal & Berbagi via WiFi',
    desc: 'Pasang FlowBoard di laptop/PC sebagai aplikasi desktop, pakai secara lokal tanpa akun, atau jalankan server WiFi LAN untuk tim sekantor/serumah.',
    tabApp: 'Instal Desktop (PWA)',
    tabLan: 'Server Lokal & WiFi',
    tabOffline: 'Mode Lokal Tanpa Akun',
    installNow: 'Instal Aplikasi ke Laptop / PC',
    alreadyInstalled: 'FlowBoard sudah berjalan sebagai aplikasi desktop terpasang.',
    installFallback:
      'Gunakan menu browser (ikon + di address bar Chrome/Edge, atau Safari Mac: File → Add to Dock) untuk memasang FlowBoard menjadi aplikasi jendela mandiri.',
    appBenefits: [
      'Berjalan di jendela aplikasi sendiri tanpa tab browser yang mengganggu',
      'Menyimpan cache papan & backup JSON harian otomatis secara lokal',
      'Mendukung edit offline saat koneksi terputus lalu sinkron ulang saat online',
    ],
    lanHeadline: 'Akses dari HP atau Laptop Lain lewat WiFi yang Sama',
    lanStepDesc:
      'Unduh skrip peluncur atau jalankan perintah terminal di folder FlowBoard pada laptop host, lalu buka alamat WiFi LAN di perangkat lain:',
    lanUrlsTitle: 'Alamat WiFi LAN Aktif Saat Ini',
    lanEmpty: 'Menjalankan FlowBoard di laptop lokal akan menampilkan IP WiFi aktif (mis. http://192.168.1.x:3000) di sini.',
    dlSh: 'Unduh Skrip Mac/Linux (.sh)',
    dlBat: 'Unduh Skrip Windows (.bat)',
    copy: 'Salin',
    copied: 'Tersalin',
    localModeTitle: 'Pakai Langsung di Perangkat Ini (Tanpa Akun & Tanpa Internet)',
    localModeDesc:
      'Semua proyek, kartu Kanban, catatan Markdown, label, tema proyek, serta backup JSON harian otomatis disimpan langsung di penyimpanan lokal perangkat Anda.',
    enterLocalBtn: 'Buka Workspace Lokal Sekarang',
    exportLocalJson: 'Ekspor Semua Workspace Lokal (.json)',
    refreshLan: 'Cek ulang IP WiFi',
  },
  en: {
    title: 'Download App, Run Locally & Share via WiFi',
    desc: 'Install FlowBoard as a desktop app, use zero-account local mode offline, or host a local WiFi LAN server for teammates.',
    tabApp: 'Desktop App (PWA)',
    tabLan: 'Local & WiFi LAN',
    tabOffline: 'Zero-Account Local',
    installNow: 'Install App to Laptop / PC',
    alreadyInstalled: 'FlowBoard is already running as an installed standalone desktop app.',
    installFallback:
      'Use your browser menu (the install icon in Chrome/Edge address bar, or macOS Safari: File → Add to Dock) to install FlowBoard as a standalone window.',
    appBenefits: [
      'Runs in its own dedicated desktop/dock window outside browser tabs',
      'Caches boards locally with automatic daily JSON backup snapshots',
      'Queues offline edits when WiFi drops and syncs automatically on reconnect',
    ],
    lanHeadline: 'Open from Phones or Other Laptops on the Same WiFi',
    lanStepDesc:
      'Download a launcher script or run the terminal command inside your FlowBoard folder on the host PC, then open the WiFi LAN URL on any device:',
    lanUrlsTitle: 'Active WiFi LAN Addresses',
    lanEmpty: 'Run FlowBoard locally on your PC to detect active WiFi LAN URLs (e.g. http://192.168.1.x:3000).',
    dlSh: 'Download Mac/Linux Script (.sh)',
    dlBat: 'Download Windows Script (.bat)',
    copy: 'Copy',
    copied: 'Copied',
    localModeTitle: 'Use Directly on This Device (Zero Account & Offline Ready)',
    localModeDesc:
      'All projects, Kanban cards, Markdown notes, labels, project themes, and automatic daily JSON backups are saved directly on your device.',
    enterLocalBtn: 'Open Local Workspace Now',
    exportLocalJson: 'Export All Local Workspaces (.json)',
    refreshLan: 'Refresh WiFi IP',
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
  const [tab, setTab] = useState<'app' | 'lan' | 'offline'>('app');
  const [netInfo, setNetInfo] = useState<NetworkInfoResponse | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);
  const [copiedId, setCopiedId] = useState('');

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
      if (!cancelled) setLoadingNet(true);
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

  const lanCommand = 'npm install && npm run build && npm run start:lan';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t.title} description={t.desc} maxWidth="xl">
      <div className="space-y-4">
        <div className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
          {([
            ['app', t.tabApp, Laptop],
            ['lan', t.tabLan, Wifi],
            ['offline', t.tabOffline, HardDrive],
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

            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {t.appBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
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
          </div>
        )}

        {tab === 'offline' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                {t.localModeTitle}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t.localModeDesc}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setLocalModeEnabled(true);
                  const existing = getBrowserLocalProjects();
                  const first = existing[0] || buildStarterLocalProject();
                  onClose();
                  router.push(`/board?local=1&project=${encodeURIComponent(first.project_key)}`);
                }}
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
      </div>
    </Modal>
  );
}
