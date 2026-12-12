import type {
  BoardSnapshot,
  CardLabel,
  CardTimeEntry,
  ChecklistItem,
  CustomFieldDefinition,
  KanbanCard,
  KanbanColumn,
  Priority,
  ProjectModule,
  ProjectTheme,
  RecurrenceConfig,
} from './types';

export const BOARD_SCHEMA_VERSION = 2;

const VALID_PRIORITIES = new Set<Priority>(['urgent', 'high', 'medium', 'low', 'none']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const DEFAULT_LABEL_COLORS: Record<string, string> = {
  docs: '#0284C7',
  documentation: '#0284C7',
  api: '#5B55EA',
  'ui/ux': '#EC4899',
  ui: '#EC4899',
  ux: '#EC4899',
  security: '#DC2626',
  performance: '#D97706',
  bug: '#EF4444',
  feature: '#10B981',
  backend: '#4F46E5',
  frontend: '#0EA5E9',
  database: '#7C3AED',
  qa: '#0D9488',
  deployment: '#EA580C',
};

const PALETTE_SWATCHES = [
  '#5B55EA',
  '#0284C7',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#059669',
  '#DB2777',
  '#4F46E5',
];

function slugifyToken(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'item'
  );
}

function pickPaletteColor(name: string, index = 0): string {
  const lower = name.trim().toLowerCase();
  if (DEFAULT_LABEL_COLORS[lower]) return DEFAULT_LABEL_COLORS[lower];
  let hash = index;
  for (let i = 0; i < lower.length; i += 1) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  }
  return PALETTE_SWATCHES[hash % PALETTE_SWATCHES.length];
}

function deriveInitials(name: string): string {
  const cleaned = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
  return cleaned || 'UN';
}

function normalizeWorkType(value: unknown): KanbanCard['workType'] {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const lower = value.trim().toLowerCase();
  if (lower === 'feature' || lower === 'story' || lower === 'epic') return 'feature';
  if (lower === 'bug' || lower === 'defect' || lower === 'hotfix') return 'bug';
  if (lower === 'spike' || lower === 'research') return 'spike';
  return 'task';
}

export function normalizeCardLabel(value: unknown, idx = 0): CardLabel | null {
  if (typeof value === 'string') {
    const name = value.trim();
    if (!name) return null;
    return {
      id: `lbl-${slugifyToken(name)}`,
      name,
      color: pickPaletteColor(name, idx),
    };
  }
  if (!isRecord(value)) return null;
  const name =
    typeof value.name === 'string' && value.name.trim()
      ? value.name.trim()
      : typeof value.label === 'string' && value.label.trim()
        ? value.label.trim()
        : '';
  if (!name) return null;
  const id =
    typeof value.id === 'string' && value.id.trim()
      ? value.id.trim()
      : `lbl-${slugifyToken(name)}`;
  const color =
    typeof value.color === 'string' && value.color.trim()
      ? value.color.trim()
      : pickPaletteColor(name, idx);
  return { id, name, color };
}

export function normalizeProjectModule(value: unknown, idx = 0): ProjectModule | null {
  if (typeof value === 'string') {
    const name = value.trim();
    if (!name) return null;
    return {
      id: `mod-${slugifyToken(name)}`,
      name,
      color: pickPaletteColor(name, idx),
      description: '',
      pinned: false,
    };
  }
  if (!isRecord(value)) return null;
  const name =
    typeof value.name === 'string' && value.name.trim()
      ? value.name.trim()
      : typeof value.title === 'string' && value.title.trim()
        ? value.title.trim()
        : '';
  if (!name) return null;
  const id =
    typeof value.id === 'string' && value.id.trim()
      ? value.id.trim()
      : `mod-${slugifyToken(name)}`;
  const color =
    typeof value.color === 'string' && value.color.trim()
      ? value.color.trim()
      : pickPaletteColor(name, idx);
  return {
    ...(value as unknown as ProjectModule),
    id,
    name,
    color,
    description: typeof value.description === 'string' ? value.description : '',
    pinned: Boolean(value.pinned),
  };
}

function normalizeChecklistItem(value: unknown, idx: number): ChecklistItem | null {
  if (!isRecord(value)) return null;
  const text = typeof value.text === 'string' ? value.text : '';
  const id = typeof value.id === 'string' && value.id.trim() ? value.id : `cl-${idx + 1}`;
  const assignee = typeof value.assignee === 'string' && value.assignee.trim() ? value.assignee.trim() : undefined;
  const dueDate = typeof value.dueDate === 'string' && value.dueDate.trim() ? value.dueDate.trim() : undefined;
  const rawPrio = typeof value.priority === 'string' ? value.priority.toLowerCase() : '';
  const priority = VALID_PRIORITIES.has(rawPrio as Priority) ? (rawPrio as Priority) : undefined;
  return {
    id,
    text,
    completed: Boolean(value.completed),
    ...(assignee ? { assignee } : {}),
    ...(dueDate ? { dueDate } : {}),
    ...(priority ? { priority } : {}),
  };
}

