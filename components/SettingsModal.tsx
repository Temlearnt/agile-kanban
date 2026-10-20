'use client';

import React, { useState } from 'react';
import { KanbanColumn } from '../lib/types';
import { Modal } from './Modal';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  Sliders,
  Database,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  Terminal,
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  onUpdateWipLimit: (columnId: string, limit: number | null) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  projectKey: string;
}

export function SettingsModal({
  isOpen,
  onClose,
  columns,
  onUpdateWipLimit,
  onExportData,
  onImportData,
  projectKey,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'wip' | 'supabase' | 'cli' | 'backup'>('wip');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pengaturan Papan & Sistem"
      description="Konfigurasi batas WIP, sinkronisasi, dan data proyek"
      maxWidth="xl"
    >
      <div className="flex flex-col gap-5">
        {/* Tab Header */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-1 pb-1">
          <button
            onClick={() => setActiveTab('wip')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'wip'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            WIP Limits
          </button>
          <button
            onClick={() => setActiveTab('supabase')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'supabase'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Supabase DB
          </button>
          <button
            onClick={() => setActiveTab('cli')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'cli'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            VS Code CLI
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'backup'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </button>
        </div>

        {/* TAB 1: WIP LIMITS */}
        {activeTab === 'wip' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Work-In-Progress (WIP) Limit membatasi jumlah kartu aktif pada kolom pilihan Anda.
            </p>

            <div className="flex flex-col gap-3">
              {columns.map((col) => (
                <div
                  key={col.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800"
                >
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {col.name}
                    </span>
                    <span className="text-[11px] text-slate-400">{col.description}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500">Batas WIP:</label>
                    <select
                      value={col.wipLimit === null ? 'none' : col.wipLimit}
                      onChange={(e) => {
                        const val = e.target.value === 'none' ? null : parseInt(e.target.value, 10);
                        onUpdateWipLimit(col.id, val);
                      }}
                      className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                    >
                      <option value="none">Tanpa Batas</option>
                      <option value="1">1 Kartu (Ketat)</option>
                      <option value="2">2 Kartu</option>
                      <option value="3">3 Kartu</option>
                      <option value="5">5 Kartu</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: DATABASE OVERVIEW */}
        {activeTab === 'supabase' && (
          <div className="flex flex-col gap-4">
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                isSupabaseConfigured
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-100'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-100'
              }`}
            >
              {isSupabaseConfigured ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs">
                <p className="font-semibold">
                  {isSupabaseConfigured ? 'Konfigurasi Supabase tersedia' : 'Supabase belum dikonfigurasi'}
                </p>
                <p className="mt-1 leading-relaxed opacity-90">
                  {isSupabaseConfigured
                    ? 'Website menggunakan Supabase untuk menyimpan dan menyinkronkan data proyek. Indikator ini memeriksa konfigurasi aplikasi, bukan menguji koneksi database saat ini.'
                    : 'Fitur penyimpanan dan sinkronisasi proyek memerlukan konfigurasi Supabase dari pengelola website.'}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <p className="font-semibold text-slate-800 dark:text-slate-200">Data yang disimpan</p>
                <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-400">Board, kolom, kartu, checklist, komentar, dan histori proyek tersimpan agar bisa dibuka kembali dan disinkronkan lewat CLI.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <p className="font-semibold text-slate-800 dark:text-slate-200">Akses anggota</p>
                <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-400">Admin mengelola anggota proyek. Developer dapat mengubah backlog, sedangkan Viewer hanya dapat melihatnya.</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cli' && (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/20 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">Kerjakan backlog dengan AI di VS Code</p>
              <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                Folder CLI FlowBoard mengambil snapshot backlog ke proyek lokal. AI di VS Code dapat membaca snapshot itu dan mengubah kode proyek; CLI mengirim perubahan backlog kembali ke website.
              </p>
            </div>
            <ol className="list-decimal list-inside space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li>Unduh folder <code>cli</code> dari proyek FlowBoard, lalu jalankan <code>npm install</code> di folder itu.</li>
              <li>Jalankan <code>npm start -- login</code>, lalu isi Project URL, anon/publishable key, email, dan password Supabase.</li>
              <li>Dari terminal folder proyek yang dibuka di VS Code, jalankan <code>node &lt;path-cli&gt;/bin/flowboard.mjs link {projectKey}</code>.</li>
              <li>Jalankan <code>node &lt;path-cli&gt;/bin/flowboard.mjs pull</code>. File <code>.kanban/backlog.json</code> akan dibuat.</li>
              <li>Minta AI VS Code mengerjakan task dari file itu. Setelah meninjau hasil, jalankan <code>node &lt;path-cli&gt;/bin/flowboard.mjs push</code>.</li>
            </ol>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Setelah push, muat ulang tab website. Jika terjadi konflik, simpan salinan file lokal, pull versi terbaru, gabungkan perubahan, lalu push lagi. <code>pull --force</code> mengganti edit lokal.</p>
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Terapkan migration <code>supabase/migrations/202610200001_flowboard_sync.sql</code> terlebih dahulu. Gunakan anon/publishable key, jangan pernah gunakan service_role key.
            </p>
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ekspor atau impor data papan proyek ini dalam format JSON.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onExportData}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4" /> Ekspor JSON
              </button>

              <label className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer">
                <Upload className="w-4 h-4" /> Impor JSON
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
        <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </Modal>
  );
}
