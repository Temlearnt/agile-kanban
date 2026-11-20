'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { FlowBoardIcon } from '../../components/Logo';
import { isNeonConfigured, neon } from '../../lib/neon';
import type { SelfSelectableRole } from '../../lib/account-role';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [signupRole, setSignupRole] = useState<SelfSelectableRole>('admin');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const previewColumns = [
    { name: 'Rencana', color: 'bg-indigo-300', cards: ['Susun halaman beranda', 'Tulis konten layanan'] },
    { name: 'Dikerjakan', color: 'bg-violet-300', cards: ['Integrasi formulir kontak', 'Optimalkan tampilan mobile'] },
    { name: 'Selesai', color: 'bg-emerald-300', cards: ['Buat struktur navigasi', 'Pilih palet warna brand'] },
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (!isNeonConfigured || !neon) { setError('Neon belum dikonfigurasi. Atur NEXT_PUBLIC_NEON_URL pada environment website.'); return; }
    if (password.length < 8) { setError('Kata sandi minimal 8 karakter.'); return; }
    if (mode === 'signup' && password !== confirmPassword) { setError('Konfirmasi kata sandi tidak sama.'); return; }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await neon.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
        });
        if (authError) throw authError;
        if (data.session) {
          const roleResponse = await fetch('/api/account/role', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
            body: JSON.stringify({ role: signupRole }),
          });
          if (!roleResponse.ok) throw new Error((await roleResponse.json()).error || 'Role akun gagal disimpan.');
          router.replace('/dashboard');
        } else {
          localStorage.setItem('flowboard.pendingRole', JSON.stringify({ email: email.trim().toLowerCase(), role: signupRole }));
          setSuccess('Pendaftaran berhasil. Periksa email Anda untuk memverifikasi akun sebelum masuk.');
        }
      } else {
        const { error: authError } = await neon.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        const pendingRole = localStorage.getItem('flowboard.pendingRole');
        if (pendingRole) {
          try {
            const pending = JSON.parse(pendingRole) as { email?: string; role?: SelfSelectableRole };
            if (pending.email === email.trim().toLowerCase() && (pending.role === 'admin' || pending.role === 'developer' || pending.role === 'viewer')) {

              const roleResponse = await fetch('/api/account/role', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
                body: JSON.stringify({ role: pending.role }),
              });
              if (!roleResponse.ok) throw new Error((await roleResponse.json()).error || 'Role akun gagal disimpan.');
              localStorage.removeItem('flowboard.pendingRole');
            }
          } catch (cause) {
            if (cause instanceof Error) throw cause;
            localStorage.removeItem('flowboard.pendingRole');
          }
        }
        router.replace('/dashboard');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mode === 'signup' ? 'Pendaftaran gagal.' : 'Autentikasi gagal. Periksa email dan kata sandi.');
    } finally { setLoading(false); }
  };

  return (
    <main className="min-h-screen grid lg:grid-cols-[43%_57%] bg-white text-slate-900">
      <aside className="hidden lg:flex min-h-screen flex-col p-10 xl:p-14 text-white bg-[#171b3a] relative overflow-hidden">
        <div className="absolute -right-40 top-32 h-96 w-96 rounded-full bg-indigo-500/10 blur-3xl" />
        <Link href="/" className="relative inline-flex items-center gap-3 w-fit">
          <FlowBoardIcon size={36} />
          <span className="text-xl font-semibold tracking-tight">flowboard</span>
        </Link>
        <div className="relative mt-20 xl:mt-24 max-w-xl">
          <span className="inline-flex rounded-md bg-indigo-500/15 text-indigo-200 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider">Satu papan. Satu arah.</span>
          <h2 className="mt-6 text-4xl xl:text-[46px] font-medium leading-[1.15] tracking-tight">Kerja lebih selaras. Progres lebih jelas.</h2>
          <p className="mt-5 text-sm leading-relaxed text-slate-300">Atur backlog proyek dari web, lalu sinkronkan dengan folder kode lokal lewat terminal.</p>
        </div>
        <div className="relative mt-10 rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <div><p className="text-sm font-semibold">Company Profile</p><p className="text-[11px] text-slate-400 mt-1">Contoh backlog proyek</p></div>
            <span className="rounded-lg bg-indigo-400/15 px-2.5 py-1.5 text-[10px] font-semibold text-indigo-200">Kanban</span>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {previewColumns.map((column) => <div key={column.name}>
              <div className="flex items-center justify-between text-[10px] text-slate-300"><span>{column.name}</span><span>{column.cards.length}</span></div>
              <div className={`mt-2 h-1 rounded-full ${column.color}`} />
              <div className="mt-3 flex min-h-20 flex-col gap-1.5">
                {column.cards.map((card) => <div key={card} className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-2 text-[9px] leading-snug text-slate-200 shadow-sm">{card}</div>)}
              </div>
            </div>)}
          </div>
          <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-300"><LockKeyhole className="w-3.5 h-3.5 text-indigo-300" /> Backlog tersimpan di akun Anda</div>
        </div>
        <div className="relative mt-auto pt-10 text-[11px] text-slate-500">© 2026 FlowBoard · Ruang kerja untuk proyek Anda</div>
      </aside>

      <section className="min-h-screen flex flex-col px-5 sm:px-10 lg:px-16 xl:px-24 py-6 sm:py-9">
        <div className="flex items-center justify-between lg:justify-end text-xs text-slate-500">
          <Link href="/" className="lg:hidden inline-flex items-center gap-2"><FlowBoardIcon size={27} /><span className="font-semibold text-slate-800">flowboard</span></Link>
          <span className="text-right">Kelola proyek Anda di satu tempat.</span>
        </div>

        <div className="w-full max-w-[560px] mx-auto my-auto py-10">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">{mode === 'signup' ? 'Mulai bersama FlowBoard' : 'Selamat datang kembali'}</p>
          <h1 className="mt-3 text-3xl sm:text-[38px] font-bold tracking-tight text-slate-900">{mode === 'signup' ? 'Buat akun Anda.' : 'Lanjutkan alur Anda.'}</h1>
          <p className="mt-2 text-sm text-slate-500">{mode === 'signup' ? 'Daftar dengan email untuk mulai membuat dan mengelola proyek.' : 'Masuk untuk melihat progres dan proyek yang dibagikan kepada Anda.'}</p>

          {!isNeonConfigured && <div className="mt-5 p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">Neon belum dikonfigurasi. Atur <code>NEXT_PUBLIC_NEON_URL</code> di environment website.</div>}
          {error && <div className="mt-5 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
          {success && <div className="mt-5 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{success}</div>}

          <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
            <label className="text-xs font-semibold text-slate-800">Email
              <span className="relative block mt-2"><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@perusahaan.com" className="w-full pl-4 pr-11 py-3 rounded-lg border border-slate-200 bg-white text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /><Mail className="absolute right-4 top-3.5 w-4 h-4 text-slate-400" /></span>
            </label>
            <label className="text-xs font-semibold text-slate-800">Kata sandi
              <span className="relative block mt-2"><input required autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Masukkan kata sandi" className="w-full pl-4 pr-11 py-3 rounded-lg border border-slate-200 bg-white text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 p-0.5 text-slate-400" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></span>
            </label>
            {mode === 'signup' && <label className="text-xs font-semibold text-slate-800">Konfirmasi kata sandi
              <input required minLength={8} autoComplete="new-password" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ulangi kata sandi" className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
            </label>}
            {mode === 'signup' && <label className="text-xs font-semibold text-slate-800">Peran akun
              <select value={signupRole} onChange={(event) => setSignupRole(event.target.value as SelfSelectableRole)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100">
                <option value="admin">Admin — mengelola proyek sendiri</option>
                <option value="developer">Developer — mengerjakan proyek yang dibagikan</option>
                <option value="viewer">Viewer — melihat proyek yang dibagikan</option>
              </select>
            </label>}
            {mode === 'signin' && <div className="flex items-center justify-between text-[11px] text-slate-500"><label className="flex items-center gap-2"><input type="checkbox" className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> Ingat saya</label><button type="button" onClick={async () => {
              if (!neon || !email) { setError('Masukkan email untuk menerima tautan pemulihan.'); return; }
              const { error: resetError } = await neon.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/set-password` });
              setError(resetError?.message || ''); setSuccess(resetError ? '' : 'Tautan pemulihan dikirim jika email terdaftar.');
            }} className="font-semibold text-indigo-600 hover:underline">Lupa kata sandi?</button></div>
            }
            <button disabled={loading || !isNeonConfigured} className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm py-3.5 transition disabled:opacity-50">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>{mode === 'signup' ? 'Buat akun' : 'Masuk'}<ArrowRight className="w-4 h-4" /></>}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            {mode === 'signup' ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
            <button type="button" onClick={() => {
              setMode(mode === 'signup' ? 'signin' : 'signup');
              setError('');
              setSuccess('');
            }} className="font-semibold text-indigo-600 hover:underline">
              {mode === 'signup' ? 'Masuk' : 'Daftar'}
            </button>
          </p>
          {mode === 'signup' && <div className="mt-4 rounded-xl bg-indigo-50 px-4 py-3.5 flex items-start gap-3 text-[11px] leading-relaxed text-indigo-800"><LockKeyhole className="w-4 h-4 shrink-0 text-indigo-500 mt-0.5" /><span>Sudah diundang lewat email? Buka tautan undangan untuk membuat kata sandi. Setelah itu, masuk dengan email yang menerima undangan. Verifikasi email mungkin diperlukan.</span></div>}
        </div>
        <div className="hidden lg:flex justify-between text-[10px] text-slate-400"><span>Kebijakan privasi</span><span>FlowBoard · Backlog proyek Anda</span></div>
      </section>
    </main>
  );
}