function normalizeTimeEntries(value: unknown): CardTimeEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: CardTimeEntry[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const row = value[i];
    if (!isRecord(row)) continue;
    const minutes = Number(row.minutes);
    if (!Number.isFinite(minutes) || minutes < 0) continue;
    out.push({
      id: typeof row.id === 'string' && row.id.trim() ? row.id.trim() : `te-${i + 1}`,
      startedAt: typeof row.startedAt === 'string' ? row.startedAt : new Date().toISOString(),
      endedAt: typeof row.endedAt === 'string' ? row.endedAt : new Date().toISOString(),
      minutes: Math.round(minutes * 100) / 100,
      userName: typeof row.userName === 'string' && row.userName.trim() ? row.userName.trim() : 'Team',
      ...(typeof row.note === 'string' && row.note.trim() ? { note: row.note.trim() } : {}),
    });
  }
  return out;
}

function normalizeRecurrence(value: unknown): RecurrenceConfig | undefined {
  if (!isRecord(value)) return undefined;
  const freq = typeof value.frequency === 'string' ? value.frequency : 'none';
  if (freq !== 'daily' && freq !== 'weekly' && freq !== 'monthly') return undefined;
  const interval = typeof value.interval === 'number' && Number.isFinite(value.interval) && value.interval >= 1 ? Math.floor(value.interval) : 1;
  return {
    frequency: freq,
    interval,
    ...(typeof value.lastSpawnedAt === 'string' && value.lastSpawnedAt.trim() ? { lastSpawnedAt: value.lastSpawnedAt.trim() } : {}),
  };
}

function normalizeCustomFieldDefinitions(value: unknown): CustomFieldDefinition[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const out: CustomFieldDefinition[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const row = value[i];
    if (!isRecord(row)) continue;
    const label = typeof row.label === 'string' ? row.label.trim() : '';
    const key = typeof row.key === 'string' && row.key.trim() ? slugifyToken(row.key) : slugifyToken(label);
    if (!label || !key || seen.has(key)) continue;
    seen.add(key);
    const type =
      row.type === 'number' || row.type === 'select' || row.type === 'date' || row.type === 'url'
        ? row.type
        : 'text';
    const options = Array.isArray(row.options)
      ? row.options.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim())
      : undefined;
    out.push({
      id: typeof row.id === 'string' && row.id.trim() ? row.id.trim() : `cf-${key}`,
      key,
      label,
      type,
      ...(options && options.length > 0 ? { options } : {}),
    });
  }
  return out;
}

/** Normalizes a Kanban card entry so legacy/partial payloads never miss required arrays/objects. */
export function normalizeKanbanCard(value: unknown, fallbackColumnId = 'backlog'): KanbanCard | null {
  if (!isRecord(value)) return null;
  const rawId = typeof value.id === 'string' ? value.id.trim() : '';
  if (!rawId) return null;

  const columnId =
    typeof value.columnId === 'string' && value.columnId.trim()
      ? value.columnId
      : fallbackColumnId;

  const title = typeof value.title === 'string' ? value.title : 'Untitled task';
  const description = typeof value.description === 'string' ? value.description : '';
  const epic =
    typeof value.epic === 'string' && value.epic.trim()
      ? value.epic.trim()
      : typeof value.module === 'string' && value.module.trim()
        ? value.module.trim()
        : '';

  const workType = normalizeWorkType(value.workType);

  const rawPriority = typeof value.priority === 'string' ? value.priority.toLowerCase() : '';
  const priority: Priority = VALID_PRIORITIES.has(rawPriority as Priority)
    ? (rawPriority as Priority)
    : rawPriority === 'critical'
      ? 'urgent'
      : 'none';

  const rawAssignee = isRecord(value.assignee) ? value.assignee : null;
  const assigneeName =
    rawAssignee && typeof rawAssignee.name === 'string' && rawAssignee.name.trim()
      ? rawAssignee.name.trim()
      : typeof value.assignee === 'string' && value.assignee.trim()
        ? value.assignee.trim()
        : 'Unassigned';
  const assigneeInitials =
    rawAssignee && typeof rawAssignee.initials === 'string' && rawAssignee.initials.trim()
      ? rawAssignee.initials.trim()
      : deriveInitials(assigneeName);

  const checklist: ChecklistItem[] = Array.isArray(value.checklist)
    ? value.checklist
        .map((item, idx) => normalizeChecklistItem(item, idx))
        .filter((item): item is ChecklistItem => item !== null)
    : [];

  const seenLabels = new Set<string>();
  const labels: CardLabel[] = [];
  if (Array.isArray(value.labels)) {
    value.labels.forEach((entry, idx) => {
      const normalized = normalizeCardLabel(entry, idx);
      if (!normalized) return;
      const key = normalized.name.toLowerCase();
      if (seenLabels.has(key)) return;
      seenLabels.add(key);
      labels.push(normalized);
    });
  }

  const blockedBy = Array.isArray(value.blockedBy)
    ? value.blockedBy.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

  const timeEntries = normalizeTimeEntries(value.timeEntries);
  const recurrence = normalizeRecurrence(value.recurrence);
  const customFields = isRecord(value.customFields)
    ? (Object.fromEntries(
        Object.entries(value.customFields).filter(
          ([, val]) => typeof val === 'string' || (typeof val === 'number' && Number.isFinite(val))
        )
      ) as Record<string, string | number>)
    : undefined;

  const createdAt =
    typeof value.createdAt === 'string' && value.createdAt.trim()
      ? value.createdAt
      : '1970-01-01T00:00:00.000Z';
  const updatedAt =
    typeof value.updatedAt === 'string' && value.updatedAt.trim() ? value.updatedAt : createdAt;

  return {
    ...(value as unknown as KanbanCard),
    id: rawId,
    columnId,
    title,
    description,
    epic,
    ...(workType ? { workType } : {}),
    priority,
    labels,
    assignee: {
      name: assigneeName,
      initials: assigneeInitials,
    },
    ...(blockedBy ? { blockedBy } : {}),
    ...(typeof value.isMilestone === 'boolean' ? { isMilestone: value.isMilestone } : {}),
    ...(typeof value.deletedAt === 'string' && value.deletedAt.trim() ? { deletedAt: value.deletedAt.trim() } : {}),
    ...(typeof value.deletedBy === 'string' && value.deletedBy.trim() ? { deletedBy: value.deletedBy.trim() } : {}),
    ...(customFields && Object.keys(customFields).length > 0 ? { customFields } : {}),
    ...(recurrence ? { recurrence } : {}),
    ...(timeEntries ? { timeEntries } : {}),
    checklist,
    createdAt,
    updatedAt,
  };
}

