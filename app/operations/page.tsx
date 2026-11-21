'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Plus, RefreshCw } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { QaCaseGrid } from '../../components/QaCaseGrid';
import { isNeonConfigured, neon } from '../../lib/neon';

type Row = Record<string, unknown> & { id?: string; item_key?: string; title?: string; status?: string };
type OperationsData = {
  sprints: Row[]; releases: Row[]; environments: Row[]; testPlans: Row[]; testCases: Row[]; testRuns: Row[]; findings: Row[]; incidents: Row[]; traceability: Row[];
  permissions: { sprintManage: boolean; testManage: boolean; qaManage: boolean; qaExecute: boolean; releaseManage: boolean; securityManage: boolean; incidentManage: boolean };
  releaseNotice: string;
};
type Panel = 'planning' | 'qa' | 'release' | 'security';

const emptyData: OperationsData = {
  sprints: [], releases: [], environments: [], testPlans: [], testCases: [], testRuns: [], findings: [], incidents: [], traceability: [],
  permissions: { sprintManage: false, testManage: false, qaManage: false, qaExecute: false, releaseManage: false, securityManage: false, incidentManage: false },
  releaseNotice: 'FlowBoard mencatat rilis dan tidak menjalankan deployment.',
};

function sprintProgress(sprint: Row) {
  const items = Array.isArray(sprint.items) ? sprint.items as Row[] : [];
  const estimated = items.reduce((total, item) => total + (typeof item.estimate === 'number' ? item.estimate : 0), 0);
  const complete = items.filter((item) => /done|complete|selesai|released/i.test(String(item.status || '')));
  const completedEstimate = complete.reduce((total, item) => total + (typeof item.estimate === 'number' ? item.estimate : 0), 0);
  return { count: items.length, estimated, completed: complete.length, percent: estimated > 0 ? Math.round(completedEstimate / estimated * 100) : items.length ? Math.round(complete.length / items.length * 100) : 0 };
}

