'use client';

import React, { useMemo, useState } from 'react';
import {
  ArchiveRestore,
  GitMerge,
  History,
  Lock,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { BoardRevisionCheckpoint } from '../lib/local-store';
import type { BoardSnapshot, CustomFieldDefinition, CustomFieldType, KanbanCard, KanbanColumn } from '../lib/types';
import type { Lang } from '../lib/i18n';

/* --- 1. Recycle Bin Modal (30-Day Soft Delete Restore / Purge) --- */
export function RecycleBinModal({
  isOpen,
  onClose,
  trashedCards,
  columns,
  canEdit,
  lang,
  onRestoreCard,
  onPurgeCard,
  onEmptyTrash,
}: {
  isOpen: boolean;
  onClose: () => void;
  trashedCards: KanbanCard[];
  columns: KanbanColumn[];
  canEdit: boolean;
  lang: Lang;
  onRestoreCard: (cardId: string) => void;
  onPurgeCard: (cardId: string) => void;
  onEmptyTrash: () => void;
}) {
  const [search, setSearch] = useState('');
  if (!isOpen) return null;

  const filtered = trashedCards.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.title.toLowerCase().includes(q) || (c.epic || '').toLowerCase().includes(q);
  });

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Trash2 className="h-4 w-4 text-rose-600" />
              {lang === 'id' ? 'Recycle Bin Kartu' : 'Card Recycle Bin'} ({trashedCards.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Kartu yang dihapus tersimpan aman di Recycle Bin hingga dipulihkan atau dihapus permanen.'
                : 'Deleted cards stay recoverable here until you restore or permanently purge them.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'id' ? 'Cari di Recycle Bin…' : 'Search Recycle Bin…'}
            className="flex-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {canEdit && trashedCards.length > 0 && (
            <button
              type="button"
              onClick={onEmptyTrash}
              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 whitespace-nowrap hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              {lang === 'id' ? 'Kosongkan' : 'Empty Trash'}
            </button>
          )}
        </div>

        <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              {lang === 'id' ? 'Recycle Bin kosong.' : 'Recycle Bin is empty.'}
            </p>
          ) : (
            filtered.map((card) => (
              <div
                key={card.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {card.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {columns.find((col) => col.id === card.columnId)?.name || card.columnId} ·{' '}
                    {card.deletedAt ? new Date(card.deletedAt).toLocaleDateString() : '—'}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRestoreCard(card.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? 'Pulihkan' : 'Restore'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPurgeCard(card.id)}
                      title={lang === 'id' ? 'Hapus Permanen' : 'Delete Forever'}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

/* --- 2. 3-Way Visual Merge Conflict Resolver (HTTP 409) --- */
export interface ConflictMergeState {
  message: string;
  localSnapshot: BoardSnapshot;
  serverSnapshot: BoardSnapshot;
  serverRevision: number;
  conflictCardIds: string[];
}

export function ConflictMergeModal({
  conflict,
  columns,
  lang,
  onResolve,
  onUseServerAll,
  onClose,
}: {
  conflict: ConflictMergeState | null;
  columns: KanbanColumn[];
  lang: Lang;
  onResolve: (mergedCards: KanbanCard[], serverRevision: number) => void;
  onUseServerAll: () => void;
  onClose: () => void;
}) {
  const pairs = useMemo(() => {
    if (!conflict) return [];
    const localMap = new Map((conflict.localSnapshot.cards || []).map((c) => [c.id, c]));
    const serverMap = new Map((conflict.serverSnapshot.cards || []).map((c) => [c.id, c]));
    const ids =
      conflict.conflictCardIds.length > 0
        ? conflict.conflictCardIds
        : Array.from(new Set([...localMap.keys(), ...serverMap.keys()])).filter((id) => {
            const a = localMap.get(id);
            const b = serverMap.get(id);
            return JSON.stringify(a) !== JSON.stringify(b);
          });
    return ids.slice(0, 12).map((id) => ({
      id,
      local: localMap.get(id) || null,
      server: serverMap.get(id) || null,
    }));
  }, [conflict]);

  const [choices, setChoices] = useState<Record<string, 'local' | 'server'>>({});

  if (!conflict) return null;

  const colName = (id?: string) => columns.find((c) => c.id === id)?.name || id || '—';

  const applyMerge = () => {
    const baseCards = [...(conflict.serverSnapshot.cards || [])];
    const baseMap = new Map(baseCards.map((c) => [c.id, c]));
    for (const pair of pairs) {
      const picked = choices[pair.id] || 'local';
      if (picked === 'local') {
        if (pair.local) baseMap.set(pair.id, pair.local);
        else baseMap.delete(pair.id);
      } else if (pair.server) {
        baseMap.set(pair.id, pair.server);
      }
    }
    onResolve(Array.from(baseMap.values()), conflict.serverRevision);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl rounded-2xl border border-amber-300 bg-white p-5 shadow-2xl dark:border-amber-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              <GitMerge className="h-4 w-4 text-amber-600" />
              {lang === 'id'
                ? 'Conflict Resolver 3-Arah (Sinkronisasi Revisi)'
                : '3-Way Merge Conflict Resolver'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {conflict.message} (Server r{conflict.serverRevision})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto">
          {pairs.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              {lang === 'id'
                ? 'Perubahan struktur papan terdeteksi. Pilih muat ulang versi server.'
                : 'Board structure updated remotely. Reload server version or retry.'}
            </p>
          ) : (
            pairs.map((pair) => {
              const selected = choices[pair.id] || 'local';
              return (
                <div
                  key={pair.id}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <p className="mb-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Card ID: {pair.id}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setChoices((p) => ({ ...p, [pair.id]: 'local' }))}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected === 'local'
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {lang === 'id' ? 'Versi Lokal Anda' : 'Your Local Version'}
                      </p>
                      <p className="mt-1 font-medium text-slate-900 dark:text-white">
                        {pair.local?.title || (lang === 'id' ? '(Dihapus)' : '(Deleted)')}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {colName(pair.local?.columnId)} · {pair.local?.priority || 'none'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setChoices((p) => ({ ...p, [pair.id]: 'server' }))}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected === 'server'
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {lang === 'id' ? 'Versi Server Terbaru' : 'Latest Server Version'}
                      </p>
                      <p className="mt-1 font-medium text-slate-900 dark:text-white">
                        {pair.server?.title || (lang === 'id' ? '(Dihapus)' : '(Deleted)')}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {colName(pair.server?.columnId)} · {pair.server?.priority || 'none'}
                      </p>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onUseServerAll}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {lang === 'id' ? 'Ambil Semua Versi Server' : 'Accept Server Version'}
          </button>
          <button
            type="button"
            onClick={applyMerge}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            {lang === 'id' ? 'Gabung & Simpan Pilihan' : 'Merge & Save Selection'}
          </button>
        </div>
      </section>
    </div>
  );
}

/* --- 3. Time-Travel Board Replay & Snapshot Rollback Modal --- */
export function TimeTravelReplayModal({
  isOpen,
  onClose,
  checkpoints,
  canEdit,
  lang,
  onRestoreSnapshot,
}: {
  isOpen: boolean;
  onClose: () => void;
  checkpoints: BoardRevisionCheckpoint[];
  canEdit: boolean;
  lang: Lang;
  onRestoreSnapshot: (snapshot: BoardSnapshot) => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  if (!isOpen) return null;

  const clampedIdx = Math.min(Math.max(0, selectedIndex), Math.max(0, checkpoints.length - 1));
  const currentCp = checkpoints[clampedIdx] || null;
  const cols = currentCp?.snapshot.columns || [];
  const cards = (currentCp?.snapshot.cards || []).filter((c) => !c.archived && !c.deletedAt);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              <History className="h-4 w-4 text-indigo-600" />
              {lang === 'id'
                ? 'Time-Travel Replay & Rollback Snapshot'
                : 'Time-Travel Board Replay & Snapshot Rollback'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Geser slider waktu untuk meninjau kondisi kolom papan di setiap revisi tersimpan.'
                : 'Scrub through recorded checkpoints to preview board columns and roll back in 1 click.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {checkpoints.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            {lang === 'id'
              ? 'Belum ada checkpoint tersimpan. Setiap penyimpanan otomatis merekam riwayat.'
              : 'No checkpoints recorded yet. Every save automatically records a replay frame.'}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                  Rev {currentCp?.revision} · {currentCp?.label}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {currentCp ? new Date(currentCp.savedAt).toLocaleString() : '—'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={checkpoints.length - 1}
                value={clampedIdx}
                onChange={(e) => setSelectedIndex(Number(e.target.value))}
                className="mt-3 w-full accent-indigo-600"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>{lang === 'id' ? 'Terbaru' : 'Latest'}</span>
                <span>
                  Frame {clampedIdx + 1} / {checkpoints.length} ({cards.length}{' '}
                  {lang === 'id' ? 'kartu' : 'cards'})
                </span>
                <span>{lang === 'id' ? 'Terlama' : 'Oldest'}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {cols.map((col) => {
                const count = cards.filter((c) => c.columnId === col.id).length;
                return (
                  <div
                    key={col.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <p className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {col.name}
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {count}
                    </p>
                  </div>
                );
              })}
            </div>

            {canEdit && currentCp && (
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onRestoreSnapshot(currentCp.snapshot);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'id' ? 'Pulihkan Snapshot Ini' : 'Restore This Snapshot'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* --- 4. Custom Fields Manager Modal --- */
export function CustomFieldsManagerModal({
  isOpen,
  onClose,
  definitions,
  lang,
  onSaveDefinitions,
}: {
  isOpen: boolean;
  onClose: () => void;
  definitions: CustomFieldDefinition[];
  lang: Lang;
  onSaveDefinitions: (next: CustomFieldDefinition[]) => void;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [optionsText, setOptionsText] = useState('');

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = label.trim();
    if (!clean) return;
    const key = clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `field_${Date.now()}`;
    if (definitions.some((d) => d.key === key)) return;
    const options =
      type === 'select'
        ? optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    onSaveDefinitions([
      ...definitions,
      { id: `cf-${Date.now().toString(36)}`, key, label: clean, type, ...(options?.length ? { options } : {}) },
    ]);
    setLabel('');
    setOptionsText('');
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Sliders className="h-4 w-4 text-indigo-600" />
              {lang === 'id' ? 'Custom Fields Proyek' : 'Project Custom Fields'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Tambahkan kolom atribut khusus seperti PR URL, Story Points, Environment, atau Layanan.'
                : 'Add structured fields per project such as PR URL, Story Points, Environment, or Service.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="mt-4 space-y-2.5 text-xs">
          <div className="flex gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={lang === 'id' ? 'Nama field (mis. Story Points)' : 'Field name (e.g. Story Points)'}
              className="flex-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CustomFieldType)}
              className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
              <option value="url">URL</option>
              <option value="select">Select</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Tambah' : 'Add'}
            </button>
          </div>
          {type === 'select' && (
            <input
              type="text"
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder={lang === 'id' ? 'Opsi dipisah koma (mis. Dev, Staging, Prod)' : 'Comma options (e.g. Dev, Staging, Prod)'}
              className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          )}
        </form>

        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {definitions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              {lang === 'id' ? 'Belum ada Custom Field khusus.' : 'No custom fields defined yet.'}
            </p>
          ) : (
            definitions.map((def) => (
              <div
                key={def.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{def.label}</span>{' '}
                  <span className="font-mono text-[11px] text-slate-500">
                    ({def.type} · {def.key})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveDefinitions(definitions.filter((d) => d.id !== def.id))}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

/* --- 5. Local Confidential Passphrase Lock Modal --- */
export function ConfidentialLockModal({
  isOpen,
  mode,
  onClose,
  lang,
  onSubmitPassphrase,
  onClearPassphrase,
}: {
  isOpen: boolean;
  mode: 'unlock' | 'setup';
  onClose: () => void;
  lang: Lang;
  onSubmitPassphrase: (passphrase: string) => boolean;
  onClearPassphrase?: () => void;
}) {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'unlock' ? <Unlock className="h-4 w-4 text-indigo-600" /> : <Lock className="h-4 w-4 text-rose-600" />}
            {mode === 'unlock'
              ? lang === 'id'
                ? 'Buka Kartu Confidential'
                : 'Unlock Confidential Cards'
              : lang === 'id'
                ? 'Kunci Passphrase Lokal'
                : 'Local Confidential Passphrase'}
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const ok = onSubmitPassphrase(passphrase);
            if (!ok) {
              setError(lang === 'id' ? 'Passphrase tidak cocok.' : 'Incorrect passphrase.');
              return;
            }
            setPassphrase('');
            setError('');
            onClose();
          }}
          className="mt-4 space-y-3 text-xs"
        >
          <p className="text-slate-500 dark:text-slate-400">
            {mode === 'unlock'
              ? lang === 'id'
                ? 'Kartu berlabel confidential dikunci pada sesi lokal ini. Masukkan passphrase untuk membuka.'
                : 'Confidential cards are locked in this local session. Enter passphrase to unlock.'
              : lang === 'id'
                ? 'Lindungi kartu confidential di perangkat lokal dengan passphrase sesi.'
                : 'Protect confidential cards in local mode with a session passphrase.'}
          </p>
          <input
            type="password"
            value={passphrase}
            onChange={(e) => {
              setPassphrase(e.target.value);
              setError('');
            }}
            placeholder={lang === 'id' ? 'Masukkan passphrase…' : 'Enter passphrase…'}
            className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            autoFocus
          />
          {error && <p className="text-rose-600 dark:text-rose-400">{error}</p>}
          <div className="flex items-center justify-between gap-2 pt-1">
            {mode === 'setup' && onClearPassphrase ? (
              <button
                type="button"
                onClick={() => {
                  onClearPassphrase();
                  onClose();
                }}
                className="text-rose-600 hover:underline dark:text-rose-400"
              >
                {lang === 'id' ? 'Nonaktifkan Kunci' : 'Disable Lock'}
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-700"
            >
              {mode === 'unlock' ? (lang === 'id' ? 'Buka' : 'Unlock') : lang === 'id' ? 'Simpan Kunci' : 'Save Lock'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
