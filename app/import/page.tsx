'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
} from 'lucide-react';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { csvValue as get, parseFlowBoardCsv } from '../../lib/csv-import.mjs';
import { useLanguage } from '../../lib/i18n';
import {
  isWorkspaceLocalMode,
  loadLocalModuleProject,
  mutateLocalModuleProject,
} from '../../lib/local-module-store';
import { neon } from '../../lib/neon';
import { generateId, getNowIso } from '../../lib/utils';

type Column = { id: string; name?: string; title?: string };

const COPY = {
  id: {
    back: 'Kembali ke papan',
    title: 'Impor Backlog dari CSV',
    subtitle:
      'Gunakan file CSV hasil ekspor Jira, Linear, atau Excel/Google Sheets. Setiap baris dibuat langsung sebagai item FlowBoard.',
    note: 'Impor dibatasi 100 item per file. Kolom judul yang dikenali otomatis: Summary, Title, Issue Title, atau Name. Target tanggal otomatis untuk format YYYY-MM-DD.',
    downloadSample: 'Unduh Contoh Template CSV',
    chooseCsv: 'Pilih atau seret file CSV',
    chooseHint: 'Maksimal 2 MB · hingga 100 item · diproses aman di browser',
    rowsLabel: 'baris siap diimpor',
    mappingTitle: 'Pemetaan Kolom Terdeteksi',
    targetColumn: 'Kolom tujuan di Board',
    colRow: '#',
    colTitle: 'Judul',
    colPriority: 'Prioritas',
    colDue: 'Target',
    colStatus: 'Validasi',
    validOk: 'Siap',
    dateSkipped: 'Tanggal diabaikan (bukan YYYY-MM-DD)',
    importButton: (count: number) => `Impor ${count} item ke Board`,
    importingProgress: (done: number, total: number) => `Mengimpor ${done}/${total}…`,
    openBoardCta: 'Buka Papan Kanban',
    errAuth: 'Autentikasi belum siap.',
    errLoad: 'Tidak dapat memuat proyek.',
    errFile: 'Pilih file CSV dengan ukuran maksimal 2 MB.',
    errNoRows: 'CSV tidak memiliki baris dengan kolom Summary atau Title.',
    errFail: 'Impor gagal.',
    noticeDone: (ok: number, total: number, failed: number) =>
      `${ok} dari ${total} item berhasil diimpor${failed ? `; ${failed} gagal.` : '.'}`,
  },
  en: {
    back: 'Back to board',
    title: 'Import Backlog from CSV',
    subtitle:
      'Import CSV exports from Jira, Linear, or Excel/Google Sheets. Rows are created as FlowBoard cards using your project permissions.',
    note: 'Imports are capped at 100 items per file. Recognized title columns: Summary, Title, Issue Title, or Name. Due dates parse automatically in YYYY-MM-DD format.',
    downloadSample: 'Download Sample CSV Template',
    chooseCsv: 'Select CSV file',
    chooseHint: 'Max 2 MB · up to 100 items · parsed safely in your browser',
    rowsLabel: 'rows ready to import',
    mappingTitle: 'Detected Column Mapping',
    targetColumn: 'Destination Board column',
    colRow: '#',
    colTitle: 'Title',
    colPriority: 'Priority',
    colDue: 'Due date',
    colStatus: 'Validation',
    validOk: 'Ready',
    dateSkipped: 'Date skipped (expected YYYY-MM-DD)',
    importButton: (count: number) => `Import ${count} items to Board`,
    importingProgress: (done: number, total: number) => `Importing ${done}/${total}…`,
    openBoardCta: 'Open Kanban Board',
    errAuth: 'Authentication is not ready yet.',
    errLoad: 'Unable to load project.',
    errFile: 'Choose a CSV file smaller than 2 MB.',
    errNoRows: 'CSV contains no rows with Summary or Title columns.',
    errFail: 'Import failed.',
    noticeDone: (ok: number, total: number, failed: number) =>
      `Imported ${ok} of ${total} items${failed ? `; ${failed} failed.` : '.'}`,
  },
} as const;

