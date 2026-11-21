'use client';

import React, { useState } from 'react';
import { Download, Sliders, Terminal, Upload } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { KanbanColumn } from '../lib/types';
import { Modal } from './Modal';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  onUpdateWipLimit: (columnId: string, limit: number | null) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  projectKey: string;
}

const COPY = {
  id: {
    modalTitle: 'Pengaturan Papan & Sistem',
    modalDesc: 'Konfigurasi batas WIP, sinkronisasi CLI, dan cadangan data proyek',
    tabWip: 'Batas WIP',
    tabCli: 'VS Code CLI',
    tabBackup: 'Cadangan',
    wipIntro:
      'Work-In-Progress (WIP) Limit membatasi jumlah kartu aktif pada kolom pilihan Anda.',
    wipLabel: 'Batas WIP:',
    wipNone: 'Tanpa Batas',
    wip1: '1 Kartu (Ketat)',
    wip2: '2 Kartu',
    wip3: '3 Kartu',
    wip5: '5 Kartu',
    cliHeadline: 'Kerjakan backlog dengan editor lokal & VS Code',
    cliDesc:
      'CLI FlowBoard mengambil snapshot backlog ke folder proyek lokal agar AI di editor dapat membaca konteks tugas, lalu mengirim perubahan status kembali ke board.',
    cliStep1: 'Unduh atau pasang folder cli dari FlowBoard, lalu jalankan npm install.',
    cliStep2: 'Jalankan npm start -- login dan masuk menggunakan akun FlowBoard Anda.',
    cliStep3Prefix: 'Dari folder proyek lokal di VS Code, jalankan:',
    cliStep4Prefix: 'Tarik snapshot backlog:',
    cliStep5Prefix: 'Setelah meninjau hasil di kode lokal, kirim pembaruan:',
    cliNote1:
      'Setelah push, muat ulang papan web. Jika terjadi konflik revisi, simpan salinan lokal, tarik versi terbaru, gabungkan perubahan, lalu push kembali.',
    cliNote2:
      'CLI berkomunikasi melalui backend terautentikasi tanpa perlu menyimpan string koneksi database secara lokal.',
    backupIntro: 'Ekspor atau impor data papan proyek ini dalam format JSON.',
    exportJson: 'Ekspor JSON',
    importJson: 'Impor JSON',
    close: 'Tutup',
  },
  en: {
    modalTitle: 'Board & System Settings',
    modalDesc: 'Configure WIP limits, CLI synchronization, and project backups',
    tabWip: 'WIP Limits',
    tabCli: 'VS Code CLI',
    tabBackup: 'Backup',
    wipIntro:
      'Work-In-Progress (WIP) limits cap the number of active cards allowed in a column.',
    wipLabel: 'WIP limit:',
    wipNone: 'Unlimited',
    wip1: '1 Card (Strict)',
    wip2: '2 Cards',
    wip3: '3 Cards',
    wip5: '5 Cards',
    cliHeadline: 'Work your backlog alongside VS Code locally',
    cliDesc:
      'The FlowBoard CLI pulls a backlog snapshot into your local project folder so editor tools can read tasks, then pushes approved status updates back to the board.',
    cliStep1: 'Open or install the FlowBoard cli package and run npm install.',
    cliStep2: 'Run npm start -- login and sign in with your FlowBoard account.',
    cliStep3Prefix: 'From your local repository terminal in VS Code, run:',
    cliStep4Prefix: 'Pull the backlog snapshot:',
    cliStep5Prefix: 'After reviewing local edits, push updates back:',
    cliNote1:
      'Refresh the web board after pushing. On revision conflict, back up local edits, pull the latest board state, merge changes, and push again.',
    cliNote2:
      'The CLI authenticates through the web backend—no local database URLs or service secrets are required.',
    backupIntro: 'Export or import this project board data in JSON format.',
    exportJson: 'Export JSON',
    importJson: 'Import JSON',
    close: 'Close',
  },
} as const;

export function SettingsModal({
  isOpen,
  onClose,
  columns,
  onUpdateWipLimit,
  onExportData,
  onImportData,
  projectKey,
}: SettingsModalProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];
  const [activeTab, setActiveTab] = useState<'wip' | 'cli' | 'backup'>('wip');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.modalTitle}
      description={t.modalDesc}
      maxWidth="xl"
    >
      <div className="flex flex-col gap-5">
        {/* Segmented Tab Header */}
        <div className="flex gap-1 border-b border-slate-200 pb-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('wip')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'wip'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            {t.tabWip}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cli')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'cli'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            {t.tabCli}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'backup'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            {t.tabBackup}
          </button>
        </div>

        {/* TAB 1: WIP LIMITS */}
        {activeTab === 'wip' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.wipIntro}
            </p>

            <div className="flex flex-col gap-2.5">
              {columns.map((col) => (
                <div
                  key={col.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {col.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {col.description}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500 dark:text-slate-400">
                      {t.wipLabel}
                    </label>
                    <select
                      value={col.wipLimit === null ? 'none' : col.wipLimit}
                      onChange={(e) => {
                        const val =
                          e.target.value === 'none'
                            ? null
                            : parseInt(e.target.value, 10);
                        onUpdateWipLimit(col.id, val);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="none">{t.wipNone}</option>
                      <option value="1">{t.wip1}</option>
                      <option value="2">{t.wip2}</option>
                      <option value="3">{t.wip3}</option>
                      <option value="5">{t.wip5}</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: CLI */}
        {activeTab === 'cli' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/20">
              <p className="font-semibold text-slate-900 dark:text-white">
                {t.cliHeadline}
              </p>
              <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                {t.cliDesc}
              </p>
            </div>
            <ol className="list-inside list-decimal space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <li>{t.cliStep1}</li>
              <li>{t.cliStep2}</li>
              <li>
                {t.cliStep3Prefix}{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  node &lt;path-cli&gt;/bin/flowboard.mjs link {projectKey}
                </code>
              </li>
              <li>
                {t.cliStep4Prefix}{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  node &lt;path-cli&gt;/bin/flowboard.mjs pull
                </code>
              </li>
              <li>
                {t.cliStep5Prefix}{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  node &lt;path-cli&gt;/bin/flowboard.mjs push
                </code>
              </li>
            </ol>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.cliNote1}
            </p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.cliNote2}
            </p>
          </div>
        )}

        {/* TAB 3: BACKUP */}
        {activeTab === 'backup' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.backupIntro}
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onExportData}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-4 w-4" /> {t.exportJson}
              </button>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <Upload className="h-4 w-4" /> {t.importJson}
                <input
                  type="file"
                  accept=".json"
                  onChange={onImportData}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            {t.close}
          </button>
        </div>
      </div>
    </Modal>
  );
}
