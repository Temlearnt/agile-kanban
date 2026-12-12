'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Gauge,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react';
import type { Lang } from '../lib/i18n';
import type { KanbanCard, KanbanColumn } from '../lib/types';
import {
  buildPostMortemMarkdown,
  computeAnalyticsDashboard,
  computeReleaseGatekeeper,
  getSecuritySlaStatus,
} from '../lib/feature-engines.mjs';

type GenericRow = Record<string, unknown>;

export function OpsPlanningAnalytics({
  cards,
  columns,
  history = [],
  sprints,
  lang,
}: {
  cards: KanbanCard[];
  columns: KanbanColumn[];
  history?: GenericRow[];
  sprints: GenericRow[];
  lang: Lang;
}) {
  const analytics = useMemo(
    () =>
      computeAnalyticsDashboard({
        board: { columns, cards, history },
        sprints,
        weeklyCapacityHours: 40,
      }),
    [cards, columns, history, sprints]
  );

  const maxColCount = Math.max(1, ...analytics.colDistribution.map((c) => c.count));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
            <Gauge className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              {lang === 'id'
                ? 'Analitik Aliran, Velocity & Kapasitas Tim'
                : 'Flow Analytics, Velocity & Team Capacity'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Distribusi tahap kerja (CFD), Lead/Cycle time, dan utilitas jam kapasitas mingguan (40h/orang).'
              : 'Cumulative flow distribution, Lead/Cycle times, and 40h/week team capacity utilization.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Lead Time:' : 'Lead Time:'}{' '}
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {analytics.avgLeadTimeHours}h
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Cycle Time:' : 'Cycle Time:'}{' '}
            </span>
            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
              {analytics.avgCycleTimeHours}h
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Jam Tercatat:' : 'Logged:'}{' '}
            </span>
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
              {analytics.totalLoggedHours}h / {analytics.totalEstimatedHours}h
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {/* Cumulative Flow / Column Distribution */}
        <div>
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <BarChart3 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              {lang === 'id'
                ? 'Distribusi Kolom Kanban (Cumulative Flow)'
                : 'Column Flow Distribution (Cumulative Flow)'}
            </span>
          </p>
          <div className="space-y-2">
            {analytics.colDistribution.map((col) => {
              const pct = Math.round((col.count / maxColCount) * 100);
              const overWip = col.wipLimit !== null && col.count > col.wipLimit;
              return (
                <div
                  key={col.columnId}
                  className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {col.columnName}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        overWip
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {col.count} {lang === 'id' ? 'kartu' : 'cards'}
                      {col.wipLimit !== null ? ` / WIP ${col.wipLimit}` : ''}
                      {col.points > 0 ? ` · ${col.points}h` : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded transition-all ${
                        overWip ? 'bg-rose-500' : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${Math.max(col.count > 0 ? 6 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {analytics.colDistribution.length === 0 && (
              <p className="text-xs text-slate-400">
                {lang === 'id' ? 'Belum ada kolom aktif.' : 'No active columns yet.'}
              </p>
            )}
          </div>
        </div>

        {/* Team Workload Capacity */}
        <div>
          <p className="mb-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <UsersRound className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                {lang === 'id' ? 'Kapasitas Beban Anggota' : 'Member Workload Capacity'}
              </span>
            </span>
            {analytics.overloadedCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {analytics.overloadedCount}{' '}
                {lang === 'id' ? 'kelebihan beban' : 'overloaded'}
              </span>
            )}
          </p>
          <div className="space-y-2">
            {analytics.teamWorkload.slice(0, 6).map((member) => (
              <div
                key={member.name}
                className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {member.name}
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                      member.overloaded
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {member.activeCards} {lang === 'id' ? 'aktif' : 'active'} ·{' '}
                    {member.estimatedHours}h / {member.capacityHours}h ({member.utilizationPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded transition-all ${
                      member.overloaded
                        ? 'bg-rose-500'
                        : member.utilizationPct >= 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(member.activeCards > 0 ? 6 : 0, member.utilizationPct))}%` }}
                  />
                </div>
              </div>
            ))}
            {analytics.teamWorkload.length === 0 && (
              <p className="text-xs text-slate-400">
                {lang === 'id' ? 'Belum ada tugas aktif yang ditugaskan.' : 'No active assigned cards yet.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function OpsReleaseGatekeeperPanel({
  openCriticalBugs,
  testRuns,
  findings,
  incidents,
  releases,
  environments,
  boardCards,
  signoffs,
  lang,
  onJumpPanel,
}: {
  openCriticalBugs: number;
  testRuns: GenericRow[];
  findings: GenericRow[];
  incidents: GenericRow[];
  releases: GenericRow[];
  environments: GenericRow[];
  boardCards: Array<{ blockedBy?: string[] }>;
  signoffs: GenericRow[];
  lang: Lang;
  onJumpPanel?: (panel: 'planning' | 'qa' | 'release' | 'security' | 'signoff') => void;
}) {
  const latestRun = testRuns[0];
  const failedTestCount = Number(latestRun?.failed || 0);
  const totalTests = Number(latestRun?.total || 0);

  const openFindings = findings.filter((f) => !f.accepted_risk && f.status !== 'resolved' && f.status !== 'done');
  const breachedSecurityCount = openFindings.filter(
    (f) => getSecuritySlaStatus(f.severity || (Number(f.cvss_score || 0) >= 9 ? 'critical' : 'high'), f.created_at, f.status).breached
  ).length;
  const activeIncidents = incidents.filter((i) => i.status !== 'resolved');
  const blockedCardCount = boardCards.filter((c) => Array.isArray(c.blockedBy) && c.blockedBy.length > 0).length;
  const pendingSignoffs = signoffs.filter((s) => s.decision === 'changes_requested').length;

  const gate = useMemo(
    () =>
      computeReleaseGatekeeper({
        openCriticalBugs,
        failedTestCount,
        totalTests,
        breachedSecurityCount,
        openFindingsCount: openFindings.length,
        activeIncidentCount: activeIncidents.length,
        changesRequestedDesigns: pendingSignoffs,
        pendingSharedSignoffs: pendingSignoffs,
        blockedCardCount,
        environmentsCount: environments.length,
      }),
    [
      openCriticalBugs,
      failedTestCount,
      totalTests,
      breachedSecurityCount,
      openFindings.length,
      activeIncidents.length,
      pendingSignoffs,
      blockedCardCount,
      environments.length,
    ]
  );

  // DORA Metrics
  const releasedList = releases.filter((r) => r.status === 'released');
  const mttrSamples = incidents
    .map((inc) => {
      const start = Date.parse(String(inc.incident_started_at || ''));
      const end = Date.parse(String(inc.incident_resolved_at || ''));
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
      return (end - start) / 3_600_000;
    })
    .filter((v): v is number => v !== null);
  const avgMttrHours =
    mttrSamples.length > 0
      ? Number((mttrSamples.reduce((s, n) => s + n, 0) / mttrSamples.length).toFixed(1))
      : 0;
  const changeFailureRate =
    releasedList.length > 0
      ? Math.min(100, Math.round((incidents.length / releasedList.length) * 100))
      : 0;

  const badgeTone =
    gate.decision === 'GO'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
      : gate.decision === 'CAUTION'
        ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
        : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200';

  const panelTargetMap: Record<string, 'planning' | 'qa' | 'release' | 'security' | 'signoff'> = {
    qa_bugs: 'qa',
    security_sla: 'security',
    incidents: 'security',
    design_uat: 'signoff',
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
            <Rocket className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              {lang === 'id'
                ? 'Release Go/No-Go Gatekeeper & Metrik DORA'
                : 'Release Go/No-Go Gatekeeper & DORA Metrics'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Verifikasi kesiapan rilis lintas-peran (QA, Security SLA, DevOps, Sign-Off) sebelum deploy produksi.'
              : 'Cross-role release readiness gate checking QA runs, Security SLA, DevOps incidents, and Sign-off status.'}
          </p>
        </div>

        <div className={`rounded-xl border px-4 py-2 text-right ${badgeTone}`}>
          <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
            {lang === 'id' ? 'Status Kesiapan Rilis' : 'Release Readiness'}
          </p>
          <p className="font-display text-xl font-bold tracking-tight">{gate.decision}</p>
        </div>
      </div>

      {/* DORA Strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Deploy Rilis Tercatat' : 'Recorded Releases'}
          </p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {releasedList.length} / {releases.length}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Change Failure Rate</p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {changeFailureRate}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Mean Time To Resolve (MTTR)</p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {avgMttrHours}h
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Blocker & Peringatan' : 'Blockers & Warnings'}
          </p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {gate.blockerCount} / {gate.warningCount}
          </p>
        </div>
      </div>

      {/* Cross-role checklist */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {gate.checks.map((chk) => (
          <div
            key={chk.key}
            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs ${
              chk.severity === 'blocker'
                ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/25'
                : chk.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/25'
                  : 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {chk.severity === 'blocker' ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              ) : chk.severity === 'warning' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  <span className="font-mono text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    [{chk.role}]
                  </span>{' '}
                  {chk.label}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{chk.detail}</p>
              </div>
            </div>
            {onJumpPanel && chk.severity !== 'pass' && (
              <button
                type="button"
                onClick={() => onJumpPanel(panelTargetMap[chk.key] || 'planning')}
                className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
              >
                {lang === 'id' ? 'Periksa' : 'Inspect'}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function OpsSecuritySlaBadge({
  finding,
  lang,
}: {
  finding: GenericRow;
  lang: Lang;
}) {
  const sev =
    typeof finding.severity === 'string'
      ? finding.severity
      : Number(finding.cvss_score || 0) >= 9
        ? 'critical'
        : Number(finding.cvss_score || 0) >= 7
          ? 'high'
          : 'medium';
  const resolved = finding.accepted_risk ? 'resolved' : String(finding.status || 'open');
  const sla = getSecuritySlaStatus(sev, finding.created_at, resolved);

  if (sla.isClosed) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
        <ShieldCheck className="h-3 w-3" />
        {lang === 'id' ? 'SLA Ditutup' : 'SLA Closed'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
        sla.breached
          ? 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200'
          : sla.atRisk
            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
      }`}
    >
      <Clock className="h-3 w-3" />
      {sla.breached
        ? lang === 'id'
          ? `SLA Lewat (${Math.abs(sla.daysRemaining)}h)`
          : `SLA Breached (${Math.abs(sla.daysRemaining)}d)`
        : lang === 'id'
          ? `SLA: ${sla.daysRemaining}h tersisa (${sla.dueDateIso})`
          : `SLA: ${sla.daysRemaining}d left (${sla.dueDateIso})`}
    </span>
  );
}

export function OpsIncidentPostMortemButton({
  incident,
  projectName,
  lang,
}: {
  incident: GenericRow;
  projectName: string;
  lang: Lang;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const md = useMemo(
    () => buildPostMortemMarkdown(incident, projectName),
    [incident, projectName]
  );

  const downloadMd = () => {
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `postmortem-${String(incident.item_key || incident.id || 'incident').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-950/40"
      >
        <FileText className="h-3 w-3" />
        <span>
          {lang === 'id' ? 'Buat Draf Post-Mortem (.md)' : 'Generate Post-Mortem (.md)'}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                <Activity className="h-4 w-4 text-amber-500" />
                <span>
                  {lang === 'id' ? 'Draf Post-Mortem Insiden' : 'Incident Post-Mortem Draft'} ·{' '}
                  {String(incident.item_key || '')}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-4 max-h-96 overflow-auto rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
              {md}
            </pre>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(md);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? (lang === 'id' ? 'Tersalin!' : 'Copied!') : (lang === 'id' ? 'Salin Markdown' : 'Copy Markdown')}</span>
              </button>
              <button
                type="button"
                onClick={downloadMd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .md</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
