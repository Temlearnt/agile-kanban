'use client';

import type { Lang } from '../lib/i18n';

export type SprintSnapshotRow = {
  id?: string;
  sprint_id?: string | null;
  snapshot_date?: string;
  total_items?: number;
  done_items?: number;
  remaining_items?: number;
  total_points?: number;
  remaining_points?: number;
};

type BoardSummaryCard = {
  id: string;
  columnName: string;
  priority: string;
};

const COPY = {
  id: {
    burndownTitle: 'Grafik Sprint Burndown (Harian)',
    burndownSub: 'Perbandingan garis target ideal vs sisa pekerjaan aktual berdasarkan snapshot harian.',
    idealLabel: 'Target Ideal',
    actualLabel: 'Sisa Aktual',
    noSnapshotHint: 'Klik "Pindai SLA & Snapshot" di kanan untuk mulai merekam titik tren harian sprint.',
    statusTitle: 'Distribusi Status & Prioritas Kartu',
    statusSub: 'Proporsi item aktif per kolom papan saat ini.',
    cardsUnit: 'kartu',
    highPrio: 'Prioritas Tinggi',
    doneRatio: 'Tingkat Selesai',
  },
  en: {
    burndownTitle: 'Daily Sprint Burndown Chart',
    burndownSub: 'Ideal burn trajectory vs. actual remaining scope captured from daily snapshots.',
    idealLabel: 'Ideal Target',
    actualLabel: 'Actual Remaining',
    noSnapshotHint: 'Click "Run SLA & Snapshot" to capture today’s sprint burndown data point.',
    statusTitle: 'Board Status & Priority Distribution',
    statusSub: 'Live breakdown of items across board workflow stages.',
    cardsUnit: 'cards',
    highPrio: 'High Priority',
    doneRatio: 'Completion Rate',
  },
} as const;

export function SprintCharts({
  snapshots,
  boardCards,
  lang,
}: {
  snapshots: SprintSnapshotRow[];
  boardCards: BoardSummaryCard[];
  lang: Lang;
}) {
  const t = COPY[lang];

  // Prepare burndown series (chronological)
  const sorted = [...snapshots]
    .filter((s) => s.snapshot_date)
    .sort((a, b) => String(a.snapshot_date).localeCompare(String(b.snapshot_date)))
    .slice(-14);

  const totalNow = boardCards.length;
  const doneNow = boardCards.filter((c) => /done|selesai|complete|released/i.test(c.columnName)).length;
  const remainingNow = Math.max(0, totalNow - doneNow);

  const series =
    sorted.length >= 2
      ? sorted.map((s) => ({
          label: String(s.snapshot_date).slice(5, 10),
          remaining: Number(s.remaining_items ?? 0),
          total: Math.max(1, Number(s.total_items ?? totalNow ?? 1)),
        }))
      : [
          { label: 'Start', remaining: Math.max(totalNow, remainingNow), total: Math.max(1, totalNow) },
          {
            label: sorted[0]?.snapshot_date ? String(sorted[0].snapshot_date).slice(5, 10) : 'Today',
            remaining: sorted[0] ? Number(sorted[0].remaining_items ?? remainingNow) : remainingNow,
            total: Math.max(1, Number(sorted[0]?.total_items ?? totalNow ?? 1)),
          },
        ];

  const maxVal = Math.max(1, ...series.map((p) => Math.max(p.total, p.remaining)));
  const width = 440;
  const height = 168;
  const padX = 28;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const actualPoints = series
    .map((pt, idx) => {
      const x = padX + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
      const y = padY + plotH - (pt.remaining / maxVal) * plotH;
      return { x, y, ...pt };
    });

  const actualPolyline = actualPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const idealStartY = padY + plotH - (series[0].total / maxVal) * plotH;
  const idealEndY = padY + plotH;

  // Group status counts
  const columnCounts = boardCards.reduce<Record<string, number>>((acc, c) => {
    const col = c.columnName || 'Backlog';
    acc[col] = (acc[col] || 0) + 1;
    return acc;
  }, {});
  const colEntries = Object.entries(columnCounts).sort((a, b) => b[1] - a[1]);
  const highCount = boardCards.filter((c) => c.priority === 'high').length;
  const donePct = totalNow > 0 ? Math.round((doneNow / totalNow) * 100) : 0;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Burndown SVG Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.burndownTitle}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t.burndownSub}</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="h-0.5 w-3.5 border-t-2 border-dashed border-slate-400" />
              {t.idealLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
              <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              {t.actualLabel}
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-44 w-full min-w-[300px]"
            role="img"
            aria-label={t.burndownTitle}
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = padY + plotH * (1 - step);
              const val = Math.round(maxVal * step);
              return (
                <g key={step}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    className="stroke-slate-100 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 font-mono text-[9px]"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Ideal dashed diagonal */}
            <line
              x1={padX}
              y1={idealStartY}
              x2={width - padX}
              y2={idealEndY}
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />

            {/* Actual remaining polyline */}
            <polyline
              fill="none"
              stroke="#4f46e5"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={actualPolyline}
            />

            {/* Points & X labels */}
            {actualPoints.map((pt, idx) => (
              <g key={`${pt.label}-${idx}`}>
                <circle cx={pt.x} cy={pt.y} r="3.5" className="fill-indigo-600 stroke-white dark:stroke-slate-900" strokeWidth="1.5" />
                {(idx === 0 || idx === actualPoints.length - 1 || idx % 2 === 0) && (
                  <text
                    x={pt.x}
                    y={height - 3}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[9px]"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>

        {sorted.length < 2 && (
          <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">{t.noSnapshotHint}</p>
        )}
      </section>

      {/* Status Distribution Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.statusTitle}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t.statusSub}</p>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className="text-rose-600 dark:text-rose-400">
              {t.highPrio}: {highCount}
            </span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {t.doneRatio}: {donePct}%
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {colEntries.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">0 {t.cardsUnit}</p>
          ) : (
            colEntries.map(([colName, count]) => {
              const pct = totalNow > 0 ? Math.round((count / totalNow) * 100) : 0;
              const isDone = /done|selesai|complete|released/i.test(colName);
              return (
                <div key={colName} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{colName}</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {count} {t.cardsUnit} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isDone ? 'bg-emerald-500' : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
