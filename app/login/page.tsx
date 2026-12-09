'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { useHydratedReducedMotion } from '../../hooks/useHydratedReducedMotion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  HardDrive,
  Loader2,
  LockKeyhole,
  Mail,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { ThemeToggle } from '../../components/ThemeToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { useLanguage } from '../../lib/i18n';
import { getBrowserLocalProjects, setConnectionMode } from '../../lib/local-store';
import { isNeonConfigured, neon } from '../../lib/neon';

const COPY = {
  id: {
    backHome: 'Beranda',
    sideTitle: 'Satu papan proyek untuk tim web dan editor kode lokal.',
    sideSubtitle:
      'Masuk untuk mengelola backlog Kanban, membagi akses peran, atau menerima undangan proyek dari rekan tim Anda.',
    sidePoints: [
      'Akses proyek dipisahkan per akun dan peran anggota',
      'Tarik snapshot tugas ke VS Code tanpa mengunggah source code',
      'Riwayat revisi dan perubahan status tersimpan otomatis',
    ],
    cliCaption: 'Alur terminal lokal setelah masuk:',
    sideFooter: '© 2026 FlowBoard · Ruang kerja backlog proyek',
    tabSignin: 'Masuk',
    tabSignup: 'Daftar',
    titleSignin: 'Masuk ke akun Anda',
    titleSignup: 'Buat akun FlowBoard',
    descSignin: 'Gunakan email dan kata sandi yang terdaftar pada proyek Anda.',
    descSignup: 'Daftarkan email untuk membuat proyek baru atau menerima undangan.',
    neonMissing:
      'Neon belum dikonfigurasi. Atur NEXT_PUBLIC_NEON_URL pada environment aplikasi.',
    emailLabel: 'Alamat email',
    emailPlaceholder: 'nama@perusahaan.com',
    passwordLabel: 'Kata sandi',
    passwordPlaceholder: 'Minimal 8 karakter',
    confirmLabel: 'Konfirmasi kata sandi',
    confirmPlaceholder: 'Ulangi kata sandi Anda',
    showPassword: 'Tampilkan kata sandi',
    hidePassword: 'Sembunyikan kata sandi',
    forgotPassword: 'Lupa kata sandi?',
    submitSignin: 'Masuk ke Workspace',
    submitSignup: 'Buat Akun',
    switchToSignupPrompt: 'Belum punya akun?',
    switchToSignupLink: 'Daftar di sini',
    switchToSigninPrompt: 'Sudah punya akun?',
    switchToSigninLink: 'Masuk di sini',
    inviteHint:
      'Sudah menerima tautan undangan lewat email? Buka tautan tersebut terlebih dahulu untuk mengatur kata sandi, lalu masuk dengan email yang sama.',
    errPasswordMin: 'Kata sandi minimal 8 karakter.',
    errPasswordMismatch: 'Konfirmasi kata sandi tidak sama.',
    errRoleSave: 'Role akun gagal disimpan.',
    errSignupFail: 'Pendaftaran gagal. Silakan coba lagi.',
    errSigninFail: 'Autentikasi gagal. Periksa email dan kata sandi Anda.',
    errResetNeedEmail: 'Masukkan alamat email terlebih dahulu untuk menerima tautan pemulihan.',
    msgSignupVerify:
      'Pendaftaran berhasil. Periksa kotak masuk email Anda untuk memverifikasi akun sebelum masuk.',
    msgResetSent:
      'Tautan pemulihan kata sandi dikirim jika alamat email tersebut terdaftar.',
    privacyNote: 'Autentikasi terenkripsi via Neon Managed Better Auth',
    localTitle: 'Atau pakai langsung tanpa akun (Mode Lokal / Offline)',
    localDesc:
      'Semua papan Kanban, catatan Markdown, label, dan backup JSON harian disimpan aman di perangkat ini atau dibagikan lewat WiFi lokal.',
    localCta: 'Mulai Lokal Tanpa Akun',
  },
  en: {
    backHome: 'Home',
    sideTitle: 'One project board linking your team and local code editor.',
    sideSubtitle:
      'Sign in to manage Kanban backlogs, assign role-based permissions, or accept an email invitation from your team.',
    sidePoints: [
      'Project data isolated per account and member role',
      'Pull task snapshots to VS Code without uploading source code',
      'Automatic revision checks and item change history',
    ],
    cliCaption: 'Local terminal workflow after signing in:',
    sideFooter: '© 2026 FlowBoard · Project backlog workspace',
    tabSignin: 'Sign in',
    tabSignup: 'Sign up',
    titleSignin: 'Sign in to your account',
    titleSignup: 'Create a FlowBoard account',
    descSignin: 'Use the email and password registered for your projects.',
    descSignup: 'Register with your email to start a project or accept an invite.',
    neonMissing:
      'Neon is not configured. Set NEXT_PUBLIC_NEON_URL in the application environment.',
    emailLabel: 'Email address',
    emailPlaceholder: 'you@company.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 8 characters',
    confirmLabel: 'Confirm password',
    confirmPlaceholder: 'Re-enter your password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    forgotPassword: 'Forgot password?',
    submitSignin: 'Sign in to Workspace',
    submitSignup: 'Create Account',
    switchToSignupPrompt: "Don't have an account?",
    switchToSignupLink: 'Sign up',
    switchToSigninPrompt: 'Already have an account?',
    switchToSigninLink: 'Sign in',
    inviteHint:
      'Received a project invite via email? Open the invitation link first to set your password, then sign in using that same email address.',
    errPasswordMin: 'Password must be at least 8 characters.',
    errPasswordMismatch: 'Password confirmation does not match.',
    errRoleSave: 'Failed to initialize account role.',
    errSignupFail: 'Sign up failed. Please try again.',
    errSigninFail: 'Authentication failed. Check your email and password.',
    errResetNeedEmail: 'Enter your email address to receive a password recovery link.',
    msgSignupVerify:
      'Account created. Check your email inbox to verify your address before signing in.',
    msgResetSent:
      'A password recovery link has been sent if that email is registered.',
    privacyNote: 'Encrypted authentication via Neon Managed Better Auth',
    localTitle: 'Or start immediately without an account (Local / Offline Mode)',
    localDesc:
      'All Kanban boards, Markdown notes, labels, and daily JSON backups stay stored directly on this device or shared via local WiFi.',
    localCta: 'Start Local Without Account',
  },
} as const;

