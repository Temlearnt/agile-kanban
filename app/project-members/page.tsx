'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, MailPlus, Shield, Trash2, UsersRound } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

type Member = { user_id: string; email: string; role: 'developer' | 'viewer'; created_at: string };

export default function ProjectMembersPage() {
  const router = useRouter();
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('Proyek');
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'developer' | 'viewer'>('developer');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async (key: string) => {
    if (!supabase || !isSupabaseConfigured) { setError('Supabase belum dikonfigurasi.'); setLoading(false); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch(`/api/project-members?project=${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || 'Gagal memuat anggota proyek.');
    else { setProjectName(result.project.name); setMembers(result.members); }
    setLoading(false);
  };

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    setProjectKey(key);
    if (!key) { setError('Project key tidak ditemukan.'); setLoading(false); return; }
    void load(key);
  }, []);

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !projectKey) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/project-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ project: projectKey, email, role }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Undangan gagal diproses.');
      setNotice(result.invited
        ? `Undangan dikirim ke ${email}. Jika belum terlihat, periksa folder Spam/Promosi. Supabase membatasi pengiriman ulang dalam waktu singkat.`
        : `${email} ditambahkan ke proyek. Jika lupa kata sandi, gunakan “Lupa kata sandi?” di halaman masuk.`);
      setEmail('');
      await load(projectKey);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Undangan gagal diproses.'); }
    finally { setSaving(false); }
  };

  const remove = async (member: Member) => {
    if (!supabase || !projectKey) return;
    setError(''); setNotice('');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch('/api/project-members', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ project: projectKey, userId: member.user_id }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || 'Gagal menghapus anggota.');
    else setMembers((items) => items.filter((item) => item.user_id !== member.user_id));
  };

  return <main className="min-h-screen bg-[#f6f7fb] text-slate-900">
    <header className="flex h-[68px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
      <Link href="/dashboard" className="flex items-center gap-2.5"><FlowBoardIcon size={28} /><span className="font-semibold">flowboard</span></Link>
      <Link href={`/board?project=${encodeURIComponent(projectKey)}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-indigo-600"><ArrowLeft className="h-4 w-4" /> Kembali ke board</Link>
    </header>
    <section className="mx-auto max-w-3xl px-5 py-9 sm:px-8">
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><UsersRound className="h-5 w-5" /></span><div><p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Kolaborasi proyek</p><h1 className="mt-1 text-2xl font-bold text-[#202747]">{projectName}</h1></div></div>
      <form onSubmit={invite} className="mt-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Undang lewat email</h2><p className="mt-1 text-xs text-slate-500">Undangan baru dikirim ke email untuk membuat kata sandi. Akun yang sudah terdaftar langsung mendapat akses.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_170px_auto]"><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="developer@contoh.com" className="min-w-0 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /><select value={role} onChange={(event) => setRole(event.target.value as 'developer' | 'viewer')} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"><option value="developer">Developer · bisa edit</option><option value="viewer">Viewer · hanya lihat</option></select><button disabled={saving || !projectKey} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />} Undang</button></div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}
      </form>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-semibold">Anggota proyek</h2><p className="mt-1 text-[11px] text-slate-400">{members.length} pengguna diundang</p></div><Shield className="h-4 w-4 text-indigo-500" /></div>
        {loading ? <div className="flex justify-center p-10"><Loader2 className="h-5 w-5 animate-spin text-indigo-500" /></div> : members.length ? <ul className="divide-y divide-slate-100">{members.map((member) => <li key={member.user_id} className="flex items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-medium">{member.email}</p><p className="mt-1 text-[11px] text-slate-400">{member.role === 'developer' ? 'Developer · dapat mengubah backlog' : 'Viewer · hanya dapat melihat backlog'}</p></div><button onClick={() => void remove(member)} aria-label={`Hapus ${member.email}`} title="Hapus akses" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></li>)}</ul> : <p className="px-5 py-10 text-center text-xs text-slate-400">Belum ada anggota lain.</p>}
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-slate-400">Developer dapat mengubah backlog dan menyinkronkannya lewat CLI. Viewer hanya dapat membaca board. Hanya admin/pemilik yang dapat mengundang atau mencabut akses.</p>
    </section>
  </main>;
}
