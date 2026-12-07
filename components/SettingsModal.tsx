'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileJson,
  History,
  Laptop,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  DEFAULT_PROJECT_LABELS,
  DEFAULT_PROJECT_THEME,
  listDailyBackups,
  type DailyBackupRecord,
} from '../lib/local-store';
import type { BoardSnapshot, CardLabel, KanbanColumn, ProjectTheme } from '../lib/types';
import { Modal } from './Modal';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  columnCounts?: Record<string, number>;
  onUpdateWipLimit: (columnId: string, limit: number | null) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportDataWithMode?: (file: File, mode: 'merge' | 'replace') => void;
  onRestoreSnapshot?: (snapshot: BoardSnapshot) => void;
  projectKey: string;
  projectName?: string;
  projectTheme?: ProjectTheme;
  onUpdateProjectTheme?: (theme: ProjectTheme) => void;
  projectLabels?: CardLabel[];
  onUpdateProjectLabels?: (labels: CardLabel[]) => void;
  onOpenLocalWifiModal?: () => void;
}

const PRESET_ICONS = ['⚡', '🚀', '🧩', '📦', '🛡️', '🎨', '🛠️', '📱', '📊', '🔥', '🧪', '🌿'];
const PRESET_COLORS = ['#5B55EA', '#0284C7', '#059669', '#D97706', '#DC2626', '#7C3AED', '#DB2777', '#0F172A'];