export default function LoginPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const prefersReducedMotion = useHydratedReducedMotion();
  const t = COPY[lang];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const nextPath = () => {
    const value = new URLSearchParams(window.location.search).get('next') || '/dashboard';
    if (!value.startsWith('/') || value.startsWith('//')) return '/dashboard';
    try {
      const parsed = new URL(value, window.location.origin);
      parsed.searchParams.delete('local');
      const query = parsed.searchParams.toString();
      return `${parsed.pathname}${query ? `?${query}` : ''}`;
    } catch {
      return value;
    }
  };

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setError('');
    setSuccess('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!isNeonConfigured || !neon) {
      setError(t.neonMissing);
      return;
    }
    if (password.length < 8) {
      setError(t.errPasswordMin);
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError(t.errPasswordMismatch);
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await neon.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`,
          },
        });
        if (authError) throw authError;
        if (data.session) {
          const roleResponse = await fetch('/api/account/role', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
            },
            body: JSON.stringify({}),
          });
          if (!roleResponse.ok) {
            throw new Error((await roleResponse.json()).error || t.errRoleSave);
          }
          setConnectionMode('online');
          router.replace(nextPath());
        } else {
          setSuccess(t.msgSignupVerify);
        }
      } else {
        const { error: authError } = await neon.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        localStorage.removeItem('flowboard.pendingRole');
        const roleResponse = await fetch('/api/account/role', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
          },
          body: JSON.stringify({}),
        });
        if (!roleResponse.ok) {
          throw new Error((await roleResponse.json()).error || t.errRoleSave);
        }
        setConnectionMode('online');
        router.replace(nextPath());
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : mode === 'signup'
            ? t.errSignupFail
            : t.errSigninFail
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!neon || !email) {
      setError(t.errResetNeedEmail);
      return;
    }
    setError('');
    setSuccess('');
    const { error: resetError } = await neon.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/set-password`,
    });
    if (resetError) {
      setError(resetError.message);
    } else {
      setSuccess(t.msgResetSent);
    }
  };

  return (
    <main className="min-h-screen grid lg:grid-cols-[44%_56%] bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      {/* Left Architectural Context Panel */}
      <aside className="hidden lg:flex min-h-screen flex-col justify-between bg-slate-900 p-12 text-slate-100 xl:p-14 dark:border-r dark:border-slate-800 dark:bg-[#060911]">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <FlowBoardIcon size={30} />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              flowboard
            </span>
          </Link>
        </div>

        <div className="my-auto max-w-md py-10">
          <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-white xl:text-4xl text-balance">
            {t.sideTitle}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            {t.sideSubtitle}
          </p>

          <ul className="mt-8 space-y-3 border-t border-slate-800 pt-6">
            {t.sidePoints.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-200"
              >
                <Check className="mt-1 h-4 w-4 shrink-0 text-indigo-400" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
            <p className="text-xs text-slate-400">{t.cliCaption}</p>
            <pre className="mt-2 font-mono text-xs leading-relaxed text-indigo-300">
              {`flowboard login\nflowboard link <project-key>\nflowboard pull`}
            </pre>
          </div>
        </div>

        <div className="text-xs text-slate-500">{t.sideFooter}</div>
      </aside>

      {/* Right Auth Form Column */}
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14">
        {/* Clean Top Utility Row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.backHome}</span>
            </Link>
            <span className="lg:hidden inline-flex items-center gap-2">
              <FlowBoardIcon size={24} />
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                flowboard
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} compact />
            <ThemeToggle lang={lang} />
            <LanguageToggle lang={lang} onChange={setLang} />
          </div>
        </div>

        {/* Centered Form Card with 3D Mode Transition */}
        <div className="perspective-container mx-auto my-auto w-full max-w-[440px] py-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-[#111827]">
            {/* Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label={mode === 'signin' ? t.tabSignin : t.tabSignup}
              className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-[#F8F9FB] p-1 dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  mode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {t.tabSignin}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {t.tabSignup}
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${mode}-${lang}`}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, rotateY: mode === 'signup' ? 8 : -8, scale: 0.98 }
                }
                animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, rotateY: mode === 'signup' ? -8 : 8, scale: 0.98 }
                }
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="backface-hidden mt-6"
              >
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {mode === 'signup' ? t.titleSignup : t.titleSignin}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {mode === 'signup' ? t.descSignup : t.descSignin}
                </p>

                {!isNeonConfigured && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                    {t.neonMissing}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {success && (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{success}</span>
                  </div>
                )}

                <form onSubmit={submit} className="mt-6 space-y-4">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.emailLabel}
                    <span className="relative mt-1.5 block">
                      <input
                        required
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t.emailPlaceholder}
                        className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm font-normal text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/50"
                      />
                      <Mail className="pointer-events-none absolute right-3.5 top-3 h-4 w-4 text-slate-400" />
                    </span>
                  </label>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-password"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {t.passwordLabel}
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={handleResetPassword}
                          className="text-xs font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded dark:text-indigo-400"
                        >
                          {t.forgotPassword}
                        </button>
                      )}
                    </div>
                    <span className="relative mt-1.5 block">
                      <input
                        id="auth-password"
                        required
                        minLength={8}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t.passwordPlaceholder}
                        className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm font-normal text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? t.hidePassword : t.showPassword}
                        className="absolute right-2.5 top-2 rounded-md p-1 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:hover:text-slate-200"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </span>
                  </div>

                  {mode === 'signup' && (
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.confirmLabel}
                      <input
                        required
                        minLength={8}
                        autoComplete="new-password"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={t.confirmPlaceholder}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/50"
                      />
                    </label>
                  )}

                  <button
                    disabled={loading || !isNeonConfigured}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>{mode === 'signup' ? t.submitSignup : t.submitSignin}</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                {mode === 'signup' && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span>{t.inviteHint}</span>
                  </div>
                )}

                <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'signup' ? t.switchToSigninPrompt : t.switchToSignupPrompt}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
                    className="font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded dark:text-indigo-400"
                  >
                    {mode === 'signup' ? t.switchToSigninLink : t.switchToSignupLink}
                  </button>
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                <HardDrive className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.localTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t.localDesc}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setConnectionMode('offline', { syncCloudSnapshotToLocal: true });
                    const projects = getBrowserLocalProjects();
                    const firstKey = projects[0]?.project_key || 'local-workspace';
                    router.push(`/board?project=${encodeURIComponent(firstKey)}&local=1`);
                  }}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>{t.localCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <LockKeyhole className="h-3.5 w-3.5 text-slate-400" />
            <span>{t.privacyNote}</span>
          </p>
        </div>
      </section>
    </main>
  );
}