function normalizeKanbanColumn(value: unknown, idx: number): KanbanColumn | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'string' && value.id.trim() ? value.id : `col-${idx + 1}`;
  const name = typeof value.name === 'string' && value.name.trim() ? value.name : id;
  return {
    ...(value as unknown as KanbanColumn),
    id,
    name,
    wipLimit:
      typeof value.wipLimit === 'number' && Number.isFinite(value.wipLimit)
        ? value.wipLimit
        : null,
    color: typeof value.color === 'string' && value.color.trim() ? value.color : '#64748B',
    description: typeof value.description === 'string' ? value.description : '',
  };
}

/** Normalize legacy and v2 board snapshots without changing valid existing card data. */
export function normalizeBoardSnapshot(value: unknown): BoardSnapshot {
  const source = isRecord(value) ? value : {};
  const schemaVersion =
    Number.isSafeInteger(source.schemaVersion) && Number(source.schemaVersion) > 0
      ? Number(source.schemaVersion)
      : BOARD_SCHEMA_VERSION;

  const columns: KanbanColumn[] = Array.isArray(source.columns)
    ? source.columns
        .map((col, idx) => normalizeKanbanColumn(col, idx))
        .filter((col): col is KanbanColumn => col !== null)
    : [];

  const fallbackColumnId = columns[0]?.id || 'backlog';

  const cards: KanbanCard[] = Array.isArray(source.cards)
    ? source.cards
        .map((card) => normalizeKanbanCard(card, fallbackColumnId))
        .filter((card): card is KanbanCard => card !== null)
    : [];

  const history = Array.isArray(source.history)
    ? (source.history.filter(isRecord) as unknown as BoardSnapshot['history'])
    : [];
  const comments = Array.isArray(source.comments)
    ? (source.comments.filter(isRecord) as unknown as BoardSnapshot['comments'])
    : [];

  const labelMap = new Map<string, CardLabel>();
  if (Array.isArray(source.labels)) {
    source.labels.forEach((entry, idx) => {
      const normalized = normalizeCardLabel(entry, idx);
      if (normalized && !labelMap.has(normalized.name.toLowerCase())) {
        labelMap.set(normalized.name.toLowerCase(), normalized);
      }
    });
  }
  for (const card of cards) {
    for (const lbl of card.labels || []) {
      const key = lbl.name.toLowerCase();
      if (!labelMap.has(key)) {
        labelMap.set(key, lbl);
      }
    }
  }
  const labels = labelMap.size > 0 ? Array.from(labelMap.values()) : undefined;

  let modules: ProjectModule[] | undefined;
  if (Array.isArray(source.modules)) {
    const modMap = new Map<string, ProjectModule>();
    source.modules.forEach((entry, idx) => {
      const normalized = normalizeProjectModule(entry, idx);
      if (normalized && !modMap.has(normalized.name.toLowerCase())) {
        modMap.set(normalized.name.toLowerCase(), normalized);
      }
    });
    modules = Array.from(modMap.values());
  }

  const customFieldDefinitions = normalizeCustomFieldDefinitions(source.customFieldDefinitions);
  const theme = isRecord(source.theme) ? (source.theme as unknown as ProjectTheme) : undefined;

  return {
    ...source,
    schemaVersion,
    columns,
    cards,
    history,
    comments,
    ...(labels ? { labels } : {}),
    ...(modules ? { modules } : {}),
    ...(customFieldDefinitions ? { customFieldDefinitions } : {}),
    ...(theme ? { theme } : {}),
  };
}