const COPY = {
  id: {
    modalTitle: 'Pengaturan Papan & Sistem',
    modalDesc: 'Atur WIP limit, tema visual proyek, label, CLI developer, serta backup & restore JSON.',
    tabWip: 'Batas WIP',
    tabTheme: 'Tema & Label',
    tabCli: 'CLI Editor',
    tabBackup: 'Backup & Impor',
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
    themeIcon: 'Ikon Proyek',
    themeAccent: 'Warna Aksen Utama',
    themeSecondary: 'Warna Sekunder',
    themeTone: 'Gaya Latar Papan',
    toneLight: 'Bersih (Netral)',
    toneTinted: 'Aksen Halus',
    toneDark: 'Kontras Gelap',
    themeGrain: 'Aktifkan tekstur grain halus pada papan',
    labelsTitle: 'Daftar Label Proyek',
    newLabelPlaceholder: 'Nama label baru (mis. Backend)',
    addLabelBtn: 'Tambah Label',
    cliHeadline: 'Sinkronisasi backlog langsung ke VS Code & editor lokal',
    cliDesc:
      'Ditujukan bagi tim teknis untuk menarik daftar tugas dan mendorong status selesai tanpa meninggalkan terminal.',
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
      'Simpan cadangan JSON lengkap, gabungkan/ganti isi papan dari file eksternal, atau pulihkan snapshot harian otomatis.',
    exportTitle: 'Unduh cadangan JSON',
    exportDesc: 'Mencakup seluruh kolom, kartu, catatan Markdown, label, modul, dan arsip.',
    exportJson: 'Ekspor JSON',
    importTitle: 'Impor / Pulihkan dari JSON',
    importDesc: 'Pilih mode Merge (gabung kartu baru) atau Replace (timpa seluruh papan).',
    importModeMerge: 'Merge (Gabungkan tanpa menghapus yang ada)',
    importModeReplace: 'Replace (Ganti total seluruh isi papan)',
    importJson: 'Pilih file JSON',
    dailyTitle: 'Backup Harian Otomatis (7 Hari Terakhir)',
    dailyEmpty: 'Backup harian otomatis dibuat setiap kali Anda membuka atau menyimpan perubahan di papan ini.',
    restoreBtn: 'Pulihkan',
    downloadBtn: 'Unduh',
    cardsSuffix: 'kartu aktif',
    lanBtn: 'Instal Desktop & Server WiFi LAN',
    close: 'Tutup',
  },
  en: {
    modalTitle: 'Board & System Settings',
    modalDesc: 'Configure column WIP caps, project theme & labels, developer CLI, and JSON backups.',
    tabWip: 'WIP Limits',
    tabTheme: 'Theme & Labels',
    tabCli: 'Editor CLI',
    tabBackup: 'Backup & Import',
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
    themeIcon: 'Project Icon',
    themeAccent: 'Primary Accent Color',
    themeSecondary: 'Secondary Color',
    themeTone: 'Board Surface Tone',
    toneLight: 'Clean Neutral',
    toneTinted: 'Soft Tinted',
    toneDark: 'Deep Contrast',
    themeGrain: 'Enable subtle surface grain texture on board',
    labelsTitle: 'Project Labels',
    newLabelPlaceholder: 'New label name (e.g. Backend)',
    addLabelBtn: 'Add Label',
    cliHeadline: 'Sync backlog directly inside VS Code & local editors',
    cliDesc:
      'Built for technical roles to pull backlog specs and push progress updates from the terminal.',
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
      'Download full JSON backups, merge or replace from a JSON file, or restore automatic daily local snapshots.',
    exportTitle: 'Download JSON backup',
    exportDesc: 'Includes columns, cards, Markdown notes, labels, modules, and archived items.',
    exportJson: 'Export JSON',
    importTitle: 'Import / Restore JSON',
    importDesc: 'Choose Merge (combine cards safely) or Replace (overwrite entire board).',
    importModeMerge: 'Merge (Add & combine without wiping existing cards)',
    importModeReplace: 'Replace (Overwrite entire board state)',
    importJson: 'Choose JSON file',
    dailyTitle: 'Automatic Daily Backups (Last 7 Days)',
    dailyEmpty: 'Daily snapshots are recorded automatically whenever you open or save changes on this board.',
    restoreBtn: 'Restore',
    downloadBtn: 'Download',
    cardsSuffix: 'active cards',
    lanBtn: 'Install Desktop App & WiFi LAN',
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
  onImportDataWithMode,
  onRestoreSnapshot,
  projectKey,
  projectName = 'FlowBoard',
  projectTheme = DEFAULT_PROJECT_THEME,
  onUpdateProjectTheme,
  projectLabels = DEFAULT_PROJECT_LABELS,
  onUpdateProjectLabels,
  onOpenLocalWifiModal,
}: SettingsModalProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];
  const [activeTab, setActiveTab] = useState<'wip' | 'theme' | 'cli' | 'backup'>('wip');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#5B55EA');

  const dailyBackups: DailyBackupRecord[] = isOpen ? listDailyBackups(projectKey) : [];

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
      window.setTimeout(() => setCopiedCmd((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const downloadDailyRecord = (rec: DailyBackupRecord) => {
    const blob = new Blob([JSON.stringify(rec.snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowboard-${rec.projectKey}-${rec.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cliSteps = [
    { id: 'login', label: t.cliStep2, cmd: 'node <path-cli>/bin/flowboard.mjs login' },
    { id: 'link', label: t.cliStep3, cmd: `node <path-cli>/bin/flowboard.mjs link ${projectKey}` },
    { id: 'pull', label: t.cliStep4, cmd: 'node <path-cli>/bin/flowboard.mjs pull' },
    { id: 'push', label: t.cliStep5, cmd: 'node <path-cli>/bin/flowboard.mjs push' },
  ];

  const handleAddLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newLabelName.trim();
    if (!name || !onUpdateProjectLabels) return;
    const next: CardLabel = {
      id: `lbl-${Date.now().toString(36)}`,
      name,
      color: newLabelColor,
    };
    onUpdateProjectLabels([...projectLabels, next]);
    setNewLabelName('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.modalTitle}
      description={t.modalDesc}
      maxWidth="xl"
    >
      <div className="flex flex-col gap-5">
        <div className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
          {(
            [
              ['wip', t.tabWip, Sliders],
              ['theme', t.tabTheme, Palette],
              ['cli', t.tabCli, Terminal],
              ['backup', t.tabBackup, FileJson],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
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

        {/* TAB 2: THEME & LABELS */}
        {activeTab === 'theme' && (
          <div className="space-y-5">
            {onUpdateProjectTheme && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <span className="mb-2 block text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {t.themeIcon} · <span className="font-mono text-indigo-600">{projectName}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_ICONS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => onUpdateProjectTheme({ ...projectTheme, icon })}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border text-base transition-colors ${
                          projectTheme.icon === icon
                            ? 'border-indigo-500 bg-indigo-50 shadow-2xs dark:bg-indigo-950/60'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <span className="mb-2 block text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.themeAccent}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateProjectTheme({ ...projectTheme, accentColor: c })}
                          style={{ backgroundColor: c }}
                          aria-label={c}
                          className={`h-6 w-6 rounded-full transition-transform ${
                            projectTheme.accentColor === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white' : ''
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={projectTheme.accentColor}
                        onChange={(e) => onUpdateProjectTheme({ ...projectTheme, accentColor: e.target.value })}
                        className="h-7 w-7 cursor-pointer rounded border border-slate-300 bg-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.themeTone}
                    </span>
                    <select
                      value={projectTheme.sidebarTone || 'tinted'}
                      onChange={(e) =>
                        onUpdateProjectTheme({
                          ...projectTheme,
                          sidebarTone: e.target.value as ProjectTheme['sidebarTone'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="light">{t.toneLight}</option>
                      <option value="tinted">{t.toneTinted}</option>
                      <option value="dark">{t.toneDark}</option>
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(projectTheme.grain)}
                    onChange={(e) => onUpdateProjectTheme({ ...projectTheme, grain: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span>{t.themeGrain}</span>
                </label>
              </div>
            )}

            {onUpdateProjectLabels && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {t.labelsTitle} ({projectLabels.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {projectLabels.map((lbl) => (
                    <span
                      key={lbl.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: lbl.color }} />
                      <span>{lbl.name}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateProjectLabels(projectLabels.filter((p) => p.id !== lbl.id))}
                        aria-label={`Remove ${lbl.name}`}
                        className="ml-0.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>

                <form onSubmit={handleAddLabel} className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={newLabelColor}
                    onChange={(e) => setNewLabelColor(e.target.value)}
                    className="h-8 w-8 cursor-pointer rounded border border-slate-200 bg-white dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={newLabelName}
                    onChange={(e) => setNewLabelName(e.target.value)}
                    placeholder={t.newLabelPlaceholder}
                    className="min-w-[160px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.addLabelBtn}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CLI */}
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

        {/* TAB 4: BACKUP & MERGE/REPLACE */}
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
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t.importTitle}
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.importDesc}
                  </p>
                  {onImportDataWithMode && (
                    <div className="space-y-1 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          name="flowboard-import-mode"
                          checked={importMode === 'merge'}
                          onChange={() => setImportMode('merge')}
                        />
                        <span>{t.importModeMerge}</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          name="flowboard-import-mode"
                          checked={importMode === 'replace'}
                          onChange={() => setImportMode('replace')}
                        />
                        <span>{t.importModeReplace}</span>
                      </label>
                    </div>
                  )}
                </div>
                <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" /> {t.importJson}
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (onImportDataWithMode) {
                        onImportDataWithMode(file, importMode);
                        e.target.value = '';
                      } else {
                        onImportData(e);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Automatic Daily JSON Backups */}
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="mb-2.5 flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.dailyTitle}
                </span>
              </div>
              {dailyBackups.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.dailyEmpty}</p>
              ) : (
                <div className="space-y-1.5">
                  {dailyBackups.map((rec) => (
                    <div
                      key={rec.date}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">
                        {rec.date} · {rec.cardCount} {t.cardsSuffix}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => downloadDailyRecord(rec)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Download className="h-3 w-3" />
                          <span>{t.downloadBtn}</span>
                        </button>
                        {onRestoreSnapshot && (
                          <button
                            type="button"
                            onClick={() => onRestoreSnapshot(rec.snapshot)}
                            className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{t.restoreBtn}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {onOpenLocalWifiModal ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLocalWifiModal();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-200"
            >
              <Laptop className="h-3.5 w-3.5 text-indigo-600" />
              <span>{t.lanBtn}</span>
            </button>
          ) : (
            <span />
          )}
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
