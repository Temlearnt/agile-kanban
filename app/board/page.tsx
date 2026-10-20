'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Logo } from '../../components/Logo';
import { LoadingScreen } from '../../components/LoadingScreen';
import {
  KanbanCard,
  KanbanColumn,
  CardHistoryItem,
  CardComment,
  UserRole,
  Priority,
} from '../../lib/types';
import {
  INITIAL_COLUMNS,
  INITIAL_CARDS,
  INITIAL_HISTORY,
  INITIAL_COMMENTS,
} from '../../lib/mockData';
import { isSupabaseConfigured } from '../../lib/supabase';
import { generateId, getNowIso } from '../../lib/utils';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { CardDetailModal } from '../../components/CardDetailModal';
import { NewCardModal } from '../../components/NewCardModal';
import { SettingsModal } from '../../components/SettingsModal';
import { HistoryDrawer } from '../../components/HistoryDrawer';
import {
  Kanban,
  Clock,
  Settings,
  Plus,
  Search,
  ShieldCheck,
  Eye,
  LogOut,
  Calendar,
  CheckSquare,
  AlertTriangle,
  MoveRight,
  Menu,
  X,
} from 'lucide-react';

export default function BoardPage() {
  const router = useRouter();

  // Role & User State
  const [userRole, setUserRole] = useState<UserRole>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const paramRole = urlParams.get('role');
      if (paramRole === 'admin' || paramRole === 'viewer') return paramRole;
      const storedRole = localStorage.getItem('flowboard_role') as UserRole;
      if (storedRole === 'admin' || storedRole === 'viewer') return storedRole;
    }
    return 'admin';
  });

  const [userName, setUserName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const paramRole = urlParams.get('role');
      if (paramRole === 'admin') return 'Rian Developer (Admin)';
      if (paramRole === 'viewer') return 'Budi Stakeholder (Viewer)';
      const storedRole = localStorage.getItem('flowboard_role') as UserRole;
      if (storedRole === 'viewer') return 'Budi Stakeholder';
    }
    return 'Rian Developer';
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(35);

  useEffect(() => {
    const timer1 = setTimeout(() => setLoadingProgress(75), 180);
    const timer2 = setTimeout(() => setLoadingProgress(100), 400);
    const timer3 = setTimeout(() => setIsAppLoading(false), 600);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  // Board Data State
  const [columns, setColumns] = useState<KanbanColumn[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('flowboard_columns');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return INITIAL_COLUMNS;
  });

  const [cards, setCards] = useState<KanbanCard[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('flowboard_cards');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return INITIAL_CARDS;
  });

  const [history, setHistory] = useState<CardHistoryItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('flowboard_history');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return INITIAL_HISTORY;
  });

  const [comments, setComments] = useState<CardComment[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('flowboard_comments');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return INITIAL_COMMENTS;
  });

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [selectedEpic, setSelectedEpic] = useState<string>('all');

  // Modals & Drawers State
  const [activeCardModal, setActiveCardModal] = useState<KanbanCard | null>(null);
  const [isNewCardModalOpen, setIsNewCardModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [targetColumnForNewCard, setTargetColumnForNewCard] = useState<string>('backlog');

  // Toast System
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Drag and drop tracking
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);

  // Save to localStorage
  const saveCards = (newCards: KanbanCard[]) => {
    setCards(newCards);
    if (typeof window !== 'undefined') {
      localStorage.setItem('flowboard_cards', JSON.stringify(newCards));
    }
  };

  const saveHistory = (newHistory: CardHistoryItem[]) => {
    setHistory(newHistory);
    if (typeof window !== 'undefined') {
      localStorage.setItem('flowboard_history', JSON.stringify(newHistory));
    }
  };

  const saveComments = (newComments: CardComment[]) => {
    setComments(newComments);
    if (typeof window !== 'undefined') {
      localStorage.setItem('flowboard_comments', JSON.stringify(newComments));
    }
  };

  const saveColumns = (newCols: KanbanColumn[]) => {
    setColumns(newCols);
    if (typeof window !== 'undefined') {
      localStorage.setItem('flowboard_columns', JSON.stringify(newCols));
    }
  };

  const addToast = (type: 'success' | 'warning' | 'error' | 'info', title: string, message?: string) => {
    const newToast: ToastMessage = {
      id: generateId('toast'),
      type,
      title,
      message,
    };
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
    }, 4500);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Toggle user role instantly for testing
  const toggleRole = () => {
    const nextRole: UserRole = userRole === 'admin' ? 'viewer' : 'admin';
    setUserRole(nextRole);
    const newName = nextRole === 'admin' ? 'Rian Developer' : 'Budi Stakeholder';
    setUserName(newName);
    localStorage.setItem('flowboard_role', nextRole);
    addToast(
      'info',
      `Beralih Peran: ${nextRole.toUpperCase()}`,
      nextRole === 'admin'
        ? 'Anda sekarang memiliki akses penuh (CRUD, drag-and-drop, pengaturan).'
        : 'Anda sekarang berada dalam mode Viewer (Hanya melihat papan & memberi komentar).'
    );
  };

  // Logout
  const handleLogout = () => {
    localStorage.removeItem('flowboard_role');
    router.push('/login');
  };

  // --- MOVE CARD LOGIC WITH WIP LIMIT VALIDATION ---
  const handleMoveCard = (cardId: string, targetColId: string) => {
    if (userRole !== 'admin') {
      addToast('error', 'Akses Ditolak', 'Peran Viewer tidak memiliki hak untuk memindahkan kartu.');
      return;
    }

    const card = cards.find((c) => c.id === cardId);
    if (!card || card.columnId === targetColId) return;

    const sourceCol = columns.find((c) => c.id === card.columnId);
    const targetCol = columns.find((c) => c.id === targetColId);

    if (!targetCol) return;

    // Check WIP limit on target column
    if (targetCol.wipLimit !== null) {
      const currentCardsInTarget = cards.filter((c) => c.columnId === targetColId).length;
      if (currentCardsInTarget >= targetCol.wipLimit) {
        addToast(
          'warning',
          `Batas WIP Terlampaui di Kolom "${targetCol.name}"!`,
          `Kolom ini dibatasi maksimal ${targetCol.wipLimit} kartu aktif. Selesaikan kartu yang ada terlebih dahulu.`
        );
        return;
      }
    }

    // Perform Move
    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        return {
          ...c,
          columnId: targetColId,
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);

    // Update active modal card if open
    if (activeCardModal && activeCardModal.id === cardId) {
      setActiveCardModal({
        ...activeCardModal,
        columnId: targetColId,
      });
    }

    // Record History
    const historyEntry: CardHistoryItem = {
      id: generateId('hist'),
      cardId: card.id,
      cardTitle: card.title,
      action: 'Memindahkan kartu',
      fromColumn: sourceCol?.name || card.columnId,
      toColumn: targetCol.name,
      userName,
      userRole,
      timestamp: getNowIso(),
    };

    saveHistory([historyEntry, ...history]);

    addToast(
      'success',
      'Kartu Berhasil Dipindahkan',
      `"${card.title}" dipindahkan ke ${targetCol.name}.`
    );
  };

  // --- HTML5 DRAG & DROP HANDLERS ---
  const handleDragStart = (e: React.DragEvent, cardId: string) => {
    if (userRole !== 'admin') {
      e.preventDefault();
      return;
    }
    setDraggedCardId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
  };

  const handleDragOver = (e: React.DragEvent, columnId: string) => {
    e.preventDefault();
    if (userRole !== 'admin') return;
    setDragOverColumnId(columnId);
  };

  const handleDragLeave = () => {
    setDragOverColumnId(null);
  };

  const handleDrop = (e: React.DragEvent, targetColumnId: string) => {
    e.preventDefault();
    setDragOverColumnId(null);
    const cardId = e.dataTransfer.getData('text/plain') || draggedCardId;
    if (cardId) {
      handleMoveCard(cardId, targetColumnId);
    }
    setDraggedCardId(null);
  };

  // --- CARD CRUD HANDLERS ---
  const handleCreateCard = (newCardData: {
    title: string;
    description: string;
    epic: string;
    priority: Priority;
    columnId: string;
    assigneeName: string;
    dueDate: string;
    checklistItems: string[];
  }) => {
    // Check WIP limit on target column
    const targetCol = columns.find((c) => c.id === newCardData.columnId);
    if (targetCol && targetCol.wipLimit !== null) {
      const currentCount = cards.filter((c) => c.columnId === newCardData.columnId).length;
      if (currentCount >= targetCol.wipLimit) {
        addToast(
          'warning',
          `Batas WIP Terlampaui di "${targetCol.name}"!`,
          `Batas maksimal adalah ${targetCol.wipLimit} kartu. Kartu tidak dapat dibuat langsung di kolom ini.`
        );
        return;
      }
    }

    const newCard: KanbanCard = {
      id: generateId('card'),
      columnId: newCardData.columnId,
      title: newCardData.title,
      description: newCardData.description,
      epic: newCardData.epic,
      priority: newCardData.priority,
      assignee: {
        name: newCardData.assigneeName,
        initials: newCardData.assigneeName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
      },
      dueDate: newCardData.dueDate,
      checklist: newCardData.checklistItems.map((text, idx) => ({
        id: generateId(`cl-${idx}`),
        text,
        completed: false,
      })),
      createdAt: getNowIso(),
      updatedAt: getNowIso(),
    };

    saveCards([newCard, ...cards]);

    // Record history
    const historyEntry: CardHistoryItem = {
      id: generateId('hist'),
      cardId: newCard.id,
      cardTitle: newCard.title,
      action: 'Membuat kartu baru',
      toColumn: targetCol?.name || newCard.columnId,
      userName,
      userRole,
      timestamp: getNowIso(),
    };
    saveHistory([historyEntry, ...history]);

    addToast('success', 'Kartu Berhasil Dibuat', `"${newCard.title}" siap dikerjakan.`);
  };

  const handleDeleteCard = (cardId: string) => {
    if (userRole !== 'admin') {
      addToast('error', 'Akses Ditolak', 'Hanya Admin yang dapat menghapus kartu.');
      return;
    }

    const card = cards.find((c) => c.id === cardId);
    const updated = cards.filter((c) => c.id !== cardId);
    saveCards(updated);

    if (card) {
      const historyEntry: CardHistoryItem = {
        id: generateId('hist'),
        cardId,
        cardTitle: card.title,
        action: 'Menghapus kartu',
        userName,
        userRole,
        timestamp: getNowIso(),
      };
      saveHistory([historyEntry, ...history]);
    }

    addToast('info', 'Kartu Dihapus', 'Kartu telah berhasil dihapus dari papan.');
  };

  // --- CHECKLIST HANDLERS ---
  const handleToggleChecklist = (cardId: string, itemId: string) => {
    if (userRole !== 'admin') {
      addToast('error', 'Akses Ditolak', 'Viewer tidak dapat mengubah checklist sub-tugas.');
      return;
    }

    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        return {
          ...c,
          checklist: c.checklist.map((item) =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
          ),
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handleAddChecklistItem = (cardId: string, text: string) => {
    if (userRole !== 'admin') return;

    const newItem = {
      id: generateId('cl'),
      text,
      completed: false,
    };

    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        return {
          ...c,
          checklist: [...c.checklist, newItem],
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  const handleDeleteChecklistItem = (cardId: string, itemId: string) => {
    if (userRole !== 'admin') return;

    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        return {
          ...c,
          checklist: c.checklist.filter((item) => item.id !== itemId),
          updatedAt: getNowIso(),
        };
      }
      return c;
    });

    saveCards(updatedCards);
    if (activeCardModal && activeCardModal.id === cardId) {
      const refreshed = updatedCards.find((c) => c.id === cardId);
      if (refreshed) setActiveCardModal(refreshed);
    }
  };

  // --- COMMENTS HANDLER (Admin & Viewer) ---
  const handleAddComment = (cardId: string, text: string) => {
    const newComment: CardComment = {
      id: generateId('comm'),
      cardId,
      userName,
      userRole,
      text,
      createdAt: getNowIso(),
    };

    saveComments([...comments, newComment]);
    addToast('success', 'Komentar Terkirim', 'Komentar Anda telah ditambahkan.');
  };

  // --- SETTINGS WIP LIMIT HANDLER ---
  const handleUpdateWipLimit = (columnId: string, limit: number | null) => {
    const updated = columns.map((col) =>
      col.id === columnId ? { ...col, wipLimit: limit } : col
    );
    saveColumns(updated);
    addToast('success', 'WIP Limit Diperbarui', 'Konfigurasi batas kartu aktif tersimpan.');
  };

  // --- BACKUP & RESET ---
  const handleExportData = () => {
    const data = {
      columns,
      cards,
      history,
      comments,
      exportedAt: getNowIso(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowboard-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Data Diekspor', 'File JSON backup FlowBoard berhasil diunduh.');
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.cards && parsed.columns) {
          saveCards(parsed.cards);
          saveColumns(parsed.columns);
          if (parsed.history) saveHistory(parsed.history);
          if (parsed.comments) saveComments(parsed.comments);
          addToast('success', 'Data Berhasil Diimpor', 'Papan telah diperbarui dari file cadangan.');
        } else {
          addToast('error', 'Format File Tidak Valid', 'Struktur file JSON tidak sesuai.');
        }
      } catch {
        addToast('error', 'Gagal Mengimpor', 'Pastikan file adalah JSON valid.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDemo = () => {
    saveCards(INITIAL_CARDS);
    saveColumns(INITIAL_COLUMNS);
    saveHistory(INITIAL_HISTORY);
    saveComments(INITIAL_COMMENTS);
    addToast('info', 'Demo Di-reset', 'Papan telah dikembalikan ke data awal company profile.');
  };

  // Filtered Cards
  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      const matchesSearch =
        card.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        card.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        card.epic.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesPriority =
        selectedPriority === 'all' || card.priority === selectedPriority;

      const matchesEpic = selectedEpic === 'all' || card.epic === selectedEpic;

      return matchesSearch && matchesPriority && matchesEpic;
    });
  }, [cards, searchQuery, selectedPriority, selectedEpic]);

  // Unique Epics
  const epics = useMemo(() => {
    return Array.from(new Set(cards.map((c) => c.epic)));
  }, [cards]);

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans relative">
      {/* Loading Splash Screen */}
      {isAppLoading && <LoadingScreen progress={loadingProgress} />}

      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />

      {/* --- SIDEBAR (Desktop & Mobile Drawer) --- */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col">
          {/* Logo & Mobile Close */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <Link href="/">
              <Logo size={28} showTagline={true} />
            </Link>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Tutup sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Project Box */}
          <div className="p-4 mx-3 my-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Proyek Aktif
            </span>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Company Profile Redesign
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">PT Solusi Digital Mandiri</p>
          </div>

          {/* Nav Links */}
          <nav className="px-3 flex flex-col gap-1 mt-2">
            <button
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300"
            >
              <Kanban className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Papan Kanban
            </button>

            <button
              onClick={() => setIsHistoryDrawerOpen(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Clock className="w-4 h-4 text-slate-400" />
              Histori Perpindahan ({history.length})
            </button>

            {/* Admin only Settings menu */}
            {userRole === 'admin' ? (
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Settings className="w-4 h-4 text-slate-400" />
                Pengaturan Sistem
              </button>
            ) : (
              <div className="px-3 py-2 text-[11px] text-slate-400 italic">
                Menu Pengaturan hanya untuk Admin
              </div>
            )}
          </nav>
        </div>

        {/* Bottom User & Role Switcher */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
          {/* Quick Role Toggle Bar */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">Peran Aktif:</span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                  userRole === 'admin'
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                }`}
              >
                {userRole === 'admin' ? <ShieldCheck className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {userRole}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleRole}
              className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline text-left"
            >
              ⇄ Ganti peran ke {userRole === 'admin' ? 'Viewer (Klien)' : 'Admin (Dev)'}
            </button>
          </div>

          {/* User profile & logout */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {userRole === 'admin' ? 'RD' : 'BS'}
              </div>
              <div className="truncate text-left">
                <p className="text-xs font-semibold truncate text-slate-800 dark:text-slate-200">
                  {userName}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {isSupabaseConfigured ? 'Supabase Sync' : 'LocalStorage Sync'}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              title="Keluar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Keluar akun"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Overlay backdrop for mobile sidebar */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* --- MAIN BOARD CONTENT --- */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Topbar */}
        <header className="h-16 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          {/* Left: Mobile hamburger + Title */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Papan Kanban Proyek
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {cards.length} kartu
                </span>
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Company Profile &bull; 5 Kolom Alur Kerja
              </p>
            </div>
          </div>

          {/* Right: Search, Filter & New Card Action */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Input */}
            <div className="relative hidden md:block w-48 lg:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tugas / epic..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="hidden sm:block text-xs px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">Semua Prioritas</option>
              <option value="high">Tinggi</option>
              <option value="medium">Sedang</option>
              <option value="low">Rendah</option>
            </select>

            {/* Epic Filter */}
            <select
              value={selectedEpic}
              onChange={(e) => setSelectedEpic(e.target.value)}
              className="hidden md:block text-xs px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">Semua Epic</option>
              {epics.map((epic) => (
                <option key={epic} value={epic}>
                  {epic}
                </option>
              ))}
            </select>

            {/* Quick Add Button (Admin only) */}
            {userRole === 'admin' ? (
              <button
                onClick={() => {
                  setTargetColumnForNewCard('backlog');
                  setIsNewCardModalOpen(true);
                }}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Tambah Kartu</span>
              </button>
            ) : (
              <span className="text-[11px] px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" /> Mode Viewer
              </span>
            )}
          </div>
        </header>

        {/* --- MOBILE COLUMN QUICK SWITCHER --- */}
        <div className="flex sm:hidden overflow-x-auto gap-1.5 px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 scrollbar-none items-center justify-start shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            Kolom:
          </span>
          {columns.map((col) => {
            const count = filteredCards.filter((c) => c.columnId === col.id).length;
            return (
              <button
                key={col.id}
                onClick={() => {
                  const el = document.getElementById(`col-view-${col.id}`);
                  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 hover:text-sky-600 transition-colors flex items-center gap-1 shrink-0"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: col.color }}
                />
                {col.name}
                <span className="text-[10px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* --- KANBAN COLUMNS CANVAS --- */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden p-4 sm:p-6 bg-slate-100/70 dark:bg-slate-950">
          <div className="perspective-deep flex gap-4 h-full items-start snap-x snap-mandatory sm:snap-none">
            {columns.map((column) => {
              const columnCards = filteredCards.filter((c) => c.columnId === column.id);
              const cardCount = columnCards.length;
              const isOverWip = column.wipLimit !== null && cardCount > column.wipLimit;
              const isAtWip = column.wipLimit !== null && cardCount === column.wipLimit;
              const isDragTarget = dragOverColumnId === column.id;

              return (
                <div
                  key={column.id}
                  id={`col-view-${column.id}`}
                  onDragOver={(e) => handleDragOver(e, column.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, column.id)}
                  className={`kanban-column flex flex-col h-full max-h-full rounded-2xl bg-slate-50/90 dark:bg-slate-900 border transition-all duration-200 shrink-0 ${
                    isDragTarget
                      ? 'border-sky-500 ring-2 ring-sky-500/20 bg-sky-50/30 dark:bg-sky-950/20'
                      : 'border-slate-200/80 dark:border-slate-800 shadow-xs'
                  }`}
                >
                  {/* Column Header */}
                  <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: column.color }}
                      />
                      <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {column.name}
                      </h2>
                    </div>

                    {/* WIP Badge Indicator */}
                    <div className="flex items-center gap-1.5">
                      {column.wipLimit !== null ? (
                        <span
                          title={
                            isOverWip
                              ? 'WIP Terlampaui!'
                              : isAtWip
                              ? 'WIP Penuh (Kapasitas Maksimal)'
                              : 'Batas WIP'
                          }
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors ${
                            isOverWip || isAtWip
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 ring-1 ring-amber-400'
                              : 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {(isOverWip || isAtWip) && <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />}
                          WIP {cardCount}/{column.wipLimit}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-400 px-1.5 py-0.5 rounded bg-slate-200/50 dark:bg-slate-800">
                          {cardCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Cards Container */}
                  <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5 min-h-0">
                    {columnCards.map((card) => {
                      const completedCount = card.checklist.filter((i) => i.completed).length;
                      const totalChecklist = card.checklist.length;
                      const isDraggable = userRole === 'admin';
                      const isDragging = draggedCardId === card.id;

                      return (
                        <div
                          key={card.id}
                          draggable={isDraggable}
                          onDragStart={(e) => handleDragStart(e, card.id)}
                          onClick={() => setActiveCardModal(card)}
                          className={`group card-3d-subtle p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-2 text-left select-none relative ${
                            isDragging ? 'card-3d-dragging ring-2 ring-sky-500' : ''
                          } ${
                            isDraggable
                              ? 'cursor-grab active:cursor-grabbing'
                              : 'cursor-pointer'
                          }`}
                        >
                          {/* Card Header: Epic & Priority */}
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate max-w-[140px]">
                              {card.epic}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded font-medium capitalize ${
                                card.priority === 'high'
                                  ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                                  : card.priority === 'medium'
                                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {card.priority === 'high' ? 'Tinggi' : card.priority === 'medium' ? 'Sedang' : 'Rendah'}
                            </span>
                          </div>

                          {/* Card Title */}
                          <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                            {card.title}
                          </h3>

                          {/* Card Description Snippet */}
                          {card.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                              {card.description}
                            </p>
                          )}

                          {/* Checklist Progress Bar */}
                          {totalChecklist > 0 && (
                            <div className="flex flex-col gap-1 pt-1">
                              <div className="flex items-center justify-between text-[10px] text-slate-400">
                                <span className="flex items-center gap-1">
                                  <CheckSquare className="w-3 h-3 text-slate-400" />
                                  {completedCount}/{totalChecklist} sub-tugas
                                </span>
                                <span>{Math.round((completedCount / totalChecklist) * 100)}%</span>
                              </div>
                              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-sky-500 h-full rounded-full transition-all duration-300"
                                  style={{ width: `${(completedCount / totalChecklist) * 100}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Footer: Due date & Assignee & Quick Move */}
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {card.dueDate || 'No date'}
                            </span>

                            <div className="flex items-center gap-1.5">
                              {/* Quick Move Button (Admin Only) */}
                              {userRole === 'admin' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const colIndex = columns.findIndex((c) => c.id === card.columnId);
                                    if (colIndex < columns.length - 1) {
                                      const nextCol = columns[colIndex + 1];
                                      handleMoveCard(card.id, nextCol.id);
                                    }
                                  }}
                                  title="Geser ke kolom berikutnya"
                                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-sky-600 transition-opacity"
                                >
                                  <MoveRight className="w-3 h-3" />
                                </button>
                              )}

                              {/* Assignee Avatar */}
                              <span
                                title={card.assignee.name}
                                className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold text-[9px] flex items-center justify-center ring-1 ring-white dark:ring-slate-900"
                              >
                                {card.assignee.initials}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Empty State */}
                    {columnCards.length === 0 && (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center">
                        <p className="text-xs font-medium text-slate-400">
                          Belum ada kartu
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {userRole === 'admin'
                            ? 'Tarik kartu ke sini atau buat baru'
                            : 'Kolom ini masih kosong'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Column Bottom Quick Add (Admin Only) */}
                  {userRole === 'admin' && (
                    <div className="p-2 border-t border-slate-200/60 dark:border-slate-800/80">
                      <button
                        onClick={() => {
                          setTargetColumnForNewCard(column.id);
                          setIsNewCardModalOpen(true);
                        }}
                        className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded-lg flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Kartu
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* --- MODALS & DRAWERS --- */}
      {/* 1. Card Detail Modal */}
      <CardDetailModal
        card={activeCardModal}
        columns={columns}
        isOpen={Boolean(activeCardModal)}
        onClose={() => setActiveCardModal(null)}
        userRole={userRole}
        userName={userName}
        onToggleChecklistItem={handleToggleChecklist}
        onAddChecklistItem={handleAddChecklistItem}
        onDeleteChecklistItem={handleDeleteChecklistItem}
        onMoveCard={handleMoveCard}
        comments={comments}
        onAddComment={handleAddComment}
        history={history}
        onDeleteCard={handleDeleteCard}
      />

      {/* 2. New Card Modal */}
      <NewCardModal
        isOpen={isNewCardModalOpen}
        onClose={() => setIsNewCardModalOpen(false)}
        columns={columns}
        defaultColumnId={targetColumnForNewCard}
        onAddCard={handleCreateCard}
      />

      {/* 3. Settings Modal (Admin Only) */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        columns={columns}
        onUpdateWipLimit={handleUpdateWipLimit}
        onExportData={handleExportData}
        onImportData={handleImportData}
        onResetDemo={handleResetDemo}
      />

      {/* 4. History Activity Drawer */}
      <HistoryDrawer
        isOpen={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        history={history}
      />
    </div>
  );
}
