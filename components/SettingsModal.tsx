'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileJson,
  Sliders,
  Terminal,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { KanbanColumn } from '../lib/types';
import { Modal } from './Modal';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  columnCounts?: Record<string, number>;
  onUpdateWipLimit: (columnId: string, limit: number | null) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  projectKey: string;
}

const COPY = {
  id: {
    modalTitle: 'Pengaturan Papan & Sistem',
    modalDesc: 'Atur kapasitas kolom (WIP), sinkronisasi editor developer, dan cadangan data proyek.',
    tabWip: 'Batas WIP · PM & Lead',
    tabCli: 'CLI Editor · Developer',
    tabBackup: 'Ekspor & Cadangan',
    wipIntro:
      'Work-In-Progress (WIP) Limit membantu tim mencegah penumpukan tugas di satu tahap. Angka di sebelah kanan menunjukkan jumlah kartu aktif saat ini.',
    activeCards: 'aktif',
    wipLabel: 'Batas kolom',
    wipNone: 'Tanpa Batas',
    wip1: '1 Kartu (Ketat)',
    wip2: '2 Kartu',
    wip3: '3 Kartu',
    wip5: '5 Kartu',
    wip8: '8 Kartu',
    wip10: '10 Kartu',
    wipExceededWarning: 'Melebihi batas',
    cliHeadline: 'Sinkronisasi backlog langsung ke VS Code & editor lokal',
    cliDesc:
      'Ditujukan bagi tim teknis (Frontend/Backend/DevOps) untuk menarik daftar tugas dan mendorong status selesai tanpa meninggalkan terminal.',
    cliStep1: 'Masuk ke folder cli FlowBoard dan pasang dependensi dengan npm install.',
    cliStep2: 'Autentikasi akun sekali saja:',
    cliStep3: 'Tautkan folder repositori lokal ke proyek ini:',
    cliStep4: 'Tarik snapshot backlog terbaru:',
    cliStep5: 'Setelah perubahan selesai & ditinjau, kirim pembaruan ke board:',
    copy: 'Salin',
    copied: 'Disalin',
    cliNote1:
      'Jika terjadi konflik revisi saat push, simpan salinan lokal, jalankan pull ulang, gabungkan perubahan, lalu push kembali.',
    cliNote2:
      'Autentikasi menggunakan token sesi backend — tidak ada kredensial database yang disimpan di mesin lokal.',
    backupIntro:
      'Simpan salinan lengkap struktur kolom dan kartu papan dalam format JSON untuk arsip PM/BA atau migrasi proyek.',
    exportTitle: 'Unduh cadangan JSON',
    exportDesc: 'Mencakup seluruh kolom, kartu, checklist, dan target tanggal saat ini.',
    exportJson: 'Ekspor JSON',
    importTitle: 'Pulihkan dari cadangan JSON',
    importDesc: 'Memuat ulang struktur papan dari file cadangan FlowBoard sebelumnya.',
    importJson: 'Pilih file JSON',
    close: 'Tutup',
  },
  en: {
    modalTitle: 'Board & System Settings',
    modalDesc: 'Configure column WIP capacity, developer CLI sync, and project JSON backups.',
    tabWip: 'WIP Limits · PM & Lead',
    tabCli: 'Editor CLI · Developer',
    tabBackup: 'Export & Backup',
    wipIntro:
      'Work-In-Progress (WIP) limits prevent bottlenecks by capping active cards per stage. Current active counts are shown next to each column.',
    activeCards: 'active',
    wipLabel: 'Column cap',
    wipNone: 'Unlimited',
    wip1: '1 Card (Strict)',
    wip2: '2 Cards',
    wip3: '3 Cards',
    wip5: '5 Cards',
    wip8: '8 Cards',
    wip10: '10 Cards',
    wipExceededWarning: 'Over cap',
    cliHeadline: 'Sync backlog directly inside VS Code & local editors',
    cliDesc:
      'Built for technical roles (Frontend/Backend/DevOps) to pull backlog specs and push progress updates from the terminal.',
    cliStep1: 'Navigate to the FlowBoard cli package and run npm install.',
    cliStep2: 'Authenticate once with your FlowBoard account:',
    cliStep3: 'Link your local repository to this project:',
    cliStep4: 'Pull the latest backlog snapshot:',
    cliStep5: 'After reviewing local changes, push status updates back:',
    copy: 'Copy',
    copied: 'Copied',
    cliNote1:
      'On revision conflict during push, keep a local backup, pull the latest board state, merge changes, and push again.',
    cliNote2:
      'Authentication uses short-lived backend session tokens — no database connection strings are stored locally.',
    backupIntro:
      'Download or restore a complete JSON snapshot of columns, cards, and checklists for PM/BA archives.',
    exportTitle: 'Download JSON backup',
    exportDesc: 'Includes all columns, cards, checklists, and due dates.',
    exportJson: 'Export JSON',
    importTitle: 'Restore from JSON backup',
    importDesc: 'Replaces current local board layout from a prior FlowBoard JSON file.',
    importJson: 'Choose JSON file',
    close: 'Close',
  },
} as const;

