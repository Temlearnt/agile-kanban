'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Eye,
  Filter,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { CardHistoryItem } from '../lib/types';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  history: CardHistoryItem[];
  onSelectCard?: (cardId: string) => void;
}

const COPY = {
  id: {
    title: 'Histori Aktivitas Papan',
    subtitle: 'Jejak perubahan status, kartu, dan kolaborasi tim.',
    close: 'Tutup histori',
    searchPlaceholder: 'Cari judul kartu, aksi, atau nama anggota...',
    filterAll: 'Semua',
    filterMoves: 'Perpindahan',
    filterEdits: 'Kartu & Edit',
    roleAll: 'Semua peran',
    roleEditors: 'IT & Pengelola',
    roleViewers: 'Stakeholder',
    today: 'Hari ini',
    yesterday: 'Kemarin',
    openCard: 'Buka kartu',
    empty: 'Belum ada riwayat aktivitas.',
    emptyFiltered: 'Tidak ada aktivitas yang cocok dengan filter.',
    reset: 'Reset filter',
    countSuffix: 'aktivitas',
  },
  en: {
    title: 'Board Activity History',
    subtitle: 'Timeline of card moves, updates, and team collaboration.',
    close: 'Close history',
    searchPlaceholder: 'Search card title, action, or member name...',
    filterAll: 'All',
    filterMoves: 'Moves',
    filterEdits: 'Cards & Edits',
    roleAll: 'All roles',
    roleEditors: 'IT & Editors',
    roleViewers: 'Stakeholders',
    today: 'Today',
    yesterday: 'Yesterday',
    openCard: 'Open card',
    empty: 'No activity recorded yet.',
    emptyFiltered: 'No activity matches the active filters.',
    reset: 'Reset filters',
    countSuffix: 'events',
  },
} as const;

export function HistoryDrawer({
  isOpen,
  onClose,
  history,
  onSelectCard,
}: HistoryDrawerProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'moves' | 'edits'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'editors' | 'viewers'>('all');
  const [dayKeys, setDayKeys] = useState<{ today: string; yesterday: string }>({
    today: '',
    yesterday: '',
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = new Date();
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      setDayKeys({ today: now.toDateString(), yesterday: y.toDateString() });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      const matchesQuery =
        !q ||
        item.cardTitle.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        item.userName.toLowerCase().includes(q) ||
        (item.fromColumn || '').toLowerCase().includes(q) ||
        (item.toColumn || '').toLowerCase().includes(q);
      const isMove = Boolean(item.fromColumn && item.toColumn);
      const matchesKind =
        kindFilter === 'all' ||
        (kindFilter === 'moves' && isMove) ||
        (kindFilter === 'edits' && !isMove);
      const matchesRole =
        roleFilter === 'all' ||
        (roleFilter === 'editors' && item.userRole !== 'viewer') ||
        (roleFilter === 'viewers' && item.userRole === 'viewer');
      return matchesQuery && matchesKind && matchesRole;
    });
  }, [history, query, kindFilter, roleFilter]);

  const grouped = useMemo(() => {
    const groups: Array<{ label: string; items: CardHistoryItem[] }> = [];
    const map = new Map<string, CardHistoryItem[]>();

    for (const item of filtered) {
      const dateObj = new Date(item.timestamp);
      const key = dateObj.toDateString();
      const label =
        dayKeys.today && key === dayKeys.today
          ? t.today
          : dayKeys.yesterday && key === dayKeys.yesterday
            ? t.yesterday
            : dateObj.toLocaleDateString(locale, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              });
      if (!map.has(label)) {
        const list: CardHistoryItem[] = [];
        map.set(label, list);
        groups.push({ label, items: list });
      }
      map.get(label)!.push(item);
    }
    return groups;
  }, [filtered, locale, t.today, t.yesterday, dayKeys]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.title}
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                · {filtered.length} {t.countSuffix}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-indigo-950"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  ['all', t.filterAll],
                  ['moves', t.filterMoves],
                  ['edits', t.filterEdits],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setKindFilter(id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    kindFilter === id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Filter className="h-3 w-3" />
              <select
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'all' | 'editors' | 'viewers')
                }
                aria-label={t.roleAll}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{t.roleAll}</option>
                <option value="editors">{t.roleEditors}</option>
                <option value="viewers">{t.roleViewers}</option>
              </select>
            </label>
          </div>
        </div>

        {/* Grouped Timeline Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {grouped.map((group) => (
            <section key={group.label}>
              <h4 className="mb-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {group.label}
              </h4>
              <div className="space-y-2.5">
                {group.items.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-1 font-semibold text-slate-900 dark:text-white">
                        {item.cardTitle}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                        {new Date(item.timestamp).toLocaleTimeString(locale, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span>{item.action}</span>
                      {item.fromColumn && item.toColumn && (
                        <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                          <span>{item.fromColumn}</span>
                          <ArrowRight className="h-3 w-3" />
                          <span>{item.toColumn}</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-700/50">
                      <span className="flex items-center gap-1.5">
                        {item.userRole === 'admin' ? (
                          <ShieldCheck className="h-3 w-3 text-indigo-500" />
                        ) : (
                          <Eye className="h-3 w-3 text-slate-400" />
                        )}
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {item.userName}
                        </span>
                      </span>

                      {onSelectCard && item.cardId && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCard(item.cardId);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <span>{t.openCard}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}

          {grouped.length === 0 && (
            <div className="py-12 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {history.length === 0 ? t.empty : t.emptyFiltered}
              </p>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setKindFilter('all');
                    setRoleFilter('all');
                  }}
                  className="mt-3 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-200"
                >
                  {t.reset}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

