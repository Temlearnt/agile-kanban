'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, HardDrive, RefreshCw, WifiOff } from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { useLanguage } from '../../lib/i18n';
import {
  buildStarterLocalProject,
  getBrowserLocalProjects,
  listAllCachedAndLocalProjects,
  setConnectionMode,
  type LocalProjectRecord,
} from '../../lib/local-store';

export default function OfflinePage() {
  const { lang, setLang } = useLanguage();
  const router = useRouter();
  const [cachedProjects, setCachedProjects] = useState<LocalProjectRecord[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCachedProjects(listAllCachedAndLocalProjects());
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const openLocalWorkspace = () => {
    setConnectionMode('offline', { syncCloudSnapshotToLocal: true });
    const list = getBrowserLocalProjects();
    const first = list[0] || buildStarterLocalProject();
    router.push(`/board?local=1&project=${encodeURIComponent(first.project_key)}`);
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] p-6 text-center text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <div className="mb-4 flex w-full max-w-lg justify-end">
        <LanguageToggle lang={lang} onChange={setLang} />
      </div>

      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="mx-auto flex w-fit items-center gap-2">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold text-slate-900 dark:text-white">
            flowboard
          </span>
        </div>

        <div className="mx-auto mt-5 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
          <WifiOff className="h-5 w-5" />
        </div>

        <h1 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-white">
          {lang === 'id' ? 'Anda sedang offline' : 'You are offline'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {lang === 'id'
            ? 'Anda tetap dapat membuka papan yang tersimpan di cache perangkat atau bekerja penuh dalam Mode Lokal tanpa akun.'
            : 'You can still open cached boards on this device or keep working full-featured in Zero-Account Local Mode.'}
        </p>

        {cachedProjects.length > 0 && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Papan Tersedia Offline' : 'Available Offline Boards'}
            </p>
            <div className="mt-2.5 space-y-2">
              {cachedProjects.slice(0, 6).map((proj) => (
                <Link
                  key={proj.project_key}
                  href={`/board?project=${encodeURIComponent(proj.project_key)}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span>{proj.data?.theme?.icon || '⚡'}</span>
                    <span className="truncate">{proj.name || proj.project_key}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={openLocalWorkspace}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            <HardDrive className="h-4 w-4" />
            <span>{lang === 'id' ? 'Buka Mode Lokal Offline' : 'Open Local Offline Mode'}</span>
          </button>

          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Coba lagi' : 'Try again'}</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
