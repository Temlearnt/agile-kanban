'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, LockKeyhole } from 'lucide-react';
import { neon } from '../../../lib/neon';
import { FlowBoardIcon } from '../../../components/Logo';

export default function InviteCallbackPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(() => neon ? '' : 'Neon belum dikonfigurasi.');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!neon) return;
    const client = neon;
    let active = true;
    const check = async () => {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token');
      if (token) {
        const next = params.get('next');
        if (next !== '/set-password') {
          router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
          return;
        }
        if (active) { setReady(true); setError(''); }
        return;
      }
      const code = params.get('code');
      if (code) {
        const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          if (active) setError('Tautan autentikasi tidak valid atau sudah kedaluwarsa. Minta tautan baru.');
          return;
        }
      }
      const { data: { session } } = await client.auth.getSession();
      if (active && session) {
        const next = params.get('next');
        if (next && next !== '/set-password' && next.startsWith('/') && !next.startsWith('//')) {
          router.replace(next);
          return;
        }
        setReady(true);
        setError('');
      } else if (active) {
        setError('Tautan autentikasi tidak valid atau sudah kedaluwarsa. Minta tautan baru.');
      }
    };
    void check();
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (active && session) { setReady(true); setError(''); }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [router]);

  const setAccountPassword = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (!neon) return;
    if (password.length < 8) { setError('Kata sandi minimal 8 karakter.'); return; }
    if (password !== confirmPassword) { setError('Konfirmasi kata sandi tidak sama.'); return; }
    setSaving(true);
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) { setError('Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.'); setSaving(false); return; }
    const betterAuth = neon.auth.getBetterAuthInstance() as unknown as {
      resetPassword: (input: { newPassword: string; token: string }) => Promise<{ error?: { message?: string } }>;
    };
    try {
      const result = await betterAuth.resetPassword({ newPassword: password, token });
      if (result.error) { setError(result.error.message || 'Kata sandi gagal diperbarui.'); setSaving(false); return; }
      router.replace('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kata sandi gagal diperbarui.');
      setSaving(false);
    }
  };

  return <main className="flex min-h-screen items-center justify-center bg-[#f6f7fb] px-5 py-10"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"><div className="flex items-center gap-2.5"><FlowBoardIcon size={30} /><b className="text-lg">flowboard</b></div><h1 className="mt-8 text-2xl font-bold text-[#202747]">Atur kata sandi</h1><p className="mt-2 text-sm leading-relaxed text-slate-500">Buat kata sandi untuk mengamankan akun FlowBoard Anda.</p>
    {ready ? <form onSubmit={setAccountPassword} className="mt-6 space-y-4"><label className="block text-xs font-semibold">Kata sandi baru<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /></label><label className="block text-xs font-semibold">Ulangi kata sandi<input required minLength={8} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /></label><button disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Simpan dan lanjutkan</button></form> : <div className="mt-6 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memeriksa undangan...</div>}
    {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}<p className="mt-5 flex items-center gap-2 text-[11px] text-slate-400"><LockKeyhole className="h-3.5 w-3.5" /> Tautan reset hanya berlaku selama masa berlaku Neon Auth.</p>
  </section></main>;
}
