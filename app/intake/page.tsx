'use client';

import { FormEvent, Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  ExternalLink,
  Inbox,
  Loader2,
  Rocket,
  Send,
} from 'lucide-react';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useLanguage } from '../../lib/i18n';
import {
  isWorkspaceLocalMode,
  loadLocalModuleProject,
  mutateLocalModuleProject,
} from '../../lib/local-module-store';
import { normalizeBoardSnapshot } from '../../lib/board-schema';
import { isNeonConfigured, neon } from '../../lib/neon';
import type { KanbanCard, KanbanColumn, Priority, WorkType } from '../../lib/types';
import { generateId, getNowIso } from '../../lib/utils';

type SharedCardItem = {
  id: string;
  title: string;
  columnName: string;
  priority: Priority;
  workType: WorkType;
  epic: string;
  updatedAt: string;
};

function IntakePortalContent() {
  const searchParams = useSearchParams();
  const { lang, setLang } = useLanguage();

  const [localMode, setLocalMode] = useState(false);
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('');
  const [columns, setColumns] = useState<KanbanColumn[]>([]);
  const [sharedCards, setSharedCards] = useState<SharedCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [error, setError] = useState('');
  const [successCard, setSuccessCard] = useState<{ id: string; title: string } | null>(null);

  const [workType, setWorkType] = useState<WorkType>('feature');
  const [priority, setPriority] = useState<Priority>('medium');
  const [reporterName, setReporterName] = useState('');
  const [epic, setEpic] = useState('Intake & UAT');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const loadBoard = useCallback(async (key: string) => {
    setLoading(true);
    setError('');
    setRequiresAuth(false);
    try {
      if (isWorkspaceLocalMode()) {
        setLocalMode(true);
        const { project } = await loadLocalModuleProject(key || 'local-workspace');
        setProjectKey(project.project_key);
        setProjectName(project.name || project.project_key);
        const normalized = normalizeBoardSnapshot(project.data);
        setColumns(normalized.columns);
        const colMap = new Map(normalized.columns.map((c) => [c.id, c.name || c.id]));
        setSharedCards(
          normalized.cards
            .filter((c) => !c.archived && !c.deletedAt && c.visibility === 'shared')
            .map((c) => ({
              id: c.id,
              title: c.title,
              columnName: colMap.get(c.columnId) || c.columnId,
              priority: c.priority || 'medium',
              workType: c.workType || 'task',
              epic: c.epic || 'General',
              updatedAt: c.updatedAt || c.createdAt,
            }))
        );
        return;
      }

      setLocalMode(false);
      if (!isNeonConfigured || !neon) {
        setRequiresAuth(true);
        return;
      }
      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        setRequiresAuth(true);
        return;
      }
      const jwt = await neon.auth.getJWTToken(false);
      const targetKey = key || 'default';
      setProjectKey(targetKey);
      const res = await fetch(`/api/board?project=${encodeURIComponent(targetKey)}`, {
        headers: { Authorization: `Bearer ${jwt}` },
        cache: 'no-store',
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to load project');
      setProjectName(body.project?.name || targetKey);
      const normalized = normalizeBoardSnapshot(body.project?.data);
      setColumns(normalized.columns);
      const colMap = new Map(normalized.columns.map((c) => [c.id, c.name || c.id]));
      setSharedCards(
        normalized.cards
          .filter((c) => !c.archived && !c.deletedAt && c.visibility === 'shared')
          .map((c) => ({
            id: c.id,
            title: c.title,
            columnName: colMap.get(c.columnId) || c.columnId,
            priority: c.priority || 'medium',
            workType: c.workType || 'task',
            epic: c.epic || 'General',
            updatedAt: c.updatedAt || c.createdAt,
          }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const paramProj =
      searchParams.get('project') ||
      (typeof window !== 'undefined' ? window.localStorage.getItem('flowboard.activeProject') || '' : '');
    const initialProj = paramProj || (isWorkspaceLocalMode() ? 'local-workspace' : '');
    Promise.resolve().then(() => {
      if (active) void loadBoard(initialProj);
    });
    return () => {
      active = false;
    };
  }, [loadBoard, searchParams]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setError('');
    setSuccessCard(null);

    const now = getNowIso();
    const targetColId = columns[0]?.id || 'todo';
    const reporter = reporterName.trim() || 'Stakeholder';
    const initials = reporter
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST';

    const newCard: KanbanCard = {
      id: generateId('card'),
      columnId: targetColId,
      title: title.trim(),
      description: [
        description.trim(),
        '',
        `--- Intake Submission ---`,
        `Reported by: ${reporter}`,
        `Submitted at: ${now}`,
      ]
        .filter((line, idx) => idx > 0 || line.length > 0)
        .join('\n'),
      epic: epic.trim() || 'Intake & UAT',
      workType,
      priority,
      visibility: 'shared',
      assignee: { name: reporter, initials },
      checklist: [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      if (isWorkspaceLocalMode()) {
        const res = await mutateLocalModuleProject(projectKey || 'local-workspace', (cur) => {
          const normalized = normalizeBoardSnapshot(cur.data);
          return {
            project: {
              ...cur,
              data: {
                ...normalized,
                cards: [newCard, ...normalized.cards],
              },
            },
          };
        });
        setSuccessCard({ id: newCard.id, title: newCard.title });
        setTitle('');
        setDescription('');
        await loadBoard(res.project.project_key);
        return;
      }

      if (!neon) throw new Error('Neon Auth not configured');
      const jwt = await neon.auth.getJWTToken(false);
      const getRes = await fetch(`/api/board?project=${encodeURIComponent(projectKey)}`, {
        headers: { Authorization: `Bearer ${jwt}` },
        cache: 'no-store',
      });
      const getBody = await getRes.json();
      if (!getRes.ok) throw new Error(getBody.error || 'Failed to read latest board');
      const snapshot = normalizeBoardSnapshot(getBody.project?.data);
      const updatedSnapshot = {
        ...snapshot,
        cards: [newCard, ...snapshot.cards],
      };

      const putRes = await fetch(`/api/board?project=${encodeURIComponent(projectKey)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          name: getBody.project?.name || projectName || projectKey,
          data: updatedSnapshot,
          expectedRevision: getBody.project?.revision,
        }),
      });
      const putBody = await putRes.json();
      if (!putRes.ok) throw new Error(putBody.error || 'Failed to submit intake item');

      setSuccessCard({ id: newCard.id, title: newCard.title });
      setTitle('');
      setDescription('');
      await loadBoard(projectKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection="operations"
        project={projectKey}
        projectName={projectName || projectKey || 'Intake Portal'}
        lang={lang}
        onChangeLang={setLang}
      />

      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Inbox className="h-3.5 w-3.5" />
              <span>
                {lang === 'id'
                  ? 'Form Intake & Portal UAT Terbuka'
                  : 'Stakeholder Intake Form & Shared UAT Portal'}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {lang === 'id'
                ? `Kirim Request Fitur / Laporan Bug — ${projectName || projectKey || 'Proyek'}`
                : `Submit Feature Request / Bug Report — ${projectName || projectKey || 'Project'}`}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Setiap laporan langsung masuk ke kolom pertama papan Kanban (visibilitas Shared) agar bisa dipantau PM, QA, dan klien.'
                : 'Submissions land directly in the board backlog with Shared visibility so PMs, QA, and stakeholders can track progress.'}
            </p>
          </div>

          {projectKey && (
            <Link
              href={`/board?project=${encodeURIComponent(projectKey)}${localMode ? '&local=1' : ''}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <span>{lang === 'id' ? 'Kembali ke Papan' : 'Back to Board'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {requiresAuth ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Masuk terlebih dahulu untuk mengirim intake ke proyek Online'
                : 'Sign in required to submit intake items to an Online project'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Anda juga dapat mengaktifkan Mode Lokal/Offline dari halaman Board untuk penggunaan tanpa login.'
                : 'Or switch to Local/Offline mode for login-free workspace intake.'}
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(`/intake${projectKey ? `?project=${projectKey}` : ''}`)}`}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <span>{lang === 'id' ? 'Masuk ke FlowBoard' : 'Sign In to FlowBoard'}</span>
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            {/* Intake Form */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                <ClipboardPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>{lang === 'id' ? 'Formulir Permintaan & Temuan' : 'Request & Issue Form'}</span>
              </h2>

              {error && (
                <p
                  role="alert"
                  className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </p>
              )}

              {successCard && (
                <div
                  role="status"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">
                      {lang === 'id' ? 'Masuk ke Backlog!' : 'Added to Backlog!'}
                    </p>
                    <p className="mt-0.5">
                      <span className="font-mono">{successCard.id}</span> · {successCard.title}
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Jenis Tiket' : 'Ticket Type'}
                    <select
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value as WorkType)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="feature">{lang === 'id' ? 'Request Fitur Baru' : 'Feature Request'}</option>
                      <option value="bug">{lang === 'id' ? 'Laporan Bug / Error' : 'Bug Report'}</option>
                      <option value="task">{lang === 'id' ? 'Tugas / Penyesuaian' : 'Task / Change'}</option>
                      <option value="spike">{lang === 'id' ? 'Riset / Pertanyaan' : 'Spike / Question'}</option>
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Prioritas' : 'Priority'}
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Nama Pelapor / Stakeholder' : 'Reporter / Stakeholder Name'}
                    <input
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      placeholder={lang === 'id' ? 'mis. Budi (Client UAT)' : 'e.g. Alex (Stakeholder)'}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Modul / Area' : 'Module / Area'}
                    <input
                      value={epic}
                      onChange={(e) => setEpic(e.target.value)}
                      placeholder="Checkout, Login, Dashboard..."
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'id' ? 'Judul Singkat' : 'Summary Title'}
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      lang === 'id'
                        ? 'mis. Tambahkan tombol ekspor invoice PDF...'
                        : 'e.g. Add PDF invoice download button...'
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'id'
                    ? 'Detail Kebutuhan / Langkah Reproduksi Bug'
                    : 'Details / Reproduction Steps'}
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      lang === 'id'
                        ? 'Jelaskan kondisi saat ini, hasil yang diharapkan, atau skenario uji...'
                        : 'Describe current behavior, expected outcome, or acceptance criteria...'
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting || loading || !title.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {lang === 'id' ? 'Kirim ke Backlog Proyek' : 'Submit to Project Backlog'}
                  </span>
                </button>
              </form>
            </section>

            {/* Shared UAT & Public Tracker */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  <Rocket className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {lang === 'id' ? 'Progres Item Dibagikan (Shared UAT)' : 'Shared UAT Tracker'}
                  </span>
                </h2>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                  {sharedCards.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Hanya menampilkan item dengan visibilitas Shared (tiket Internal & Confidential tetap tersembunyi).'
                  : 'Shows only Shared-visibility items (Internal & Confidential items remain hidden).'}
              </p>

              {loading ? (
                <div className="grid min-h-40 place-items-center">
                  <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                </div>
              ) : sharedCards.length === 0 ? (
                <p className="mt-4 rounded-lg border border-slate-200 bg-[#F8F9FB] p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Belum ada item dengan visibilitas Shared. Kirim form di sebelah kiri untuk menambahkan.'
                    : 'No Shared-visibility items yet. Submit the form on the left to add one.'}
                </p>
              ) : (
                <ul className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {sharedCards.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                        <span className="shrink-0 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                          {item.columnName}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {item.epic} · {item.workType} · {item.priority}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

export default function IntakePage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#F8F9FB] dark:bg-[#0B0F19]">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <IntakePortalContent />
    </Suspense>
  );
}
