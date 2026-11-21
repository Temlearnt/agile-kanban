'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, MailCheck } from 'lucide-react';
import { FlowBoardIcon } from '../../../components/Logo';
import { isNeonConfigured, neon } from '../../../lib/neon';

function AcceptInvitationContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    let cancelled = false;
    const accept = async () => {
      if (!isNeonConfigured || !neon) { setError('Layanan login belum dikonfigurasi.'); setLoading(false); return; }
      const { data: { session } } = await neon.auth.getSession();
      if (!session) { setLoading(false); return; }
      setEmail(session.user.email || '');
      try {
        const response = await fetch('/api/invitations/accept', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
          body: JSON.stringify({ token: params.token }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Undangan gagal diterima.');
        if (!cancelled) router.replace(`/board?project=${encodeURIComponent(result.projectKey)}`);
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Undangan gagal diterima.'); }
      finally { if (!cancelled) setLoading(false); }
    };
    void accept();
    return () => { cancelled = true; };
  }, [params.token, router]);

  const loginUrl = `/login?next=${encodeURIComponent(`/invite/${params.token}`)}`;
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f7fb] px-5 text-slate-900"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
    <Link href="/" className="mx-auto flex w-fit items-center gap-2"><FlowBoardIcon size={30} /><span className="font-semibold">flowboard</span></Link>
    <span className="mx-auto mt-7 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><MailCheck className="h-6 w-6" /></span>
    <h1 className="mt-4 text-xl font-bold">Undangan proyek</h1>
    {loading ? <p className="mt-3 inline-flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Memproses undangan…</p>
      : error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>
        : email ? <p className="mt-3 text-sm text-slate-600">Masuk sebagai {email} untuk menerima undangan.</p>
          : <><p className="mt-3 text-sm text-slate-600">Masuk atau daftar dengan alamat email yang menerima undangan.</p><Link href={loginUrl} className="mt-5 inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Masuk ke FlowBoard</Link></>}
    {error && <Link href={loginUrl} className="mt-5 inline-flex rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">Coba masuk dengan email undangan</Link>}
  </section></main>;
}

export default function AcceptInvitationPage() {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-[#f6f7fb] text-sm text-slate-500">Memuat undangan…</main>}><AcceptInvitationContent /></Suspense>;
}
