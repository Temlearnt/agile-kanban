'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, MailCheck } from 'lucide-react';
import { LanguageToggle } from '../../../components/LanguageToggle';
import { FlowBoardIcon } from '../../../components/Logo';
import { useLanguage } from '../../../lib/i18n';
import { isNeonConfigured, neon } from '../../../lib/neon';

const COPY = {
  id: {
    title: 'Undangan proyek',
    processing: 'Memproses undangan…',
    signedInAs: (email: string) =>
      `Masuk sebagai ${email} untuk menerima undangan.`,
    prompt:
      'Masuk atau daftar dengan alamat email yang menerima undangan proyek ini.',
    ctaLogin: 'Masuk ke FlowBoard',
    ctaRetry: 'Coba masuk dengan email undangan',
    errNotConfigured: 'Layanan autentikasi belum dikonfigurasi.',
    errAccept: 'Undangan gagal diterima.',
    fallbackLoading: 'Memuat undangan…',
  },
  en: {
    title: 'Project invitation',
    processing: 'Processing invitation…',
    signedInAs: (email: string) =>
      `Signed in as ${email} to accept this invitation.`,
    prompt:
      'Sign in or create an account using the email address that received this invite.',
    ctaLogin: 'Sign in to FlowBoard',
    ctaRetry: 'Try signing in with invited email',
    errNotConfigured: 'Authentication service is not configured.',
    errAccept: 'Failed to accept invitation.',
    fallbackLoading: 'Loading invitation…',
  },
} as const;

function AcceptInvitationContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    let cancelled = false;
    const accept = async () => {
      if (!isNeonConfigured || !neon) {
        setError(t.errNotConfigured);
        setLoading(false);
        return;
      }
      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        setLoading(false);
        return;
      }
      setEmail(session.user.email || '');
      try {
        const response = await fetch('/api/invitations/accept', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
          },
          body: JSON.stringify({ token: params.token }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t.errAccept);
        if (!cancelled) {
          router.replace(`/board?project=${encodeURIComponent(result.projectKey)}`);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : t.errAccept);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void accept();
    return () => {
      cancelled = true;
    };
  }, [params.token, router, t.errAccept, t.errNotConfigured]);

  const loginUrl = `/login?next=${encodeURIComponent(`/invite/${params.token}`)}`;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] px-5 py-10 text-slate-900">
      <div className="mb-4 flex w-full max-w-md justify-end">
        <LanguageToggle lang={lang} onChange={setLang} />
      </div>

      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xs">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2.5">
          <FlowBoardIcon size={30} />
          <span className="font-display text-base font-semibold text-slate-900">
            flowboard
          </span>
        </Link>

        <span className="mx-auto mt-7 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <MailCheck className="h-6 w-6" />
        </span>

        <h1 className="mt-4 font-display text-xl font-semibold text-slate-900">
          {t.title}
        </h1>

        {loading ? (
          <p className="mt-3 inline-flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t.processing}</span>
          </p>
        ) : error ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {error}
          </p>
        ) : email ? (
          <p className="mt-3 text-sm text-slate-600">{t.signedInAs(email)}</p>
        ) : (
          <>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t.prompt}
            </p>
            <Link
              href={loginUrl}
              className="mt-5 inline-flex min-h-[40px] items-center rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {t.ctaLogin}
            </Link>
          </>
        )}

        {error && (
          <Link
            href={loginUrl}
            className="mt-5 inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            {t.ctaRetry}
          </Link>
        )}
      </section>
    </main>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F8F9FB] text-sm text-slate-500">
          Loading…
        </main>
      }
    >
      <AcceptInvitationContent />
    </Suspense>
  );
}
