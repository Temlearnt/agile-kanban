'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  KanbanCard,
  KanbanColumn,
  CardComment,
  CardHistoryItem,
  CardBugReport,
  CardBugDraft,
  DesignLink,
  UserRole,
} from '../lib/types';
import { Modal } from './Modal';
import {
  Calendar,
  CheckSquare,
  Plus,
  Trash2,
  Clock,
  MessageSquare,
  Send,
  User,
  ArrowRight,
  ShieldCheck,
  Eye,
  Bug,
  Link2,
  ExternalLink,
} from 'lucide-react';

interface CardDetailModalProps {
  card: KanbanCard | null;
  columns: KanbanColumn[];
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole;
  userName: string;
  onToggleChecklistItem: (cardId: string, itemId: string) => void;
  onAddChecklistItem: (cardId: string, text: string) => void;
  onDeleteChecklistItem: (cardId: string, itemId: string) => void;
  onMoveCard: (cardId: string, targetColumnId: string) => void;
  onSetVisibility: (cardId: string, visibility: 'internal' | 'shared' | 'confidential') => void;
  comments: CardComment[];
  onAddComment: (cardId: string, text: string) => void;
  history: CardHistoryItem[];
  onDeleteCard: (cardId: string) => void;
  bugReports: CardBugReport[];
  onSaveBugReport: (cardId: string, draft: CardBugDraft, image: File | null) => Promise<void>;
  onDeleteBugReport: (bugId: string) => Promise<void>;
  onBugWorkflowAction: (bugId: string, action: 'submit_fix' | 'verify' | 'reopen' | 'comment', message?: string) => Promise<void>;
  designLinks: DesignLink[];
  onAddDesignLink: (cardId: string, url: string, title: string) => Promise<void>;
  onUpdateDesignLink: (linkId: string, reviewStatus: DesignLink['review_status']) => Promise<void>;
  onDeleteDesignLink: (linkId: string) => Promise<void>;
}

const emptyBugDraft: CardBugDraft = {
  title: '', description: '', severity: 'medium', reproductionSteps: '',
  expectedResult: '', actualResult: '', environment: '', appVersion: '',
};

const severityLabel: Record<CardBugReport['severity'], string> = {
  low: 'Rendah', medium: 'Sedang', high: 'Tinggi', critical: 'Kritis',
};

const statusLabel: Record<CardBugReport['status'], string> = {
  open: 'Belum diperbaiki',
  fix_submitted: 'Menunggu verifikasi',
  verified: 'Fix terverifikasi',
  reopened: 'Perlu diperbaiki lagi',
};

const statusClass: Record<CardBugReport['status'], string> = {
  open: 'bg-rose-100 text-rose-700',
  fix_submitted: 'bg-indigo-100 text-indigo-700',
  verified: 'bg-emerald-100 text-emerald-700',
  reopened: 'bg-amber-100 text-amber-700',
};

const reviewLabel: Record<DesignLink['review_status'], string> = {
  pending: 'Menunggu review',
  approved: 'Disetujui',
  changes_requested: 'Perlu revisi',
};

