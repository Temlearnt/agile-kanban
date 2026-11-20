'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, ShieldCheck, Users } from 'lucide-react';
import { neon } from '../../lib/neon';

type ManagedUser = { user_id: string; email: string; role: 'superadmin' | 'admin' | 'developer' | 'viewer'; created_at: string };

export default function SuperadminPage() {
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [projectCount, setProjectCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!neon) { setError('Neon belum dikonfigurasi.'); setLoading(false); return; }
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const response = await fetch('/api/superadmin/users', { headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store' });
      const result = await response.json();
      if (!active) return;
      if (!response.ok) setError(result.error || 'Gagal memuat data sistem.');
      else { setUsers(result.users); setProjectCount(result.projectCount); }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [router]);

  const changeRole = async (user: ManagedUser, role: ManagedUser['role']) => {
    if (!neon || role === 'superadmin') return;
    const { data: { session } } = await neon.auth.getSession();
    if (!session) { router.replace('/login'); return; }
    const response = await fetch('/api/superadmin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      body: JSON.stringify({ userId: user.user_id, role }),
    });
    const result = await response.json();
    if (!response.ok) { setError(result.error || 'Role gagal diperbarui.'); return; }
    setUsers((rows) => rows.map((row) => row.user_id === user.user_id ? result.user : row));
  };

  return <main className="min-h-screen bg-slate-50 text-slate-900"><header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-8"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-indigo-600"><ArrowLeft className="h-4 w-4" /> Kembali ke workspace</Link><span className="inline-flex items-center gap-2 text-sm font-bold text-indigo-600"><ShieldCheck className="h-4 w-4" /> Superadmin</span></header>
    <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8"><p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Administrasi sistem</p><h1 className="mt-2 text-3xl font-bold text-[#202747]">Pengguna aplikasi</h1><p className="mt-2 text-sm text-slate-500">Atur role akun dan pantau penggunaan FlowBoard.</p>
      <div className="mt-7 grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-3"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Users className="h-5 w-5" /></span><div><p className="text-2xl font-bold">{users.length}</p><p className="text-xs text-slate-500">Akun terdaftar</p></div></div></div><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-2xl font-bold">{projectCount}</p><p className="text-xs text-slate-500">Total proyek</p></div></div>
      {error && <p role="alert" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
      <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold">Daftar akun</h2></div>{loading ? <div className="flex justify-center p-10"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-semibold">Email</th><th className="px-5 py-3 font-semibold">Terdaftar</th><th className="px-5 py-3 font-semibold">Role akun</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map((user) => <tr key={user.user_id}><td className="px-5 py-3 font-medium">{user.email}</td><td className="px-5 py-3 text-slate-500">{new Date(user.created_at).toLocaleDateString('id-ID')}</td><td className="px-5 py-3">{user.role === 'superadmin' ? <span className="font-semibold text-indigo-600">Superadmin</span> : <select value={user.role} onChange={(event) => void changeRole(user, event.target.value as ManagedUser['role'])} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="admin">Admin</option><option value="developer">Developer</option><option value="viewer">Viewer</option></select>}</td></tr>)}</tbody></table>{users.length === 0 && <p className="p-8 text-center text-sm text-slate-400">Belum ada role akun. Jalankan migrasi role di Neon.</p>}</div>}</div>
    </section></main>;
}
