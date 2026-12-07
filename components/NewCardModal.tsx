'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { DEFAULT_PROJECT_LABELS } from '../lib/local-store';
import { CardLabel, KanbanColumn, Priority, WorkType } from '../lib/types';
import { Modal } from './Modal';

interface NewCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: KanbanColumn[];
  defaultColumnId?: string;
  availableLabels?: CardLabel[];
  onAddCard: (card: {
    title: string;
    description: string;
    epic: string;
    workType: WorkType;
    priority: Priority;
    labels: CardLabel[];
    columnId: string;
    assigneeName: string;
    dueDate: string;
    checklistItems: string[];
  }) => void;
}

const COPY = {
  id: {
    modalTitle: 'Buat Kartu Baru',
    modalDesc: 'Tambahkan tugas baru ke backlog proyek (mendukung Markdown & label)',
    titleLabel: 'Judul Tugas',
    titlePlaceholder: 'Misal: Redesain Halaman Utama',
    descLabel: 'Catatan / Deskripsi (Markdown)',
    descPlaceholder: 'Tulis spesifikasi, - [ ] checklist, atau ```kode```...',
    epicLabel: 'Modul / Epic',
    epicPlaceholder: 'Nama modul (opsional)',
    workTypeLabel: 'Tipe Pekerjaan',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike / Riset',
    },
    priorityLabel: 'Prioritas',
    priorities: {
      urgent: 'Urgent (Kritis)',
      high: 'Tinggi (High)',
      medium: 'Sedang (Medium)',
      low: 'Rendah (Low)',
      none: 'Tanpa Prioritas',
    },
    labelsLabel: 'Label',
    columnLabel: 'Kolom Target',
    assigneeLabel: 'Penanggung Jawab',
    assigneePlaceholder: 'Nama penanggung jawab (opsional)',
    dueDateLabel: 'Batas Waktu',
    checklistLabel: 'Checklist Sub-tugas',
    subtaskPlaceholder: 'Tambahkan sub-tugas...',
    add: 'Tambah',
    cancel: 'Batal',
    submit: 'Buat Kartu',
  },
  en: {
    modalTitle: 'Create New Card',
    modalDesc: 'Add a new item to the project backlog (supports Markdown & labels)',
    titleLabel: 'Task Title',
    titlePlaceholder: 'Example: Redesign Workspace Overview',
    descLabel: 'Notes / Description (Markdown)',
    descPlaceholder: 'Write specs, - [ ] checklists, or ```code``` snippets...',
    epicLabel: 'Module / Epic',
    epicPlaceholder: 'Module name (optional)',
    workTypeLabel: 'Work Type',
    workTypes: {
      feature: 'Feature',
      bug: 'Bug',
      task: 'Task',
      spike: 'Spike / Research',
    },
    priorityLabel: 'Priority',
    priorities: {
      urgent: 'Urgent',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      none: 'No Priority',
    },
    labelsLabel: 'Labels',
    columnLabel: 'Target Column',
    assigneeLabel: 'Assignee',
    assigneePlaceholder: 'Assignee name (optional)',
    dueDateLabel: 'Due Date',
    checklistLabel: 'Subtask Checklist',
    subtaskPlaceholder: 'Add a subtask...',
    add: 'Add',
    cancel: 'Cancel',
    submit: 'Create Card',
  },
} as const;

export function NewCardModal({
  isOpen,
  onClose,
  columns,
  defaultColumnId = 'backlog',
  availableLabels = DEFAULT_PROJECT_LABELS,
  onAddCard,
}: NewCardModalProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [epic, setEpic] = useState('');
  const [workType, setWorkType] = useState<WorkType>('task');
  const [priority, setPriority] = useState<Priority>('medium');
  const [selectedLabels, setSelectedLabels] = useState<CardLabel[]>([]);
  const [columnId, setColumnId] = useState(defaultColumnId);
  const [assigneeName, setAssigneeName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [newSubtask, setNewSubtask] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => setColumnId(defaultColumnId), 0);
    return () => window.clearTimeout(timer);
  }, [defaultColumnId, isOpen]);

  const toggleLabel = (label: CardLabel) => {
    setSelectedLabels((prev) =>
      prev.some((l) => l.id === label.id)
        ? prev.filter((l) => l.id !== label.id)
        : [...prev, label]
    );
  };

  const handleAddSubtask = () => {
    if (!newSubtask.trim()) return;
    setSubtasks([...subtasks, newSubtask.trim()]);
    setNewSubtask('');
  };

  const handleRemoveSubtask = (index: number) => {
    setSubtasks(subtasks.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    onAddCard({
      title: title.trim(),
      description: description.trim(),
      epic: epic.trim() || 'General',
      workType,
      priority,
      labels: selectedLabels,
      columnId,
      assigneeName,
      dueDate,
      checklistItems: subtasks,
    });

    setTitle('');
    setDescription('');
    setEpic('');
    setWorkType('task');
    setPriority('medium');
    setSelectedLabels([]);
    setSubtasks([]);
    setNewSubtask('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.modalTitle}
      description={t.modalDesc}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.titleLabel} <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.titlePlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.descLabel}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.descPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.workTypeLabel}
            </label>
            <select
              value={workType}
              onChange={(e) => setWorkType(e.target.value as WorkType)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              <option value="feature">{t.workTypes.feature}</option>
              <option value="bug">{t.workTypes.bug}</option>
              <option value="task">{t.workTypes.task}</option>
              <option value="spike">{t.workTypes.spike}</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.priorityLabel}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              <option value="urgent">{t.priorities.urgent}</option>
              <option value="high">{t.priorities.high}</option>
              <option value="medium">{t.priorities.medium}</option>
              <option value="low">{t.priorities.low}</option>
              <option value="none">{t.priorities.none}</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.epicLabel}
            </label>
            <input
              type="text"
              value={epic}
              onChange={(e) => setEpic(e.target.value)}
              placeholder={t.epicPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {availableLabels.length > 0 && (
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.labelsLabel}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {availableLabels.map((lbl) => {
                const active = selectedLabels.some((s) => s.id === lbl.id);
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => toggleLabel(lbl)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: lbl.color }}
                    />
                    <span>{lbl.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.columnLabel}
            </label>
            <select
              value={columnId}
              onChange={(e) => setColumnId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              {columns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}{' '}
                  {col.wipLimit !== null ? `(WIP: ${col.wipLimit})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.assigneeLabel}
            </label>
            <input
              type="text"
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              placeholder={t.assigneePlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.dueDateLabel}
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.checklistLabel}{' '}
            <span className="font-mono tabular-nums text-slate-400">
              ({subtasks.length})
            </span>
          </label>
          <div className="mb-2 flex gap-2">
            <input
              type="text"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              placeholder={t.subtaskPlaceholder}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddSubtask}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" /> {t.add}
            </button>
          </div>

          <div className="flex max-h-32 flex-col gap-1.5 overflow-y-auto">
            {subtasks.map((task, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300"
              >
                <span>{task}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSubtask(idx)}
                  className="p-0.5 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> {t.submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
