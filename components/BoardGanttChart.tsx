'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Diamond, GitBranch, Route, ZoomIn } from 'lucide-react';
import { computeGanttTimelineData, shiftIsoDate, type GanttZoomLevel } from '../lib/feature-engines.mjs';
import type { KanbanCard, KanbanColumn, UserRole } from '../lib/types';
import type { Lang } from '../lib/i18n';

interface BoardGanttChartProps {
  cards: KanbanCard[];
  columns: KanbanColumn[];
  itemKeyByCardId: Record<string, string>;
  todayIso: string;
  userRole: UserRole;
  lang: Lang;
  onOpenCard: (card: KanbanCard) => void;
  onUpdateSchedule: (card: KanbanCard, startDate: string, dueDate: string) => void;
}

const ROW_HEIGHT = 44;

export function BoardGanttChart({
  cards,
  columns,
  itemKeyByCardId,
  todayIso,
  userRole,
  lang,
  onOpenCard,
  onUpdateSchedule,
}: BoardGanttChartProps) {
  const [zoom, setZoom] = useState<GanttZoomLevel>('week');
  const [highlightCritical, setHighlightCritical] = useState(true);
  const [dragState, setDragState] = useState<{
    card: KanbanCard;
    mode: 'move' | 'resize-end';
    startClientX: number;
    deltaDays: number;
    origStart: string;
    origEnd: string;
  } | null>(null);
  const dragRef = useRef<typeof dragState>(null);

  const gantt = useMemo(
    () =>
      computeGanttTimelineData({
        cards,
        columns,
        zoom,
        todayIso: todayIso || new Date().toISOString().slice(0, 10),
      }),
    [cards, columns, zoom, todayIso]
  );

  const canEdit = userRole !== 'viewer';

  const startBarDrag = (
    e: React.MouseEvent,
    card: KanbanCard,
    mode: 'move' | 'resize-end',
    origStart: string,
    origEnd: string
  ) => {
    if (!canEdit) return;
    e.stopPropagation();
    e.preventDefault();
    const initial = {
      card,
      mode,
      startClientX: e.clientX,
      deltaDays: 0,
      origStart,
      origEnd,
    };
    dragRef.current = initial;
    setDragState(initial);

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const diffPx = ev.clientX - dragRef.current.startClientX;
      const deltaDays = Math.round(diffPx / gantt.dayWidthPx);
      const next = { ...dragRef.current, deltaDays };
      dragRef.current = next;
      setDragState(next);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const finalState = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (!finalState || finalState.deltaDays === 0) return;

      if (finalState.mode === 'move') {
        const nextStart = shiftIsoDate(finalState.origStart, finalState.deltaDays);
        const nextEnd = shiftIsoDate(finalState.origEnd, finalState.deltaDays);
        onUpdateSchedule(finalState.card, nextStart, nextEnd);
      } else {
        const candidateEnd = shiftIsoDate(finalState.origEnd, finalState.deltaDays);
        const clampedEnd = candidateEnd < finalState.origStart ? finalState.origStart : candidateEnd;
        onUpdateSchedule(finalState.card, finalState.origStart, clampedEnd);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const t = {
    title: lang === 'id' ? 'Gantt Chart & Jalur Kritis' : 'Interactive Gantt & Critical Path',
    hint:
      lang === 'id'
        ? 'Seret batang untuk geser tanggal atau tarik tepi kanan untuk ubah durasi. Diamond = Milestone.'
        : 'Drag bar to shift dates or drag right edge to resize duration. Diamond = Milestone.',
    criticalBtn: lang === 'id' ? 'Jalur Kritis' : 'Critical Path',
    taskCol: lang === 'id' ? 'Tugas & Jadwal' : 'Task & Dates',
    empty: lang === 'id' ? 'Tidak ada kartu aktif yang cocok dengan filter.' : 'No active cards match current filters.',
    zoomLabels: {
      day: lang === 'id' ? 'Hari' : 'Day',
      week: lang === 'id' ? 'Minggu' : 'Week',
      month: lang === 'id' ? 'Bulan' : 'Month',
      quarter: lang === 'id' ? 'Kuartal' : 'Quarter',
    },
    milestoneSingular: lang === 'id' ? 'milestone' : 'milestones',
    depsLabel: lang === 'id' ? 'dependensi' : 'dependencies',
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            <GitBranch className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            {t.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.hint} · <span className="font-mono tabular-nums">{gantt.dependencies.length}</span> {t.depsLabel} ·{' '}
            <span className="font-mono tabular-nums">{gantt.milestoneCount}</span> {t.milestoneSingular}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHighlightCritical((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              highlightCritical
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            <span>{t.criticalBtn}</span>
            <span className="font-mono text-[11px] tabular-nums">({gantt.criticalCount})</span>
          </button>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-[#F8F9FB] p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <ZoomIn className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
            {(['day', 'week', 'month', 'quarter'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  zoom === z
                    ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.zoomLabels[z]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {gantt.bars.length === 0 ? (
        <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">{t.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <div className="flex min-w-max">
            {/* Left Fixed Task Column */}
            <div className="w-72 shrink-0 border-r border-slate-200 bg-[#F8F9FB] dark:border-slate-800 dark:bg-slate-950">
              <div className="flex h-9 items-center justify-between border-b border-slate-200 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                <span>{t.taskCol}</span>
                <span className="font-mono tabular-nums">{gantt.bars.length}</span>
              </div>
              {gantt.bars.map((bar) => {
                const isDragging = dragState?.card.id === bar.id;
                const previewStart =
                  isDragging && dragState.mode === 'move'
                    ? shiftIsoDate(dragState.origStart, dragState.deltaDays)
                    : bar.startDate;
                const previewEnd = isDragging
                  ? shiftIsoDate(dragState.origEnd, dragState.deltaDays)
                  : bar.dueDate;
                return (
                  <div
                    key={bar.id}
                    style={{ height: ROW_HEIGHT }}
                    className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 text-xs hover:bg-slate-100/70 dark:border-slate-800/80 dark:hover:bg-slate-800/40"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenCard(bar.card)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {bar.isMilestone && (
                          <Diamond className="h-3 w-3 shrink-0 text-amber-500" />
                        )}
                        {itemKeyByCardId[bar.id] && (
                          <span className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                            {itemKeyByCardId[bar.id]}
                          </span>
                        )}
                        <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {bar.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {bar.isMilestone ? previewEnd : `${previewStart} → ${previewEnd}`} · {bar.durationDays}d
                      </p>
                    </button>
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSchedule(
                              bar.card,
                              shiftIsoDate(bar.startDate, -1),
                              shiftIsoDate(bar.dueDate, -1)
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          -1d
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSchedule(
                              bar.card,
                              shiftIsoDate(bar.startDate, 1),
                              shiftIsoDate(bar.dueDate, 1)
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          +1d
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Interactive Timeline Grid */}
            <div
              className="relative bg-white dark:bg-slate-900"
              style={{ width: gantt.timelineWidthPx }}
            >
              {/* Date Scale Ticks */}
              <div className="relative h-9 border-b border-slate-200 bg-[#F8F9FB] dark:border-slate-800 dark:bg-slate-950">
                {gantt.ticks.map((tick) => (
                  <div
                    key={tick.dayOffset}
                    style={{ left: tick.xPx }}
                    className="absolute inset-y-0 flex items-center border-l border-slate-200/80 pl-1.5 font-mono text-[10px] tabular-nums text-slate-500 dark:border-slate-800"
                  >
                    {tick.label}
                  </div>
                ))}
              </div>

              {/* Rows + SVG Dependency Arrows */}
              <div
                className="relative"
                style={{ height: gantt.bars.length * ROW_HEIGHT }}
              >
                {/* Vertical Grid Guides */}
                {gantt.ticks.map((tick) => (
                  <div
                    key={`grid-${tick.dayOffset}`}
                    style={{ left: tick.xPx }}
                    className="pointer-events-none absolute inset-y-0 border-l border-slate-100 dark:border-slate-800/60"
                  />
                ))}

                {/* Today Vertical Line */}
                {gantt.todayXPx !== null && (
                  <div
                    style={{ left: gantt.todayXPx }}
                    className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-rose-500/80"
                  />
                )}

                {/* SVG Dependency Arrows */}
                <svg
                  width={gantt.timelineWidthPx}
                  height={gantt.bars.length * ROW_HEIGHT}
                  className="pointer-events-none absolute inset-0 z-10"
                >
                  <defs>
                    <marker
                      id="fb-arrow-muted"
                      markerWidth="6"
                      markerHeight="6"
                      refX="5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L6,3 L0,6 Z" fill="#6366F1" />
                    </marker>
                    <marker
                      id="fb-arrow-crit"
                      markerWidth="6"
                      markerHeight="6"
                      refX="5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L6,3 L0,6 Z" fill="#E11D48" />
                    </marker>
                  </defs>
                  {gantt.dependencies.map((dep) => {
                    const y1 = dep.fromRow * ROW_HEIGHT + ROW_HEIGHT / 2;
                    const y2 = dep.toRow * ROW_HEIGHT + ROW_HEIGHT / 2;
                    const midX = Math.max(dep.fromX + 10, dep.toX - 10);
                    const isCrit = highlightCritical && dep.isCritical;
                    const d =
                      dep.toX >= dep.fromX + 12
                        ? `M ${dep.fromX} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${dep.toX - 3} ${y2}`
                        : `M ${dep.fromX} ${y1} L ${dep.fromX + 10} ${y1} L ${dep.fromX + 10} ${(y1 + y2) / 2} L ${dep.toX - 10} ${(y1 + y2) / 2} L ${dep.toX - 10} ${y2} L ${dep.toX - 3} ${y2}`;
                    return (
                      <path
                        key={dep.id}
                        d={d}
                        fill="none"
                        stroke={isCrit ? '#E11D48' : '#6366F1'}
                        strokeWidth={isCrit ? 2 : 1.5}
                        strokeDasharray={isCrit ? undefined : '4 2'}
                        markerEnd={isCrit ? 'url(#fb-arrow-crit)' : 'url(#fb-arrow-muted)'}
                      />
                    );
                  })}
                </svg>

                {/* Row Strips & Interactive Bars */}
                {gantt.bars.map((bar) => {
                  const isDragging = dragState?.card.id === bar.id;
                  const deltaPx = isDragging ? dragState.deltaDays * gantt.dayWidthPx : 0;
                  const displayLeft =
                    isDragging && dragState.mode === 'move' ? Math.max(0, bar.leftPx + deltaPx) : bar.leftPx;
                  const displayWidth =
                    isDragging && dragState.mode === 'resize-end'
                      ? Math.max(gantt.dayWidthPx, bar.widthPx + deltaPx)
                      : bar.widthPx;
                  const isCrit = highlightCritical && bar.isCritical;

                  return (
                    <div
                      key={`row-${bar.id}`}
                      style={{ height: ROW_HEIGHT }}
                      className="relative border-b border-slate-100 dark:border-slate-800/80"
                    >
                      {bar.isMilestone ? (
                        <button
                          type="button"
                          onMouseDown={(e) => startBarDrag(e, bar.card, 'move', bar.startDate, bar.dueDate)}
                          onClick={() => onOpenCard(bar.card)}
                          title={`${bar.title} (${bar.dueDate})`}
                          style={{ left: displayLeft }}
                          className={`absolute top-2.5 z-20 flex h-6 w-6 rotate-45 items-center justify-center rounded-xs border shadow-xs transition-transform hover:scale-110 ${
                            isCrit
                              ? 'border-rose-600 bg-rose-500 text-white'
                              : 'border-amber-600 bg-amber-400 text-amber-950'
                          }`}
                        >
                          <span className="-rotate-45 font-mono text-[9px] font-bold">M</span>
                        </button>
                      ) : (
                        <div
                          onMouseDown={(e) => startBarDrag(e, bar.card, 'move', bar.startDate, bar.dueDate)}
                          onClick={() => {
                            if (!dragState) onOpenCard(bar.card);
                          }}
                          style={{ left: displayLeft, width: displayWidth }}
                          title={`${bar.title} · ${bar.startDate} → ${bar.dueDate} (${bar.progressPct}%)`}
                          className={`group absolute top-2 z-20 flex h-7 select-none items-center overflow-hidden rounded-md border text-[11px] font-medium shadow-2xs transition-colors ${
                            canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                          } ${
                            isCrit
                              ? 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-100'
                              : bar.isDone
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                : 'border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-100'
                          }`}
                        >
                          <span
                            className={`absolute inset-y-0 left-0 opacity-25 ${
                              isCrit ? 'bg-rose-600' : bar.isDone ? 'bg-emerald-600' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${bar.progressPct}%` }}
                          />
                          <span className="relative z-10 truncate px-2 text-[11px]">
                            {bar.title}
                          </span>
                          {canEdit && (
                            <span
                              onMouseDown={(e) =>
                                startBarDrag(e, bar.card, 'resize-end', bar.startDate, bar.dueDate)
                              }
                              title={lang === 'id' ? 'Tarik untuk ubah durasi' : 'Drag to resize duration'}
                              className="relative z-20 ml-auto h-full w-2 shrink-0 cursor-ew-resize bg-black/10 opacity-0 transition-opacity group-hover:opacity-100 dark:bg-white/20"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
