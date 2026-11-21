'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileUp, Loader2 } from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { csvValue as get, parseFlowBoardCsv } from '../../lib/csv-import.mjs';
import { useLanguage } from '../../lib/i18n';
import { neon } from '../../lib/neon';

type Column = { id: string; name?: string; title?: string };

const COPY = {
  id: {
    back: 'Kembali ke papan',
    title: 'Impor backlog dari CSV',
    subtitle:
      'Gunakan file CSV hasil ekspor Jira, Linear, atau spreadsheet. Setiap baris dibuat sebagai item FlowBoard memakai izin proyek yang sama.',
    note: 'Impor dibatasi 100 item per file. Kolom judul yang dikenali: Summary, Title, Issue Title, Name. Target tanggal otomatis hanya untuk format YYYY-MM-DD. File diproses langsung di browser.',
    chooseCsv: 'Pilih file CSV',
    chooseHint: 'Maksimal 2 MB · hingga 100 item',
    rowsLabel: 'baris siap diimpor',
    targetColumn: 'Kolom tujuan',
    colTitle: 'Judul',
    colPriority: 'Prioritas',
    colDue: 'Target',
    importButton: (count: number) => `Impor ${count} item`,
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
    title: 'Import backlog from CSV',
    subtitle:
      'Import CSV exports from Jira, Linear, or spreadsheets. Rows are created as FlowBoard cards using your existing project permissions.',
    note: 'Imports are capped at 100 items per file. Recognized title columns: Summary, Title, Issue Title, Name. Due dates parse automatically in YYYY-MM-DD format.',
    chooseCsv: 'Select CSV file',
    chooseHint: 'Max 2 MB · up to 100 items',
    rowsLabel: 'rows ready to import',
    targetColumn: 'Destination column',
    colTitle: 'Title',
    colPriority: 'Priority',
    colDue: 'Due date',
    importButton: (count: number) => `Import ${count} items`,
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

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    void (async () => {
      try {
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
        setColumns(next);
        setColumnId(String(next[0]?.id || ''));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      }
    })();
  }, [t.errAuth, t.errLoad]);

  const preview = useMemo(
    () =>
      rows.slice(0, 6).map((row) => ({
        title: get(row, 'summary', 'title', 'issue title', 'name'),
        description: get(row, 'description', 'details'),
        priority: get(row, 'priority').toLowerCase(),
        dueDate: get(
          row,
          'duedate',
          'due date',
          'due date (dd/mm/yyyy)',
          'target date'
        ),
      })),
    [rows]
  );

  const onFile = async (file?: File) => {
    if (!file) return;
    setError('');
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
    if (!neon || !rows.length || !columnId) return;
    setBusy(true);
    setError('');
    setNotice('');
    let imported = 0;
    const failed: string[] = [];
    try {
      const token = await neon.auth.getJWTToken(false);
      for (const row of rows) {
        const title = get(row, 'summary', 'title', 'issue title', 'name').slice(
          0,
          500
        );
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
      }
      setNotice(t.noticeDone(imported, rows.length, failed.length));
      if (failed.length) setError(failed.slice(0, 3).join(' · '));
      if (imported === rows.length) setRows([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900">
            flowboard
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <LanguageToggle lang={lang} onChange={setLang} />
          <Link
            href={`/board?project=${encodeURIComponent(project)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.back}</span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          {t.title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
          {t.subtitle}
        </p>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          {t.note}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
          >
            {notice}
          </p>
        )}

        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-6">
          <label className="flex cursor-pointer flex-col items-center gap-2.5 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center transition-colors hover:border-indigo-300 hover:bg-slate-50/70">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileUp className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-slate-900">
              {t.chooseCsv}
            </span>
            <span className="text-xs text-slate-500">{t.chooseHint}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => void onFile(event.target.files?.[0])}
            />
          </label>

          {filename && (
            <p className="mt-4 font-mono text-xs tabular-nums text-slate-500">
              {filename} · {rows.length} {t.rowsLabel}
            </p>
          )}

          {rows.length > 0 && (
            <>
              <label className="mt-4 block text-xs font-semibold text-slate-700">
                {t.targetColumn}
                <select
                  value={columnId}
                  onChange={(event) => setColumnId(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"
                >
                  {columns.map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.name || column.title || column.id}
                    </option>
                  ))}
                </select>
              </label>

              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2.5 font-semibold">{t.colTitle}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colPriority}</th>
                      <th className="px-3 py-2.5 font-semibold">{t.colDue}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.map((row, index) => (
                      <tr key={index}>
                        <td className="max-w-md truncate px-3 py-2.5 font-medium text-slate-900">
                          {row.title}
                        </td>
                        <td className="px-3 py-2.5 capitalize text-slate-600">
                          {row.priority || 'medium'}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                          {row.dueDate || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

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
