'use client';

import Link from 'next/link';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { useLanguage } from '../../lib/i18n';

export default function OfflinePage() {
  const { lang, setLang } = useLanguage();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] p-6 text-center text-slate-900">
      <div className="mb-4 flex w-full max-w-md justify-end">
        <LanguageToggle lang={lang} onChange={setLang} />
      </div>

      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
        <div className="mx-auto flex w-fit items-center gap-2">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold text-slate-900">
            flowboard
          </span>
        </div>
        <h1 className="mt-6 font-display text-xl font-semibold text-slate-900">
          {lang === 'id' ? 'Anda sedang offline' : 'You are offline'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {lang === 'id'
            ? 'Sambungkan kembali ke internet untuk memuat proyek. Data proyek tidak disimpan di cache offline.'
            : 'Reconnect to the internet to load your projects. Project data is not stored in offline cache.'}
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex min-h-[40px] items-center rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
        >
          {lang === 'id' ? 'Coba lagi' : 'Try again'}
        </Link>
      </section>
    </main>
  );
}
