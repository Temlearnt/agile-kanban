'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BarChart3, Check, CircleDashed, FolderKanban, Layers, Loader2, LogOut, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { isNeonConfigured, neon } from '../../lib/neon';

type Project = {
  project_key: string;
  name: string;
  role: 'superadmin' | 'admin' | 'developer' | 'viewer';
  data: {
    cards?: Array<{ columnId?: string }>;
    columns?: Array<{ id: string; name?: string }>;
  };
  release_major: number;
  release_minor: number;
  release_patch: number;
  release_revision: number;
  updated_at: string;
};

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [email, setEmail] = useState('');
  const [accountRole, setAccountRole] = useState<'superadmin' | 'admin' | 'developer' | 'viewer'>('viewer');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [editingProjectKey, setEditingProjectKey] = useState<string | null>(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  const [savingProjectKey, setSavingProjectKey] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (!neon || !isNeonConfigured) {
      setError('Neon belum dikonfigurasi. Isi NEXT_PUBLIC_NEON_URL.');
      setLoading(false); return;
    }
    const { data: { session }, error: sessionError } = await neon.auth.getSession();
    if (sessionError || !session) { router.replace('/login'); return; }
    setEmail(session.user.email || '');
    const pendingRoleRaw = localStorage.getItem('flowboard.pendingRole');
    if (pendingRoleRaw) {
      try {
        const pending = JSON.parse(pendingRoleRaw) as { email?: string; role?: string };
        if (pending.email === session.user.email?.toLowerCase() && ['admin', 'developer', 'viewer'].includes(pending.role || '')) {
          const saved = await fetch('/api/account/role', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: JSON.stringify({ role: pending.role }) });
          if (saved.ok) localStorage.removeItem('flowboard.pendingRole');
        }
      } catch { localStorage.removeItem('flowboard.pendingRole'); }
    }
    const roleResponse = await fetch('/api/account/role', { headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store' });
    if (roleResponse.ok) { const roleData = await roleResponse.json(); setAccountRole(roleData.role); }
    const response = await fetch('/api/projects', { headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store' });
    const result = await response.json().catch(() => ({ error: `Server mengembalikan respons tidak valid (HTTP ${response.status}).` }));
    if (!response.ok) {
      setError(result.error || 'Gagal memuat proyek.');
    } else { setProjects(result.projects || []); setError(''); }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProjects(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !neon) return;
    setCreating(true); setError('');
    try {
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Gagal membuat proyek.');
      router.push(`/board?project=${encodeURIComponent(result.project.project_key)}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal membuat proyek.'); }
    finally { setCreating(false); }
  };

  const saveProjectName = async (event: FormEvent, projectKey: string) => {
    event.preventDefault();
    if (!neon || !editingProjectName.trim()) return;
    setSavingProjectKey(projectKey); setError('');
    try {
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/projects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        body: JSON.stringify({ projectKey, name: editingProjectName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Nama proyek gagal diperbarui.');
      setProjects((items) => items.map((item) => item.project_key === projectKey ? { ...item, name: result.project.name } : item));
      setEditingProjectKey(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Nama proyek gagal diperbarui.'); }
    finally { setSavingProjectKey(null); }
  };

  const deleteProject = async (project: Project) => {
    if (!neon || !window.confirm(`Hapus proyek "${project.name}" beserta seluruh backlog dan akses anggotanya? Tindakan ini tidak dapat dibatalkan.`)) return;
    setSavingProjectKey(project.project_key); setError('');
    try {
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/projects', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        body: JSON.stringify({ projectKey: project.project_key }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Proyek gagal dihapus.');
      setProjects((items) => items.filter((item) => item.project_key !== project.project_key));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Proyek gagal dihapus.'); }
    finally { setSavingProjectKey(null); }
  };

  const logout = async () => { await neon?.auth.signOut(); router.replace('/login'); };
  const isCardComplete = (card: { columnId?: string }, project: Project) => {
    const column = project.data?.columns?.find((item) => item.id === card.columnId);
    return /done|complete|selesai/i.test(`${column?.name || ''} ${card.columnId || ''}`);
  };
  const allCards = projects.flatMap((project) => project.data?.cards || []);
  const doneCount = projects.reduce(
    (count, project) => count + (project.data?.cards || []).filter((card) => isCardComplete(card, project)).length,
    0,
  );
  const activeCount = allCards.length - doneCount;
  const percent = allCards.length ? Math.round((doneCount / allCards.length) * 100) : 0;
  const initials = (email.split('@')[0] || 'A').slice(0, 2).toUpperCase();

  return (
    <main className="min-h-screen flex bg-[#f6f7fb] text-slate-900">
      <aside className="hidden lg:flex w-[208px] shrink-0 flex-col justify-between border-r border-slate-200 bg-white">
        <div>
          <Link href="/" className="flex h-[68px] items-center gap-2.5 border-b border-slate-100 px-5"><FlowBoardIcon size={28} /><span className="font-semibold tracking-tight">flowboard</span></Link>
          <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-lg border border-slate-200 p-3"><span className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-50 text-xs font-bold text-indigo-600">{initials.slice(0, 1)}</span><span className="min-w-0"><b className="block truncate text-[10px]">Workspace FlowBoard</b><small className="block truncate text-[9px] text-slate-400">{email}</small></span></div>
          <nav className="mt-5 space-y-1 px-3 text-[11px]"><div className="rounded-lg bg-indigo-50 px-3 py-2.5 font-semibold text-indigo-600"><Layers className="mr-2 inline h-3.5 w-3.5" />Ringkasan</div><a href="#projects" className="block rounded-lg px-3 py-2.5 text-slate-500 hover:bg-slate-50"><FolderKanban className="mr-2 inline h-3.5 w-3.5" />Proyek</a></nav>
          <div className="px-5 pt-7"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Daftar Proyek</p><div className="mt-3 space-y-2">{projects.map((project) => <Link key={project.project_key} href={`/board?project=${encodeURIComponent(project.project_key)}`} className="block truncate text-[10px] text-slate-500 hover:text-indigo-600">• {project.name}</Link>)}</div></div>
          <div className="mx-4 mt-8 rounded-xl bg-[#f7f7fc] p-3.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500"><FolderKanban className="h-4 w-4" /></span><p className="mt-2 text-[10px] font-semibold">Kolaborasi proyek</p><p className="mt-1 text-[9px] leading-relaxed text-slate-500">Daftar ini mencakup proyek yang Anda miliki dan proyek yang dibagikan kepada Anda.</p></div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">{initials}</span><span className="min-w-0 flex-1"><b className="block truncate text-[10px]">{email.split('@')[0] || 'Akun'}</b><small className="text-[9px] text-slate-400">Akun FlowBoard</small></span><button onClick={logout} aria-label="Keluar" title="Keluar" className="text-slate-400 hover:text-red-500"><LogOut className="h-4 w-4" /></button></div>
      </aside>

      <section className="min-w-0 flex-1">
        <header className="flex h-[68px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-7"><p className="text-[10px] text-slate-400">FlowBoard <span className="mx-2">›</span><b className="font-semibold text-slate-700">Workspace</b></p><div className="flex items-center gap-3">{accountRole === 'superadmin' && <Link href="/superadmin" className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800">Panel sistem</Link>}<span className="hidden max-w-56 truncate text-[10px] text-slate-400 sm:inline">{email}</span><span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">{initials}</span><button onClick={logout} className="text-[10px] text-slate-500 hover:text-red-500 lg:hidden">Keluar</button></div></header>

        <div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-7 sm:py-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-bold tracking-tight text-[#202747] sm:text-[28px]">Ruang kerja Anda</h1><p className="mt-1.5 text-[11px] text-slate-500">Proyek milik Anda dan proyek yang dibagikan kepada Anda.</p></div>{(accountRole === 'admin' || accountRole === 'superadmin') ? <form onSubmit={createProject} className="flex w-full gap-2 sm:w-auto"><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} placeholder="Nama proyek baru" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[11px] outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 sm:w-52" /><button disabled={creating || !isNeonConfigured} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2.5 text-[10px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Buat proyek</button></form> : <span className="rounded-lg bg-slate-100 px-3 py-2 text-[10px] text-slate-500">Role: {accountRole === 'developer' ? 'Developer' : 'Viewer'}</span>}</div>

          {error && <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">{error}</div>}

          <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{[
            { label: 'Total proyek', value: projects.length, Icon: FolderKanban },
            { label: 'Total kartu', value: allCards.length, Icon: Layers },
            { label: 'Belum selesai', value: activeCount, Icon: CircleDashed },
            { label: 'Progres selesai', value: `${percent}%`, Icon: BarChart3 },
          ].map(({ label, value, Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3.5 shadow-sm"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500"><Icon className="h-4 w-4" /></span><div><p className="text-lg font-medium leading-none">{value}</p><p className="mt-1 text-[9px] text-slate-400">{label}</p></div></div>)}</div>

          <div id="projects" className="mt-7 flex items-center justify-between border-b border-slate-200"><div className="flex gap-5 text-[10px]"><span className="border-b-2 border-indigo-500 py-3 font-semibold text-indigo-600">Semua proyek</span><span className="py-3 text-slate-400">{projects.length} proyek</span></div><button onClick={() => { setLoading(true); void loadProjects(); }} className="mb-2 inline-flex items-center gap-1.5 text-[9px] text-slate-400 hover:text-indigo-600"><RefreshCw className="h-3 w-3" /> Muat ulang</button></div>

          {loading ? <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div> : projects.length ? <div className="mt-4 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{projects.map((project) => {
            const cards = project.data?.cards || [];
            const completed = cards.filter((card) => isCardComplete(card, project)).length;
            const ratio = cards.length ? Math.round((completed / cards.length) * 100) : 0;
            return <article key={project.project_key} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500"><FolderKanban className="h-4 w-4" /></span><div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-500">{project.role === 'superadmin' ? 'Superadmin' : project.role === 'admin' ? 'Admin' : project.role === 'developer' ? 'Developer' : 'Viewer'}</span>{project.role === 'admin' && <><button disabled={savingProjectKey === project.project_key} onClick={() => { setEditingProjectKey(project.project_key); setEditingProjectName(project.name); setError(''); }} title="Edit nama proyek" aria-label={`Edit ${project.name}`} className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-50"><Pencil className="h-3.5 w-3.5" /></button><button disabled={savingProjectKey === project.project_key} onClick={() => void deleteProject(project)} title="Hapus proyek" aria-label={`Hapus ${project.name}`} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button></>}</div></div>
              {editingProjectKey === project.project_key ? <form onSubmit={(event) => void saveProjectName(event, project.project_key)} className="mt-4 flex gap-2"><input autoFocus required maxLength={120} value={editingProjectName} onChange={(event) => setEditingProjectName(event.target.value)} aria-label="Nama proyek baru" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /><button disabled={savingProjectKey === project.project_key} title="Simpan nama" className="rounded-lg bg-indigo-600 p-2 text-white hover:bg-indigo-700 disabled:opacity-50">{savingProjectKey === project.project_key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</button><button type="button" onClick={() => setEditingProjectKey(null)} title="Batal" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X className="h-4 w-4" /></button></form> : <Link href={`/board?project=${encodeURIComponent(project.project_key)}`} className="block rounded-md outline-none focus:ring-2 focus:ring-indigo-300"><h2 className="mt-4 truncate text-sm font-semibold text-slate-800">{project.name}</h2><p className="mt-1 text-[9px] text-slate-400">Diperbarui {new Date(project.updated_at).toLocaleDateString('id-ID')}</p><p className="mt-2 inline-flex rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700">{project.release_revision > 0 ? `Rilis v${project.release_major}.${project.release_minor}.${project.release_patch} · revisi ${project.release_revision}` : 'Belum ada deployment · versi awal 1.0.0'}</p><div className="mt-4 flex items-center justify-between text-[9px] text-slate-500"><span>{cards.length} kartu</span><span>{completed} selesai</span><span>{ratio}%</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${ratio}%` }} /></div><span className="mt-3 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600">Buka proyek <ArrowRight className="h-3 w-3" /></span></Link>}
            </article>;
          })}</div> : <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><FolderKanban className="h-9 w-9 text-slate-300" /><h2 className="mt-4 text-sm font-semibold">Belum ada proyek</h2><p className="mt-1 text-[10px] text-slate-500">{accountRole === 'admin' || accountRole === 'superadmin' ? 'Buat proyek pertama untuk mulai menyusun backlog.' : 'Minta admin proyek mengundang Anda agar proyek tampil di sini.'}</p></div>}
          <p className="mt-8 text-[9px] text-slate-400">Pilih proyek untuk membuka board dan backlog-nya.</p>
        </div>
      </section>
    </main>
  );
}