export function SettingsModal({
  isOpen,
  onClose,
  columns,
  columnCounts,
  onUpdateWipLimit,
  onExportData,
  onImportData,
  projectKey,
}: SettingsModalProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];
  const [activeTab, setActiveTab] = useState<'wip' | 'cli' | 'backup'>('wip');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
      window.setTimeout(() => setCopiedCmd((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const cliSteps = [
    { id: 'login', label: t.cliStep2, cmd: 'node <path-cli>/bin/flowboard.mjs login' },
    { id: 'link', label: t.cliStep3, cmd: `node <path-cli>/bin/flowboard.mjs link ${projectKey}` },
    { id: 'pull', label: t.cliStep4, cmd: 'node <path-cli>/bin/flowboard.mjs pull' },
    { id: 'push', label: t.cliStep5, cmd: 'node <path-cli>/bin/flowboard.mjs push' },
  ];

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
        <div className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => setActiveTab('wip')}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'wip'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{t.tabWip}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cli')}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'cli'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>{t.tabCli}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'backup'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>{t.tabBackup}</span>
          </button>
        </div>

        {/* TAB 1: WIP LIMITS */}
        {activeTab === 'wip' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.wipIntro}
            </p>

            <div className="flex flex-col gap-2.5">
              {columns.map((col) => {
                const count = columnCounts?.[col.id] ?? 0;
                const over = col.wipLimit !== null && count > col.wipLimit;
                return (
                  <div
                    key={col.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: col.color }}
                        />
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {col.name}
                        </span>
                        {columnCounts && (
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              over
                                ? 'font-semibold text-amber-700 dark:text-amber-300'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            · {count} {t.activeCards}
                            {over ? ` (${t.wipExceededWarning})` : ''}
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 block pl-4.5 text-[11px] text-slate-500 dark:text-slate-400">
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
                        <option value="8">{t.wip8}</option>
                        <option value="10">{t.wip10}</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CLI */}
        {activeTab === 'cli' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <p className="font-semibold text-slate-900 dark:text-white">
                {t.cliHeadline}
              </p>
              <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                {t.cliDesc}
              </p>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              1. {t.cliStep1}
            </p>

            <div className="space-y-2.5">
              {cliSteps.map((step, index) => (
                <div
                  key={step.id}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {index + 2}. {step.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyCommand(step.id, step.cmd)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {copiedCmd === step.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>{t.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>{t.copy}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <code className="mt-1.5 block overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-slate-100">
                    {step.cmd}
                  </code>
                </div>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.cliNote1} · {t.cliNote2}
            </p>
          </div>
        )}

        {/* TAB 3: BACKUP */}
        {activeTab === 'backup' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.backupIntro}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t.exportTitle}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.exportDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onExportData}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                >
                  <Download className="h-3.5 w-3.5" /> {t.exportJson}
                </button>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t.importTitle}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.importDesc}
                  </p>
                </div>
                <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" /> {t.importJson}
                  <input
                    type="file"
                    accept=".json"
                    onChange={onImportData}
                    className="hidden"
                  />
                </label>
              </div>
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

