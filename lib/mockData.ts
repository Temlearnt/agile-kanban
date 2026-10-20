import { KanbanColumn, KanbanCard, CardHistoryItem, CardComment } from './types';

export const INITIAL_COLUMNS: KanbanColumn[] = [
  {
    id: 'backlog',
    name: 'Backlog',
    wipLimit: null,
    color: '#64748B', // slate
    description: 'Ide & kebutuhan fitur company profile yang belum dijadwalkan.',
  },
  {
    id: 'todo',
    name: 'To Do',
    wipLimit: null,
    color: '#0284C7', // sky
    description: 'Tugas yang siap dikerjakan pada sprint saat ini.',
  },
  {
    id: 'in_progress',
    name: 'In Progress',
    wipLimit: 1, // Strictly 1 task as specified in the brief!
    color: '#D97706', // amber
    description: 'Sedang aktif dikerjakan. Batas WIP ketat = 1 tugas!',
  },
  {
    id: 'review',
    name: 'Review',
    wipLimit: null,
    color: '#7C3AED', // violet
    description: 'Menunggu review internal atau persetujuan stakeholder/klien.',
  },
  {
    id: 'done',
    name: 'Done',
    wipLimit: null,
    color: '#10B981', // emerald
    description: 'Fitur selesai, lolos uji, dan siap dipublikasikan.',
  },
];

export const INITIAL_CARDS: KanbanCard[] = [
  {
    id: 'card-1',
    columnId: 'in_progress',
    title: 'Implementasi Hero Section & Visual Branding',
    description: 'Membangun komponen hero section interaktif dengan copywriting baru, animasi transisi halus, dan CTA konversi tinggi.',
    epic: 'UI / UX Design',
    priority: 'high',
    assignee: {
      name: 'Rian Developer',
      initials: 'RD',
    },
    dueDate: '2026-10-25',
    checklist: [
      { id: 'cl-1', text: 'Typography & typography scaling', completed: true },
      { id: 'cl-2', text: 'Responsive layout mobile & tablet', completed: true },
      { id: 'cl-3', text: 'Optimasi WebP gambar hero', completed: false },
      { id: 'cl-4', text: 'A/B testing penempatan CTA', completed: false },
    ],
    createdAt: '2026-10-18T09:00:00Z',
    updatedAt: '2026-10-19T14:30:00Z',
  },
  {
    id: 'card-2',
    columnId: 'todo',
    title: 'Integrasi Form Kontak & Notifikasi Email',
    description: 'Menyediakan form kontak dengan validasi reCAPTCHA, sanitasi input, dan auto-reply email konfirmasi ke klien.',
    epic: 'Backend & API',
    priority: 'medium',
    assignee: {
      name: 'Rian Developer',
      initials: 'RD',
    },
    dueDate: '2026-10-28',
    checklist: [
      { id: 'cl-5', text: 'Schema validasi Zod untuk field pesan', completed: true },
      { id: 'cl-6', text: 'Integrasi Resend / SMTP service', completed: false },
      { id: 'cl-7', text: 'Tes rate-limiting anti spam', completed: false },
    ],
    createdAt: '2026-10-17T11:00:00Z',
    updatedAt: '2026-10-17T11:00:00Z',
  },
  {
    id: 'card-3',
    columnId: 'review',
    title: 'Halaman Portofolio & Studi Kasus',
    description: 'Menampilkan galeri karya terbaik perusahaan dengan filter kategori industri, mockup interaktif, dan metrik dampak bisnis.',
    epic: 'Content & Layout',
    priority: 'high',
    assignee: {
      name: 'Siti Desainer',
      initials: 'SD',
    },
    dueDate: '2026-10-22',
    checklist: [
      { id: 'cl-8', text: 'Kurasi 6 studi kasus utama', completed: true },
      { id: 'cl-9', text: 'Modal zoom galeri gambar', completed: true },
      { id: 'cl-10', text: 'Review copywriting oleh stakeholder', completed: true },
    ],
    createdAt: '2026-10-15T08:00:00Z',
    updatedAt: '2026-10-19T10:15:00Z',
  },
  {
    id: 'card-4',
    columnId: 'done',
    title: 'Audit Arsitektur Informasi & Sitemap',
    description: 'Menyusun pohon navigasi situs, hierarki halaman (Home, About, Services, Case Studies, Contact), dan wireframe lo-fi.',
    epic: 'Strategy',
    priority: 'medium',
    assignee: {
      name: 'Putu Project Lead',
      initials: 'PP',
    },
    dueDate: '2026-10-14',
    checklist: [
      { id: 'cl-11', text: 'Wawancara stakeholder internal', completed: true },
      { id: 'cl-12', text: 'Penyusunan sitemap visual', completed: true },
      { id: 'cl-13', text: 'Sign-off approval dokumen sitemap', completed: true },
    ],
    createdAt: '2026-10-10T10:00:00Z',
    updatedAt: '2026-10-14T17:00:00Z',
  },
  {
    id: 'card-5',
    columnId: 'backlog',
    title: 'Multi-bahasa (ID & EN) dengan i18n',
    description: 'Mempersiapkan lokalisasi konten company profile untuk pasar global dalam bahasa Indonesia dan Inggris.',
    epic: 'Global Expansion',
    priority: 'low',
    assignee: {
      name: 'Rian Developer',
      initials: 'RD',
    },
    dueDate: '2026-11-10',
    checklist: [
      { id: 'cl-14', text: 'Ekstraksi kamus string UI', completed: false },
      { id: 'cl-15', text: 'Dropdown selector bahasa di navbar', completed: false },
    ],
    createdAt: '2026-10-18T16:00:00Z',
    updatedAt: '2026-10-18T16:00:00Z',
  },
  {
    id: 'card-6',
    columnId: 'backlog',
    title: 'Audit Kecepatan & Optimasi Core Web Vitals',
    description: 'Memastikan skor Lighthouse Performance > 95 untuk perangkat seluler dan desktop sebelum peluncuran resmi.',
    epic: 'Performance',
    priority: 'medium',
    assignee: {
      name: 'Rian Developer',
      initials: 'RD',
    },
    dueDate: '2026-11-05',
    checklist: [
      { id: 'cl-16', text: 'Optimasi preloading Google Font', completed: false },
      { id: 'cl-17', text: 'Minifikasi bundle JavaScript Next.js', completed: false },
    ],
    createdAt: '2026-10-19T08:00:00Z',
    updatedAt: '2026-10-19T08:00:00Z',
  },
];