export default function OperationsPage() {
  const router = useRouter();
  const [project, setProject] = useState('');
  const [data, setData] = useState<OperationsData>(emptyData);
  const [panel, setPanel] = useState<Panel>('planning');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acceptedRisk, setAcceptedRisk] = useState(false);
  const [resolveIncident, setResolveIncident] = useState(false);
  const [form, setForm] = useState({
    sprintName: '', sprintGoal: '', sprintStart: '', sprintEnd: '', sprintId: '', sprintItemKey: '',
    releaseVersion: '', releaseTitle: '', releaseNotes: '', releaseId: '', releaseItemKey: '',
    environmentName: '', environmentKind: 'staging', environmentUrl: '', pipelineUrl: '',
    testPlanTitle: '', testPlanDescription: '', testPlanId: '', buildVersion: '', runId: '', testCaseKey: '', testOutcome: 'passed', actualResult: '',
    findingTitle: '', findingDescription: '', findingKey: '', cvssScore: '', owaspCategory: '', cweId: '', remediationDueAt: '', acceptedRiskReason: '', remediationEvidence: '',
    incidentTitle: '', incidentDescription: '', incidentKey: '', incidentUpdate: '', incidentSeverity: 'medium',
  });

  const token = useCallback(async () => {
    if (!neon) throw new Error('Neon belum dikonfigurasi.');
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); throw new Error('Silakan masuk kembali.'); }
    return neon.auth.getJWTToken(false);
  }, [router]);

  const refresh = useCallback(async (key: string) => {
    if (!isNeonConfigured) { setError('Neon belum dikonfigurasi.'); setLoading(false); return; }
    try {
      const response = await fetch(`/api/operations?project=${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Data operasi proyek gagal dimuat.');
      setData({ ...emptyData, ...body });
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Data operasi proyek gagal dimuat.'); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const timer = window.setTimeout(() => {
      setProject(key);
      if (!key) { setError('Project key tidak ditemukan.'); setLoading(false); }
      else void refresh(key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const updateForm = (key: keyof typeof form, value: string) => setForm((previous) => ({ ...previous, [key]: value }));
  const send = async (body: Record<string, unknown>, method = 'POST') => {
    const response = await fetch('/api/operations', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ project, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Perubahan gagal disimpan.');
    return result;
  };
  const submit = (action: () => Promise<void>) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try { await action(); await refresh(project); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Perubahan gagal disimpan.'); }
    finally { setSaving(false); }
  };
  const createSprint = submit(async () => {
    await send({ kind: 'sprint', name: form.sprintName, goal: form.sprintGoal, startDate: form.sprintStart, endDate: form.sprintEnd });
    setNotice('Sprint berhasil dibuat.'); setForm((previous) => ({ ...previous, sprintName: '', sprintGoal: '' }));
  });
  const createRelease = submit(async () => {
    const result = await send({ kind: 'release', version: form.releaseVersion, title: form.releaseTitle, notes: form.releaseNotes });
    setNotice(result.notice || 'Rilis berhasil direncanakan.'); setForm((previous) => ({ ...previous, releaseVersion: '', releaseTitle: '', releaseNotes: '' }));
  });
  const createEnvironment = submit(async () => {
    await send({ kind: 'environment', name: form.environmentName, environmentKind: form.environmentKind, url: form.environmentUrl, pipelineUrl: form.pipelineUrl });
    setNotice('Environment berhasil ditambahkan.'); setForm((previous) => ({ ...previous, environmentName: '', environmentUrl: '', pipelineUrl: '' }));
  });
  const createTestPlan = submit(async () => {
    await send({ kind: 'test_plan', title: form.testPlanTitle, description: form.testPlanDescription });
    setNotice('Test plan berhasil dibuat.'); setForm((previous) => ({ ...previous, testPlanTitle: '', testPlanDescription: '' }));
  });
  const startTestRun = submit(async () => {
    const result = await send({ kind: 'test_run', planId: form.testPlanId, buildVersion: form.buildVersion });
    const runKey = result.run.run_key || result.run.id;
    setForm((previous) => ({ ...previous, runId: runKey })); setNotice(`Test run dimulai: ${runKey}`);
  });
  const saveTestResult = submit(async () => {
    await send({ kind: 'test_result', runId: form.runId, testCaseKey: form.testCaseKey, result: form.testOutcome, actualResult: form.actualResult });
    setNotice('Hasil test tersimpan.');
  });
  const addSprintItem = submit(async () => {
    await send({ kind: 'sprint_item', sprintId: form.sprintId, itemKey: form.sprintItemKey });
    setNotice('Item ditambahkan ke sprint.'); setForm((previous) => ({ ...previous, sprintItemKey: '' }));
  });
  const addReleaseItem = submit(async () => {
    await send({ kind: 'release_item', releaseId: form.releaseId, itemKey: form.releaseItemKey });
    setNotice('Item ditambahkan ke rilis.'); setForm((previous) => ({ ...previous, releaseItemKey: '' }));
  });
  const createFinding = submit(async () => {
    await send({ kind: 'finding', title: form.findingTitle, description: form.findingDescription });
    setNotice('Temuan confidential berhasil dicatat.'); setForm((previous) => ({ ...previous, findingTitle: '', findingDescription: '' }));
  });
  const updateFinding = submit(async () => {
    await send({ kind: 'finding', itemKey: form.findingKey, cvssScore: form.cvssScore, owaspCategory: form.owaspCategory, cweId: form.cweId, remediationDueAt: form.remediationDueAt, acceptedRisk, acceptedRiskReason: form.acceptedRiskReason, remediationEvidence: form.remediationEvidence }, 'PATCH');
    setNotice('Risiko, SLA, dan bukti remediasi diperbarui.');
  });
  const createIncident = submit(async () => {
    const result = await send({ kind: 'incident', title: form.incidentTitle, description: form.incidentDescription });
    setNotice(`Insiden dicatat dengan key ${result.incident.item_key}.`); setForm((previous) => ({ ...previous, incidentTitle: '', incidentDescription: '', incidentKey: result.incident.item_key }));
  });
  const updateIncident = submit(async () => {
    await send({ kind: 'incident', id: form.incidentKey, itemKey: form.incidentKey, timelineEntry: form.incidentUpdate, severity: form.incidentSeverity, resolve: resolveIncident }, 'PATCH');
    setNotice('Timeline insiden diperbarui.'); setForm((previous) => ({ ...previous, incidentUpdate: '' }));
  });
  const transition = async (kind: 'sprint' | 'release', row: Row, status: string) => {
    setSaving(true); setError(''); setNotice('');
    try { const result = await send({ kind, id: row.id, status }, 'PATCH'); setNotice(result.notice || 'Status berhasil diperbarui.'); await refresh(project); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Status gagal diperbarui.'); }
    finally { setSaving(false); }
  };

  const field = (label: string, value: string, onChange: (value: string) => void, props: { required?: boolean; type?: string; placeholder?: string; maxLength?: number } = {}) => <label className="block text-xs font-medium text-slate-600">{label}<input required={props.required} type={props.type || 'text'} value={value} onChange={(event) => onChange(event.target.value)} placeholder={props.placeholder} maxLength={props.maxLength || 500} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>;
  const area = (label: string, value: string, onChange: (value: string) => void, rows = 3) => <label className="block text-xs font-medium text-slate-600">{label}<textarea value={value} onChange={(event) => onChange(event.target.value)} rows={rows} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>;
  const card = (title: string, children: React.ReactNode) => <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-sm font-semibold text-slate-800">{title}</h2>{children}</section>;
  const submitButton = (title: string) => <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{title}</button>;

  return <main className="min-h-screen bg-[#f6f7fb] text-slate-900">
    <header className="flex h-[68px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8"><Link href="/dashboard" className="flex items-center gap-2.5"><FlowBoardIcon size={28} /><span className="font-semibold">flowboard</span></Link><Link href={`/board?project=${encodeURIComponent(project)}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-indigo-600"><ArrowLeft className="h-4 w-4" /> Kembali ke board</Link></header>
    <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Ruang kerja peran</p><h1 className="mt-1 text-2xl font-bold text-[#202747]">Operasi proyek</h1><p className="mt-1 text-xs text-slate-500">Sprint, QA, rilis, Security, dan insiden.</p></div><button onClick={() => void refresh(project)} disabled={loading || !project} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Muat ulang</button></div>
      <nav aria-label="Modul operasi" className="mt-6 flex flex-wrap gap-2">{([['planning','Sprint & backlog'],['qa','QA & test'],['release','Rilis & environment'],['security','Security & insiden']] as Array<[Panel,string]>).map(([id,label]) => <button key={id} onClick={() => setPanel(id)} aria-current={panel === id ? 'page' : undefined} className={`rounded-lg px-4 py-2 text-xs font-semibold ${panel === id ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}>{label}</button>)}</nav>
      {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}
      {loading ? <div className="grid min-h-64 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div> : <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {panel === 'planning' && <>
          {data.permissions.sprintManage && card('Buat sprint', <form onSubmit={createSprint} className="mt-4 space-y-3">{field('Nama sprint', form.sprintName, (v) => updateForm('sprintName',v), {required:true})}{area('Tujuan sprint',form.sprintGoal,(v) => updateForm('sprintGoal',v),2)}<div className="grid gap-3 sm:grid-cols-2">{field('Mulai',form.sprintStart,(v) => updateForm('sprintStart',v),{type:'date'})}{field('Selesai',form.sprintEnd,(v) => updateForm('sprintEnd',v),{type:'date'})}</div>{submitButton('Buat sprint')}</form>)}
          {card('Sprint proyek', data.sprints.length ? <ul className="mt-3 divide-y divide-slate-100">{data.sprints.map((sprint) => { const progress = sprintProgress(sprint); return <li key={String(sprint.id)} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-semibold">{String(sprint.name)}</p><p className="text-[11px] text-slate-500">{String(sprint.start_date || 'Belum dijadwalkan')} – {String(sprint.end_date || 'Belum dijadwalkan')} · {progress.count} item · {String(sprint.status)}</p>{sprint.goal ? <p className="mt-1 text-xs text-slate-600">{String(sprint.goal)}</p> : null}<p className="mt-1 text-[11px] text-indigo-700">Progres berbobot: {progress.percent}% {progress.estimated ? `(${progress.completed}/${progress.count} item selesai · ${progress.estimated} poin)` : `(${progress.completed}/${progress.count} item selesai)`}</p></div>{data.permissions.sprintManage && sprint.status !== 'completed' && sprint.status !== 'cancelled' && <button disabled={saving} onClick={() => void transition('sprint',sprint,sprint.status === 'active' ? 'completed' : 'active')} className="rounded-md border border-indigo-200 px-3 py-1.5 text-[11px] font-semibold text-indigo-700">{sprint.status === 'active' ? 'Selesaikan' : 'Mulai'}</button>}</li>; })}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada sprint.</p>)}
          {card('Keterlacakan item', data.traceability.length ? <ul className="mt-3 space-y-2">{data.traceability.map((link, index) => <li key={`${String(link.source_key)}-${String(link.target_key)}-${index}`} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold">{String(link.source_key)} · {String(link.source_title)}</p><p className="my-1 text-[10px] text-indigo-600">{String(link.link_type).replaceAll('_',' ')}</p><p className="text-xs font-semibold">{String(link.target_key)} · {String(link.target_title)}</p></li>)}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada relasi antaritem yang dapat ditampilkan.</p>)}
          {data.permissions.sprintManage && data.sprints.length > 0 && card('Masukkan item ke sprint', <form onSubmit={addSprintItem} className="mt-4 space-y-3"><label className="block text-xs font-medium text-slate-600">Sprint<select required value={form.sprintId} onChange={(event) => updateForm('sprintId',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{data.sprints.map((sprint) => <option key={String(sprint.id)} value={String(sprint.id)}>{String(sprint.name)}</option>)}</select></label>{field('Key item',form.sprintItemKey,(v) => updateForm('sprintItemKey',v),{required:true,placeholder:'FB-123'})}{submitButton('Tambahkan')}</form>)}
        </>}
        {panel === 'qa' && <>
          {data.permissions.qaManage && card('Test plan', <form onSubmit={createTestPlan} className="mt-4 space-y-3">{field('Nama test plan',form.testPlanTitle,(v) => updateForm('testPlanTitle',v),{required:true})}{area('Cakupan dan catatan',form.testPlanDescription,(v) => updateForm('testPlanDescription',v))}{submitButton('Buat test plan')}</form>)}
          <div className="lg:col-span-2"><QaCaseGrid project={project} token={async () => (await token()) || ''} initialCases={data.testCases as never[]} canManage={data.permissions.qaManage} /></div>
          {card('Test plan tersimpan', data.testPlans.length ? <ul className="mt-3 space-y-2">{data.testPlans.map((plan) => <li key={String(plan.id)} className="rounded-lg bg-slate-50 p-3"><p className="text-sm font-semibold">{String(plan.title)}</p><p className="mt-1 text-[11px] text-slate-500">{String(plan.status)} · {String(plan.description || '')}</p></li>)}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada test plan.</p>)}
          {data.permissions.qaExecute && card('Mulai test run', <form onSubmit={startTestRun} className="mt-4 space-y-3"><label className="block text-xs font-medium text-slate-600">Test plan<select required value={form.testPlanId} onChange={(event) => updateForm('testPlanId',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{data.testPlans.map((plan) => <option key={String(plan.id)} value={String(plan.id)}>{String(plan.title)}</option>)}</select></label>{field('Versi build',form.buildVersion,(v) => updateForm('buildVersion',v))}{submitButton('Mulai run')}</form>)}
          {data.permissions.qaExecute && card('Catat hasil test case', <form onSubmit={saveTestResult} className="mt-4 space-y-3"><label className="block text-xs font-medium text-slate-600">Test run<select required value={form.runId} onChange={(event) => updateForm('runId',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Pilih run</option>{data.testRuns.map((run)=><option key={String(run.id)} value={String(run.run_key||run.id)}>{String(run.run_key||run.id)} · {String(run.plan_title)}</option>)}</select></label><label className="block text-xs font-medium text-slate-600">Test case<select required value={form.testCaseKey} onChange={(event) => updateForm('testCaseKey',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Pilih kasus</option>{data.testCases.map((testCase)=><option key={String(testCase.id)} value={String(testCase.case_key||testCase.item_key)}>{String(testCase.case_key||testCase.item_key)} · {String(testCase.title)}</option>)}</select></label><label className="block text-xs font-medium text-slate-600">Hasil<select value={form.testOutcome} onChange={(event) => updateForm('testOutcome',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="passed">Lulus</option><option value="failed">Gagal</option><option value="blocked">Terblokir</option><option value="skipped">Dilewati</option></select></label>{area('Hasil aktual',form.actualResult,(v) => updateForm('actualResult',v),2)}{submitButton('Simpan hasil')}</form>)}
          {card('Riwayat test run', data.testRuns.length ? <ul className="mt-3 space-y-2">{data.testRuns.map((run) => <li key={String(run.id)} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold">{String(run.run_key||run.id)} · {String(run.plan_title)} · {String(run.build_version || 'tanpa versi')}</p><p className="mt-1 text-[11px] text-slate-500">{String(run.status)} · {Number(run.passed || 0)} lulus · {Number(run.failed || 0)} gagal · {Number(run.blocked || 0)} terblokir · total {Number(run.total || 0)}</p><button onClick={() => updateForm('runId',String(run.run_key||run.id))} className="mt-1 text-[10px] font-semibold text-indigo-600 underline">Pilih run ini</button></li>)}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada hasil run.</p>)}
        </>}
        {panel === 'release' && <>
          {data.permissions.releaseManage && card('Rencanakan rilis', <form onSubmit={createRelease} className="mt-4 space-y-3">{field('Versi semantik',form.releaseVersion,(v) => updateForm('releaseVersion',v),{required:true,placeholder:'1.2.3'})}{field('Judul',form.releaseTitle,(v) => updateForm('releaseTitle',v))}{area('Catatan rilis',form.releaseNotes,(v) => updateForm('releaseNotes',v))}{submitButton('Buat rilis')}</form>)}
          {card('Rilis proyek', data.releases.length ? <ul className="mt-3 divide-y divide-slate-100">{data.releases.map((release) => <li key={String(release.id)} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-semibold">v{String(release.version)} {String(release.title || '')}</p><p className="text-[11px] text-slate-500">{String(release.status)} · {Number(release.item_count || 0)} item</p></div>{data.permissions.releaseManage && release.status !== 'released' && <button disabled={saving} onClick={() => void transition('release',release,'released')} className="rounded-md border border-emerald-200 px-3 py-1.5 text-[11px] font-semibold text-emerald-700">Tandai dirilis</button>}</li>)}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada rilis.</p>)}
          {data.permissions.releaseManage && data.releases.length > 0 && card('Tambahkan item ke rilis', <form onSubmit={addReleaseItem} className="mt-4 space-y-3"><label className="block text-xs font-medium text-slate-600">Rilis<select required value={form.releaseId} onChange={(event) => updateForm('releaseId',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{data.releases.map((release) => <option key={String(release.id)} value={String(release.id)}>v{String(release.version)}</option>)}</select></label>{field('Key item',form.releaseItemKey,(v) => updateForm('releaseItemKey',v),{required:true,placeholder:'FB-123'})}{submitButton('Tambahkan')}</form>)}
          {data.permissions.releaseManage && card('Environment', <><form onSubmit={createEnvironment} className="mt-4 space-y-3">{field('Nama',form.environmentName,(v) => updateForm('environmentName',v),{required:true})}<label className="block text-xs font-medium text-slate-600">Jenis<select value={form.environmentKind} onChange={(event) => updateForm('environmentKind',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="development">Development</option><option value="staging">Staging</option><option value="production">Production</option><option value="custom">Lainnya</option></select></label>{field('URL',form.environmentUrl,(v) => updateForm('environmentUrl',v))}{field('URL pipeline',form.pipelineUrl,(v) => updateForm('pipelineUrl',v))}{submitButton('Tambah environment')}</form><ul className="mt-4 space-y-2">{data.environments.map((env) => <li key={String(env.id)} className="rounded-lg bg-slate-50 p-3 text-xs"><b>{String(env.name)}</b> · {String(env.kind)} {env.url ? <a className="text-indigo-600 underline" href={String(env.url)} target="_blank" rel="noreferrer">Buka</a> : null}</li>)}</ul></>)}
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 lg:col-span-2">{data.releaseNotice}</p>
        </>}
        {panel === 'security' && <>
          {data.permissions.securityManage && card('Catat temuan confidential', <form onSubmit={createFinding} className="mt-4 space-y-3">{field('Judul',form.findingTitle,(v) => updateForm('findingTitle',v),{required:true})}{area('Ringkasan',form.findingDescription,(v) => updateForm('findingDescription',v))}{submitButton('Buat temuan')}</form>)}
          {card('Temuan keamanan', data.findings.length ? <ul className="mt-3 space-y-2">{data.findings.map((finding) => <li key={String(finding.item_key)} className="rounded-lg border border-rose-100 bg-rose-50/60 p-3"><p className="text-sm font-semibold">{String(finding.item_key)} · {String(finding.title)}</p><p className="mt-1 text-[11px] text-slate-600">CVSS {finding.cvss_score == null ? 'belum dinilai' : String(finding.cvss_score)} · {String(finding.owasp_category || 'OWASP belum diisi')} · CWE {String(finding.cwe_id || '—')} · {finding.accepted_risk ? 'Accepted risk' : 'Remediasi terbuka'}</p>{finding.remediation_due_at ? <p className="mt-1 text-[11px] text-rose-700">SLA: {new Date(String(finding.remediation_due_at)).toLocaleDateString('id-ID')}</p> : null}<button onClick={() => { updateForm('findingKey',String(finding.item_key)); updateForm('cvssScore',String(finding.cvss_score ?? '')); updateForm('owaspCategory',String(finding.owasp_category || '')); updateForm('cweId',String(finding.cwe_id || '')); setAcceptedRisk(Boolean(finding.accepted_risk)); }} className="mt-2 text-[10px] font-semibold text-indigo-600 underline">Kelola mitigasi</button></li>)}</ul> : <p className="mt-3 text-xs text-slate-500">Belum ada temuan, atau Anda tidak memiliki izin Security.</p>)}
          {data.permissions.securityManage && form.findingKey && card(`Mitigasi ${form.findingKey}`, <form onSubmit={updateFinding} className="mt-4 space-y-3">{field('CVSS (0–10)',form.cvssScore,(v) => updateForm('cvssScore',v),{type:'number'})}{field('Kategori OWASP',form.owaspCategory,(v) => updateForm('owaspCategory',v))}{field('CWE ID',form.cweId,(v) => updateForm('cweId',v))}{field('Batas waktu remediasi',form.remediationDueAt,(v) => updateForm('remediationDueAt',v),{type:'date'})}<label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={acceptedRisk} onChange={(event) => setAcceptedRisk(event.target.checked)} />Terima risiko</label>{acceptedRisk && area('Alasan penerimaan risiko',form.acceptedRiskReason,(v) => updateForm('acceptedRiskReason',v))}{area('Bukti remediasi',form.remediationEvidence,(v) => updateForm('remediationEvidence',v))}{submitButton('Simpan mitigasi')}</form>)}
          {data.permissions.incidentManage && card('Catat insiden', <form onSubmit={createIncident} className="mt-4 space-y-3">{field('Judul insiden',form.incidentTitle,(v) => updateForm('incidentTitle',v),{required:true})}{area('Ringkasan',form.incidentDescription,(v) => updateForm('incidentDescription',v))}{submitButton('Catat insiden')}</form>)}
          {data.incidents.length > 0 && card('Timeline insiden', <ul className="mt-3 space-y-3">{data.incidents.map((incident) => <li key={String(incident.item_key)} className="rounded-lg border border-amber-100 bg-amber-50/60 p-3"><p className="text-sm font-semibold">{String(incident.item_key)} · {String(incident.title)}</p><p className="mt-1 text-[11px] text-slate-600">{String(incident.incident_severity)} · {String(incident.status)} · mulai {incident.incident_started_at ? new Date(String(incident.incident_started_at)).toLocaleString('id-ID') : '—'}</p>{Array.isArray(incident.incident_timeline) && <ol className="mt-2 space-y-1">{(incident.incident_timeline as Array<{at?:string;message?:string}>).map((entry,index) => <li key={index} className="text-[11px] text-slate-600">{entry.at ? new Date(entry.at).toLocaleString('id-ID') : ''} {entry.message}</li>)}</ol>}</li>)}</ul>)}
          {data.permissions.incidentManage && <form onSubmit={updateIncident} className="space-y-3">{field('Key insiden',form.incidentKey,(v) => updateForm('incidentKey',v),{required:true,placeholder:'FB-123'})}<label className="block text-xs font-medium text-slate-600">Severity<select value={form.incidentSeverity} onChange={(event) => updateForm('incidentSeverity',event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="low">Rendah</option><option value="medium">Sedang</option><option value="high">Tinggi</option><option value="critical">Kritis</option></select></label>{area('Catatan timeline',form.incidentUpdate,(v) => updateForm('incidentUpdate',v),2)}<label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={resolveIncident} onChange={(event) => setResolveIncident(event.target.checked)} />Tandai insiden selesai</label>{submitButton('Perbarui insiden')}</form>}
        </>}
      </div>}
    </section>
  </main>;
}
