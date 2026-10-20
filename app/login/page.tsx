'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Logo } from '../../components/Logo';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Eye,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<'admin' | 'viewer'>('admin');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    // Inline validation
    if (!email.includes('@') || !email.includes('.')) {
      setErrorMessage('Masukkan format alamat email yang valid.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Kata sandi minimal harus 8 karakter.');
      return;
    }

    setIsLoading(true);

    try {
      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          throw new Error(error.message);
        }

        // Save session/role to localStorage for demo convenience
        localStorage.setItem('flowboard_role', selectedRole);
        localStorage.setItem('flowboard_user', JSON.stringify({
          id: data.user.id,
          name: data.user.email?.split('@')[0] || (selectedRole === 'admin' ? 'Rian Developer' : 'Budi Stakeholder'),
          email: data.user.email,
          role: selectedRole,
        }));
      } else {
        // Fallback for instant demo mode
        localStorage.setItem('flowboard_role', selectedRole);
        localStorage.setItem('flowboard_user', JSON.stringify({
          id: selectedRole === 'admin' ? 'usr-admin' : 'usr-viewer',
          name: selectedRole === 'admin' ? 'Rian Developer' : 'Budi Stakeholder',
          email: email,
          role: selectedRole,
        }));
      }

      setSuccessMessage(`Berhasil masuk sebagai ${selectedRole === 'admin' ? 'Admin' : 'Viewer'}! Mengalihkan ke papan...`);
      setTimeout(() => {
        router.push(`/board?role=${selectedRole}`);
      }, 700);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk. Periksa kembali email dan password.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickDemoLogin = (role: 'admin' | 'viewer') => {
    const defaultEmail = role === 'admin' ? 'admin@company.dev' : 'klien@company.com';
    setEmail(defaultEmail);
    setPassword('flowboard123');
    setSelectedRole(role);
    localStorage.setItem('flowboard_role', role);
    localStorage.setItem('flowboard_user', JSON.stringify({
      id: role === 'admin' ? 'usr-admin' : 'usr-viewer',
      name: role === 'admin' ? 'Rian Developer' : 'Budi Stakeholder',
      email: defaultEmail,
      role: role,
    }));
    router.push(`/board?role=${role}`);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 font-sans">
      {/* Left Column: Form */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-12 lg:p-16 max-w-xl mx-auto w-full">
        {/* Top Navbar Brand */}
        <div className="flex items-center justify-between">
          <Link href="/">
            <Logo showTagline={true} />
          </Link>
          <Link
            href="/"
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            ← Kembali ke Beranda
          </Link>
        </div>

        {/* Center Card */}
        <div className="my-8">
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Masuk ke FlowBoard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Pilih peran Anda dan akses papan proyek company profile dengan kendali alur kerja yang terstruktur.
            </p>
          </div>

          {/* Quick Demo Role Selector */}
          <div className="mb-6 p-3.5 rounded-xl border border-sky-100 dark:border-sky-900/50 bg-sky-50/70 dark:bg-sky-950/30">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300 block mb-2">
              Masuk Cepat Mode Demo:
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickDemoLogin('admin')}
                className="p-2.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 hover:bg-sky-100/50 dark:hover:bg-slate-800 transition-all text-left flex flex-col gap-0.5 shadow-xs"
              >
                <span className="text-xs font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Sebagai Admin
                </span>
                <span className="text-[10px] text-slate-500">Developer (Full Control)</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickDemoLogin('viewer')}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-left flex flex-col gap-0.5 shadow-xs"
              >
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> Sebagai Viewer
                </span>
                <span className="text-[10px] text-slate-500">Klien (Read-Only)</span>
              </button>
            </div>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Success Message */}
          {successMessage && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Standard Form */}
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            {/* Role Radio Pill */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                Peran Pengguna (Role)
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSelectedRole('admin')}
                  className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    selectedRole === 'admin'
                      ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Admin
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRole('viewer')}
                  className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    selectedRole === 'viewer'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> Viewer
                </button>
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kata Sandi
                </label>
                <button
                  type="button"
                  onClick={() => alert('Fitur pemulihan kata sandi dapat dikonfigurasi melalui email Magic Link Supabase.')}
                  className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Memproses...
                </>
              ) : (
                <>
                  Masuk Sekarang <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Invitation info */}
          <div className="mt-6 text-center text-xs text-slate-500">
            Belum punya akun?{' '}
            <button
              type="button"
              onClick={() => alert('Pendaftaran akun baru di FlowBoard dikelola melalui sistem undangan oleh Admin proyek demi keamanan.')}
              className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
            >
              Minta Undangan Akses
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-[11px] text-slate-400">
          © 2026 FlowBoard. Alur kerja yang terlihat, perubahan yang terkendali.
        </div>
      </div>

      {/* Right Column: Graphic & Quote (Desktop Only) */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 p-12 flex-col justify-between text-white relative overflow-hidden border-l border-slate-800">
        {/* Subtle grid background pattern */}
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
            backgroundSize: '24px 24px',
          }}
        />

        {/* Top badge */}
        <div className="relative z-10 flex items-center gap-2 text-xs text-sky-300 font-medium tracking-wide">
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
          SISTEM MANAJEMEN PROYEK COMPANY PROFILE
        </div>

        {/* Center Quote & Preview Illustration */}
        <div className="relative z-10 flex flex-col gap-6 max-w-md">
          {/* Mock Kanban card widget */}
          <div className="p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 shadow-2xl">
            <div className="flex items-center justify-between mb-3 text-xs text-sky-200">
              <span className="font-semibold">Kolom In Progress</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                WIP: 1/1 (Batas Ketat)
              </span>
            </div>
            <p className="font-semibold text-sm text-white mb-1">
              Implementasi Hero Section & Visual Branding
            </p>
            <p className="text-xs text-slate-300 line-clamp-2">
              Fokus tunggal developer: merampungkan kartu ini sebelum menarik tugas berikutnya.
            </p>
            <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
              <span>Checklist 2/4 selesai</span>
              <span className="text-emerald-400 font-medium">Dalam Target</span>
            </div>
          </div>

          <blockquote className="text-lg font-medium text-slate-200 leading-snug">
            &ldquo;Dengan batas WIP otomatis dan pemisahan hak akses Admin dan Viewer, proyek company profile kami selesai tepat waktu tanpa revisi berulang.&rdquo;
          </blockquote>

          <div className="text-xs text-slate-400">
            <p className="font-bold text-white">Putu S.</p>
            <p>Lead Engineer & Tech Consultant</p>
          </div>
        </div>

        {/* Bottom Tagline */}
        <div className="relative z-10 text-xs text-slate-500">
          FlowBoard · Next.js 16 · Tailwind CSS · Supabase
        </div>
      </div>
    </div>
  );
}