export const INITIAL_HISTORY: CardHistoryItem[] = [
  {
    id: 'hist-1',
    cardId: 'card-1',
    cardTitle: 'Implementasi Hero Section & Visual Branding',
    action: 'Memindahkan kartu',
    fromColumn: 'To Do',
    toColumn: 'In Progress',
    userName: 'Rian Developer',
    userRole: 'admin',
    timestamp: '2026-10-19T14:30:00Z',
  },
  {
    id: 'hist-2',
    cardId: 'card-3',
    cardTitle: 'Halaman Portofolio & Studi Kasus',
    action: 'Memindahkan kartu',
    fromColumn: 'In Progress',
    toColumn: 'Review',
    userName: 'Siti Desainer',
    userRole: 'admin',
    timestamp: '2026-10-19T10:15:00Z',
  },
  {
    id: 'hist-3',
    cardId: 'card-4',
    cardTitle: 'Audit Arsitektur Informasi & Sitemap',
    action: 'Menyelesaikan kartu',
    fromColumn: 'Review',
    toColumn: 'Done',
    userName: 'Putu Project Lead',
    userRole: 'admin',
    timestamp: '2026-10-14T17:00:00Z',
  },
];

export const INITIAL_COMMENTS: CardComment[] = [
  {
    id: 'comm-1',
    cardId: 'card-3',
    userName: 'Budi (Klien/Viewer)',
    userRole: 'viewer',
    text: 'Mohon pastikan logo klien di bagian studi kasus sudah memakai versi resolusi tinggi SVG.',
    createdAt: '2026-10-19T11:00:00Z',
  },
  {
    id: 'comm-2',
    cardId: 'card-3',
    userName: 'Rian Developer',
    userRole: 'admin',
    text: 'Siap Pak Budi, semua logo vektor sudah dimasukkan dan diverifikasi di layar Retina.',
    createdAt: '2026-10-19T11:45:00Z',
  },
];
