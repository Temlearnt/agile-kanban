'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, MailPlus, Shield, Trash2, UsersRound } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { isNeonConfigured, neon } from '../../lib/neon';

type AccessLevel = 'manager' | 'member' | 'stakeholder';
type FunctionalRole = 'developer' | 'qa' | 'devops' | 'designer' | 'analyst' | 'security' | 'pm_po';
type Member = { user_id: string; email: string; role: 'developer' | 'viewer'; access_level: AccessLevel; functional_roles: FunctionalRole[]; created_at: string };
type Invitation = { id: string; email: string; access_level: AccessLevel; functional_roles: FunctionalRole[]; status: string; expires_at: string };
const functionalRoleOptions: Array<[FunctionalRole, string]> = [['developer','Developer'],['qa','QA'],['devops','DevOps'],['designer','Designer'],['analyst','Analyst (BA/SA)'],['security','Security'],['pm_po','PM/PO']];

export default function ProjectMembersPage() {
  const router = useRouter();
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('Proyek');
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'developer' | 'viewer'>('developer');
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('member');
  const [functionalRoles, setFunctionalRoles] = useState<FunctionalRole[]>(['developer']);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isOwner, setIsOwner] = useState(false);

  const load = useCallback(async (key: string) => {
    if (!neon || !isNeonConfigured) { setError('Neon belum dikonfigurasi.'); setLoading(false); return; }
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch(`/api/project-members?project=${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || 'Gagal memuat anggota proyek.');
    else { setProjectName(result.project.name); setIsOwner(result.project.owner_id === session.user.id); setMembers(result.members); setInvitations(result.invitations || []); }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const key = new URLSearchParams(window.location.search).get('project') || '';
      setProjectKey(key);
      if (!key) { setError('Project key tidak ditemukan.'); setLoading(false); return; }
      void load(key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (!neon || !projectKey) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/project-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        body: JSON.stringify({ project: projectKey, email, role, accessLevel, functionalRoles }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Undangan gagal diproses.');
      setNotice(`Undangan telah dikirim ke ${email}. Tautan berlaku selama tujuh hari.`);
      setEmail('');
      await load(projectKey);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Undangan gagal diproses.'); }
    finally { setSaving(false); }
  };

  const revokeInvitation = async (invitation: Invitation) => {
    if (!neon || !projectKey) return;
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch('/api/project-members', { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: JSON.stringify({ project: projectKey, invitationId: invitation.id }) });
    const result = await response.json();
    if (!response.ok) setError(result.error || 'Gagal mencabut undangan.');
    else setInvitations((items) => items.filter((item) => item.id !== invitation.id));
  };

  const resendInvitation = async (invitation: Invitation) => {
    if (!neon || !projectKey) return;
    setError(''); setNotice(''); setSaving(true);
    try {
      const response = await fetch('/api/project-members', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: JSON.stringify({ project: projectKey, email: invitation.email, accessLevel: invitation.access_level, functionalRoles: invitation.functional_roles }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Undangan gagal dikirim ulang.');
      setNotice(`Undangan baru telah dikirim ke ${invitation.email}.`);
      await load(projectKey);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Undangan gagal dikirim ulang.'); }
    finally { setSaving(false); }
  };

  const transferOwnership = async (member: Member) => {
    if (!neon || !projectKey || !isOwner || !window.confirm(`Alihkan kepemilikan proyek kepada ${member.email}? Anda akan menjadi Pengelola.`)) return;
    setError(''); setNotice('');
    try {
      const response = await fetch('/api/projects/transfer', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: JSON.stringify({ project: projectKey, userId: member.user_id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Kepemilikan gagal dialihkan.');
      setNotice(`Kepemilikan proyek sekarang atas nama ${member.email}. Anda menjadi Pengelola.`);
      await load(projectKey);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Kepemilikan gagal dialihkan.'); }
  };

  const remove = async (member: Member) => {
    if (!neon || !projectKey) return;
    setError(''); setNotice('');
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch('/api/project-members', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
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
        <h2 className="text-sm font-semibold">Undang anggota proyek</h2><p className="mt-1 text-xs text-slate-500">Undangan email berlaku tujuh hari dan hanya dapat diterima oleh akun dengan email yang sama.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_190px_auto]"><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="anggota@contoh.com" className="min-w-0 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /><select value={accessLevel} onChange={(event) => { const value = event.target.value as AccessLevel; setAccessLevel(value); setRole(value === "stakeholder" ? "viewer" : "developer"); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"><option value="manager">Pengelola</option><option value="member">Anggota</option><option value="stakeholder">Stakeholder</option></select><button disabled={saving || !projectKey} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />} Simpan</button></div><fieldset className="mt-4"><legend className="text-xs font-semibold text-slate-700">Peran fungsional</legend><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{functionalRoleOptions.map(([value,label]) => <label key={value} className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={functionalRoles.includes(value)} onChange={(event) => setFunctionalRoles((current) => event.target.checked ? [...current, value] : current.filter((item) => item !== value))} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />{label}</label>)}</div></fieldset>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>}
      </form>
      {invitations.length > 0 && <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold">Undangan tertunda</h2></div><ul className="divide-y divide-slate-100">{invitations.map((invitation) => <li key={invitation.id} className="flex items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-medium">{invitation.email}</p><p className="mt-1 text-[11px] text-slate-400">Kedaluwarsa {new Date(invitation.expires_at).toLocaleDateString('id-ID')}</p></div><div className="flex items-center gap-1"><button disabled={saving} onClick={() => void resendInvitation(invitation)} className="rounded-lg px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50">Kirim ulang</button><button onClick={() => void revokeInvitation(invitation)} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Cabut</button></div></li>)}</ul></div>}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-semibold">Anggota proyek</h2><p className="mt-1 text-[11px] text-slate-400">{members.length} anggota aktif</p></div><Shield className="h-4 w-4 text-indigo-500" /></div>
        {loading ? <div className="flex justify-center p-10"><Loader2 className="h-5 w-5 animate-spin text-indigo-500" /></div> : members.length ? <ul className="divide-y divide-slate-100">{members.map((member) => <li key={member.user_id} className="flex items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-medium">{member.email}</p><p className="mt-1 text-[11px] text-slate-400">{member.access_level === 'manager' ? 'Pengelola' : member.access_level === 'stakeholder' ? 'Stakeholder' : 'Anggota'}{member.functional_roles?.length ? ` · ${member.functional_roles.map((item) => functionalRoleOptions.find(([key]) => key === item)?.[1] || item).join(', ')}` : ''}</p></div>{isOwner && <button onClick={() => void transferOwnership(member)} className="rounded-lg px-2.5 py-2 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50">Jadikan pemilik</button>}<button onClick={() => void remove(member)} aria-label={`Hapus ${member.email}`} title="Hapus akses" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></li>)}</ul> : <p className="px-5 py-10 text-center text-xs text-slate-400">Belum ada anggota lain.</p>}
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-slate-400">Hak akses efektif berasal dari tingkat akses dan gabungan peran fungsional. Pengelola dapat mengelola anggota; hanya Pemilik yang dapat mengalihkan kepemilikan.</p>
    </section>
  </main>;
}
