'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  ExternalLink,
  GitBranch,
  Layers3,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { FlowBoardIcon } from './Logo';

type StageMode = 'board' | 'cli' | 'roles';
type CliCommand = 'pull' | 'context' | 'push';
type RoleKey = 'owner_manager' | 'developer' | 'qa_security' | 'devops_pm' | 'stakeholder';

interface PreviewCard {
  id: string;
  key: string;
  title: string;
  priority: string;
  visibility: 'Internal' | 'Shared';
  column: number;
}

const BOARD_COLUMNS = [
  { name: 'Rencana', wipLimit: null },
  { name: 'Dikerjakan', wipLimit: 3 },
  { name: 'Review', wipLimit: 2 },
  { name: 'Selesai', wipLimit: null },
] as const;

const INITIAL_PREVIEW_CARDS: PreviewCard[] = [
  {
    id: 'card-1',
    key: 'FB-104',
    title: 'Sinkronisasi token sesi CLI ke Better Auth',
    priority: 'Tinggi',
    visibility: 'Internal',
    column: 1,
  },
  {
    id: 'card-2',
    key: 'FB-108',
    title: 'Validasi batas WIP pada perpindahan kolom',
    priority: 'Sedang',
    visibility: 'Internal',
    column: 0,
  },
  {
    id: 'card-3',
    key: 'FB-112',
    title: 'Ringkasan progres rilis untuk klien',
    priority: 'Sedang',
    visibility: 'Shared',
    column: 2,
  },
  {
    id: 'card-4',
    key: 'FB-099',
    title: 'Skema PostgreSQL riwayat revisi item',
    priority: 'Rendah',
    visibility: 'Internal',
    column: 3,
  },
];

const CLI_PRESETS: Record<
  CliCommand,
  {
    command: string;
    summary: string;
    fileLabel: string;
    lines: string[];
  }
> = {
  pull: {
    command: 'flowboard pull',
    summary:
      'Mengunduh snapshot backlog terbaru (revision #42) ke folder .flowboard/ tanpa menyentuh source code.',
    fileLabel: '.flowboard/INDEX.md',
    lines: [
      '# Company Profile Web · Snapshot Revision #42',
      'Kolom aktif: Rencana (1) · Dikerjakan (1) · Review (1) · Selesai (1)',
      '',
      '- [FB-104] Sinkronisasi token sesi CLI (Dikerjakan · Tinggi)',
      '- [FB-108] Validasi batas WIP perpindahan kolom (Rencana · Sedang)',
      '- [FB-112] Ringkasan progres rilis klien (Review · Shared)',
    ],
  },
  context: {
    command: 'flowboard context FB-104 --budget 4000 --role developer',
    summary:
      'Menyusun context pack khusus satu item sesuai izin akun agar siap dibaca oleh editor VS Code atau asisten kode.',
    fileLabel: '.flowboard/tasks/FB-104.md',
    lines: [
      'key: FB-104 | status: in_progress | priority: high | visibility: internal',
      'acceptance: Token sesi diperiksa server lewat JWKS Neon Auth.',
      'relasi: blocks FB-112 · git branch: feat/fb-104-cli-auth',
      'komentar terakhir (QA): Pastikan error 401 mengarahkan login ulang.',
    ],
  },
  push: {
    command: 'flowboard push',
    summary:
      'Memeriksa potensi secret di perubahan lokal, lalu mengirim pembaruan status kartu dengan proteksi konflik revisi.',
    fileLabel: 'Preflight & Sync Result',
    lines: [
      '✓ Preflight secret scan: 0 kebocoran kredensial terdeteksi',
      '✓ Changed items: FB-104 (Dikerjakan ke Review)',
      '✓ Server revision updated: #42 ke #43 (HTTP 200 OK)',
      'Source code lokal tetap berada di komputer Anda.',
    ],
  },
};

