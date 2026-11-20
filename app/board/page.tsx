'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Logo } from '../../components/Logo';
import { LoadingScreen } from '../../components/LoadingScreen';
import {
  KanbanCard,
  KanbanColumn,
  CardHistoryItem,
  CardComment,
  CardBugReport,
  Priority,
  UserRole,
} from '../../lib/types';
import { isNeonConfigured, neon } from '../../lib/neon';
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
  LogOut,
  Calendar,
  CheckSquare,
  AlertTriangle,
  MoveRight,
  Menu,
  X,
  Layers,
  CircleDashed,
  CircleCheck,
  BarChart3,
  UsersRound,
} from 'lucide-react';

export default function BoardPage() {
  const router = useRouter();

  const [userRole, setUserRole] = useState<UserRole>('viewer');
  const [userName, setUserName] = useState('Pengguna');
  const [projectName, setProjectName] = useState('Proyek');
  const [projectKey, setProjectKey] = useState('default');
  const [releaseVersion, setReleaseVersion] = useState('1.0.0');
  const [releaseRevision, setReleaseRevision] = useState(0);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(35);

  // Board Data State
  const [columns, setColumns] = useState<KanbanColumn[]>([]);
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [history, setHistory] = useState<CardHistoryItem[]>([]);
  const [comments, setComments] = useState<CardComment[]>([]);
  const [bugReports, setBugReports] = useState<Record<string, CardBugReport>>({});

  const boardRef = useRef({ columns, cards, history, comments });
  const userIdRef = useRef<string | null>(null);
  const projectKeyRef = useRef('default');
  const revisionRef = useRef(0);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadBoard = async () => {
      setLoadingProgress(55);
      if (!isNeonConfigured || !neon) {
        setSyncMessage('Neon belum dikonfigurasi.');
        setLoadingProgress(100); setIsAppLoading(false); return;
      }
      const { data: { session }, error: authError } = await neon.auth.getSession();
      if (cancelled) return;
      if (authError || !session) { router.replace('/login'); return; }
      userIdRef.current = session.user.id;
      setUserName(session.user.email?.split('@')[0] || 'Pengguna');
      projectKeyRef.current = new URLSearchParams(window.location.search).get('project') || 'default';
      setProjectKey(projectKeyRef.current);
      const response = await fetch(`/api/board?project=${encodeURIComponent(projectKeyRef.current)}`, {
        headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store',
      });
      if (cancelled) return;
      const result = await response.json();
      if (!response.ok) {
        setSyncMessage(result.error || 'Gagal memuat proyek.');
      } else if (!result.project) {
        setSyncMessage('Proyek tidak ditemukan di akun ini.');
        router.replace('/dashboard'); return;
      } else {
        const data = result.project;
        const nextBoard = {
          columns: Array.isArray(data.data?.columns) ? data.data.columns : [],
          cards: Array.isArray(data.data?.cards) ? data.data.cards : [],
          history: Array.isArray(data.data?.history) ? data.data.history : [],
          comments: Array.isArray(data.data?.comments) ? data.data.comments : [],
        };
        setProjectName(data.name || 'Proyek');
        const initialReleaseVersion = `${data.release_major ?? 1}.${data.release_minor ?? 0}.${data.release_patch ?? 0}`;
        setReleaseVersion(initialReleaseVersion);
        setReleaseRevision(data.release_revision ?? 0);
        setUserRole(data.role || 'viewer');
        boardRef.current = nextBoard;
        revisionRef.current = data.revision;
        setColumns(nextBoard.columns); setCards(nextBoard.cards);
        setHistory(nextBoard.history); setComments(nextBoard.comments);
        const bugResponse = await fetch(`/api/card-bugs?project=${encodeURIComponent(projectKeyRef.current)}`, { headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store' });
        if (bugResponse.ok) {
          const bugData = await bugResponse.json();
          setBugReports(Object.fromEntries((bugData.reports || []).map((report: CardBugReport) => [report.cardId, report])));
        }
        setSyncMessage(`Tersinkron ? revision ${data.revision}`);
      }
      setLoadingProgress(100); setIsAppLoading(false);
    };
    void loadBoard().catch((error: unknown) => {
      if (cancelled) return;
      setSyncMessage(error instanceof Error ? error.message : 'Gagal memuat proyek.');
      setLoadingProgress(100); setIsAppLoading(false);
    });
    return () => { cancelled = true; };
  }, [router]);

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

  // Persist a full snapshot so the CLI can pull and push the same board.
  const saveBoardPart = (patch: Partial<typeof boardRef.current>) => {
    const next = { ...boardRef.current, ...patch };
    boardRef.current = next;
    const neonClient = neon;
      if (!neonClient || !userIdRef.current) return;
      if (userRole === 'viewer') { setSyncMessage('Mode Viewer: perubahan tidak dapat disimpan.'); return; }

    syncQueueRef.current = syncQueueRef.current.then(async () => {
      const expectedRevision = revisionRef.current;
      const { data: { session }, error } = await neonClient.auth.getSession();
      if (error || !session) {
        setSyncMessage('Sesi habis. Masuk kembali untuk menyimpan perubahan.');
        return;
      }
      const response = await fetch(`/api/board?project=${encodeURIComponent(projectKeyRef.current)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neonClient.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ data: next, expectedRevision }),
      });
      const result = await response.json();
      if (!response.ok) {
        setSyncMessage(result.error || 'Versi server berubah. Muat ulang website untuk memuat versi terbaru.');
        return;
      }
      revisionRef.current = result.revision;
      if (result.release) {
        const version = `${result.release.major}.${result.release.minor}.${result.release.patch}`;
        setReleaseVersion(version);
        setReleaseRevision(result.release.revision);
        if (result.releasesCreated > 0) addToast('success', 'Task selesai di-deploy', `Versi proyek sekarang v${version} · revisi ${result.release.revision}.`);
      }
      setSyncMessage(`Tersinkron · revision ${result.revision}`);
    }).catch((error: unknown) => {
      setSyncMessage(error instanceof Error ? error.message : 'Gagal menyinkronkan board.');
    });
  };

  const saveCards = (newCards: KanbanCard[]) => {
    setCards(newCards);
    saveBoardPart({ cards: newCards });
  };

  const saveHistory = (newHistory: CardHistoryItem[]) => {
    setHistory(newHistory);
    saveBoardPart({ history: newHistory });
  };

  const saveComments = (newComments: CardComment[]) => {
    setComments(newComments);
    saveBoardPart({ comments: newComments });
  };

  const saveBugReport = async (cardId: string, description: string, image: File | null) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const form = new FormData();
    form.set('project', projectKeyRef.current); form.set('cardId', cardId); form.set('description', description);
    if (image) form.set('image', image);
    const response = await fetch('/api/card-bugs', { method: 'POST', headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, body: form });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menyimpan temuan bug.');
    setBugReports((current) => ({ ...current, [cardId]: { ...body.report, messages: current[cardId]?.messages || [] } }));
  };

  const clearBugReport = async (cardId: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch(`/api/card-bugs?project=${encodeURIComponent(projectKeyRef.current)}&cardId=${encodeURIComponent(cardId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` } });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal menghapus temuan bug.');
    setBugReports((current) => { const next = { ...current }; delete next[cardId]; return next; });
  };

  const loadBugImage = async (cardId: string) => {
    if (!neon) return null;
    const response = await fetch(`/api/card-bugs?project=${encodeURIComponent(projectKeyRef.current)}&cardId=${encodeURIComponent(cardId)}`, { headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store' });
    if (!response.ok) return null;
    const body = await response.json();
    return body.reports?.[0]?.imageDataUrl || null;
  };

  const handleBugWorkflowAction = async (cardId: string, action: 'submit_fix' | 'verify' | 'reopen' | 'comment', message?: string) => {
    if (!neon) throw new Error('Autentikasi belum siap.');
    const response = await fetch('/api/card-bugs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
      body: JSON.stringify({ project: projectKeyRef.current, cardId, action, message }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Gagal memperbarui laporan bug.');
    const refreshed = await fetch(`/api/card-bugs?project=${encodeURIComponent(projectKeyRef.current)}&cardId=${encodeURIComponent(cardId)}`, {
      headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` }, cache: 'no-store',
    });
    const refreshedBody = await refreshed.json();
    if (!refreshed.ok || !refreshedBody.reports?.[0]) throw new Error(refreshedBody.error || 'Laporan berhasil diperbarui, tetapi gagal memuat ulang detailnya.');
    setBugReports((current) => ({ ...current, [cardId]: refreshedBody.reports[0] }));
  };

  const saveColumns = (newCols: KanbanColumn[]) => {
    setColumns(newCols);
    saveBoardPart({ columns: newCols });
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

  // Logout
  const handleLogout = async () => {
    if (neon && isNeonConfigured) await neon.auth.signOut();
    router.push('/login');
  };

  // --- MOVE CARD LOGIC WITH WIP LIMIT VALIDATION ---
  const handleMoveCard = (cardId: string, targetColId: string) => {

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
    setDraggedCardId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
  };

  const handleDragOver = (e: React.DragEvent, columnId: string) => {
    e.preventDefault();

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

  // --- COMMENTS HANDLER ---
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
  const doneCount = cards.filter((card) => /done|selesai/i.test(columns.find((column) => column.id === card.columnId)?.name || '')).length;
  const inProgressCount = cards.filter((card) => /progress|dikerjakan|berjalan/i.test(columns.find((column) => column.id === card.columnId)?.name || '')).length;
  const progressPercent = cards.length ? Math.round((doneCount / cards.length) * 100) : 0;

  return (
    <div className="min-h-screen flex bg-[#f6f7fb] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans relative">
      {/* Loading Splash Screen */}
      {isAppLoading && <LoadingScreen progress={loadingProgress} />}

      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />

      {/* --- SIDEBAR (Desktop & Mobile Drawer) --- */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-52 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col">
          {/* Logo & Mobile Close */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <Link href="/">
              <Logo size={28} showTagline={false} />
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
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{projectName}</p><p className="mt-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{releaseRevision > 0 ? `v${releaseVersion} · rilis #${releaseRevision}` : 'Belum deploy · v1.0.0'}</p>
            <Link href="/dashboard" className="text-[11px] text-indigo-600 mt-0.5 inline-block">Semua proyek</Link>
          </div>

          {/* Nav Links */}
          <nav className="px-3 flex flex-col gap-1 mt-2">
            <button
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
            >
              <Kanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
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
            {userRole !== 'viewer' && <button
              onClick={() => setIsSettingsOpen(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              Pengaturan
            </button>}
          </nav>
        </div>

        {/* Bottom User & Role Switcher */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
          {/* User profile & logout */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <div className="truncate text-left">
                <p className="text-xs font-semibold truncate text-slate-800 dark:text-slate-200">
                  {userName}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  Sinkronisasi akun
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
                {projectName}
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{cards.length} kartu</span><span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">{releaseRevision > 0 ? `v${releaseVersion} · rilis #${releaseRevision}` : 'Belum deploy · v1.0.0'}</span>
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                {projectName} &bull; {syncMessage || 'Menghubungkan ke backend...'}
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
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="hidden sm:block text-xs px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
              className="hidden md:block text-xs px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Semua Epic</option>
              {epics.map((epic) => (
                <option key={epic} value={epic}>
                  {epic}
                </option>
              ))}
            </select>

            {(userRole === 'admin' || userRole === 'superadmin') && <Link
              href={`/project-members?project=${encodeURIComponent(projectKey)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-600"
            ><UsersRound className="h-3.5 w-3.5" /><span className="hidden sm:inline">Anggota</span></Link>}

            {userRole !== 'viewer' && <button
              onClick={() => {
                setTargetColumnForNewCard('backlog');
                setIsNewCardModalOpen(true);
              }}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Tambah Kartu</span>
            </button>}
          </div>
        </header>

        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 px-4 sm:px-6 pt-4 pb-3 shrink-0">
          {[
            { label: 'Total kartu', value: cards.length, Icon: Layers },
            { label: 'Dikerjakan', value: inProgressCount, Icon: CircleDashed },
            { label: 'Selesai', value: doneCount, Icon: CircleCheck },
            { label: 'Progres proyek', value: `${progressPercent}%`, Icon: BarChart3 },
          ].map(({ label, value, Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500 dark:bg-indigo-950/60"><Icon className="h-4 w-4" /></span>
            <div><p className="text-lg font-medium leading-none text-slate-800 dark:text-slate-100">{value}</p><p className="mt-1 text-[9px] text-slate-400">{label}</p></div>
          </div>)}
        </section>

        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-5 text-[11px]">
            <span className="border-b-2 border-indigo-500 py-3 font-semibold text-indigo-600">Papan Kanban</span>
            <button onClick={() => setIsHistoryDrawerOpen(true)} className="py-3 text-slate-500 hover:text-indigo-600">Histori perpindahan</button>
          </div>
          <span className="hidden sm:inline text-[9px] text-slate-400">{syncMessage || 'Perubahan tersimpan di akun Anda'}</span>
        </div>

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
                className="px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 transition-colors flex items-center gap-1 shrink-0"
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
        <div className="flex-1 overflow-x-auto overflow-y-hidden p-4 sm:p-6 bg-[#f6f7fb] dark:bg-slate-950">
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
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30 dark:bg-indigo-950/20'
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
                      const isDraggable = userRole !== 'viewer';
                      const isDragging = draggedCardId === card.id;

                      return (
                        <div
                          key={card.id}
                          draggable={isDraggable}
                          onDragStart={(e) => handleDragStart(e, card.id)}
                          onClick={() => setActiveCardModal(card)}
                          className={`group p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all hover:border-indigo-200 hover:shadow-md flex flex-col gap-2 text-left select-none relative ${
                            isDragging ? 'card-3d-dragging ring-2 ring-indigo-500' : ''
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
                          {bugReports[card.id] && <span className="inline-flex w-fit items-center gap-1 rounded-full bg-rose-100 px-2 py-1 text-[9px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"><AlertTriangle className="h-3 w-3" /> Bug ditemukan</span>}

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
                                  className="bg-indigo-500 h-full rounded-full transition-all duration-300"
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
                              {userRole !== 'viewer' && (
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
                                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-indigo-600 transition-opacity"
                                >
                                  <MoveRight className="w-3 h-3" />
                                </button>
                              )}

                              {/* Assignee Avatar */}
                              <span
                                title={card.assignee.name}
                                className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[9px] flex items-center justify-center ring-1 ring-white dark:ring-slate-900"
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
                          {userRole !== 'viewer'
                            ? 'Tarik kartu ke sini atau buat baru'
                            : 'Kolom ini masih kosong'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Column Bottom Quick Add (Admin Only) */}
                  {userRole !== 'viewer' && (
                    <div className="p-2 border-t border-slate-200/60 dark:border-slate-800/80">
                      <button
                        onClick={() => {
                          setTargetColumnForNewCard(column.id);
                          setIsNewCardModalOpen(true);
                        }}
                        className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded-lg flex items-center justify-center gap-1.5 transition-colors"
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
        bugReport={activeCardModal ? bugReports[activeCardModal.id] || null : null}
        onSaveBugReport={saveBugReport}
        onClearBugReport={clearBugReport}
        onLoadBugImage={loadBugImage}
        onBugWorkflowAction={handleBugWorkflowAction}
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
        projectKey={projectKey}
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
