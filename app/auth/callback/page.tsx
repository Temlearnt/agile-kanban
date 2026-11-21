'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, LockKeyhole } from 'lucide-react';
import { LanguageToggle } from '../../../components/LanguageToggle';
import { FlowBoardIcon } from '../../../components/Logo';
import { useLanguage } from '../../../lib/i18n';
import { neon } from '../../../lib/neon';

const COPY = {
  id: {
    title: 'Atur kata sandi',
    subtitle: 'Buat kata sandi untuk mengamankan akun FlowBoard Anda.',
    newPassword: 'Kata sandi baru',
    confirmPassword: 'Ulangi kata sandi',
    save: 'Simpan dan lanjutkan',
    checking: 'Memeriksa tautan…',
    note: 'Tautan reset hanya berlaku selama masa berlaku Neon Auth.',
    errNeon: 'Neon belum dikonfigurasi.',
    errInvalidLink:
      'Tautan autentikasi tidak valid atau sudah kedaluwarsa. Minta tautan baru.',
    errMinLength: 'Kata sandi minimal 8 karakter.',
    errMismatch: 'Konfirmasi kata sandi tidak sama.',
    errInvalidReset:
      'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.',
    errSaveFail: 'Kata sandi gagal diperbarui.',
  },
  en: {
    title: 'Set your password',
    subtitle: 'Create a password to secure your FlowBoard account.',
    newPassword: 'New password',
    confirmPassword: 'Confirm password',
    save: 'Save and continue',
    checking: 'Verifying invitation…',
    note: 'Password reset links are valid only during the Neon Auth expiry window.',
    errNeon: 'Neon is not configured.',
    errInvalidLink:
      'Authentication link is invalid or expired. Request a new link.',
    errMinLength: 'Password must be at least 8 characters.',
    errMismatch: 'Password confirmation does not match.',
    errInvalidReset: 'Password reset link is invalid or expired.',
    errSaveFail: 'Failed to update password.',
  },
} as const;

export default function InviteCallbackPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];

  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(() => (neon ? '' : t.errNeon));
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
          router.replace(
            next && next.startsWith('/') && !next.startsWith('//')
              ? next
              : '/dashboard'
          );
          return;
        }
        if (active) {
          setReady(true);
          setError('');
        }
        return;
      }
      const code = params.get('code');
      if (code) {
        const { error: exchangeError } =
          await client.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          if (active) setError(t.errInvalidLink);
          return;
        }
      }
      const {
        data: { session },
      } = await client.auth.getSession();
      if (active && session) {
        const next = params.get('next');
        if (
          next &&
          next !== '/set-password' &&
          next.startsWith('/') &&
          !next.startsWith('//')
        ) {
          router.replace(next);
          return;
        }
        setReady(true);
        setError('');
      } else if (active) {
        setError(t.errInvalidLink);
      }
    };
    void check();
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (active && session) {
        setReady(true);
        setError('');
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router, t.errInvalidLink]);

  const setAccountPassword = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!neon) return;
    if (password.length < 8) {
      setError(t.errMinLength);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.errMismatch);
      return;
    }
    setSaving(true);
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setError(t.errInvalidReset);
      setSaving(false);
      return;
    }
    const betterAuth = neon.auth.getBetterAuthInstance() as unknown as {
      resetPassword: (input: {
        newPassword: string;
        token: string;
      }) => Promise<{ error?: { message?: string } }>;
    };
    try {
      const result = await betterAuth.resetPassword({
        newPassword: password,
        token,
      });
      if (result.error) {
        setError(result.error.message || t.errSaveFail);
        setSaving(false);
        return;
      }
      router.replace('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSaveFail);
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] px-5 py-10 text-slate-900">
      <div className="mb-4 flex w-full max-w-md justify-end">
        <LanguageToggle lang={lang} onChange={setLang} />
      </div>

      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
        <div className="flex items-center gap-2.5">
          <FlowBoardIcon size={30} />
          <span className="font-display text-lg font-semibold text-slate-900">
            flowboard
          </span>
        </div>

        <h1 className="mt-7 font-display text-2xl font-semibold text-slate-900">
          {t.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          {t.subtitle}
        </p>

        {ready ? (
          <form onSubmit={setAccountPassword} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              {t.newPassword}
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              {t.confirmPassword}
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{t.save}</span>
            </button>
          </form>
        ) : (
          <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t.checking}</span>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {error}
          </p>
        )}

        <p className="mt-5 flex items-center gap-2 text-xs text-slate-400">
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" />
          <span>{t.note}</span>
        </p>
      </section>
    </main>
  );
}