const ROLE_PROFILES: Array<{
  key: RoleKey;
  label: string;
  scope: string;
  visibility: string;
  cliAccess: string;
  summary: string;
  capabilities: string[];
}> = [
  {
    key: 'owner_manager',
    label: 'Pemilik & Pengelola',
    scope: 'Kontrol penuh proyek',
    visibility: 'Internal · Shared · Confidential',
    cliAccess: 'Pull & Push penuh',
    summary:
      'Mengatur struktur proyek, undangan anggota, kombinasi peran fungsional, integrasi Git, serta persetujuan rilis dan dokumen.',
    capabilities: [
      'Mengelola keanggotaan, undangan email 7 hari, serta alih kepemilikan (khusus Pemilik)',
      'Mengakses seluruh tingkat visibilitas termasuk item confidential',
      'Mengatur workflow kustom, batas WIP kolom, dan repositori GitHub atau GitLab',
    ],
  },
  {
    key: 'developer',
    label: 'Developer',
    scope: 'Eksekusi backlog & CLI',
    visibility: 'Internal · Shared',
    cliAccess: 'Pull & Push backlog',
    summary:
      'Mengerjakan kartu dari papan web langsung di folder lokal lewat CLI dan ekstensi VS Code tanpa mengunggah source code.',
    capabilities: [
      'Membuat, mengubah, dan memindahkan status kartu serta mengajukan perbaikan bug',
      'Menarik context pack per item (.flowboard/tasks/FB-xxx.md) dan membuat branch dari VS Code',
      'Mendorong pembaruan status ke server dengan pemeriksaan preflight secret',
    ],
  },
  {
    key: 'qa_security',
    label: 'QA & Security',
    scope: 'Pengujian, verifikasi & temuan',
    visibility: 'QA: Internal/Shared · Security: +Confidential',
    cliAccess: 'Pull read-only',
    summary:
      'Menjaga mutu rilis lewat test plan dan pemisahan tugas verifikasi bug, sekaligus mengisolasi temuan kerentanan sensitif.',
    capabilities: [
      'Menyusun Test Plan, Test Case, dan mencatat hasil Test Run per build di modul Operasi',
      'Memverifikasi atau membuka ulang bug dengan aturan Separation of Duties',
      'Khusus Security: akses temuan confidential, skor CVSS, OWASP/CWE, dan batas SLA remediasi',
    ],
  },
  {
    key: 'devops_pm',
    label: 'DevOps & PM / PO',
    scope: 'Sprint, rilis & insiden',
    visibility: 'Internal · Shared',
    cliAccess: 'DevOps: Pull/Push · PM/PO: Web & Export',
    summary:
      'Menyelaraskan jadwal sprint, versi rilis semantik, catatan environment, dan dokumentasi kebutuhan produk.',
    capabilities: [
      'PM/PO: mengelola sprint berbobot poin, rilis, workflow kustom, approval dokumen, dan ekspor data',
      'DevOps: mencatat target rilis, URL environment/pipeline, dan timeline insiden operasional',
      'Memantau keterlacakan relasi antaritem dari dokumen kebutuhan hingga tugas eksekusi',
    ],
  },
  {
    key: 'stakeholder',
    label: 'Stakeholder / Klien',
    scope: 'Visibilitas terbatas & diskusi',
    visibility: 'Hanya item Shared',
    cliAccess: 'Tidak tersedia',
    summary:
      'Memberikan transparansi progres kepada klien atau pihak luar tanpa mengekspos catatan internal tim maupun isu keamanan.',
    capabilities: [
      'Hanya melihat item dengan status visibilitas Shared (disaring ketat di server)',
      'Menulis komentar langsung pada kartu yang dibagikan',
      'Dibatasi permanen dari item Internal, Confidential, maupun perubahan status',
    ],
  },
];

const CAPABILITY_ITEMS = [
  {
    index: '01',
    category: 'Papan & Sinkronisasi',
    title: 'Multi-tampilan Kanban dengan kontrol konflik revisi',
    description:
      'Beralih antara Board, List, Calendar, dan Timeline dalam satu ruang kerja. Setiap penyimpanan memeriksa revisi server dan revisi per item agar pekerjaan tim yang bersamaan tidak saling menimpa.',
    detail: 'Batas WIP per kolom · Board / List / Calendar / Timeline · Konflik HTTP 409',
  },
  {
    index: '02',
    category: 'Editor & Terminal',
    title: 'Context pack terukur untuk VS Code dan asisten kode',
    description:
      'CLI FlowBoard menarik ringkasan proyek dan detail item tertentu ke folder .flowboard/ dengan batas token yang dapat diatur. Kode sumber proyek Anda tidak pernah dikirim ke server.',
    detail: 'flowboard pull · context --budget · preflight secret scan',
  },
  {
    index: '03',
    category: 'Operasi & Keamanan',
    title: 'Sprint, Test Run, Rilis Semantik, dan Temuan Confidential',
    description:
      'Kelola siklus pengujian QA, pencatatan rilis dan environment, timeline insiden, serta laporan kerentanan (CVSS, OWASP, CWE) yang tersembunyi dari peran non-berwenang.',
    detail: 'Separation of Duties verifikasi bug · Isolasi item confidential',
  },
  {
    index: '04',
    category: 'Dokumen & Git',
    title: 'Dokumen Markdown, Diagram, Design Token, dan Webhook Git',
    description:
      'Simpan BRD, SRS, ADR, diagram Mermaid atau PlantUML, token desain, serta hubungkan repositori GitHub dan GitLab agar branch, commit, dan pull request tercatat otomatis di item.',
    detail: 'Versi dokumen · Anotasi frame desain · Deteksi key FB-xxx',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    command: 'Buat proyek & atur peran',
    title: 'Pisahkan batas akses sejak awal',
    body: 'Pemilik mengundang anggota lewat email dan menentukan tingkat akses (Pengelola, Anggota, atau Stakeholder) beserta peran fungsionalnya.',
  },
  {
    step: '02',
    command: 'Susun backlog & spesifikasi',
    title: 'Rangkai pekerjaan dalam satu sumber',
    body: 'Buat kartu Kanban, tentukan batas WIP, tulis dokumen BRD/ADR, dan tandai item mana yang Internal, Shared, atau Confidential.',
  },
  {
    step: '03',
    command: 'flowboard pull · push',
    title: 'Tuntaskan di editor lokal Anda',
    body: 'Developer menarik context pack ke VS Code, mengerjakan kode secara lokal, lalu mendorong pembaruan status backlog kembali ke papan.',
  },
];

