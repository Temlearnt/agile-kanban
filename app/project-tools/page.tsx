'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Plus, RefreshCw } from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { useLanguage } from '../../lib/i18n';
import { isNeonConfigured, neon } from '../../lib/neon';

type Row = Record<string, unknown>;
type ToolsData = {
  tokens: Row[];
  filters: Row[];
  workflows: Row[];
  annotations: Row[];
  permissions: { design: boolean; workflow: boolean };
};

const empty: ToolsData = {
  tokens: [],
  filters: [],
  workflows: [],
  annotations: [],
  permissions: { design: false, workflow: false },
};

const COPY = {
  id: {
    back: 'Kembali ke papan',
    title: 'Alat proyek',
    subtitle: 'Design system, anotasi frame, filter tersimpan, dan workflow kustom.',
    refresh: 'Muat ulang',
    tokensCard: 'Token design system',
    tokenKey: 'Token key',
    category: 'Kategori',
    catColor: 'Warna',
    catTypography: 'Tipografi',
    catSpacing: 'Spasi',
    catComponent: 'Komponen',
    catLink: 'Tautan',
    tokenValue: 'Nilai (teks atau JSON)',
    saveToken: 'Simpan token',
    workflowCard: 'Workflow kustom',
    workflowName: 'Nama workflow',
    workflowStates: 'Status (key:label, pisahkan koma)',
    createWorkflow: 'Buat workflow',
    filterCard: 'Filter tersimpan',
    filterName: 'Nama filter',
    filterNamePlaceholder: 'Item prioritas tinggi',
    filterQuery: 'Kriteria JSON',
    saveFilter: 'Simpan filter',
    annotationCard: 'Anotasi desain',
    annotationHint:
      'Koordinat relatif 0 sampai 1 pada frame desain. Ambil ID tautan dan item dari detail desain.',
    annotationLinkId: 'ID tautan desain',
    annotationItemId: 'ID item',
    annotationNote: 'Catatan',
    addAnnotation: 'Tambahkan anotasi',
    errAuth: 'Autentikasi belum tersedia.',
    errSession: 'Sesi berakhir. Silakan masuk kembali.',
    errLoad: 'Gagal memuat pengaturan.',
    errNeon: 'Neon belum dikonfigurasi.',
    errFail: 'Operasi gagal.',
    errInvalidJson: 'Kriteria filter harus berupa JSON yang valid.',
    noticeToken: 'Token design system tersimpan.',
    noticeFilter: 'Filter tersimpan untuk akun Anda.',
    noticeWorkflow: 'Workflow tersimpan.',
    noticeAnnotation: 'Anotasi desain tersimpan.',
  },
  en: {
    back: 'Back to board',
    title: 'Project tools',
    subtitle: 'Design system tokens, frame annotations, saved filters, and custom workflows.',
    refresh: 'Refresh',
    tokensCard: 'Design system tokens',
    tokenKey: 'Token key',
    category: 'Category',
    catColor: 'Color',
    catTypography: 'Typography',
    catSpacing: 'Spacing',
    catComponent: 'Component',
    catLink: 'Link',
    tokenValue: 'Value (text or JSON)',
    saveToken: 'Save token',
    workflowCard: 'Custom workflows',
    workflowName: 'Workflow name',
    workflowStates: 'States (key:label, comma-separated)',
    createWorkflow: 'Create workflow',
    filterCard: 'Saved filters',
    filterName: 'Filter name',
    filterNamePlaceholder: 'High priority items',
    filterQuery: 'JSON criteria',
    saveFilter: 'Save filter',
    annotationCard: 'Design annotations',
    annotationHint:
      'Relative coordinates from 0 to 1 on the design frame. Copy link and item IDs from design details.',
    annotationLinkId: 'Design link ID',
    annotationItemId: 'Item ID',
    annotationNote: 'Comment',
    addAnnotation: 'Add annotation',
    errAuth: 'Authentication is not ready yet.',
    errSession: 'Session expired. Please sign in again.',
    errLoad: 'Failed to load project tools.',
    errNeon: 'Neon is not configured.',
    errFail: 'Operation failed.',
    errInvalidJson: 'Filter criteria must be valid JSON.',
    noticeToken: 'Design system token saved.',
    noticeFilter: 'Filter saved to your account.',
    noticeWorkflow: 'Workflow saved.',
    noticeAnnotation: 'Design annotation saved.',
  },
} as const;

