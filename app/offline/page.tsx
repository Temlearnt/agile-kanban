export default function OfflinePage() {
  return <main className="grid min-h-screen place-items-center bg-[#f6f7fb] p-6 text-center"><section className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"><h1 className="text-xl font-bold text-slate-900">Anda sedang offline</h1><p className="mt-2 text-sm text-slate-600">Sambungkan kembali ke internet untuk memuat proyek. Data proyek tidak disimpan di cache offline.</p><a href="/dashboard" className="mt-5 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Coba lagi</a></section></main>;
}