const FAQS = [
  {
    q: 'Apa perbedaan FlowBoard dengan aplikasi Kanban lain?',
    a: 'FlowBoard menggabungkan papan Kanban, pembatasan visibilitas tiga lapis (internal, shared, confidential), modul QA/Security, dan CLI lokal agar backlog langsung tersedia sebagai konteks di VS Code.',
  },
  {
    q: 'Apakah source code proyek ikut dikirim ke server?',
    a: 'Tidak. Server hanya menyimpan metadata backlog, dokumen, komentar, dan riwayat revisi. Seluruh source code tetap berada di komputer lokal Anda.',
  },
  {
    q: 'Bagaimana cara menyambungkan backlog ke VS Code?',
    a: 'Jalankan flowboard login, flowboard link <project-key>, dan flowboard pull di root folder proyek, lalu buka panel FlowBoard: Tugas Saya di ekstensi VS Code.',
  },
  {
    q: 'Bagaimana perlindungan akses untuk klien atau pihak eksternal?',
    a: 'Gunakan tingkat akses Stakeholder. Server menyaring respons sehingga mereka hanya melihat serta mengomentari item berstatus Shared.',
  },
];

/** Concept 1 (Capabilities): Stacked 3D Desk Card Unfold — each card fans out from a tilted stack */
function StackedDeskCard({
  children,
  index,
}: {
  children: React.ReactNode;
  index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 0.96', 'start 0.42'],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 150, damping: 24 });
  const rotateX = useTransform(smooth, [0, 1], [16, 0]);
  const rotateZ = useTransform(smooth, [0, 1], [index % 2 === 0 ? -1.4 : 1.4, 0]);
  const scale = useTransform(smooth, [0, 1], [0.92, 1]);
  const y = useTransform(smooth, [0, 1], [36, 0]);
  const opacity = useTransform(smooth, [0, 1], [0.45, 1]);

  return (
    <div ref={ref} className="perspective-deep relative">
      <motion.div
        style={
          prefersReducedMotion
            ? undefined
            : { rotateX, rotateZ, scale, y, opacity, transformStyle: 'preserve-3d' }
        }
      >
        {children}
      </motion.div>
    </div>
  );
}

/** Concept 3 (Workflow): Cascading 3D Page Flip — sequential stagger along Z & X axis */
function CascadingFlipStep({
  children,
  index,
}: {
  children: React.ReactNode;
  index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const startThreshold = Math.min(0.98, 0.96 - index * 0.03);
  const endThreshold = Math.max(0.32, 0.46 - index * 0.05);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: [`start ${startThreshold}`, `start ${endThreshold}`],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 170, damping: 25 });
  const rotateY = useTransform(smooth, [0, 1], [index === 0 ? -18 : index === 2 ? 18 : 0, 0]);
  const rotateX = useTransform(smooth, [0, 1], [index === 1 ? 20 : 12, 0]);
  const y = useTransform(smooth, [0, 1], [28 + index * 10, 0]);
  const scale = useTransform(smooth, [0, 1], [0.92, 1]);
  const opacity = useTransform(smooth, [0, 1], [0.35, 1]);

  return (
    <div ref={ref} className="perspective-container relative">
      <motion.div
        style={
          prefersReducedMotion
            ? undefined
            : { rotateX, rotateY, y, scale, opacity, transformStyle: 'preserve-3d' }
        }
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

export function LandingPageClient() {
  const prefersReducedMotion = useReducedMotion();
  const heroStageRef = useRef<HTMLDivElement>(null);
  const roleSectionRef = useRef<HTMLDivElement>(null);
  const archSectionRef = useRef<HTMLDivElement>(null);
  const closingSectionRef = useRef<HTMLDivElement>(null);

  const [stageMode, setStageMode] = useState<StageMode>('board');
  const [cards, setCards] = useState<PreviewCard[]>(INITIAL_PREVIEW_CARDS);
  const [selectedCardId, setSelectedCardId] = useState<string>('card-1');
  const [cliCommand, setCliCommand] = useState<CliCommand>('pull');
  const [activeRole, setActiveRole] = useState<RoleKey>('developer');

  // Hero Stage: Scroll-driven 3D recession when scrolling down past Hero
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroStageRef,
    offset: ['start 0.25', 'end start'],
  });
  const smoothHeroScroll = useSpring(heroScrollProgress, { stiffness: 140, damping: 26 });
  const heroScrollRotateX = useTransform(smoothHeroScroll, [0, 1], [0, -11]);
  const heroScrollScale = useTransform(smoothHeroScroll, [0, 1], [1, 0.93]);
  const heroScrollY = useTransform(smoothHeroScroll, [0, 1], [0, -22]);

  // Pointer-driven subtle 3D stage tilt
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 180, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-4.5, 4.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [3.5, -3.5]);

  // Concept 2 (Roles Section): Opposing 3D Gate Swing (left swings from -rotateY, right from +rotateY)
  const { scrollYProgress: roleScrollProgress } = useScroll({
    target: roleSectionRef,
    offset: ['start 0.92', 'start 0.35'],
  });
  const smoothRoleScroll = useSpring(roleScrollProgress, { stiffness: 145, damping: 24 });
  const roleLeftRotateY = useTransform(smoothRoleScroll, [0, 1], [14, 0]);
  const roleLeftX = useTransform(smoothRoleScroll, [0, 1], [-24, 0]);
  const roleRightRotateY = useTransform(smoothRoleScroll, [0, 1], [-14, 0]);
  const roleRightX = useTransform(smoothRoleScroll, [0, 1], [24, 0]);
  const roleOpacity = useTransform(smoothRoleScroll, [0, 1], [0.4, 1]);

  // Concept 4 (Architecture Section): Isometric 3-Tier Depth Elevation
  const { scrollYProgress: archScrollProgress } = useScroll({
    target: archSectionRef,
    offset: ['start 0.95', 'start 0.32'],
  });
  const smoothArchScroll = useSpring(archScrollProgress, { stiffness: 135, damping: 24 });
  const archFrameRotateX = useTransform(smoothArchScroll, [0, 1], [18, 0]);
  const archFrameRotateY = useTransform(smoothArchScroll, [0, 1], [-8, 0]);
  const archTier1Y = useTransform(smoothArchScroll, [0, 1], [48, 0]);
  const archTier2Y = useTransform(smoothArchScroll, [0, 1], [28, 0]);
  const archTier3Y = useTransform(smoothArchScroll, [0, 1], [12, 0]);
  const archOpacity = useTransform(smoothArchScroll, [0, 1], [0.45, 1]);

  // Concept 5 (Closing & FAQ): Gentle Horizon Settle
  const { scrollYProgress: closingScrollProgress } = useScroll({
    target: closingSectionRef,
    offset: ['start 0.95', 'start 0.5'],
  });
  const smoothClosing = useSpring(closingScrollProgress, { stiffness: 150, damping: 26 });
  const closingRotateX = useTransform(smoothClosing, [0, 1], [8, 0]);
  const closingY = useTransform(smoothClosing, [0, 1], [26, 0]);
  const closingOpacity = useTransform(smoothClosing, [0, 1], [0.5, 1]);

  const handleStageMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const resetStageTilt = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const advanceSelectedCard = () => {
    setCards((current) =>
      current.map((card) =>
        card.id === selectedCardId
          ? { ...card, column: (card.column + 1) % BOARD_COLUMNS.length }
          : card
      )
    );
  };

  const selectedCard = cards.find((c) => c.id === selectedCardId) || cards[0];
  const currentRoleProfile =
    ROLE_PROFILES.find((role) => role.key === activeRole) || ROLE_PROFILES[0];

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <FlowBoardIcon size={28} />
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900">
              flowboard
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="#fitur"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline"
            >
              Fitur
            </a>
            <a
              href="#peran"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline"
            >
              Peran Tim
            </a>
            <a
              href="#alur-kerja"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline"
            >
              Alur Kerja
            </a>
            <a
              href="#dokumentasi"
              className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors hover:text-slate-900 hover:underline"
            >
              Arsitektur
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              href="/login"
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              Masuk
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section + Interactive 3D Workspace Stage */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white px-6 pb-20 pt-14 sm:pt-20">
        <div className="mx-auto max-w-[1160px]">
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl text-center"
          >
            <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-slate-900 text-balance">
              Kelola backlog proyek, selaraskan langsung ke folder kode.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600">
              Papan Kanban dengan pembatasan akses per peran dan sinkronisasi snapshot lokal lewat CLI serta ekstensi VS Code. Source code Anda tetap di komputer sendiri.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
              >
                Buka Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#alur-kerja"
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Cara kerjanya
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </motion.div>

          {/* Interactive 3D Workspace Stage */}
          <div ref={heroStageRef} className="relative mt-12">
            <div className="mx-auto mb-5 flex w-fit flex-wrap items-center justify-center gap-1 rounded-xl border border-slate-200 bg-[#F8F9FB] p-1">
              {(
                [
                  ['board', 'Papan Kanban'],
                  ['cli', 'FlowBoard CLI'],
                  ['roles', 'Batas Akses'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStageMode(mode)}
                  aria-pressed={stageMode === mode}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    stageMode === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              onMouseMove={handleStageMove}
              onMouseLeave={resetStageTilt}
              className="perspective-deep mx-auto max-w-[1060px]"
            >
              <motion.div
                style={
                  prefersReducedMotion
                    ? undefined
                    : {
                        rotateX: heroScrollRotateX,
                        scale: heroScrollScale,
                        y: heroScrollY,
                        transformStyle: 'preserve-3d',
                      }
                }
              >
                <motion.div
                  style={
                    prefersReducedMotion
                      ? undefined
                      : { rotateX, rotateY, transformStyle: 'preserve-3d' }
                  }
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FB] p-4 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.16)] sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600">
                        {stageMode === 'board' && <Layers3 className="h-4 w-4" />}
                        {stageMode === 'cli' && <Terminal className="h-4 w-4" />}
                        {stageMode === 'roles' && <ShieldCheck className="h-4 w-4" />}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Proyek Company Profile Web
                        </p>
                        <p className="text-xs text-slate-500">
                          {stageMode === 'board' &&
                            'Pilih kartu lalu pindahkan kolom untuk melihat simulasi alur'}
                          {stageMode === 'cli' &&
                            'Snapshot markdown di folder .flowboard/ tanpa mengunggah kode'}
                          {stageMode === 'roles' &&
                            'Aturan tampilan item berdasarkan peran anggota'}
                        </p>
                      </div>
                    </div>

                    {stageMode === 'board' && (
                      <button
                        type="button"
                        onClick={advanceSelectedCard}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        Pindahkan {selectedCard.key}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="perspective-container mt-5 min-h-[296px]">
                    <AnimatePresence mode="wait">
                      {stageMode === 'board' && (
                        <motion.div
                          key="stage-board"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                          }
                          animate={{ opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                        >
                          {BOARD_COLUMNS.map((col, colIndex) => {
                            const colCards = cards.filter((c) => c.column === colIndex);
                            return (
                              <div
                                key={col.name}
                                className="flex min-h-[244px] flex-col rounded-xl border border-slate-200/80 bg-white p-3"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 text-xs font-semibold text-slate-700">
                                  <span>{col.name}</span>
                                  <span className="font-mono tabular-nums text-slate-500">
                                    {colCards.length}
                                    {col.wipLimit !== null ? `/${col.wipLimit}` : ''}
                                  </span>
                                </div>

                                <div className="mt-3 flex flex-1 flex-col gap-2.5">
                                  {colCards.map((card) => {
                                    const isSelected = card.id === selectedCardId;
                                    return (
                                      <motion.button
                                        key={card.id}
                                        layoutId={`hero-card-${card.id}`}
                                        type="button"
                                        onClick={() => setSelectedCardId(card.id)}
                                        whileHover={
                                          prefersReducedMotion
                                            ? undefined
                                            : { y: -2, scale: 1.01 }
                                        }
                                        transition={{
                                          type: 'spring',
                                          stiffness: 340,
                                          damping: 26,
                                        }}
                                        className={`w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                          isSelected
                                            ? 'border-indigo-500 bg-indigo-50/35 shadow-sm'
                                            : 'border-slate-200 bg-[#FAFBFD] hover:border-slate-300'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                                          <span>{card.key}</span>
                                          <span>{card.visibility}</span>
                                        </div>
                                        <p className="mt-1.5 text-xs font-semibold leading-snug text-slate-900">
                                          {card.title}
                                        </p>
                                        <p className="mt-2 text-[11px] text-slate-500">
                                          Prioritas {card.priority}
                                        </p>
                                      </motion.button>
                                    );
                                  })}
                                  {colCards.length === 0 && (
                                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                                      Kolom kosong
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </motion.div>
                      )}

                      {stageMode === 'cli' && (
                        <motion.div
                          key="stage-cli"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                          }
                          animate={{ opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d grid gap-4 lg:grid-cols-[260px_1fr]"
                        >
                          <div className="flex flex-col gap-2">
                            {(['pull', 'context', 'push'] as const).map((cmd) => (
                              <button
                                key={cmd}
                                type="button"
                                onClick={() => setCliCommand(cmd)}
                                className={`min-h-[44px] rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                  cliCommand === cmd
                                    ? 'border-indigo-500 bg-white text-slate-900 shadow-xs'
                                    : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white'
                                }`}
                              >
                                <span className="block font-mono text-xs font-semibold text-indigo-700">
                                  $ flowboard {cmd}
                                </span>
                                <span className="mt-1 block text-xs text-slate-500">
                                  {cmd === 'pull' && 'Tarik snapshot backlog'}
                                  {cmd === 'context' && 'Buat context pack item'}
                                  {cmd === 'push' && 'Kirim pembaruan status'}
                                </span>
                              </button>
                            ))}
                          </div>

                          <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-slate-100">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                              <span className="font-mono text-xs text-indigo-300">
                                $ {CLI_PRESETS[cliCommand].command}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {CLI_PRESETS[cliCommand].fileLabel}
                              </span>
                            </div>
                            <p className="mt-3 text-xs leading-relaxed text-slate-300">
                              {CLI_PRESETS[cliCommand].summary}
                            </p>
                            <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/90 p-4 font-mono text-xs leading-relaxed text-slate-200">
                              {CLI_PRESETS[cliCommand].lines.join('\n')}
                            </pre>
                          </div>
                        </motion.div>
                      )}

                      {stageMode === 'roles' && (
                        <motion.div
                          key="stage-roles"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: -9, rotateY: 4, scale: 0.97 }
                          }
                          animate={{ opacity: 1, rotateX: 0, rotateY: 0, scale: 1 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, rotateX: 8, rotateY: -4, scale: 0.97 }
                          }
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="transform-style-3d overflow-x-auto rounded-xl border border-slate-200 bg-white"
                        >
                          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                                  Peran Proyek
                                </th>
                                <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                                  Item Shared
                                </th>
                                <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                                  Item Internal
                                </th>
                                <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                                  Item Confidential
                                </th>
                                <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                                  Akses CLI
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {[
                                ['Pemilik / Pengelola', 'Lihat & Ubah', 'Lihat & Ubah', 'Diizinkan', 'Pull & Push'],
                                ['Developer', 'Lihat & Ubah', 'Lihat & Ubah', 'Tersembunyi', 'Pull & Push'],
                                ['QA', 'Komentar & Verifikasi', 'Komentar & Test Run', 'Tersembunyi', 'Pull Saja'],
                                ['Security', 'Lihat & Verifikasi', 'Lihat & Kelola Temuan', 'Diizinkan', 'Pull Saja'],
                                ['Stakeholder', 'Lihat & Komentar', 'Tersembunyi', 'Tersembunyi', 'Tidak Ada'],
                              ].map((row) => (
                                <tr key={row[0]}>
                                  <td className="px-4 py-3 font-semibold text-slate-900">{row[0]}</td>
                                  <td className="px-4 py-3 text-slate-600">{row[1]}</td>
                                  <td className="px-4 py-3 text-slate-600">{row[2]}</td>
                                  <td className="px-4 py-3 text-slate-600">{row[3]}</td>
                                  <td className="px-4 py-3 font-mono text-slate-700">{row[4]}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1 (#fitur): Sticky Editorial Split + Concept 1 (3D Stacked Desk Card Unfold) */}
      <section id="fitur" className="px-6 py-24">
        <div className="mx-auto grid max-w-[1160px] gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div className="lg:sticky lg:top-24">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Dirancang untuk tim yang ingin alur rapi tanpa kerumitan berlebih.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Mulai dari papan Kanban sederhana, lalu aktifkan modul Sprint, QA, rilis, dokumen arsitektur, dan temuan keamanan hanya saat tim Anda membutuhkannya.
            </p>
            <div className="mt-6 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
              Seluruh tampilan web, CLI, dan ekstensi VS Code membaca aturan izin yang sama di sisi server.
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {CAPABILITY_ITEMS.map((item, idx) => (
              <StackedDeskCard key={item.index} index={idx}>
                <article className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium text-indigo-700">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {item.index}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                  <p className="mt-4 text-xs font-medium text-slate-500">
                    {item.detail}
                  </p>
                </article>
              </StackedDeskCard>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2 (#peran): Concept 2 (Opposing 3D Gate Swing) */}
      <section
        id="peran"
        className="overflow-hidden border-y border-slate-200/80 bg-[#F1F4F9] px-6 py-24"
      >
        <div ref={roleSectionRef} className="perspective-deep mx-auto max-w-[1160px] relative">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Setiap peran melihat tepat apa yang mereka perlukan.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Kombinasikan tingkat akses proyek dengan peran fungsional anggota. Pemeriksaan visibilitas dijalankan langsung oleh API sebelum data dikirim.
            </p>
          </div>

          <div className="mt-10 grid items-start gap-6 lg:grid-cols-[0.88fr_1.32fr]">
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                      rotateY: roleLeftRotateY,
                      x: roleLeftX,
                      opacity: roleOpacity,
                      transformStyle: 'preserve-3d',
                    }
              }
              className="flex flex-col gap-2"
            >
              {ROLE_PROFILES.map((role) => {
                const isActive = role.key === activeRole;
                return (
                  <button
                    key={role.key}
                    type="button"
                    onClick={() => setActiveRole(role.key)}
                    aria-pressed={isActive}
                    className={`flex min-h-[56px] w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isActive
                        ? 'border-indigo-500 bg-white text-slate-900 shadow-xs'
                        : 'border-slate-200/80 bg-white/60 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div>
                      <span className="block text-sm font-semibold">{role.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{role.scope}</span>
                    </div>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        isActive ? 'translate-x-0.5 text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })}
            </motion.div>

            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                      rotateY: roleRightRotateY,
                      x: roleRightX,
                      opacity: roleOpacity,
                      transformStyle: 'preserve-3d',
                    }
              }
              className="perspective-container"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentRoleProfile.key}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, rotateY: 10, scale: 0.98 }
                  }
                  animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, rotateY: -10, scale: 0.98 }
                  }
                  transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                  className="backface-hidden rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="font-semibold text-indigo-700">
                      {currentRoleProfile.scope}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Visibilitas: {currentRoleProfile.visibility}</span>
                    <span aria-hidden="true">·</span>
                    <span>CLI: {currentRoleProfile.cliAccess}</span>
                  </div>

                  <h3 className="mt-3 font-display text-2xl font-semibold text-slate-900">
                    {currentRoleProfile.label}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {currentRoleProfile.summary}
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                    {currentRoleProfile.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                      >
                        <Check className="mt-1 h-4 w-4 shrink-0 text-indigo-600" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 3 (#alur-kerja): Concept 3 (Cascading 3D Page Flip per Step) */}
      <section id="alur-kerja" className="bg-white px-6 py-24">
        <div className="mx-auto max-w-[1160px]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Tiga langkah dari perencanaan hingga kode di editor.
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item, idx) => (
              <CascadingFlipStep key={item.step} index={idx}>
                <div className="flex h-full flex-col justify-between border-t border-slate-200 pt-6">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                        {item.step}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {item.command}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.body}
                    </p>
                  </div>
                </div>
              </CascadingFlipStep>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4 (#dokumentasi): Concept 4 (Isometric 3-Tier Depth Elevation, NO arrows like ↔) */}
      <section
        id="dokumentasi"
        className="overflow-hidden border-y border-slate-800 bg-slate-900 px-6 py-24 text-slate-100"
      >
        <div ref={archSectionRef} className="perspective-deep mx-auto max-w-[1160px] relative">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl text-balance">
                Satu jalur API untuk browser, CLI, dan ekstensi VS Code.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                Website Next.js, Node.js CLI, dan ekstensi VS Code mengakses Route Handlers yang sama. Sesi diverifikasi melalui JWKS Neon Managed Better Auth, sedangkan snapshot papan, dokumen, komentar, dan audit log disimpan di Neon PostgreSQL.
              </p>
              <p className="mt-5 text-xs text-slate-400">
                Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Neon Auth · Neon PostgreSQL · Node.js CLI
              </p>
            </div>

            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                      rotateX: archFrameRotateX,
                      rotateY: archFrameRotateY,
                      opacity: archOpacity,
                      transformStyle: 'preserve-3d',
                    }
              }
              className="flex flex-col gap-3"
            >
              <motion.div
                style={prefersReducedMotion ? undefined : { y: archTier1Y }}
                className="rounded-xl border border-slate-700/80 bg-slate-800/80 p-5"
              >
                <p className="text-xs font-semibold text-indigo-300">Lapisan Klien</p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Website Next.js, FlowBoard CLI, dan Ekstensi VS Code
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Menampilkan papan Kanban di browser serta menarik snapshot lokal ke folder .flowboard/
                </p>
              </motion.div>

              <motion.div
                style={prefersReducedMotion ? undefined : { y: archTier2Y }}
                className="rounded-xl border border-indigo-500/40 bg-indigo-950/60 p-5"
              >
                <p className="text-xs font-semibold text-indigo-300">
                  Lapisan API &amp; Otorisasi
                </p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Next.js Route Handlers &amp; Pemeriksaan Matriks Peran
                </p>
                <p className="mt-1 text-xs text-indigo-200/80">
                  Validasi token JWKS, penyaringan visibilitas item, kontrol revisi, dan webhook Git
                </p>
              </motion.div>

              <motion.div
                style={prefersReducedMotion ? undefined : { y: archTier3Y }}
                className="rounded-xl border border-slate-800 bg-slate-950 p-5"
              >
                <p className="text-xs font-semibold text-slate-400">
                  Lapisan Identitas &amp; Data
                </p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Neon Managed Better Auth &amp; Neon PostgreSQL
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Menyimpan proyek, item terstruktur, dokumen, test run, lampiran feedback, dan audit log
                </p>
              </motion.div>
            </motion.div>
          </div>

          <div className="mt-14 grid gap-6 border-t border-slate-800 pt-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                href: 'https://github.com/Temlearnt/agile-kanban',
                icon: GitBranch,
                title: 'Repository GitHub',
                desc: 'Kode sumber lengkap dan riwayat pembaruan.',
                cta: 'Buka repository',
              },
              {
                href: 'https://github.com/Temlearnt/agile-kanban/blob/main/README.md',
                icon: BookOpen,
                title: 'Panduan Setup',
                desc: 'Langkah instalasi, environment, dan migrasi SQL.',
                cta: 'Baca README',
              },
              {
                href: 'https://github.com/Temlearnt/agile-kanban/blob/main/cli/README.md',
                icon: Code2,
                title: 'Dokumentasi CLI',
                desc: 'Perintah pull, push, watch, dan context pack.',
                cta: 'Baca panduan CLI',
              },
              {
                href: 'https://github.com/Temlearnt/agile-kanban/blob/main/docs/EMAIL.md',
                icon: Workflow,
                title: 'Konfigurasi Email',
                desc: 'Pengaturan Resend dan trusted domain Neon Auth.',
                cta: 'Baca panduan email',
              },
            ].map((resource) => {
              const Icon = resource.icon;
              return (
                <a
                  key={resource.title}
                  href={resource.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group block rounded-lg p-2 transition-colors hover:bg-slate-800/60"
                >
                  <Icon className="h-4 w-4 text-indigo-400" />
                  <h3 className="mt-3 text-sm font-semibold text-white">
                    {resource.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {resource.desc}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 group-hover:text-indigo-200">
                    {resource.cta}
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 5: Concept 5 (Gentle Horizon Settle) — Editorial FAQ + Natural Closing CTA */}
      <section className="bg-white px-6 py-24">
        <div ref={closingSectionRef} className="perspective-deep mx-auto max-w-[1160px] relative">
          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : {
                    rotateX: closingRotateX,
                    y: closingY,
                    opacity: closingOpacity,
                    transformStyle: 'preserve-3d',
                  }
            }
            className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-start"
          >
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                Mulai kelola backlog proyek dari satu tempat.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Buat proyek pertama dengan akun Anda, atau masuk memakai email yang telah menerima tautan undangan dari pemilik proyek.
              </p>
              <div className="mt-6">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                >
                  Masuk ke FlowBoard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900">
                    <span>{item.q}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2.5 pr-6 text-sm leading-relaxed text-slate-600">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-[#F8F9FB] px-6 py-7 text-xs text-slate-500">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-slate-800">
            <FlowBoardIcon size={22} />
            <span className="font-display font-semibold">flowboard</span>
          </Link>
          <span>© 2026 FlowBoard · Ruang kerja backlog proyek</span>
          <div className="flex items-center gap-5">
            <a
              href="https://github.com/Temlearnt/agile-kanban"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900"
            >
              GitHub
            </a>
            <Link href="/login" className="hover:text-slate-900">
              Masuk
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
