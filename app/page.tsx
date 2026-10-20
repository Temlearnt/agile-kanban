'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Logo } from '../components/Logo';
import {
  Kanban,
  Sliders,
  ShieldCheck,
  Clock,
  CheckSquare,
  Smartphone,
  ArrowRight,
  Eye,
  CheckCircle2,
  Sparkles,
  Menu,
  X,
  Play,
} from 'lucide-react';

export default function LandingPage() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-sky-500 selection:text-white">
      {/* --- NAVBAR --- */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled
            ? 'bg-white/90 dark:bg-slate-900/90 backdrop-blur-md shadow-xs border-b border-slate-200/80 dark:border-slate-800'
            : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          <Link href="/">
            <Logo showTagline={true} />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-8 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <a href="#fitur" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Fitur
            </a>
            <a href="#cara-kerja" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Cara Kerja
            </a>
            <a href="#untuk-siapa" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Untuk Siapa
            </a>
          </nav>

          {/* Desktop Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
            >
              Masuk
            </Link>
            <Link
              href="/board?role=admin"
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs transition-all flex items-center gap-1.5"
            >
              Coba Demo Langsung <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Mobile Hamburger Toggle */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle Menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 flex flex-col gap-3 shadow-lg animate-in slide-in-from-top-2">
            <a
              href="#fitur"
              onClick={() => setIsMobileMenuOpen(false)}
              className="py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Fitur
            </a>
            <a
              href="#cara-kerja"
              onClick={() => setIsMobileMenuOpen(false)}
              className="py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Cara Kerja
            </a>
            <a
              href="#untuk-siapa"
              onClick={() => setIsMobileMenuOpen(false)}
              className="py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Untuk Siapa
            </a>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
              <Link
                href="/login"
                className="w-full text-center py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                Masuk
              </Link>
              <Link
                href="/board?role=admin"
                className="w-full text-center py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg"
              >
                Coba Demo Langsung
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* --- HERO SECTION --- */}
      <section className="pt-28 sm:pt-36 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col items-center text-center">
        {/* Subtle pill tag */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-900/60 text-sky-700 dark:text-sky-300 text-xs font-medium mb-6">
          <Sparkles className="w-3.5 h-3.5 text-sky-500" />
          <span>Sistem Manajemen Proyek Company Profile Berbasis Kanban</span>
        </div>

        {/* Headline */}
        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white max-w-4xl leading-[1.15]">
          Alur kerja yang terlihat,{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-600 via-sky-500 to-indigo-600">
            perubahan yang terkendali.
          </span>
        </h1>

        {/* Subheadline */}
        <p className="mt-5 text-sm sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          FlowBoard membantu tim pengembang dan klien mengelola proyek company profile tanpa kebingungan. Dilengkapi batas WIP otomatis, peran Admin & Viewer, serta checklist sub-tugas transparan.
        </p>

        {/* CTAs */}
        <div className="mt-8 flex flex-col sm:flex-row items-center gap-3.5 w-full sm:w-auto">
          <Link
            href="/board?role=admin"
            className="w-full sm:w-auto px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
          >
            Mulai Sekarang <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/board?role=viewer"
            className="w-full sm:w-auto px-6 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2"
          >
            <Play className="w-3.5 h-3.5 text-sky-600 fill-sky-600" /> Lihat Demo Viewer (Klien)
          </Link>
        </div>

        {/* Interactive Kanban Board Mockup Preview with Controlled 3D Depth */}
        <div className="perspective-deep mt-12 sm:mt-16 w-full max-w-5xl">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 shadow-2xl overflow-hidden transform-style-3d lg:hover:[transform:rotateX(2deg)_translateZ(8px)] transition-transform duration-500 ease-out">
          {/* Mock Window Topbar */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-400" />
              <span className="w-3 h-3 rounded-full bg-amber-400" />
              <span className="w-3 h-3 rounded-full bg-emerald-400" />
              <span className="text-xs text-slate-400 font-mono ml-2 hidden sm:inline">
                flowboard.app/board/company-profile
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300 font-bold text-[10px]">
                Admin Mode
              </span>
              <span className="text-slate-400 text-[11px] hidden sm:inline">WIP In-Progress: 1/1</span>
            </div>
          </div>

          {/* Mock 5 Columns Preview */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-left">
            {/* Col 1 */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>Backlog</span>
                <span className="text-[10px] text-slate-400">2</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
                <span className="text-[9px] font-bold text-slate-400 uppercase">Strategy</span>
                <p className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                  Multi-bahasa i18n
                </p>
              </div>
            </div>

            {/* Col 2 */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>To Do</span>
                <span className="text-[10px] text-slate-400">1</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
                <span className="text-[9px] font-bold text-sky-600 uppercase">Backend</span>
                <p className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                  Form Kontak & Email
                </p>
                <div className="mt-2 text-[9px] text-slate-400">Checklist 1/3</div>
              </div>
            </div>

            {/* Col 3: IN PROGRESS WITH WIP = 1 */}
            <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/60 flex flex-col gap-2 ring-1 ring-amber-400/50">
              <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
                <span>In Progress</span>
                <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200 font-extrabold">
                  WIP 1/1
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/40 shadow-xs text-xs">
                <span className="text-[9px] font-bold text-indigo-500 uppercase">UI / UX</span>
                <p className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                  Hero Section & Branding
                </p>
                <div className="mt-2 w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                  <div className="bg-sky-500 h-full w-1/2" />
                </div>
              </div>
            </div>

            {/* Col 4 */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex flex-col gap-2 hidden sm:flex">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>Review</span>
                <span className="text-[10px] text-slate-400">1</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
                <span className="text-[9px] font-bold text-purple-600 uppercase">Content</span>
                <p className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                  Portofolio & Studi Kasus
                </p>
              </div>
            </div>

            {/* Col 5 */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 flex flex-col gap-2 hidden lg:flex">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <span>Done</span>
                <span className="text-[10px] text-emerald-600">1</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
                <span className="text-[9px] font-bold text-emerald-600 uppercase">Approved</span>
                <p className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                  Sitemap & Arsitektur
                </p>
              </div>
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* --- FITUR SECTION --- */}
      <section id="fitur" className="py-20 bg-white dark:bg-slate-900 border-y border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-2">
              Fitur Unggulan
            </h2>
            <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              Dirancang khusus untuk proyek company profile yang terukur.
            </p>
            <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Tidak ada fitur berlebihan atau menu rumit. Hanya alat penting yang menjaga alur kerja tetap lincah.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Feature 1 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950 flex items-center justify-center text-sky-600 dark:text-sky-400">
                <Kanban className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Papan Kanban 5 Kolom Visual
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Struktur kolom terstandarisasi: Backlog, To Do, In Progress, Review, dan Done. Status proyek langsung terbaca dalam satu tatapan.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Sliders className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Batas WIP (Work-In-Progress) Otomatis
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Mencegah developer terdistraksi dengan membatasi kartu aktif pada kolom In Progress (WIP = 1). Tugas harus diselesaikan sebelum menarik tugas baru.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Pemisahan Peran Admin & Viewer
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Developer (Admin) memiliki kontrol penuh untuk mengubah status, sementara stakeholder atau klien (Viewer) hanya melihat dan memberi feedback tanpa risiko salah geser.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Histori Perpindahan Real-Time
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Audit trail lengkap yang mencatat setiap perpindahan kartu dari kolom asal ke kolom tujuan beserta waktu dan nama pengubahnya.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckSquare className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Checklist Sub-Tugas Interaktif
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pecah tugas kompleks menjadi sub-tugas terperinci dengan progress bar otomatis, memudahkan pemantauan kemajuan pekerjaan secara granular.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 flex flex-col gap-3">
              <div className="w-10 h-10 rounded-xl bg-pink-100 dark:bg-pink-950 flex items-center justify-center text-pink-600 dark:text-pink-400">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Responsif di Seluruh Perangkat
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pengalaman pengguna lancar di desktop, tablet, maupun layar smartphone dengan dukungan horizontal swiping dan drawer navigasi.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* --- CARA KERJA SECTION --- */}
      <section id="cara-kerja" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-2">
            Cara Kerja
          </h2>
          <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
            Tiga langkah mudah menuju proyek teratur.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Step 1 */}
          <div className="flex flex-col items-center text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white font-extrabold text-lg flex items-center justify-center mb-4">
              1
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Buat Papan & Tentukan Target
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Mulai proyek company profile baru, atur deadline peluncuran, dan undang klien sebagai Viewer.
            </p>
          </div>

          {/* Step 2 */}
          <div className="flex flex-col items-center text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white font-extrabold text-lg flex items-center justify-center mb-4">
              2
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Pecah Jadi Kartu & Checklist
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Tulis kebutuhan halaman (Hero, About, Services, Contact, SEO) ke dalam kartu dengan sub-tugas jelas.
            </p>
          </div>

          {/* Step 3 */}
          <div className="flex flex-col items-center text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white font-extrabold text-lg flex items-center justify-center mb-4">
              3
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Tarik Kartu & Pantau WIP
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Geser kartu dari kiri ke kanan. Batas WIP menjaga fokus tim hingga tugas selesai dan disetujui klien.
            </p>
          </div>
        </div>
      </section>

      {/* --- UNTUK SIAPA SECTION --- */}
      <section id="untuk-siapa" className="py-20 bg-slate-100/60 dark:bg-slate-900/40 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-2">
              Untuk Siapa
            </h2>
            <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              Dua peran berbeda, satu tujuan bersama.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Card Admin */}
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-500 shadow-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <span className="p-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                    <ShieldCheck className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Peran Admin
                    </h3>
                    <p className="text-xs text-slate-500">Developer & Pemilik Proyek</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
                  Memegang kendali penuh atas alur produksi, pembuatan kartu, validasi checklist teknis, dan manajemen batas WIP.
                </p>

                <ul className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Buat, edit, dan hapus kartu tugas</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Pindahkan kartu dengan drag-and-drop</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Kelola checklist sub-tugas</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Atur batas WIP kolom & sinkronisasi Supabase</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href="/board?role=admin"
                  className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  Masuk Sebagai Admin <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Card Viewer */}
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <span className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    <Eye className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Peran Viewer
                    </h3>
                    <p className="text-xs text-slate-500">Klien & Stakeholder</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
                  Mengetahui perkembangan pembuatan company profile secara transparan tanpa khawatir mengubah status secara tidak sengaja.
                </p>

                <ul className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Melihat seluruh 5 kolom papan secara langsung</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Melihat detail tugas dan kemajuan checklist</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Memberikan komentar dan feedback revisi</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-slate-400">Read-only (tidak dapat menghapus/menggeser)</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href="/board?role=viewer"
                  className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  Masuk Sebagai Viewer <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --- CTA SECTION --- */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
        <div className="p-8 sm:p-14 rounded-3xl bg-gradient-to-r from-sky-600 to-indigo-700 text-white shadow-2xl relative overflow-hidden">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-4">
            Siap menyelesaikan company profile dengan alur kerja terkendali?
          </h2>
          <p className="text-xs sm:text-sm text-sky-100 max-w-xl mx-auto mb-8 leading-relaxed">
            Gunakan FlowBoard sekarang juga. Coba demo instan tanpa perlu registrasi atau konfigurasi database.
          </p>
          <Link
            href="/board?role=admin"
            className="inline-flex items-center gap-2 px-6 py-3 bg-white text-sky-700 hover:bg-sky-50 text-xs sm:text-sm font-bold rounded-xl shadow-lg transition-transform hover:scale-105"
          >
            Buka Papan Kanban Sekarang <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="py-12 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo showTagline={false} size={24} />
          <p className="text-center sm:text-left">
            &copy; 2026 FlowBoard. Alur kerja yang terlihat, perubahan yang terkendali.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Masuk
            </Link>
            <Link href="/board" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Papan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
