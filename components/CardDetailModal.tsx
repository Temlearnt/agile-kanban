'use client';

import React, { useState } from 'react';
import { KanbanCard, KanbanColumn, CardComment, CardHistoryItem, UserRole } from '../lib/types';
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
  comments: CardComment[];
  onAddComment: (cardId: string, text: string) => void;
  history: CardHistoryItem[];
  onDeleteCard: (cardId: string) => void;
}

export function CardDetailModal({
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
  comments,
  onAddComment,
  history,
  onDeleteCard,
}: CardDetailModalProps) {
  const [newChecklistText, setNewChecklistText] = useState('');
  const [newCommentText, setNewCommentText] = useState('');
  const [activeTab, setActiveTab] = useState<'detail' | 'comments' | 'history'>('detail');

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
                <span className="text-slate-400 block mb-1">Akses Anda</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  {canEdit ? (
                    <span className="text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Pemilik
                    </span>
                  ) : (
                    <span className="text-slate-500 flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> Viewer (Read-only)
                    </span>
                  )}
                </span>
              </div>
            </div>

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
