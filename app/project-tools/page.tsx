'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, RefreshCw, ArrowLeft } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { isNeonConfigured, neon } from '../../lib/neon';

type Row = Record<string, unknown>;
type ToolsData = { tokens: Row[]; filters: Row[]; workflows: Row[]; annotations: Row[]; permissions: { design: boolean; workflow: boolean } };
const empty: ToolsData = { tokens: [], filters: [], workflows: [], annotations: [], permissions: { design: false, workflow: false } };

export default function ProjectToolsPage() {
  const [project, setProject] = useState('');
  const [data, setData] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tokenKey, setTokenKey] = useState(''); const [tokenCategory, setTokenCategory] = useState('color'); const [tokenValue, setTokenValue] = useState('');
  const [filterName, setFilterName] = useState(''); const [filterQuery, setFilterQuery] = useState('{"status":"backlog"}');
  const [workflowName, setWorkflowName] = useState(''); const [workflowStates, setWorkflowStates] = useState('backlog:Backlog, in_progress:Sedang dikerjakan, review:Review, done:Selesai');
  const [annotationLink, setAnnotationLink] = useState(''); const [annotationItem, setAnnotationItem] = useState(''); const [annotationX, setAnnotationX] = useState('0.5'); const [annotationY, setAnnotationY] = useState('0.5'); const [annotationBody, setAnnotationBody] = useState('');
  const authHeader = useCallback(async () => {
    if (!neon) throw new Error('Autentikasi belum tersedia.');
    const { data: sessionData } = await neon.auth.getSession();
    if (!sessionData.session) throw new Error('Sesi berakhir. Silakan masuk kembali.');
    return { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` };
  }, []);
  const refresh = useCallback(async (key: string) => {
    if (!key || !neon) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/project-tools?project=${encodeURIComponent(key)}`, { headers: await authHeader(), cache: 'no-store' });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Gagal memuat pengaturan.');
      setData({ ...empty, ...result });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memuat pengaturan.'); }
    finally { setLoading(false); }
  }, [authHeader]);
  useEffect(() => { const key = new URLSearchParams(window.location.search).get('project') || ''; setProject(key); if (!isNeonConfigured) { setLoading(false); setError('Neon belum dikonfigurasi.'); } else void refresh(key); }, [refresh]);
  const submit = (action: () => Promise<void>) => async (event: React.FormEvent) => { event.preventDefault(); setBusy(true); setError(''); setNotice(''); try { await action(); await refresh(project); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Operasi gagal.'); } finally { setBusy(false); } };
  const post = async (body: Row) => { const response = await fetch('/api/project-tools', { method: 'POST', headers: { 'Content-Type': 'application/json', ...await authHeader() }, body: JSON.stringify({ project, ...body }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Operasi gagal.'); return result; };
  const saveToken = submit(async () => { let value: unknown; try { value = JSON.parse(tokenValue); } catch { value = tokenValue; } await post({ kind: 'token', key: tokenKey, category: tokenCategory, value }); setNotice('Token design system tersimpan.'); setTokenKey(''); setTokenValue(''); });
  const saveFilter = submit(async () => { let query: unknown; try { query = JSON.parse(filterQuery); } catch { throw new Error('Kriteria filter harus berupa JSON yang valid.'); } await post({ kind: 'filter', name: filterName, query }); setNotice('Filter tersimpan untuk akun Anda.'); setFilterName(''); });
  const saveWorkflow = submit(async () => { const states = workflowStates.split(',').map((entry) => { const [key, ...label] = entry.split(':'); return { key: key.trim(), label: label.join(':').trim() }; }); await post({ kind: 'workflow', name: workflowName, states }); setNotice('Workflow tersimpan.'); setWorkflowName(''); });
  const saveAnnotation = submit(async () => { await post({ kind: 'annotation', designLinkId: annotationLink, itemId: annotationItem, x: Number(annotationX), y: Number(annotationY), body: annotationBody }); setNotice('Anotasi desain tersimpan.'); setAnnotationBody(''); });
  const field = (label: string, value: string, set: (value: string) => void, placeholder = '') => <label className="block text-xs font-medium text-slate-600">{label}<input required value={value} onChange={(event) => set(event.target.value)} placeholder={placeholder} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" /></label>;
  const card = (title: string, content: React.ReactNode) => <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-sm font-semibold">{title}</h2>{content}</section>;
  const button = (label: string) => <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{label}</button>;
  return <main className="min-h-screen bg-[#f6f7fb]"><header className="flex h-[68px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8"><Link href="/dashboard" className="flex items-center gap-2.5"><FlowBoardIcon size={28} /><span className="font-semibold">flowboard</span></Link><Link href={`/board?project=${encodeURIComponent(project)}`} className="flex items-center gap-2 text-xs font-semibold text-slate-500"><ArrowLeft className="h-4 w-4" />Kembali</Link></header><section className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><div className="flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Desain & konfigurasi</p><h1 className="mt-1 text-2xl font-bold text-[#202747]">Alat proyek</h1><p className="mt-1 text-xs text-slate-500">Design system, anotasi, filter tersimpan, dan workflow.</p></div><button onClick={() => void refresh(project)} className="rounded-lg border bg-white p-2 text-slate-600" aria-label="Muat ulang"><RefreshCw className="h-4 w-4" /></button></div>{error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}{loading ? <div className="grid min-h-64 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">
    {data.permissions.design && card('Design system tokens', <><form onSubmit={saveToken} className="mt-4 space-y-3">{field('Token key', tokenKey, setTokenKey, 'color.brand.primary')}<label className="block text-xs font-medium text-slate-600">Kategori<select value={tokenCategory} onChange={(event) => setTokenCategory(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"><option value="color">Warna</option><option value="typography">Tipografi</option><option value="spacing">Spasi</option><option value="component">Komponen</option><option value="link">Tautan</option></select></label>{field('Nilai (teks atau JSON)', tokenValue, setTokenValue, '#635bff')}{button('Simpan token')}</form><ul className="mt-4 space-y-2">{data.tokens.map((token) => <li key={String(token.token_key)} className="rounded-lg bg-slate-50 p-3 text-xs"><b>{String(token.token_key)}</b> · {String(token.category)} · <code>{JSON.stringify(token.value)}</code></li>)}</ul></>)}
    {data.permissions.workflow && card('Workflow kustom', <><form onSubmit={saveWorkflow} className="mt-4 space-y-3">{field('Nama workflow', workflowName, setWorkflowName, 'Kanban engineering')}{field('Status (key:label, pisahkan koma)', workflowStates, setWorkflowStates)}{button('Buat workflow')}</form><ul className="mt-4 space-y-2">{data.workflows.map((workflow) => <li key={String(workflow.id)} className="rounded-lg bg-slate-50 p-3 text-xs"><b>{String(workflow.name)}</b><p className="mt-1">{(Array.isArray(workflow.states) ? workflow.states as Row[] : []).map((state) => String(state.label)).join(' → ')}</p></li>)}</ul></>)}
    {card('Filter tersimpan', <><form onSubmit={saveFilter} className="mt-4 space-y-3">{field('Nama filter', filterName, setFilterName, 'Item overdue')}{field('Kriteria JSON', filterQuery, setFilterQuery, '{"priority":"high"}')}{button('Simpan filter')}</form><ul className="mt-4 space-y-2">{data.filters.map((filter) => <li key={String(filter.id)} className="rounded-lg bg-slate-50 p-3 text-xs"><b>{String(filter.name)}</b> · <code>{JSON.stringify(filter.query)}</code></li>)}</ul></>)}
    {data.permissions.design && card('Anotasi desain', <><p className="mt-2 text-[11px] text-slate-500">Koordinat relatif dari 0 sampai 1 pada frame desain. Ambil ID tautan dan item dari detail desain.</p><form onSubmit={saveAnnotation} className="mt-4 space-y-3">{field('ID tautan desain', annotationLink, setAnnotationLink)}{field('ID item', annotationItem, setAnnotationItem)}<div className="grid grid-cols-2 gap-3">{field('X (0–1)', annotationX, setAnnotationX)}{field('Y (0–1)', annotationY, setAnnotationY)}</div>{field('Catatan', annotationBody, setAnnotationBody)}{button('Tambahkan anotasi')}</form><ul className="mt-4 space-y-2">{data.annotations.map((annotation) => <li key={String(annotation.id)} className="rounded-lg bg-slate-50 p-3 text-xs">{String(annotation.item_key)} · ({String(annotation.x)}, {String(annotation.y)}) · {String(annotation.body)}</li>)}</ul></>)}
  </div>}</section></main>;
}