export default function ProjectToolsPage() {
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [project, setProject] = useState('');
  const [data, setData] = useState<ToolsData>(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [tokenKey, setTokenKey] = useState('');
  const [tokenCategory, setTokenCategory] = useState('color');
  const [tokenValue, setTokenValue] = useState('');
  const [filterName, setFilterName] = useState('');
  const [filterQuery, setFilterQuery] = useState('{"status":"backlog"}');
  const [workflowName, setWorkflowName] = useState('');
  const [workflowStates, setWorkflowStates] = useState(
    'backlog:Backlog, in_progress:In Progress, review:Review, done:Done'
  );
  const [annotationLink, setAnnotationLink] = useState('');
  const [annotationItem, setAnnotationItem] = useState('');
  const [annotationX, setAnnotationX] = useState('0.5');
  const [annotationY, setAnnotationY] = useState('0.5');
  const [annotationBody, setAnnotationBody] = useState('');

  const authHeader = useCallback(async () => {
    if (!neon) throw new Error(t.errAuth);
    const { data: sessionData } = await neon.auth.getSession();
    if (!sessionData.session) throw new Error(t.errSession);
    return { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` };
  }, [t.errAuth, t.errSession]);

  const refresh = useCallback(
    async (key: string) => {
      if (!key || !neon) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const response = await fetch(
          `/api/project-tools?project=${encodeURIComponent(key)}`,
          { headers: await authHeader(), cache: 'no-store' }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t.errLoad);
        setData({ ...empty, ...result });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      } finally {
        setLoading(false);
      }
    },
    [authHeader, t.errLoad]
  );

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const timer = window.setTimeout(() => {
      setProject(key);
      if (!isNeonConfigured) {
        setLoading(false);
        setError(t.errNeon);
      } else {
        void refresh(key);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, t.errNeon]);

  const submit =
    (action: () => Promise<void>) => async (event: React.FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError('');
      setNotice('');
      try {
        await action();
        await refresh(project);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errFail);
      } finally {
        setBusy(false);
      }
    };

  const post = async (body: Row) => {
    const response = await fetch('/api/project-tools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ project, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || t.errFail);
    return result;
  };

  const saveToken = submit(async () => {
    let value: unknown;
    try {
      value = JSON.parse(tokenValue);
    } catch {
      value = tokenValue;
    }
    await post({
      kind: 'token',
      key: tokenKey,
      category: tokenCategory,
      value,
    });
    setNotice(t.noticeToken);
    setTokenKey('');
    setTokenValue('');
  });

  const saveFilter = submit(async () => {
    let query: unknown;
    try {
      query = JSON.parse(filterQuery);
    } catch {
      throw new Error(t.errInvalidJson);
    }
    await post({ kind: 'filter', name: filterName, query });
    setNotice(t.noticeFilter);
    setFilterName('');
  });

  const saveWorkflow = submit(async () => {
    const states = workflowStates.split(',').map((entry) => {
      const [key, ...label] = entry.split(':');
      return { key: key.trim(), label: label.join(':').trim() };
    });
    await post({ kind: 'workflow', name: workflowName, states });
    setNotice(t.noticeWorkflow);
    setWorkflowName('');
  });

  const saveAnnotation = submit(async () => {
    await post({
      kind: 'annotation',
      designLinkId: annotationLink,
      itemId: annotationItem,
      x: Number(annotationX),
      y: Number(annotationY),
      body: annotationBody,
    });
    setNotice(t.noticeAnnotation);
    setAnnotationBody('');
  });

  const field = (
    label: string,
    value: string,
    set: (value: string) => void,
    placeholder = ''
  ) => (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <input
        required
        value={value}
        onChange={(event) => set(event.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
      />
    </label>
  );

  const card = (title: string, content: React.ReactNode) => (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="font-display text-sm font-semibold text-slate-900">
        {title}
      </h2>
      {content}
    </section>
  );

  const button = (label: string) => (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Plus className="h-4 w-4" />
      )}
      <span>{label}</span>
    </button>
  );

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

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              {t.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh(project)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
          >
            {notice}
          </p>
        )}

        {loading ? (
          <div className="grid min-h-64 place-items-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {data.permissions.design &&
              card(
                t.tokensCard,
                <>
                  <form onSubmit={saveToken} className="mt-4 space-y-3">
                    {field(t.tokenKey, tokenKey, setTokenKey, 'color.brand.primary')}
                    <label className="block text-xs font-semibold text-slate-700">
                      {t.category}
                      <select
                        value={tokenCategory}
                        onChange={(event) => setTokenCategory(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"
                      >
                        <option value="color">{t.catColor}</option>
                        <option value="typography">{t.catTypography}</option>
                        <option value="spacing">{t.catSpacing}</option>
                        <option value="component">{t.catComponent}</option>
                        <option value="link">{t.catLink}</option>
                      </select>
                    </label>
                    {field(t.tokenValue, tokenValue, setTokenValue, '#635bff')}
                    {button(t.saveToken)}
                  </form>
                  {data.tokens.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                      {data.tokens.map((token) => (
                        <li
                          key={String(token.token_key)}
                          className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs"
                        >
                          <span className="font-semibold text-slate-900">
                            {String(token.token_key)}
                          </span>{' '}
                          · {String(token.category)} ·{' '}
                          <code className="font-mono text-[11px]">
                            {JSON.stringify(token.value)}
                          </code>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

            {data.permissions.workflow &&
              card(
                t.workflowCard,
                <>
                  <form onSubmit={saveWorkflow} className="mt-4 space-y-3">
                    {field(
                      t.workflowName,
                      workflowName,
                      setWorkflowName,
                      'Kanban engineering'
                    )}
                    {field(t.workflowStates, workflowStates, setWorkflowStates)}
                    {button(t.createWorkflow)}
                  </form>
                  {data.workflows.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                      {data.workflows.map((workflow) => (
                        <li
                          key={String(workflow.id)}
                          className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs"
                        >
                          <span className="font-semibold text-slate-900">
                            {String(workflow.name)}
                          </span>
                          <p className="mt-1 text-slate-600">
                            {(Array.isArray(workflow.states)
                              ? (workflow.states as Row[])
                              : []
                            )
                              .map((state) => String(state.label))
                              .join(' → ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

            {card(
              t.filterCard,
              <>
                <form onSubmit={saveFilter} className="mt-4 space-y-3">
                  {field(
                    t.filterName,
                    filterName,
                    setFilterName,
                    t.filterNamePlaceholder
                  )}
                  {field(
                    t.filterQuery,
                    filterQuery,
                    setFilterQuery,
                    '{"priority":"high"}'
                  )}
                  {button(t.saveFilter)}
                </form>
                {data.filters.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                    {data.filters.map((filter) => (
                      <li
                        key={String(filter.id)}
                        className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs"
                      >
                        <span className="font-semibold text-slate-900">
                          {String(filter.name)}
                        </span>{' '}
                        ·{' '}
                        <code className="font-mono text-[11px]">
                          {JSON.stringify(filter.query)}
                        </code>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {data.permissions.design &&
              card(
                t.annotationCard,
                <>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    {t.annotationHint}
                  </p>
                  <form onSubmit={saveAnnotation} className="mt-4 space-y-3">
                    {field(t.annotationLinkId, annotationLink, setAnnotationLink)}
                    {field(t.annotationItemId, annotationItem, setAnnotationItem)}
                    <div className="grid grid-cols-2 gap-3">
                      {field('X (0–1)', annotationX, setAnnotationX)}
                      {field('Y (0–1)', annotationY, setAnnotationY)}
                    </div>
                    {field(t.annotationNote, annotationBody, setAnnotationBody)}
                    {button(t.addAnnotation)}
                  </form>
                  {data.annotations.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                      {data.annotations.map((annotation) => (
                        <li
                          key={String(annotation.id)}
                          className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs"
                        >
                          <span className="font-mono font-semibold text-slate-900">
                            {String(annotation.item_key)}
                          </span>{' '}
                          · ({String(annotation.x)}, {String(annotation.y)}) ·{' '}
                          {String(annotation.body)}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
          </div>
        )}
      </section>
    </main>
  );
}
