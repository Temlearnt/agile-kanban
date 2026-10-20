import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Code2, Layers3, MessageSquare, MoveRight, ShieldCheck, Sparkles, TimerReset, Workflow } from 'lucide-react';
import { FlowBoardIcon } from '../components/Logo';

const steps = [
  ['01', 'Buat proyek', 'Beri nama proyek dan mulai dengan alur kerja yang siap dipakai.'],
  ['02', 'Susun backlog', 'Tambahkan tugas, kategori, prioritas, dan batas waktu.'],
  ['03', 'Kerjakan bersama AI', 'Tarik snapshot ke folder kode lewat CLI, lalu lanjutkan di VS Code.'],
];

const columns = [
  { name: 'Rencana', color: 'bg-indigo-300' },
  { name: 'Dikerjakan', color: 'bg-violet-400' },
  { name: 'Review', color: 'bg-amber-300' },
  { name: 'Selesai', color: 'bg-emerald-400' },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5"><FlowBoardIcon size={30} /><span className="font-semibold tracking-tight">flowboard</span></Link>
          <nav className="hidden items-center gap-7 text-[11px] text-slate-500 md:flex">
            <a href="#fitur" className="hover:text-indigo-600">Fitur</a><a href="#cara-kerja" className="hover:text-indigo-600">Cara kerja</a><a href="#untuk-tim" className="hover:text-indigo-600">Untuk tim</a><a href="#faq" className="hover:text-indigo-600">FAQ</a>
          </nav>
          <div className="flex items-center gap-3 text-[11px] font-semibold"><Link href="/login" className="px-2 py-2 text-slate-700 hover:text-indigo-600">Masuk</Link><Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2.5 text-white shadow-sm hover:bg-indigo-700">Masuk via email <ArrowRight className="h-3.5 w-3.5" /></Link></div>
        </div>
      </header>

      <section className="overflow-hidden bg-[linear-gradient(180deg,#fff_0%,#f7f6ff_100%)] px-5 pb-14 pt-14 sm:px-8 sm:pt-20">
        <div className="mx-auto max-w-[1120px] text-center">
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-[#202747] sm:text-5xl lg:text-[58px]">Bukan sekadar tugas.<br />Ini alur kerja proyek Anda.</h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-500">Dari ide hingga selesai, FlowBoard menyatukan backlog proyek dan folder kode Anda dalam satu alur yang jelas.</p>
          <div className="mt-6 flex justify-center gap-3"><Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-[11px] font-semibold text-white shadow-md shadow-indigo-200 hover:bg-indigo-700"><span className="text-sm">+</span> Masuk ke FlowBoard</Link><Link href="/login" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-700">Masuk via email <ArrowUpRight className="h-3.5 w-3.5" /></Link></div>
          <p className="mt-3 text-[9px] text-slate-400">Gratis untuk memulai <span className="mx-1.5">·</span> Data proyek terpisah per akun</p>

          <div className="mx-auto mt-10 max-w-[1060px] rounded-2xl border border-indigo-100/80 bg-white p-4 text-left shadow-[0_24px_70px_-34px_rgba(79,70,229,.36)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Layers3 className="h-3.5 w-3.5" /></span><div><p className="text-[11px] font-semibold text-slate-800">Workspace proyek</p><p className="text-[9px] text-slate-400">Tampilan board Anda setelah masuk</p></div></div>
              <div className="flex items-center gap-2"><span className="rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-semibold text-indigo-600">Papan Kanban</span><span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700">Akun privat</span></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {columns.map((column) => <div key={column.name} className="min-h-[126px] rounded-xl bg-[#f7f8fc] p-3">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600"><span className="flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${column.color}`} />{column.name}</span><span className="text-slate-400">0</span></div>
                <div className="mt-3 flex h-[78px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-center text-[9px] text-slate-400">Backlog Anda muncul di sini</div>
              </div>)}
            </div>
            <p className="mt-3 text-[9px] text-slate-400">Contoh alur papan — kartu berasal dari proyek Anda.</p>
          </div>
        </div>
      </section>

      <div className="border-y border-slate-100 bg-white"><div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-5 text-[10px] font-medium text-slate-400 sm:px-8"><span className="text-[9px] uppercase tracking-wider text-slate-400">Dibuat untuk alur kerja yang selaras</span><span className="flex items-center gap-2"><Code2 className="h-3.5 w-3.5" /> Developer</span><span className="flex items-center gap-2"><Layers3 className="h-3.5 w-3.5" /> Tim kreatif</span><span className="flex items-center gap-2"><ArrowUpRight className="h-3.5 w-3.5" /> Startup</span><span className="flex items-center gap-2"><Workflow className="h-3.5 w-3.5" /> Agensi digital</span></div></div>

      <section id="fitur" className="px-5 py-16 sm:px-8 sm:py-20"><div className="mx-auto max-w-[1040px]">
        <p className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Lebih sedikit kebingungan</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#202747] sm:text-3xl">Semua orang tahu langkah berikutnya.</h2><p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-500">Pekerjaan, progres, dan catatan proyek berada di tempat yang sama.</p>
        <div className="mt-7 grid gap-4 md:grid-cols-3">{[
          [Layers3, 'Lihat gambaran besarnya', 'Susun pekerjaan di kolom yang jelas. Ketahui apa yang direncanakan, dikerjakan, dan sudah selesai.'],
          [TimerReset, 'Fokus pada satu alur', 'Atur batas WIP agar pekerjaan aktif tetap terpantau sebelum kartu berikutnya dimulai.'],
          [MessageSquare, 'Diskusi tetap pada konteks', 'Simpan komentar dan histori bersama kartu agar keputusan mudah ditemukan.'],
        ].map(([Icon, title, body]) => <article key={title as string} className="rounded-xl border border-slate-100 bg-[#fafaff] p-5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Icon className="h-4 w-4" /></span><h3 className="mt-4 text-xs font-semibold text-slate-800">{title as string}</h3><p className="mt-2 text-[10px] leading-relaxed text-slate-500">{body as string}</p></article>)}</div>
      </div></section>

      <section id="cara-kerja" className="bg-[#f8f8fc] px-5 py-14 sm:px-8"><div className="mx-auto grid max-w-[1040px] gap-7 md:grid-cols-[1.1fr_2fr] md:items-center">
        <div><p className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Dari rencana ke hasil</p><h2 className="mt-2 text-2xl font-semibold leading-tight tracking-tight text-[#202747]">Mulai sederhana.<br />Jaga alurnya.</h2><p className="mt-3 max-w-sm text-[10px] leading-relaxed text-slate-500">Tiga langkah untuk membawa backlog proyek ke folder kode Anda.</p></div>
        <div className="grid gap-4 sm:grid-cols-3">{steps.map(([number, title, body]) => <div key={number} className="border-l-2 border-indigo-200 pl-4"><span className="text-xl font-medium text-indigo-500">{number}</span><h3 className="mt-2 text-[11px] font-semibold text-slate-800">{title}</h3><p className="mt-1 text-[9px] leading-relaxed text-slate-500">{body}</p></div>)}</div>
      </div></section>

      <section id="untuk-tim" className="px-5 py-16 sm:px-8"><div className="mx-auto grid max-w-[1040px] gap-10 md:grid-cols-2 md:items-center">
        <div className="rounded-2xl bg-[#eeedff] p-5 sm:p-7"><div className="rounded-xl border border-indigo-100 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-[10px]"><span className="font-semibold text-slate-700">Kolom Dikerjakan</span><span className="rounded bg-amber-50 px-2 py-1 text-[9px] font-semibold text-amber-700">Batas WIP</span></div><div className="mt-4 space-y-2"><div className="h-8 rounded-lg bg-slate-50"/><div className="h-8 rounded-lg bg-slate-50"/><div className="h-8 rounded-lg bg-slate-50"/></div><div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-[9px] leading-relaxed text-amber-800"><ShieldCheck className="h-3.5 w-3.5 shrink-0" />Kapasitas kolom mengikuti batas WIP yang Anda atur.</div></div></div>
        <div><p className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Ritme yang berkelanjutan</p><h2 className="mt-2 text-2xl font-semibold leading-tight tracking-tight text-[#202747]">Beri ruang untuk menyelesaikan.</h2><p className="mt-3 text-xs leading-relaxed text-slate-500">Papan yang sehat bukan papan yang penuh. Gunakan batas WIP untuk menjaga pekerjaan tetap fokus dan perpindahan tetap terukur.</p><ul className="mt-4 space-y-2 text-[10px] text-slate-600"><li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-indigo-500" /> Batas kapasitas terlihat di setiap kolom</li><li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-indigo-500" /> Histori menyimpan perpindahan kartu</li><li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-indigo-500" /> Backlog dapat ditarik melalui CLI</li></ul></div>
      </div></section>

      <section className="bg-[#171b3a] px-5 py-14 text-white sm:px-8"><div className="mx-auto max-w-[1040px]"><p className="text-[9px] font-bold uppercase tracking-widest text-indigo-300">Akses untuk akun Anda</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Satu akun. Proyek-proyek Anda.</h2><p className="mt-2 max-w-lg text-[10px] leading-relaxed text-slate-300">Data setiap proyek berada di akun pemiliknya. Buat board baru saat Anda memulai pekerjaan baru.</p><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-white/10 bg-white/[0.06] p-5"><span className="text-[10px] font-semibold text-indigo-200">Pemilik proyek</span><p className="mt-2 text-[11px] font-semibold">Pegang kendali alur kerja.</p><p className="mt-2 text-[9px] leading-relaxed text-slate-300">Buat proyek, kelola kartu, atur WIP, dan sinkronkan backlog ke folder kode.</p></div><div className="rounded-xl border border-white/10 bg-white/[0.06] p-5"><span className="text-[10px] font-semibold text-indigo-200">CLI lokal</span><p className="mt-2 text-[11px] font-semibold">Lanjutkan pekerjaan di VS Code.</p><p className="mt-2 text-[9px] leading-relaxed text-slate-300">Tarik snapshot backlog ke proyek lokal. Kode Anda tetap berada di komputer sendiri.</p></div></div></div></section>

      <section id="faq" className="bg-[#f8f8fc] px-5 py-14 sm:px-8"><div className="mx-auto grid max-w-[1040px] gap-8 md:grid-cols-[0.8fr_1.2fr]"><div><p className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Ada pertanyaan?</p><h2 className="mt-2 text-2xl font-semibold text-[#202747]">Mari buat semuanya jelas.</h2><p className="mt-2 text-[10px] text-slate-500">Admin proyek akan mengundang Anda lewat email.</p><Link href="/login" className="mt-4 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600">Masuk via email <ArrowRight className="h-3 w-3" /></Link></div><div className="divide-y divide-slate-200">{[
          ['Apa itu FlowBoard?', 'Ruang kerja Kanban untuk mengelola backlog proyek dan melihat progresnya.'],
          ['Bagaimana backlog masuk ke VS Code?', 'Gunakan CLI FlowBoard dari terminal proyek untuk pull dan push snapshot backlog.'],
          ['Di mana kode proyek disimpan?', 'Kode tetap di folder lokal Anda. Website menyimpan data backlog pada database akun.'],
        ].map(([q, a]) => <details key={q} className="group py-4"><summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold text-slate-700">{q}<ChevronDown className="h-3.5 w-3.5 text-slate-400 transition group-open:rotate-180" /></summary><p className="mt-2 pr-8 text-[10px] leading-relaxed text-slate-500">{a}</p></details>)}</div></div></section>

      <section className="px-5 py-10 sm:px-8"><div className="mx-auto flex max-w-[1040px] flex-col items-start justify-between gap-5 rounded-2xl bg-indigo-600 px-6 py-8 text-white sm:flex-row sm:items-center sm:px-10"><div><h2 className="text-xl font-semibold">Saatnya kerja mengalir, bukan menumpuk.</h2><p className="mt-2 text-[10px] text-indigo-100">Minta admin proyek mengirim undangan ke email Anda.</p></div><Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50">Masuk <MoveRight className="h-3.5 w-3.5" /></Link></div></section>

      <footer className="border-t border-slate-100 px-5 py-7 text-[9px] text-slate-400 sm:px-8"><div className="mx-auto flex max-w-[1120px] items-center justify-between"><Link href="/" className="flex items-center gap-2 text-slate-600"><FlowBoardIcon size={23} /><span className="font-semibold">flowboard</span></Link><span>© 2026 FlowBoard. Ruang kerja untuk proyek Anda.</span><Link href="/login" className="hover:text-indigo-600">Masuk</Link></div></footer>
    </main>
  );
}