function CardDetailModalContent({
  card,
  columns,
  isOpen,
  onClose,
  userRole,
  userName,
  onToggleChecklistItem,
  onAddChecklistItem,
  onDeleteChecklistItem,
  onMoveCard,
  onSetVisibility,
  comments,
  onAddComment,
  history,
  onDeleteCard,
  bugReports,
  onSaveBugReport,
  onDeleteBugReport,
  onBugWorkflowAction,
  designLinks,
  onAddDesignLink,
  onUpdateDesignLink,
  onDeleteDesignLink,
}: CardDetailModalProps) {
  const [newChecklistText, setNewChecklistText] = useState('');
  const [newCommentText, setNewCommentText] = useState('');
  const [activeTab, setActiveTab] = useState<'detail' | 'comments' | 'history'>('detail');
  const [bugDraft, setBugDraft] = useState<CardBugDraft>(emptyBugDraft);
  const [bugImage, setBugImage] = useState<File | null>(null);
  const [bugSaving, setBugSaving] = useState(false);
  const [bugError, setBugError] = useState('');
  const [fixDescriptions, setFixDescriptions] = useState<Record<string, string>>({});
  const [bugReplies, setBugReplies] = useState<Record<string, string>>({});
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkError, setLinkError] = useState('');

  if (!card) return null;

  const currentColumn = columns.find((c) => c.id === card.columnId);
  const cardComments = comments.filter((c) => c.cardId === card.id);
  const cardHistory = history.filter((h) => h.cardId === card.id);

  const completedCount = card.checklist.filter((i) => i.completed).length;
  const totalChecklist = card.checklist.length;
  const progressPercent = totalChecklist > 0 ? Math.round((completedCount / totalChecklist) * 100) : 0;

  const handleAddChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistText.trim()) return;
    onAddChecklistItem(card.id, newChecklistText.trim());
    setNewChecklistText('');
  };

  const handleAddCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    onAddComment(card.id, newCommentText.trim());
    setNewCommentText('');
  };

  const canEdit = userRole !== 'viewer';

  const updateDraft = (patch: Partial<CardBugDraft>) => setBugDraft((current) => ({ ...current, ...patch }));

  const submitBug = async (event: React.FormEvent) => {
    event.preventDefault();
    setBugSaving(true); setBugError('');
    try {
      await onSaveBugReport(card.id, bugDraft, bugImage);
      setBugDraft(emptyBugDraft); setBugImage(null);
    } catch (error) {
      setBugError(error instanceof Error ? error.message : 'Gagal menyimpan temuan bug.');
    } finally {
      setBugSaving(false);
    }
  };

  const submitBugDelete = async (bugId: string) => {
    if (!confirm('Hapus laporan bug ini? Tindakan ini tidak dapat dibatalkan.')) return;
    setBugSaving(true); setBugError('');
    try { await onDeleteBugReport(bugId); }
    catch (error) { setBugError(error instanceof Error ? error.message : 'Gagal menghapus laporan bug.'); }
    finally { setBugSaving(false); }
  };

  const submitWorkflowAction = async (bugId: string, action: 'submit_fix' | 'verify' | 'reopen' | 'comment', message?: string) => {
    setBugSaving(true); setBugError('');
    try {
      await onBugWorkflowAction(bugId, action, message);
      if (action === 'submit_fix') setFixDescriptions((current) => ({ ...current, [bugId]: '' }));
      if (action === 'comment') setBugReplies((current) => ({ ...current, [bugId]: '' }));
    } catch (error) {
      setBugError(error instanceof Error ? error.message : 'Gagal memperbarui laporan bug.');
    } finally {
      setBugSaving(false);
    }
  };

  const submitDesignLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setLinkSaving(true); setLinkError('');
    try {
      await onAddDesignLink(card.id, linkUrl.trim(), linkTitle.trim());
      setLinkUrl(''); setLinkTitle('');
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : 'Gagal menambahkan tautan desain.');
    } finally {
      setLinkSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={card.title}
      description={`Epic: ${card.epic} · Kolom saat ini: ${currentColumn?.name || card.columnId}`}
      maxWidth="xl"
    >
      <div className="flex flex-col gap-6">
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-1 pb-1">
          <button
            onClick={() => setActiveTab('detail')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'detail'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Detail & Sub-tugas ({completedCount}/{totalChecklist})
          </button>
          <button
            onClick={() => setActiveTab('comments')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'comments'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Komentar ({cardComments.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Histori ({cardHistory.length})
          </button>
        </div>

        {/* TAB 1: DETAIL & CHECKLIST */}
        {activeTab === 'detail' && (
          <div className="flex flex-col gap-5">
            {/* Meta Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block mb-1">Prioritas</span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium capitalize ${
                    card.priority === 'high'
                      ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                      : card.priority === 'medium'
                      ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {card.priority === 'high' ? 'Tinggi' : card.priority === 'medium' ? 'Sedang' : 'Rendah'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">Assignee</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-semibold text-[10px] flex items-center justify-center">
                    {card.assignee.initials}
                  </span>
                  {card.assignee.name}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">Target Selesai</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {card.dueDate || 'Belum diatur'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">Peran proyek</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  {canEdit ? (
                    <span className="text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> {userRole === 'admin' || userRole === 'superadmin' ? 'Pemilik' : 'Anggota'}
                    </span>
                  ) : (
                    <span className="text-slate-500 flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> Stakeholder (Baca)
                    </span>
                  )}
                </span>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-3 text-xs dark:border-slate-700">
              <span><b className="block text-slate-800 dark:text-slate-100">Visibilitas item</b><span className="text-slate-500">Confidential hanya terlihat oleh Pemilik, Pengelola, atau Security.</span></span>
              <select disabled={!canEdit} value={card.visibility || 'internal'} onChange={(event) => onSetVisibility(card.id, event.target.value as 'internal' | 'shared' | 'confidential')} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900">
                <option value="internal">Internal</option><option value="shared">Dibagikan</option><option value="confidential">Confidential</option>
              </select>
            </label>

            {/* Multiple bug reports */}
            <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-rose-800 dark:text-rose-300">
                    <Bug className="h-4 w-4" /> Temuan bug ({bugReports.length})
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">Setiap task dapat memiliki lebih dari satu laporan bug dengan alur fix dan verifikasi.</p>
                </div>
                {bugReports.length > 0 && <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/60 dark:text-rose-200">{bugReports.filter((bug) => bug.status !== 'verified').length} aktif</span>}
              </div>

              {bugError && <p role="alert" className="mb-3 rounded-lg bg-white/70 px-3 py-2 text-xs text-rose-700 dark:bg-slate-900/60">{bugError}</p>}

              <div className="space-y-3">
                {bugReports.map((bug) => (
                  <article key={bug.id} className="rounded-xl border border-rose-200 bg-white p-3.5 dark:border-rose-900/50 dark:bg-slate-900">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h5 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{bug.title || bug.description.slice(0, 80)}</h5>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {bug.reporterEmail || 'Pelapor tidak diketahui'} · {new Date(bug.createdAt).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          bug.severity === 'critical' ? 'bg-rose-600 text-white'
                            : bug.severity === 'high' ? 'bg-rose-100 text-rose-700'
                              : bug.severity === 'medium' ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                        }`}>{severityLabel[bug.severity]}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusClass[bug.status]}`}>{statusLabel[bug.status]}</span>
                      </div>
                    </div>

                    {bug.imageDataUrl && <Image src={bug.imageDataUrl} alt={`Bukti bug: ${bug.title || bug.description.slice(0, 40)}`} width={500} height={300} unoptimized className="mt-3 max-h-56 w-auto rounded-lg border border-rose-200 object-contain dark:border-rose-900" />}

                    <p className="mt-2 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">{bug.description}</p>

                    <dl className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2">
                      {bug.reproductionSteps && <div><dt className="font-semibold text-slate-500">Langkah reproduksi</dt><dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{bug.reproductionSteps}</dd></div>}
                      {bug.expectedResult && <div><dt className="font-semibold text-slate-500">Hasil diharapkan</dt><dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{bug.expectedResult}</dd></div>}
                      {bug.actualResult && <div><dt className="font-semibold text-slate-500">Hasil aktual</dt><dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{bug.actualResult}</dd></div>}
                      {bug.environment && <div><dt className="font-semibold text-slate-500">Lingkungan</dt><dd className="mt-0.5 text-slate-700 dark:text-slate-300">{bug.environment}</dd></div>}
                      {bug.appVersion && <div><dt className="font-semibold text-slate-500">Versi aplikasi</dt><dd className="mt-0.5 text-slate-700 dark:text-slate-300">{bug.appVersion}</dd></div>}
                    </dl>

                    {bug.fixDescription && <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                      <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">Catatan perbaikan {bug.fixedByEmail ? `dari ${bug.fixedByEmail}` : ''}</p>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">{bug.fixDescription}</p>
                      {bug.verifiedByEmail && <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">Diverifikasi oleh {bug.verifiedByEmail}</p>}
                    </div>}

                    {canEdit && bug.status !== 'verified' && <form onSubmit={(event) => { event.preventDefault(); void submitWorkflowAction(bug.id, 'submit_fix', fixDescriptions[bug.id] || ''); }} className="mt-3 space-y-2">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor={`fix-${bug.id}`}>Kirim fix dari developer</label>
                      <textarea id={`fix-${bug.id}`} value={fixDescriptions[bug.id] || ''} onChange={(event) => setFixDescriptions((current) => ({ ...current, [bug.id]: event.target.value }))} maxLength={3000} rows={2} required placeholder="Jelaskan perubahan yang sudah dibuat dan cara mengeceknya..." className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-300 dark:border-indigo-900 dark:bg-slate-900" />
                      <button disabled={bugSaving || !(fixDescriptions[bug.id] || '').trim()} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{bugSaving ? 'Mengirim…' : 'Kirim perbaikan untuk ditinjau'}</button>
                    </form>}

                    {bug.status === 'fix_submitted' && bug.canVerify && <div className="mt-3 flex flex-wrap gap-2">
                      <button disabled={bugSaving} onClick={() => void submitWorkflowAction(bug.id, 'verify')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Fix sudah benar</button>
                      <button disabled={bugSaving} onClick={() => void submitWorkflowAction(bug.id, 'reopen')} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-50">Masih ada bug</button>
                    </div>}
                    {bug.status === 'fix_submitted' && !bug.canVerify && <p className="mt-3 text-[11px] text-slate-500">Menunggu verifikasi QA atau pemilik proyek. Pembuat fix tidak dapat memverifikasi perbaikannya sendiri.</p>}

                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">Diskusi ({bug.messages.length})</summary>
                      <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                        {bug.messages.map((entry) => <div key={entry.id} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                          <p className="text-[10px] font-semibold text-slate-500">{entry.userEmail} · {new Date(entry.createdAt).toLocaleString('id-ID')}</p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">{entry.message}</p>
                        </div>)}
                        {!bug.messages.length && <p className="text-[11px] italic text-slate-500">Belum ada balasan.</p>}
                      </div>
                      {canEdit && <form onSubmit={(event) => { event.preventDefault(); void submitWorkflowAction(bug.id, 'comment', bugReplies[bug.id] || ''); }} className="mt-2 flex gap-2">
                        <label className="sr-only" htmlFor={`reply-${bug.id}`}>Balasan bug</label>
                        <input id={`reply-${bug.id}`} value={bugReplies[bug.id] || ''} onChange={(event) => setBugReplies((current) => ({ ...current, [bug.id]: event.target.value }))} maxLength={3000} placeholder="Tulis balasan..." className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900" />
                        <button disabled={bugSaving || !(bugReplies[bug.id] || '').trim()} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Balas</button>
                      </form>}
                    </details>

                    {canEdit && <button disabled={bugSaving} onClick={() => void submitBugDelete(bug.id)} className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50">
                      <Trash2 className="h-3 w-3" /> Hapus laporan bug
                    </button>}
                  </article>
                ))}
                {!bugReports.length && <p className="text-xs italic text-slate-500">Belum ada bug yang dilaporkan untuk task ini.</p>}
              </div>

              {canEdit && <form onSubmit={(event) => void submitBug(event)} className="mt-4 space-y-2 border-t border-rose-200 pt-4 dark:border-rose-900/60">
                <h5 className="text-xs font-semibold text-rose-800 dark:text-rose-300">Laporkan bug baru</h5>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-title">Judul bug</label>
                    <input id="bug-title" value={bugDraft.title} onChange={(event) => updateDraft({ title: event.target.value })} maxLength={180} placeholder="Ringkasan singkat bug" className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-severity">Severity</label>
                    <select id="bug-severity" value={bugDraft.severity} onChange={(event) => updateDraft({ severity: event.target.value as CardBugDraft['severity'] })} className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900">
                      <option value="low">Rendah</option><option value="medium">Sedang</option><option value="high">Tinggi</option><option value="critical">Kritis</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-environment">Lingkungan</label>
                    <input id="bug-environment" value={bugDraft.environment} onChange={(event) => updateDraft({ environment: event.target.value })} maxLength={300} placeholder="mis. Chrome 126 / production" className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-description">Deskripsi bug</label>
                  <textarea id="bug-description" value={bugDraft.description} onChange={(event) => updateDraft({ description: event.target.value })} maxLength={3000} required rows={3} placeholder="Jelaskan bug yang ditemukan pada task ini..." className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-rose-300 dark:border-rose-900 dark:bg-slate-900" />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-steps">Langkah reproduksi</label>
                    <textarea id="bug-steps" value={bugDraft.reproductionSteps} onChange={(event) => updateDraft({ reproductionSteps: event.target.value })} maxLength={5000} rows={2} className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-actual">Hasil aktual</label>
                    <textarea id="bug-actual" value={bugDraft.actualResult} onChange={(event) => updateDraft({ actualResult: event.target.value })} maxLength={3000} rows={2} className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-expected">Hasil diharapkan</label>
                    <textarea id="bug-expected" value={bugDraft.expectedResult} onChange={(event) => updateDraft({ expectedResult: event.target.value })} maxLength={3000} rows={2} className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300" htmlFor="bug-version">Versi aplikasi</label>
                    <input id="bug-version" value={bugDraft.appVersion} onChange={(event) => updateDraft({ appVersion: event.target.value })} maxLength={80} placeholder="mis. 1.4.2" className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs dark:border-rose-900 dark:bg-slate-900" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-slate-200">
                    {bugImage ? bugImage.name : 'Pilih gambar bukti'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => setBugImage(event.target.files?.[0] || null)} />
                  </label>
                  <button type="submit" disabled={bugSaving || !bugDraft.description.trim()} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{bugSaving ? 'Menyimpan…' : 'Laporkan bug'}</button>
                </div>
                {bugImage && <p className="text-[11px] text-slate-500">{(bugImage.size / 1024 / 1024).toFixed(2)} MB · Maksimal 1,5 MB</p>}
              </form>}
            </section>

            {/* Design links */}
            <section className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-indigo-800 dark:text-indigo-300">
                    <Link2 className="h-4 w-4" /> Tautan desain ({designLinks.length})
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">Figma, Zeplin, Framer, atau tautan desain lain beserta status review.</p>
                </div>
              </div>
              <div className="space-y-2">
                {designLinks.map((link) => (
                  <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 dark:border-indigo-900/50 dark:bg-slate-900">
                    <div className="min-w-0">
                      <a href={link.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
                        {link.title || link.url} <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="text-[10px] uppercase tracking-wide text-slate-400">{link.provider} · v{link.version}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Status review ${link.title || link.url}`}
                        disabled={!canEdit || linkSaving}
                        value={link.review_status}
                        onChange={(event) => { setLinkSaving(true); setLinkError(''); void onUpdateDesignLink(link.id, event.target.value as DesignLink['review_status']).catch((error: unknown) => setLinkError(error instanceof Error ? error.message : 'Gagal memperbarui review.')).finally(() => setLinkSaving(false)); }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {(Object.keys(reviewLabel) as DesignLink['review_status'][]).map((status) => <option key={status} value={status}>{reviewLabel[status]}</option>)}
                      </select>
                      {canEdit && <button disabled={linkSaving} onClick={() => { setLinkSaving(true); void onDeleteDesignLink(link.id).catch((error: unknown) => setLinkError(error instanceof Error ? error.message : 'Gagal menghapus tautan.')).finally(() => setLinkSaving(false)); }} className="text-slate-400 hover:text-rose-600 disabled:opacity-50" aria-label="Hapus tautan desain"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </div>
                ))}
                {!designLinks.length && <p className="text-xs italic text-slate-500">Belum ada tautan desain.</p>}
              </div>
              {canEdit && <form onSubmit={(event) => void submitDesignLink(event)} className="mt-3 flex flex-col gap-2 border-t border-indigo-200 pt-3 dark:border-indigo-900/60 sm:flex-row">
                <label className="sr-only" htmlFor="design-url">URL desain</label>
                <input id="design-url" type="url" required value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://figma.com/file/..." className="min-w-0 flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs dark:border-indigo-900 dark:bg-slate-900" />
                <label className="sr-only" htmlFor="design-title">Judul desain</label>
                <input id="design-title" value={linkTitle} onChange={(event) => setLinkTitle(event.target.value)} maxLength={180} placeholder="Judul (opsional)" className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs dark:border-indigo-900 dark:bg-slate-900 sm:w-40" />
                <button disabled={linkSaving || !linkUrl.trim()} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{linkSaving ? 'Menyimpan…' : 'Tambah tautan'}</button>
              </form>}
              {linkError && <p role="alert" className="mt-2 text-xs text-rose-700">{linkError}</p>}
            </section>

            {/* Description */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Deskripsi
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
                {card.description || 'Tidak ada deskripsi.'}
              </p>
            </div>

            {/* Quick Move Selector (Admin Only) */}
            {canEdit && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Pindahkan Kartu Cepat
                </h4>
                <div className="flex flex-wrap gap-2">
                  {columns.map((col) => {
                    const isCurrent = col.id === card.columnId;
                    return (
                      <button
                        key={col.id}
                        disabled={isCurrent}
                        onClick={() => onMoveCard(card.id, col.id)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-all ${
                          isCurrent
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 border-transparent cursor-default'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:text-indigo-600'
                        }`}
                      >
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        Ke {col.name}
                        {col.wipLimit !== null && (
                          <span className="text-[10px] text-slate-400">
                            (WIP: {col.wipLimit})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Checklist Section */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Checklist Sub-Tugas ({completedCount}/{totalChecklist})
                </h4>
                <span className="text-xs font-medium text-slate-500">
                  {progressPercent}% Selesai
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden mb-3">
                <div
                  className="bg-indigo-600 h-full transition-all duration-300 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* List */}
              <div className="flex flex-col gap-2">
                {card.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800"
                  >
                    <label className="flex items-center gap-2.5 flex-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        disabled={!canEdit}
                        onChange={() => onToggleChecklistItem(card.id, item.id)}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 disabled:opacity-60 cursor-pointer"
                      />
                      <span
                        className={`text-sm ${
                          item.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>

                    {canEdit && (
                      <button
                        onClick={() => onDeleteChecklistItem(card.id, item.id)}
                        className="text-slate-400 hover:text-red-500 p-1 transition-colors"
                        title="Hapus item"
                        aria-label="Hapus item checklist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {card.checklist.length === 0 && (
                  <p className="text-xs text-slate-400 italic py-2">
                    Belum ada checklist sub-tugas.
                  </p>
                )}
              </div>

              {/* Add checklist input (Admin Only) */}
              {canEdit ? (
                <form onSubmit={handleAddChecklist} className="flex gap-2 mt-3">
                  <input
                    type="text"
                    value={newChecklistText}
                    onChange={(e) => setNewChecklistText(e.target.value)}
                    placeholder="Tambah sub-tugas baru..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!newChecklistText.trim()}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah
                  </button>
                </form>
              ) : (
                <p className="text-[11px] text-slate-400 mt-2 bg-slate-50 dark:bg-slate-800/30 p-2 rounded text-center">
                  Sebagai Viewer, Anda hanya dapat melihat progress checklist.
                </p>
              )}
            </div>

            {/* Admin Delete Action */}
            {canEdit && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <span className="text-xs text-slate-400">Hapus kartu secara permanen</span>
                <button
                  onClick={() => {
                    if (confirm(`Yakin ingin menghapus kartu "${card.title}"?`)) {
                      onDeleteCard(card.id);
                      onClose();
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg border border-red-200 dark:border-red-900/50 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Kartu
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: COMMENTS (Both Admin and Viewer can participate!) */}
        {activeTab === 'comments' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
              {cardComments.map((comment) => (
                <div
                  key={comment.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {comment.userName}
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                          comment.userRole === 'admin'
                            ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {comment.userRole === 'admin' ? 'Pemilik' : 'Pengguna'}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(comment.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap mt-0.5">
                    {comment.text}
                  </p>
                </div>
              ))}

              {cardComments.length === 0 && (
                <p className="text-xs text-slate-400 italic py-6 text-center">
                  Belum ada komentar untuk kartu ini. Jadilah yang pertama berkomentar!
                </p>
              )}
            </div>

            {/* Add Comment Input */}
            {canEdit && <form onSubmit={handleAddCommentSubmit} className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                placeholder={`Tulis komentar sebagai ${userName}...`}
                className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={!newCommentText.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" /> Kirim
              </button>
            </form>}
          </div>
        )}

        {/* TAB 3: HISTORY */}
        {activeTab === 'history' && (
          <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
            {cardHistory.map((h) => (
              <div
                key={h.id}
                className="flex items-start gap-3 p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 text-xs"
              >
                <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <div className="flex-1">
                  <p className="text-slate-800 dark:text-slate-200 font-medium">
                    {h.action}{' '}
                    {h.fromColumn && h.toColumn && (
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        dari {h.fromColumn} ke {h.toColumn}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Oleh <span className="font-medium text-slate-600 dark:text-slate-300">{h.userName}</span> ·{' '}
                    {new Date(h.timestamp).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
              </div>
            ))}

            {cardHistory.length === 0 && (
              <p className="text-xs text-slate-400 italic py-6 text-center">
                Belum ada catatan aktivitas perpindahan untuk kartu ini.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export function CardDetailModal(props: CardDetailModalProps) {
  const bugSignature = props.bugReports.map((bug) => `${bug.id}:${bug.updatedAt}:${bug.messages.length}`).join('|');
  const resetKey = `${props.isOpen}:${props.card?.id || ''}:${bugSignature}`;
  return <CardDetailModalContent key={resetKey} {...props} />;
}
