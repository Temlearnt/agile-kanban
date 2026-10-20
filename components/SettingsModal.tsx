'use client';

import React, { useState } from 'react';
import { KanbanColumn } from '../lib/types';
import { Modal } from './Modal';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  Sliders,
  Database,
  Users,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  onUpdateWipLimit: (columnId: string, limit: number | null) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetDemo: () => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  columns,
  onUpdateWipLimit,
  onExportData,
  onImportData,
  onResetDemo,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'wip' | 'supabase' | 'users' | 'backup'>('wip');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pengaturan Papan & Sistem"
      description="Konfigurasi batas WIP, sinkronisasi Supabase, dan data proyek (Hanya Admin)"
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
            onClick={() => setActiveTab('users')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'users'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Pengguna & Role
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
            Backup & Reset
          </button>
        </div>

        {/* TAB 1: WIP LIMITS */}
        {activeTab === 'wip' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Work-In-Progress (WIP) Limit mencegah bottleneck dan memastikan developer fokus menyelesaikan tugas sebelum menarik kartu baru. Kolom <strong>In Progress</strong> defaultnya dibatasi <strong>1 kartu</strong>.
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
                      className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500 font-medium"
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

        {/* TAB 2: SUPABASE STATUS */}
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
                  {isSupabaseConfigured
                    ? 'Terhubung ke Supabase Cloud Database'
                    : 'Mode Offline / LocalStorage Aktif (Instan Demo)'}
                </p>
                <p className="mt-1 leading-relaxed opacity-90">
                  {isSupabaseConfigured
                    ? 'Data kartu, aktivitas, dan komentar tersinkronisasi otomatis dengan PostgreSQL database di Supabase.'
                    : 'Semua perubahan disimpan secara lokal di browser Anda. Aplikasi siap didemokan langsung tanpa perlu mengisi kredensial database.'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs flex flex-col gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Langkah Menghubungkan Supabase Produksi:
              </span>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-400">
                <li>Buka dashboard di <code>app.supabase.com</code> dan buat proyek baru.</li>
                <li>Salin <strong>Project URL</strong> dan <strong>Anon Public Key</strong>.</li>
                <li>Letakkan pada file <code>.env.local</code> di server:</li>
              </ol>
              <pre className="p-2.5 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
{`NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...`}
              </pre>
            </div>
          </div>
        )}

        {/* TAB 3: USERS & ROLES */}
        {activeTab === 'users' && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              FlowBoard memiliki 2 role pengguna dengan pembatasan hak akses yang ketat:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/20 text-xs flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300 font-bold">
                  <span className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px]">
                    Admin
                  </span>
                  Developer / Project Owner
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
                  <li>Buat, edit, dan hapus kartu</li>
                  <li>Geser kartu & validasi WIP limit</li>
                  <li>Tambah & centang checklist</li>
                  <li>Atur batas WIP & konfigurasi sistem</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-xs flex flex-col gap-2">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold">
                  <span className="px-2 py-0.5 rounded bg-slate-600 text-white text-[10px]">
                    Viewer
                  </span>
                  Stakeholder / Klien
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
                  <li>Melihat tampilan papan Kanban</li>
                  <li>Melihat detail & histori kartu</li>
                  <li>Memberi komentar & feedback</li>
                  <li>Read-only (tidak bisa drag/edit)</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: BACKUP & RESET */}
        {activeTab === 'backup' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ekspor seluruh data papan proyek company profile dalam format JSON, atau pulihkan ke data demo bawaan.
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

              <button
                type="button"
                onClick={() => {
                  if (confirm('Kembalikan papan ke data demo awal? Semua perubahan lokal akan di-reset.')) {
                    onResetDemo();
                    onClose();
                  }
                }}
                className="px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-900/40 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-4 h-4" /> Reset ke Demo Awal
              </button>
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
