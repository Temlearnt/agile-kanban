'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ClipboardCheck,
  Database,
  ExternalLink,
  Kanban,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Lang } from '../lib/i18n';
import type { KanbanCard } from '../lib/types';
import { computeImpactBlastRadius } from '../lib/feature-engines.mjs';

export function ImpactSimulatorPanel({
  initialQuery = '',
  cards = [],
  testCases = [],
  apiEndpoints = [],
  projectKey,
  lang,
}: {
  initialQuery?: string;
  cards?: KanbanCard[];
  testCases?: Array<Record<string, unknown>>;
  apiEndpoints?: Array<Record<string, unknown>>;
  projectKey: string;
  lang: Lang;
}) {
  const [customQuery, setCustomQuery] = useState('');
  const [useManual, setUseManual] = useState(false);

  const effectiveQuery = useManual ? customQuery : customQuery || initialQuery;

  const blast = useMemo(
    () =>
      computeImpactBlastRadius({
        queryText: effectiveQuery,
        cards,
        testCases,
        apiEndpoints,
      }),
    [effectiveQuery, cards, testCases, apiEndpoints]
  );

  return (
    <section className="mt-5 rounded-xl border border-indigo-200/80 bg-white p-4 sm:p-5 dark:border-indigo-900/50 dark:bg-[#111827]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              {lang === 'id'
                ? 'Simulator Dampak Perubahan (Impact / Blast Radius)'
                : 'Change Impact / Blast Radius Simulator'}
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Deteksi otomatis kartu Kanban, test case QA, dan endpoint API yang terdampak perubahan skema tabel atau spesifikasi aktif.'
              : 'Automatically detects Kanban cards, QA test cases, and API endpoints impacted by schema table changes or specification updates.'}
          </p>
        </div>

        <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
          {blast.totalHits} {lang === 'id' ? 'item terdampak' : 'impacted items'}
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={customQuery}
            onChange={(e) => {
              setCustomQuery(e.target.value);
              setUseManual(Boolean(e.target.value.trim()));
            }}
            placeholder={
              lang === 'id'
                ? 'Uji kata kunci / nama tabel (mis. users payment_id auth) — kosongkan untuk memindai dokumen/skema aktif...'
                : 'Test table/column keywords (e.g. users payment_id auth) — leave blank to auto-scan current editor...'
            }
            className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        {customQuery && (
          <button
            type="button"
            onClick={() => {
              setCustomQuery('');
              setUseManual(false);
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {lang === 'id' ? 'Scan Editor Aktif' : 'Scan Active Editor'}
          </button>
        )}
      </div>

      {blast.keywords.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Database className="h-3 w-3 shrink-0" />
          <span>{lang === 'id' ? 'Token dipindai:' : 'Scanned tokens:'}</span>
          {blast.keywords.slice(0, 10).map((kw) => (
            <code
              key={kw}
              className="rounded border border-slate-200 bg-[#F8F9FB] px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              {kw}
            </code>
          ))}
        </div>
      )}

      {blast.totalHits === 0 ? (
        <p className="mt-3 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {lang === 'id'
            ? 'Belum ada kartu atau test case yang cocok dengan token skema/dokumen ini.'
            : 'No Kanban cards or QA test cases match the scanned tokens yet.'}
        </p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {/* Impacted Kanban Cards */}
          <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Kanban className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {lang === 'id' ? 'Kartu Kanban Terdampak' : 'Impacted Kanban Cards'} (
                {blast.impactedCards.length})
              </span>
              {projectKey && (
                <Link
                  href={`/board?project=${encodeURIComponent(projectKey)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <span>{lang === 'id' ? 'Buka Board' : 'Open Board'}</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
            {blast.impactedCards.length === 0 ? (
              <p className="text-[11px] text-slate-400">0 matches</p>
            ) : (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {blast.impactedCards.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">{c.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <span>{c.epic || 'General'}</span>
                      <span>·</span>
                      <span className="font-mono uppercase">{c.priority}</span>
                      <span>·</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400">
                        {c.matchedKeywords.join(', ')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Impacted QA Test Cases & Endpoints */}
          <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {lang === 'id' ? 'Test Case QA & Endpoint Terdampak' : 'Impacted Tests & Endpoints'} (
                {blast.impactedTests.length + blast.impactedEndpoints.length})
              </span>
              {projectKey && (
                <Link
                  href={`/operations?project=${encodeURIComponent(projectKey)}&tab=qa`}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <span>{lang === 'id' ? 'Buka QA' : 'Open QA'}</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
            {blast.impactedTests.length === 0 && blast.impactedEndpoints.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'Belum ada test case QA atau endpoint yang merujuk token ini — pertimbangkan menambah regression test!'
                  : 'No QA test cases reference these tokens — consider adding regression coverage!'}
              </p>
            ) : (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {blast.impactedTests.map((tc) => (
                  <li
                    key={tc.id}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        [{tc.id}]
                      </span>{' '}
                      {tc.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                      {tc.status} · {tc.matchedKeywords.join(', ')}
                    </p>
                  </li>
                ))}
                {blast.impactedEndpoints.map((ep) => (
                  <li
                    key={ep.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/40 px-2.5 py-2 text-xs dark:border-amber-900/50 dark:bg-amber-950/20"
                  >
                    <span className="truncate font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      {ep.method} {ep.url || ep.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">
                      {ep.matchedKeywords.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
