'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Plus, Save, GitBranch, RefreshCw, ExternalLink, Trash2 } from 'lucide-react';
import { isNeonConfigured, neon } from '../../lib/neon';
import { FlowBoardIcon } from '../../components/Logo';

type DocumentRow = { id: string; title: string; type: string; status: string; current_version: number; visibility: string; content: string };
type DiagramRow = { id: string; title: string; kind: 'mermaid' | 'plantuml'; source: string; version: number; visibility: string };
const docTypeNames: Record<string, string> = { brd: 'BRD', srs: 'SRS', user_story: 'User Story', test_plan: 'Test Plan', adr: 'ADR', runbook: 'Runbook' };

export default function ProjectContentPage() {
  const router = useRouter();
  const [project, setProject] = useState('');
  const [projectName, setProjectName] = useState('Proyek');
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramRow[]>([]);
  const [activeTab, setActiveTab] = useState<'document' | 'diagram' | 'git'>('document');
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('user_story');
  const [status, setStatus] = useState('draft');
  const [version, setVersion] = useState(0);
  const [visibility, setVisibility] = useState('internal');
  const [diagramKind, setDiagramKind] = useState<'mermaid' | 'plantuml'>('mermaid');
  const [source, setSource] = useState('flowchart TD\n  A[Mulai] --> B[Proses]\n  B --> C[Selesai]');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const token = useCallback(async () => {
    if (!neon) throw new Error('Neon belum dikonfigurasi.');
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); throw new Error('Silakan masuk kembali.'); }
    return neon.auth.getJWTToken(false);
  }, [router]);

  const load = useCallback(async (key: string) => {
    if (!isNeonConfigured) { setError('Neon belum dikonfigurasi.'); setLoading(false); return; }
    try {
      const response = await fetch(`/api/project-content?project=${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Gagal memuat dokumen proyek.');
      setProjectName(result.project.name); setDocuments(result.documents); setDiagrams(result.diagrams);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memuat data proyek.'); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const projectTimer = window.setTimeout(() => {
      setProject(key);
      if (!key) { setError('Project key tidak ditemukan.'); setLoading(false); }
      else void load(key);
    }, 0);
    return () => window.clearTimeout(projectTimer);
  }, [load]);

  const selectDocument = (document: DocumentRow) => {
    setActiveTab('document'); setSelectedId(document.id); setTitle(document.title); setDocType(document.type); setStatus(document.status); setVersion(Number(document.current_version)); setVisibility(document.visibility); setContent(document.content || ''); setNotice(''); setError('');
  };
  const selectDiagram = (diagram: DiagramRow) => {
    setActiveTab('diagram'); setSelectedId(diagram.id); setTitle(diagram.title); setDiagramKind(diagram.kind); setVersion(Number(diagram.version)); setVisibility(diagram.visibility); setSource(diagram.source); setNotice(''); setError('');
  };
  const create = async () => {
    setError(''); setNotice(''); setSaving(true);
    try {
      const body = activeTab === 'document'
        ? { project, kind: 'document', title: title || 'Dokumen baru', type: docType, status: 'draft', visibility, content }
        : { project, kind: 'diagram', title: title || 'Diagram baru', diagramKind, visibility, source };
      const response = await fetch('/api/project-content', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Konten gagal dibuat.');
      setSelectedId(result.document?.id || result.diagram?.id); setNotice('Konten disimpan sebagai draft.'); await load(project);
      if (result.document) selectDocument(result.document);
      if (result.diagram) selectDiagram(result.diagram);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Konten gagal dibuat.'); }
    finally { setSaving(false); }
  };
  const save = async () => {
    setError(''); setNotice(''); setSaving(true);
    try {
      const body = activeTab === 'document'
        ? { project, kind: 'document', id: selectedId, title, content, status, expectedVersion: version }
        : { project, kind: 'diagram', id: selectedId, title, source, expectedVersion: version };
      const response = await fetch('/api/project-content', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Perubahan gagal disimpan.');
      setNotice('Perubahan berhasil disimpan.'); await load(project);
      if (result.document) selectDocument({ ...result.document, content });
      if (result.diagram) selectDiagram(result.diagram);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Perubahan gagal disimpan.'); }
    finally { setSaving(false); }
  };

  return <main className="min-h-screen bg-[#f6f7fb] text-slate-900"><header className="flex h-[68px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8"><Link href="/dashboard" className="flex items-center gap-2.5"><FlowBoardIcon size={28} /><span className="font-semibold">flowboard</span></Link><Link href={`/board?project=${encodeURIComponent(project)}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-indigo-600"><ArrowLeft className="h-4 w-4" /> Kembali ke board</Link></header>
    <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Dokumen dan diagram</p><h1 className="mt-1 text-2xl font-bold text-[#202747]">{projectName}</h1>
      <div className="mt-6 flex gap-2"><button onClick={() => { setActiveTab('document'); setSelectedId(''); setTitle(''); setContent(''); setStatus('draft'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeTab === 'document' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}>Dokumen</button><button onClick={() => { setActiveTab('diagram'); setSelectedId(''); setTitle(''); setSource('flowchart TD\n  A[Mulai] --> B[Proses]\n  B --> C[Selesai]'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeTab === 'diagram' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}>Diagram</button><button onClick={() => { setActiveTab('git'); setError(''); setNotice(''); }} className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold ${activeTab === 'git' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}><GitBranch className="h-4 w-4" /> Git</button></div>
      {activeTab === 'git' ? <GitTimeline project={project} token={token} /> : <div className="mt-4 grid gap-4 lg:grid-cols-[280px_1fr]"><aside className="rounded-xl border border-slate-200 bg-white p-3"><button onClick={() => { setSelectedId(''); setTitle(''); setContent(''); setNotice(''); setError(''); }} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-50 px-3 py-2.5 text-xs font-semibold text-indigo-700"><Plus className="h-4 w-4" /> Buat {activeTab === 'document' ? 'dokumen' : 'diagram'}</button>
        {loading ? <div className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-500" /></div> : <ul className="mt-3 space-y-1">{(activeTab === 'document' ? documents : diagrams).map((entry) => <li key={entry.id}><button onClick={() => activeTab === 'document' ? selectDocument(entry as DocumentRow) : selectDiagram(entry as DiagramRow)} className={`w-full rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 ${selectedId === entry.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700'}`}><span className="block truncate text-xs font-semibold">{entry.title}</span><span className="mt-1 block text-[10px] text-slate-400">{activeTab === 'document' ? `${docTypeNames[(entry as DocumentRow).type] || (entry as DocumentRow).type} · ${(entry as DocumentRow).status} · v${(entry as DocumentRow).current_version}` : `${(entry as DiagramRow).kind} · v${(entry as DiagramRow).version}`}</span></button></li>)}</ul>}
        {!loading && (activeTab === 'document' ? documents.length === 0 : diagrams.length === 0) && <p className="px-3 py-7 text-center text-xs text-slate-400">Belum ada {activeTab === 'document' ? 'dokumen' : 'diagram'}.</p>}</aside>
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Judul<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-400" /></label>{activeTab === 'document' ? <label className="text-xs font-semibold text-slate-600">Template<select disabled={Boolean(selectedId)} value={docType} onChange={(event) => setDocType(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"><option value="brd">BRD</option><option value="srs">SRS</option><option value="user_story">User Story</option><option value="test_plan">Test Plan</option><option value="adr">ADR</option><option value="runbook">Runbook</option></select></label> : <label className="text-xs font-semibold text-slate-600">Format<select disabled={Boolean(selectedId)} value={diagramKind} onChange={(event) => setDiagramKind(event.target.value as 'mermaid' | 'plantuml')} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"><option value="mermaid">Mermaid</option><option value="plantuml">PlantUML</option></select></label>}</div>
          {activeTab === 'document' && <label className="mt-3 block text-xs font-semibold text-slate-600">Status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"><option value="draft">Draft</option><option value="review">Review</option><option value="approved">Approved</option><option value="archived">Archived</option></select></label>}
          <label className="mt-3 block text-xs font-semibold text-slate-600">Visibilitas<select disabled={Boolean(selectedId)} value={visibility} onChange={(event) => setVisibility(event.target.value)} className="mt-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"><option value="internal">Internal</option><option value="shared">Dibagikan</option><option value="confidential">Confidential</option></select></label>
          <label className="mt-4 block text-xs font-semibold text-slate-600">{activeTab === 'document' ? 'Isi dokumen (Markdown)' : 'Sumber diagram'}<textarea value={activeTab === 'document' ? content : source} onChange={(event) => activeTab === 'document' ? setContent(event.target.value) : setSource(event.target.value)} rows={18} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-400" placeholder="Tulis konten di sini…" /></label>
          {activeTab === 'diagram' && <div className="mt-3 rounded-lg bg-slate-50 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Sumber teks · preview</p><pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs text-slate-700">{source || 'Preview muncul saat sumber diagram diisi.'}</pre></div>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}
          <div className="mt-4 flex justify-end"><button disabled={saving || !title.trim()} onClick={() => void (selectedId ? save() : create())} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{selectedId ? 'Simpan perubahan' : 'Buat draft'}</button></div>
        </section></div>}
    </section></main>;
}

type GitRepoRow = { id: string; provider: string; full_name: string; default_branch: string; automation_enabled: boolean; connected_at: string };
type GitEventRow = {
  id: string; item_id: string | null; event_type: string; external_id: string; branch_name: string | null;
  title: string; url: string | null; status: string; occurred_at: string; item_key: string | null;
  item_title: string | null; repo_full_name: string;
};

function GitTimeline({ project, token }: { project: string; token: () => Promise<string | null> }) {
  const [repos, setRepos] = useState<GitRepoRow[]>([]);
  const [events, setEvents] = useState<GitEventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [provider, setProvider] = useState<'github' | 'gitlab'>('github');
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/git?project=${encodeURIComponent(project)}`, { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Gagal memuat integrasi Git.');
      setRepos(result.repos || []); setEvents(result.events || []);
      if (result.migrationRequired) setError('Fitur Git memerlukan migration 006. Jalankan migration terlebih dahulu.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memuat integrasi Git.'); }
    finally { setLoading(false); }
  }, [project, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const connect = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/git', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ project, provider, fullName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Repositori gagal dihubungkan.');
      setFullName(''); setNotice('Repositori berhasil dihubungkan.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Repositori gagal dihubungkan.'); }
    finally { setSaving(false); }
  };

  const toggleAutomation = async (repo: GitRepoRow) => {
    setSaving(true); setError('');
    try {
      const response = await fetch('/api/git', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ project, id: repo.id, automationEnabled: !repo.automation_enabled }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Pengaturan repositori gagal diubah.');
      setRepos((current) => current.map((entry) => entry.id === repo.id ? { ...entry, automation_enabled: !repo.automation_enabled } : entry));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pengaturan repositori gagal diubah.'); }
    finally { setSaving(false); }
  };

  const disconnect = async (repo: GitRepoRow) => {
    if (!confirm(`Putuskan repositori ${repo.full_name}? Riwayat event tetap tersimpan.`)) return;
    setSaving(true); setError('');
    try {
      const response = await fetch(`/api/git?project=${encodeURIComponent(project)}&id=${encodeURIComponent(repo.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await token()}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Repositori gagal diputuskan.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Repositori gagal diputuskan.'); }
    finally { setSaving(false); }
  };

  return <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
    <aside className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-800">Repositori terhubung</h2>
      <p className="mt-1 text-[11px] text-slate-500">Kaitkan GitHub atau GitLab agar commit, branch, PR, dan rilis muncul di timeline item.</p>
      <form onSubmit={(event) => void connect(event)} className="mt-3 space-y-2">
        <label className="block text-xs font-semibold text-slate-600">Provider
          <select value={provider} onChange={(event) => setProvider(event.target.value as 'github' | 'gitlab')} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="github">GitHub</option><option value="gitlab">GitLab</option>
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-600">Nama repositori
          <input required value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="organisasi/repositori" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <button disabled={saving || !fullName.trim()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitBranch className="h-4 w-4" />} Hubungkan</button>
      </form>
      <ul className="mt-4 space-y-2">
        {repos.map((repo) => <li key={repo.id} className="rounded-lg border border-slate-200 p-3">
          <p className="truncate text-xs font-semibold text-slate-800">{repo.full_name}</p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">{repo.provider} · {repo.default_branch}</p>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-600">
            <input type="checkbox" checked={repo.automation_enabled} disabled={saving} onChange={() => void toggleAutomation(repo)} /> Otomasi event aktif
          </label>
          <button disabled={saving} onClick={() => void disconnect(repo)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"><Trash2 className="h-3 w-3" /> Putuskan</button>
        </li>)}
        {!repos.length && !loading && <li className="rounded-lg bg-slate-50 p-3 text-center text-[11px] italic text-slate-400">Belum ada repositori terhubung.</li>}
      </ul>
    </aside>
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Timeline Git</h2>
          <p className="mt-1 text-[11px] text-slate-500">Event diambil dari webhook berdasarkan item key (mis. FB-123) pada pesan commit, branch, atau PR.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-indigo-600 disabled:opacity-50">{loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Muat ulang</button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}
      <ol className="mt-4 space-y-3">
        {events.map((event) => <li key={event.id} className="relative border-l-2 border-indigo-200 pl-4">
          <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-indigo-500" />
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{event.event_type}</span>
            {event.status && <span>{event.status}</span>}
            <span>{new Date(event.occurred_at).toLocaleString('id-ID')}</span>
            <span className="truncate">{event.repo_full_name}</span>
          </div>
          <p className="mt-1 text-xs font-semibold text-slate-800">{event.item_key ? `${event.item_key} · ` : ''}{event.item_title || event.title || event.external_id}</p>
          {event.branch_name && <p className="text-[11px] text-slate-500">Branch: {event.branch_name}</p>}
          {event.url && <a href={event.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline">Buka di provider <ExternalLink className="h-3 w-3" /></a>}
        </li>)}
        {!events.length && !loading && <li className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs italic text-slate-400">Belum ada event Git. Pastikan webhook mengarah ke /api/git/webhook dan pesan commit menyertakan item key.</li>}
      </ol>
    </section>
  </div>;
}