export default function ImportPage() {
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [project, setProject] = useState('');
  const [columns, setColumns] = useState<Column[]>([]);
  const [columnId, setColumnId] = useState('');
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [importedCount, setImportedCount] = useState(0);

  const [projectName, setProjectName] = useState('');

  useEffect(() => {
    const isLoc = isWorkspaceLocalMode();
    const key = new URLSearchParams(window.location.search).get('project') || (isLoc ? 'local-workspace' : '');
    void (async () => {
      try {
        if (isLoc) {
          const { project: localProj } = await loadLocalModuleProject(key);
          const next = Array.isArray(localProj.data?.columns) ? localProj.data.columns : [];
          setProject(localProj.project_key);
          setProjectName(localProj.name || localProj.project_key);
          setColumns(next);
          setColumnId(String(next[0]?.id || 'backlog'));
          return;
        }
        if (!neon) throw new Error(t.errAuth);
        const response = await fetch(
          `/api/board?project=${encodeURIComponent(key)}`,
          {
            headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
            cache: 'no-store',
          }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t.errLoad);
        const next = Array.isArray(result.project?.data?.columns)
          ? result.project.data.columns
          : [];
        setProject(key);
        if (result.project?.name) setProjectName(result.project.name);
        setColumns(next);
        setColumnId(String(next[0]?.id || ''));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      }
    })();
  }, [t.errAuth, t.errLoad]);

  const detectedMapping = useMemo(() => {
    if (!rows.length) return [];
    const keys = Object.keys(rows[0]).map((k) => k.toLowerCase());
    return [
      {
        source:
          keys.find((k) => ['summary', 'title', 'issue title', 'name'].includes(k)) ||
          'Summary',
        target: t.colTitle,
      },
      {
        source: keys.find((k) => ['description', 'details'].includes(k)) || '—',
        target: 'Deskripsi',
      },
      {
        source: keys.find((k) => k === 'priority') || '—',
        target: t.colPriority,
      },
      {
        source:
          keys.find((k) =>
            ['duedate', 'due date', 'due date (dd/mm/yyyy)', 'target date'].includes(k)
          ) || '—',
        target: t.colDue,
      },
    ];
  }, [rows, t.colDue, t.colPriority, t.colTitle]);

  const preview = useMemo(
    () =>
      rows.slice(0, 10).map((row) => {
        const dueRaw = get(
          row,
          'duedate',
          'due date',
          'due date (dd/mm/yyyy)',
          'target date'
        );
        const validDate = !dueRaw || /^\d{4}-\d{2}-\d{2}$/.test(dueRaw);
        return {
          title: get(row, 'summary', 'title', 'issue title', 'name'),
          priority: get(row, 'priority').toLowerCase(),
          dueDate: dueRaw,
          validDate,
        };
      }),
    [rows]
  );

  const downloadTemplate = () => {
    const csv = [
      'Summary,Description,Priority,Due Date,Labels',
      '"Design onboarding empty state","Clarify role handoff copy for BA and QA",high,2026-06-15,"ux;onboarding"',
      '"Add API rate limit alert","Notify DevOps channel when threshold exceeds 85%",medium,2026-06-22,"backend;ops"',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flowboard-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setNotice('');
    setImportedCount(0);
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 2 * 1024 * 1024) {
      setError(t.errFile);
      return;
    }
    const parsed = parseFlowBoardCsv(await file.text()).filter((row) =>
      get(row, 'summary', 'title', 'issue title', 'name')
    );
    if (!parsed.length) {
      setError(t.errNoRows);
      return;
    }
    setFilename(file.name);
    setRows(parsed);
  };

  const importRows = async () => {
    if (!rows.length || !columnId) return;
    setBusy(true);
    setError('');
    setNotice('');
    setProgress({ done: 0, total: rows.length });
    let imported = 0;
    const failed: string[] = [];
    try {
      if (isWorkspaceLocalMode()) {
        const now = getNowIso();
        const createdCards = rows.map((row, i) => {
          const title = get(row, 'summary', 'title', 'issue title', 'name').slice(0, 500);
          const priorityText = get(row, 'priority').toLowerCase();
          const priority =
            priorityText.includes('critical') ||
            priorityText.includes('highest') ||
            priorityText.includes('urgent') ||
            priorityText === 'blocker'
              ? ('urgent' as const)
              : priorityText.includes('high')
                ? ('high' as const)
                : priorityText.includes('low')
                  ? ('low' as const)
                  : ('medium' as const);
          const date = get(row, 'duedate', 'due date', 'target date');
          const epic = get(row, 'epic', 'module', 'component').slice(0, 80) || 'CSV Import';
          const labelNames = [get(row, 'labels', 'label')]
            .filter(Boolean)
            .flatMap((value) => value.split(/[;,]/))
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 20);
          imported++;
          setProgress({ done: i + 1, total: rows.length });
          return {
            id: generateId('card'),
            columnId,
            title,
            description: get(row, 'description', 'details').slice(0, 20000),
            epic,
            workType: 'task' as const,
            labels: labelNames.map((name, idx) => ({
              id: `lbl-${idx}-${Date.now()}`,
              name,
              color: 'bg-indigo-100 text-indigo-700',
            })),
            priority,
            assignee: { name: 'Team', initials: 'TM' },
            dueDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
            checklist: [],
            createdAt: now,
            updatedAt: now,
          };
        });
        await mutateLocalModuleProject(project, (cur) => ({
          project: {
            ...cur,
            data: {
              ...cur.data,
              cards: [...createdCards, ...(cur.data.cards || [])],
            },
          },
        }));
        setImportedCount(imported);
        setNotice(t.noticeDone(imported, rows.length, 0));
        setRows([]);
        return;
      }

      if (!neon) throw new Error(t.errAuth);
      const token = await neon.auth.getJWTToken(false);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const title = get(row, 'summary', 'title', 'issue title', 'name').slice(0, 500);
        const priorityText = get(row, 'priority').toLowerCase();
        const priority =
          priorityText.includes('critical') ||
          priorityText.includes('highest') ||
          priorityText === 'blocker'
            ? 'critical'
            : priorityText.includes('high')
            ? 'high'
            : priorityText.includes('low')
            ? 'low'
            : 'medium';
        const date = get(row, 'duedate', 'due date', 'target date');
        const body = {
          project,
          title,
          description: get(row, 'description', 'details').slice(0, 20000),
          columnId,
          priority,
          dueDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
          labels: [get(row, 'labels', 'label')]
            .filter(Boolean)
            .flatMap((value) => value.split(/[;,]/))
            .slice(0, 20),
        };
        const response = await fetch('/api/items', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        if (response.ok) imported++;
        else {
          const result = await response.json();
          failed.push(`${title}: ${result.error || response.status}`);
        }
        setProgress({ done: i + 1, total: rows.length });
      }
      setImportedCount(imported);
      setNotice(t.noticeDone(imported, rows.length, failed.length));
      if (failed.length) setError(failed.slice(0, 3).join(' · '));
      if (imported === rows.length) setRows([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection="import"
        project={project}
        projectName={projectName || undefined}
        lang={lang}
        onChangeLang={setLang}
      />

      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {t.title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.downloadSample}</span>
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          {t.note}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {notice}
            </span>
            {importedCount > 0 && (
              <Link
                href={`/board?project=${encodeURIComponent(project)}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
              >
                <span>{t.openBoardCta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}

        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <label className="flex cursor-pointer flex-col items-center gap-2.5 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center transition-colors hover:border-indigo-300 hover:bg-slate-50/70 dark:border-slate-700 dark:hover:border-indigo-500 dark:hover:bg-slate-900/60">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <FileUp className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{t.chooseCsv}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.chooseHint}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => void onFile(event.target.files?.[0])}
            />
          </label>

          {filename && (
            <p className="mt-4 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {filename} · {rows.length} {t.rowsLabel}
            </p>
          )}

          {rows.length > 0 && (
            <>
              <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t.mappingTitle}</p>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-4">
                  {detectedMapping.map((item) => (
                    <div
                      key={item.target}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#111827]"
                    >
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{item.source}</p>
                      <p className="mt-0.5 font-semibold text-indigo-700 dark:text-indigo-300">→ {item.target}</p>
                    </div>
                  ))}
                </div>
              </div>

              <label className="mt-4 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.targetColumn}
                <select
                  value={columnId}
                  onChange={(event) => setColumnId(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {columns.map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.name || column.title || column.id}
                    </option>
                  ))}
                </select>
              </label>

              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className="w-10 px-3 py-2.5 font-semibold">{t.colRow}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colTitle}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colPriority}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colDue}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colStatus}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {preview.map((row, index) => (
                      <tr key={index}>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-400">
                          {index + 1}
                        </td>
                        <td className="max-w-md truncate px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {row.title}
                        </td>
                        <td className="px-3 py-2.5 capitalize text-slate-600 dark:text-slate-300">
                          {row.priority || 'medium'}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {row.dueDate || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`text-[11px] font-semibold ${
                              row.validDate ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {row.validDate ? t.validOk : t.dateSkipped}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {progress && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>{t.importingProgress(progress.done, progress.total)}</span>
                    <span className="font-mono tabular-nums">
                      {Math.round((progress.done / progress.total) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                      style={{ width: `${(progress.done / progress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={busy || !columnId}
                onClick={() => void importRows()}
                className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t.importButton(rows.length)}</span>
              </button>
            </>
          )}
        </section>
      </section>
    </main>
  );
}
