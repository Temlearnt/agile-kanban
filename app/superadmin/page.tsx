'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  FolderKanban,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { useLanguage } from '../../lib/i18n';
import { neon } from '../../lib/neon';

type ManagedUser = {
  user_id: string;
  email: string;
  role: 'superadmin' | 'user';
  created_at: string;
};

const COPY = {
  id: {
    backWorkspace: 'Kembali ke workspace',
    badge: 'Superadmin',
    title: 'Pengguna aplikasi',
    subtitle:
      'Pantau akun terdaftar dan jumlah proyek aktif. Hak akses per proyek tetap dikelola dari keanggotaan proyek.',
    statUsers: 'Akun terdaftar',
    statProjects: 'Total proyek',
    tableTitle: 'Daftar akun',
    colEmail: 'Email',
    colJoined: 'Terdaftar',
    colRole: 'Role akun',
    empty: 'Belum ada akun terdaftar.',
    errNeon: 'Neon belum dikonfigurasi.',
    errLoad: 'Gagal memuat data sistem.',
  },
  en: {
    backWorkspace: 'Back to workspace',
    badge: 'Superadmin',
    title: 'Application users',
    subtitle:
      'Monitor registered accounts and total workspace projects. Project-level permissions are managed per project.',
    statUsers: 'Registered accounts',
    statProjects: 'Total projects',
    tableTitle: 'Account directory',
    colEmail: 'Email',
    colJoined: 'Registered',
    colRole: 'Account role',
    empty: 'No registered accounts yet.',
    errNeon: 'Neon is not configured.',
    errLoad: 'Failed to load system data.',
  },
} as const;

export default function SuperadminPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [projectCount, setProjectCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!neon) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch('/api/superadmin/users', {
        headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!active) return;
      if (!response.ok) setError(result.error || t.errLoad);
      else {
        setUsers(result.users);
        setProjectCount(result.projectCount);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router, t.errLoad, t.errNeon]);

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <FlowBoardIcon size={28} />
            <span className="font-display text-base font-semibold tracking-tight text-slate-900">
              flowboard
            </span>
          </Link>
          <span className="hidden text-slate-300 sm:inline">/</span>
          <span className="hidden items-center gap-1.5 text-xs font-semibold text-indigo-600 sm:inline-flex">
            <ShieldCheck className="h-4 w-4" />
            <span>{t.badge}</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <LanguageToggle lang={lang} onChange={setLang} />
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.backWorkspace}</span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {t.title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
          {t.subtitle}
        </p>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-2xl font-semibold tabular-nums text-slate-900">
                {users.length}
              </p>
              <p className="text-xs text-slate-500">{t.statUsers}</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <FolderKanban className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-2xl font-semibold tabular-nums text-slate-900">
                {projectCount}
              </p>
              <p className="text-xs text-slate-500">{t.statProjects}</p>
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
          >
            {error}
          </p>
        )}

        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {t.tableTitle}
            </h2>
          </div>

          {loading ? (
            <div className="flex justify-center p-10">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-[#F8F9FB] text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-semibold">{t.colEmail}</th>
                    <th className="px-6 py-3 font-semibold">{t.colJoined}</th>
                    <th className="px-6 py-3 font-semibold">{t.colRole}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((user) => (
                    <tr key={user.user_id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 text-sm font-medium text-slate-900">
                        {user.email}
                      </td>
                      <td className="px-6 py-3.5 font-mono tabular-nums text-slate-500">
                        {new Date(user.created_at).toLocaleDateString(locale)}
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={
                            user.role === 'superadmin'
                              ? 'font-semibold text-indigo-600'
                              : 'text-slate-600'
                          }
                        >
                          {user.role === 'superadmin' ? 'Superadmin' : 'User'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {users.length === 0 && (
                <p className="p-8 text-center text-xs text-slate-500">{t.empty}</p>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
