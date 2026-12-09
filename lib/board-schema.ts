import type {
  BoardSnapshot,
  CardLabel,
  ChecklistItem,
  KanbanCard,
  KanbanColumn,
  Priority,
  ProjectModule,
  ProjectTheme,
} from './types';

export const BOARD_SCHEMA_VERSION = 2;

const VALID_PRIORITIES = new Set<Priority>(['urgent', 'high', 'medium', 'low', 'none']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

function normalizeChecklistItem(value: unknown, idx: number): ChecklistItem | null {
  if (!isRecord(value)) return null;
  const text = typeof value.text === 'string' ? value.text : '';
  const id = typeof value.id === 'string' && value.id.trim() ? value.id : `cl-${idx + 1}`;
  return {
    id,
    text,
    completed: Boolean(value.completed),
  };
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
  const epic = typeof value.epic === 'string' ? value.epic : '';

  const rawPriority = typeof value.priority === 'string' ? value.priority.toLowerCase() : '';
  const priority: Priority = VALID_PRIORITIES.has(rawPriority as Priority)
    ? (rawPriority as Priority)
    : rawPriority === 'critical'
      ? 'urgent'
      : 'none';

  const rawAssignee = isRecord(value.assignee) ? value.assignee : null;
  const assigneeName =
    rawAssignee && typeof rawAssignee.name === 'string' && rawAssignee.name.trim()
      ? rawAssignee.name
      : 'Unassigned';
  const assigneeInitials =
    rawAssignee && typeof rawAssignee.initials === 'string' && rawAssignee.initials.trim()
      ? rawAssignee.initials
      : deriveInitials(assigneeName);

  const checklist: ChecklistItem[] = Array.isArray(value.checklist)
    ? value.checklist
        .map((item, idx) => normalizeChecklistItem(item, idx))
        .filter((item): item is ChecklistItem => item !== null)
    : [];

  const labels: CardLabel[] = Array.isArray(value.labels)
    ? value.labels.filter(
        (lbl): lbl is CardLabel =>
          isRecord(lbl) && typeof lbl.id === 'string' && typeof lbl.name === 'string'
      )
    : [];

  const blockedBy = Array.isArray(value.blockedBy)
    ? value.blockedBy.filter((entry): entry is string => typeof entry === 'string')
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
    priority,
    labels,
    assignee: {
      name: assigneeName,
      initials: assigneeInitials,
    },
    ...(blockedBy ? { blockedBy } : {}),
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

  const labels = Array.isArray(source.labels) ? (source.labels as CardLabel[]) : undefined;
  const modules = Array.isArray(source.modules) ? (source.modules as ProjectModule[]) : undefined;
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
    ...(theme ? { theme } : {}),
  };
}