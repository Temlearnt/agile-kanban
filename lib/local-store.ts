import type { BoardSnapshot, KanbanCard, KanbanColumn, ProjectTheme } from './types';

export interface DailyBackupRecord {
  date: string; // YYYY-MM-DD
  projectKey: string;
  projectName: string;
  createdAt: string;
  cardCount: number;
  snapshot: BoardSnapshot;
}

export interface LocalProjectRecord {
  project_key: string;
  name: string;
  role: 'admin';
  data: BoardSnapshot;
  revision: number;
  release_major: number;
  release_minor: number;
  release_patch: number;
  release_revision: number;
  updated_at: string;
}

export interface OfflineMutationRecord {
  id: string;
  projectKey: string;
  data: BoardSnapshot;
  expectedRevision: number;
  changedCardIds: string[];
  baseItemRevisions: Record<string, number>;
  queuedAt: string;
}

import {
  desktopGetConfig,
  desktopReadWorkspace,
  desktopSetConfig,
  desktopWriteDailyBackup,
  desktopWriteWorkspace,
  isTauriDesktop,
} from './desktop-bridge';

export type ConnectionMode = 'online' | 'offline';

export interface ConnectionSettings {
  mode: ConnectionMode;
  autoSync: boolean;
  offlineFallbackCache: boolean;
  customServerUrl: string;
}

const CONNECTION_MODE_KEY = 'flowboard.connectionMode';
const CONNECTION_SETTINGS_KEY = 'flowboard.connectionSettings';
const LOCAL_MODE_KEY = 'flowboard.localMode';
const LOCAL_PROJECTS_KEY = 'flowboard.localProjects';
const CACHE_PROJECTS_KEY = 'flowboard.cache.projects';
const CACHE_BOARD_PREFIX = 'flowboard.cache.board.';
const OFFLINE_QUEUE_KEY = 'flowboard.offlineQueue';
const DAILY_BACKUP_PREFIX = 'flowboard.dailyBackups.';

export const DEFAULT_LOCAL_COLUMNS: KanbanColumn[] = [
  { id: 'backlog', name: 'Backlog', wipLimit: null, color: '#64748B', description: 'Daftar ide & tugas masuk' },
  { id: 'todo', name: 'To Do', wipLimit: 6, color: '#0284C7', description: 'Siap dikerjakan' },
  { id: 'in_progress', name: 'In Progress', wipLimit: 4, color: '#D97706', description: 'Sedang dikerjakan' },
  { id: 'review', name: 'Review & QA', wipLimit: 4, color: '#7C3AED', description: 'Code review & pengujian' },
  { id: 'done', name: 'Done', wipLimit: null, color: '#10B981', description: 'Selesai dan tervalidasi' },
];

export const DEFAULT_PROJECT_LABELS = [
  { id: 'lbl-ui', name: 'UI/UX', color: '#6366F1' },
  { id: 'lbl-api', name: 'API', color: '#0284C7' },
  { id: 'lbl-perf', name: 'Performance', color: '#D97706' },
  { id: 'lbl-sec', name: 'Security', color: '#DC2626' },
  { id: 'lbl-docs', name: 'Docs', color: '#059669' },
];

export const DEFAULT_PROJECT_THEME: ProjectTheme = {
  icon: '⚡',
  accentColor: '#5B55EA',
  secondaryColor: '#0284C7',
  sidebarTone: 'tinted',
  grain: false,
};

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota exceeded errors
  }
}

export function getExplicitConnectionMode(): ConnectionMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const explicitMode = window.localStorage.getItem(CONNECTION_MODE_KEY);
    if (explicitMode === 'offline' || explicitMode === 'online') {
      return explicitMode;
    }
    if (window.localStorage.getItem(LOCAL_MODE_KEY) === '1') {
      return 'offline';
    }
    return null;
  } catch {
    return null;
  }
}

export function hasExplicitConnectionMode(): boolean {
  return getExplicitConnectionMode() !== null;
}

export function getConnectionSettings(): ConnectionSettings {
  const stored = safeReadJson<Partial<ConnectionSettings>>(CONNECTION_SETTINGS_KEY, {});
  const resolvedMode: ConnectionMode = getExplicitConnectionMode() ?? 'online';

  return {
    mode: resolvedMode,
    autoSync: stored.autoSync ?? true,
    offlineFallbackCache: stored.offlineFallbackCache ?? true,
    customServerUrl: typeof stored.customServerUrl === 'string' ? stored.customServerUrl : '',
  };
}

export function saveConnectionSettings(patch: Partial<ConnectionSettings>): ConnectionSettings {
  const cur = getConnectionSettings();
  const next: ConnectionSettings = {
    mode: patch.mode ?? cur.mode,
    autoSync: patch.autoSync ?? cur.autoSync,
    offlineFallbackCache: patch.offlineFallbackCache ?? cur.offlineFallbackCache,
    customServerUrl: patch.customServerUrl ?? cur.customServerUrl,
  };
  safeWriteJson(CONNECTION_SETTINGS_KEY, next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONNECTION_MODE_KEY, next.mode);
      if (next.mode === 'offline') {
        window.localStorage.setItem(LOCAL_MODE_KEY, '1');
      } else {
        window.localStorage.removeItem(LOCAL_MODE_KEY);
      }
      window.dispatchEvent(
        new CustomEvent('flowboard:connection-mode-changed', { detail: { settings: next } })
      );
    } catch {
      // ignore
    }
  }
  if (isTauriDesktop()) {
    void desktopSetConfig({
      mode: next.mode,
      serverUrl: next.customServerUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
      autoSync: next.autoSync,
      offlineFallbackCache: next.offlineFallbackCache,
      lanShare: false,
    });
  }
  return next;
}

export function getConnectionMode(): ConnectionMode {
  return getConnectionSettings().mode;
}

export function syncCachedCloudProjectsToLocal(): LocalProjectRecord[] {
  if (typeof window === 'undefined') return [];
  const cached = getCachedCloudProjects();
  if (cached.length === 0) return getBrowserLocalProjects();
  const existing = safeReadJson<LocalProjectRecord[]>(LOCAL_PROJECTS_KEY, []);
  const mergedMap = new Map<string, LocalProjectRecord>();

  for (const item of existing) {
    if (item?.project_key) mergedMap.set(item.project_key, item);
  }
  for (const cloudItem of cached) {
    if (!cloudItem?.project_key) continue;
    const localMatch = mergedMap.get(cloudItem.project_key);
    if (!localMatch || Number(cloudItem.revision || 0) >= Number(localMatch.revision || 0)) {
      mergedMap.set(cloudItem.project_key, {
        ...cloudItem,
        role: 'admin',
      });
    }
  }
  const merged = Array.from(mergedMap.values());
  saveBrowserLocalProjects(merged);
  return merged;
}

export function setConnectionMode(
  mode: ConnectionMode,
  options?: { syncCloudSnapshotToLocal?: boolean }
): ConnectionSettings {
  if (mode === 'offline' && options?.syncCloudSnapshotToLocal !== false) {
    syncCachedCloudProjectsToLocal();
  }
  return saveConnectionSettings({ mode });
}

export function isLocalModeEnabled(): boolean {
  return getExplicitConnectionMode() === 'offline';
}

export function shouldUseLocalWorkspace(urlSearch?: string): boolean {
  const explicit = getExplicitConnectionMode();
  if (explicit === 'offline') return true;
  if (explicit === 'online') return false;
  if (typeof window === 'undefined' && typeof urlSearch !== 'string') return false;
  try {
    const query = typeof urlSearch === 'string' ? urlSearch : window.location.search;
    return new URLSearchParams(query).get('local') === '1';
  } catch {
    return false;
  }
}

export function setLocalModeEnabled(enabled: boolean) {
  saveConnectionSettings({ mode: enabled ? 'offline' : 'online' });
}

export async function hydrateLocalStoreFromDesktop(): Promise<boolean> {
  if (typeof window === 'undefined' || !isTauriDesktop()) return false;
  let hydrated = false;
  try {
    const [cfg, diskProjects] = await Promise.all([
      desktopGetConfig(),
      desktopReadWorkspace<LocalProjectRecord[]>(),
    ]);
    if (cfg && (cfg.mode === 'online' || cfg.mode === 'offline')) {
      saveConnectionSettings({
        mode: cfg.mode,
        autoSync: cfg.autoSync,
        offlineFallbackCache: cfg.offlineFallbackCache,
        customServerUrl: cfg.serverUrl || '',
      });
      hydrated = true;
    }
    if (Array.isArray(diskProjects) && diskProjects.length > 0) {
      const browserList = safeReadJson<LocalProjectRecord[]>(LOCAL_PROJECTS_KEY, []);
      if (browserList.length === 0) {
        safeWriteJson(LOCAL_PROJECTS_KEY, diskProjects);
      } else {
        const merged = new Map<string, LocalProjectRecord>();
        for (const p of browserList) merged.set(p.project_key, p);
        for (const p of diskProjects) {
          const cur = merged.get(p.project_key);
          if (!cur || Number(p.revision || 0) > Number(cur.revision || 0)) {
            merged.set(p.project_key, p);
          }
        }
        safeWriteJson(LOCAL_PROJECTS_KEY, Array.from(merged.values()));
      }
      hydrated = true;
    }
  } catch {
    // ignore
  }
  return hydrated;
}

export function buildStarterLocalProject(): LocalProjectRecord {
  const now = new Date().toISOString();
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const cards: KanbanCard[] = [
    {
      id: 'local-card-1',
      columnId: 'in_progress',
      title: 'Siapkan endpoint sinkronisasi lokal & WiFi LAN',
      description:
        'Pastikan seluruh perangkat di WiFi yang sama dapat membuka board lewat `http://<IP-LAN>:3000`.\n\n```bash\nnpm run start:lan\n```',
      epic: 'Local & Sync',
      workType: 'feature',
      priority: 'high',
      labels: [DEFAULT_PROJECT_LABELS[1]],
      pinned: true,
      visibility: 'internal',
      assignee: { name: 'Anda', initials: 'ME' },
      startDate: inDays(0),
      dueDate: inDays(2),
      checklist: [
        { id: 'cl-1', text: 'Bind server ke 0.0.0.0:3000', completed: true },
        { id: 'cl-2', text: 'Aktifkan backup JSON harian otomatis', completed: false },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'local-card-2',
      columnId: 'todo',
      title: 'Tulis catatan Markdown dengan highlight kode',
      description: 'Coba klik kartu ini untuk mengedit Markdown inline atau menyalin blok kode.\n\n```typescript\nexport function helloFlowBoard(mode: "local" | "lan") {\n  return `Ready in ${mode} mode`;\n}\n```',
      epic: 'Developer UX',
      workType: 'task',
      priority: 'medium',
      labels: [DEFAULT_PROJECT_LABELS[0], DEFAULT_PROJECT_LABELS[4]],
      visibility: 'internal',
      assignee: { name: 'Anda', initials: 'ME' },
      dueDate: inDays(4),
      checklist: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'local-card-3',
      columnId: 'done',
      title: 'Instal aplikasi PWA ke Desktop / Laptop',
      description: 'Buka menu Unduh / Instal Aplikasi agar FlowBoard berjalan di jendela desktop terpisah.',
      epic: 'Local & Sync',
      workType: 'task',
      priority: 'low',
      labels: [DEFAULT_PROJECT_LABELS[0]],
      visibility: 'shared',
      assignee: { name: 'Anda', initials: 'ME' },
      dueDate: inDays(1),
      checklist: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    project_key: 'local-workspace',
    name: 'Proyek Lokal Saya',
    role: 'admin',
    data: {
      schemaVersion: 2,
      columns: DEFAULT_LOCAL_COLUMNS,
      cards,
      history: [],
      comments: [],
      labels: DEFAULT_PROJECT_LABELS,
      modules: [
        { id: 'mod-local', name: 'Local & Sync', color: '#5B55EA', pinned: true },
        { id: 'mod-dx', name: 'Developer UX', color: '#0284C7', pinned: false },
      ],
      theme: DEFAULT_PROJECT_THEME,
    },
    revision: 1,
    release_major: 1,
    release_minor: 0,
    release_patch: 0,
    release_revision: 1,
    updated_at: now,
  };
}

export function getBrowserLocalProjects(): LocalProjectRecord[] {
  const list = safeReadJson<LocalProjectRecord[]>(LOCAL_PROJECTS_KEY, []);
  if (list.length === 0) {
    const starter = buildStarterLocalProject();
    safeWriteJson(LOCAL_PROJECTS_KEY, [starter]);
    return [starter];
  }
  return list;
}

export function saveBrowserLocalProjects(projects: LocalProjectRecord[]) {
  safeWriteJson(LOCAL_PROJECTS_KEY, projects);
  if (isTauriDesktop()) {
    void desktopWriteWorkspace(projects);
  }
}

export function getBrowserLocalProject(key: string): LocalProjectRecord | null {
  const list = getBrowserLocalProjects();
  return list.find((p) => p.project_key === key) || list[0] || null;
}

export function upsertBrowserLocalProject(project: LocalProjectRecord) {
  const list = getBrowserLocalProjects();
  const idx = list.findIndex((p) => p.project_key === project.project_key);
  const next =
    idx >= 0 ? list.map((p, i) => (i === idx ? project : p)) : [project, ...list];
  saveBrowserLocalProjects(next);
}

export function createBrowserLocalProject(name: string, columns?: KanbanColumn[]): LocalProjectRecord {
  const now = new Date().toISOString();
  const slug =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'project';
  const key = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const proj: LocalProjectRecord = {
    project_key: key,
    name,
    role: 'admin',
    data: {
      schemaVersion: 2,
      columns: columns || DEFAULT_LOCAL_COLUMNS,
      cards: [],
      history: [],
      comments: [],
      labels: DEFAULT_PROJECT_LABELS,
      modules: [],
      theme: DEFAULT_PROJECT_THEME,
    },
    revision: 1,
    release_major: 1,
    release_minor: 0,
    release_patch: 0,
    release_revision: 0,
    updated_at: now,
  };
  upsertBrowserLocalProject(proj);
  return proj;
}

export function deleteBrowserLocalProject(projectKey: string) {
  const list = getBrowserLocalProjects().filter((p) => p.project_key !== projectKey);
  saveBrowserLocalProjects(list);
}

// --- Offline Cache for Cloud/Authenticated Boards ---
export function cacheCloudProjects(projects: LocalProjectRecord[]) {
  safeWriteJson(CACHE_PROJECTS_KEY, projects);
  for (const proj of projects) {
    if (proj?.project_key && proj?.data) {
      safeWriteJson(`${CACHE_BOARD_PREFIX}${proj.project_key}`, proj);
    }
  }
}

export function getCachedCloudProjects(): LocalProjectRecord[] {
  return safeReadJson<LocalProjectRecord[]>(CACHE_PROJECTS_KEY, []);
}

export function cacheCloudBoard(projectKey: string, payload: Partial<LocalProjectRecord>) {
  if (!projectKey) return;
  const existing = safeReadJson<LocalProjectRecord | null>(`${CACHE_BOARD_PREFIX}${projectKey}`, null);
  const merged: LocalProjectRecord = {
    project_key: projectKey,
    name: payload.name || existing?.name || projectKey,
    role: 'admin',
    data: payload.data || existing?.data || {
      schemaVersion: 2,
      columns: DEFAULT_LOCAL_COLUMNS,
      cards: [],
      history: [],
      comments: [],
    },
    revision: typeof payload.revision === 'number' ? payload.revision : existing?.revision || 1,
    release_major: payload.release_major ?? existing?.release_major ?? 1,
    release_minor: payload.release_minor ?? existing?.release_minor ?? 0,
    release_patch: payload.release_patch ?? existing?.release_patch ?? 0,
    release_revision: payload.release_revision ?? existing?.release_revision ?? 0,
    updated_at: payload.updated_at || new Date().toISOString(),
  };
  safeWriteJson(`${CACHE_BOARD_PREFIX}${projectKey}`, merged);
}

export function getCachedCloudBoard(projectKey: string): LocalProjectRecord | null {
  return safeReadJson<LocalProjectRecord | null>(`${CACHE_BOARD_PREFIX}${projectKey}`, null);
}

export function listAllCachedAndLocalProjects(): LocalProjectRecord[] {
  const cached = getCachedCloudProjects();
  const local = isLocalModeEnabled() ? getBrowserLocalProjects() : [];
  const map = new Map<string, LocalProjectRecord>();
  for (const p of [...local, ...cached]) {
    if (p?.project_key && !map.has(p.project_key)) map.set(p.project_key, p);
  }
  return Array.from(map.values());
}

// --- Offline Mutation Queue ---
export function getOfflineMutationQueue(): OfflineMutationRecord[] {
  return safeReadJson<OfflineMutationRecord[]>(OFFLINE_QUEUE_KEY, []);
}

export function enqueueOfflineMutation(record: Omit<OfflineMutationRecord, 'id' | 'queuedAt'>) {
  const queue = getOfflineMutationQueue().filter((item) => item.projectKey !== record.projectKey);
  queue.push({
    ...record,
    id: `q-${Date.now()}`,
    queuedAt: new Date().toISOString(),
  });
  safeWriteJson(OFFLINE_QUEUE_KEY, queue);
}

export function removeOfflineMutation(id: string) {
  const queue = getOfflineMutationQueue().filter((item) => item.id !== id);
  safeWriteJson(OFFLINE_QUEUE_KEY, queue);
}

// --- Automatic Daily JSON Backups (keeps last 7 daily snapshots per project) ---
export function ensureDailyBackup(projectKey: string, projectName: string, snapshot: BoardSnapshot) {
  if (!projectKey || typeof window === 'undefined') return;
  const today = new Date().toISOString().slice(0, 10);
  const key = `${DAILY_BACKUP_PREFIX}${projectKey}`;
  const list = safeReadJson<DailyBackupRecord[]>(key, []);
  const activeCards = (snapshot.cards || []).filter((c) => !c.archived);
  const nextEntry: DailyBackupRecord = {
    date: today,
    projectKey,
    projectName,
    createdAt: new Date().toISOString(),
    cardCount: activeCards.length,
    snapshot,
  };
  const filtered = list.filter((b) => b.date !== today);
  const updated = [nextEntry, ...filtered].slice(0, 7);
  safeWriteJson(key, updated);
  if (isTauriDesktop()) {
    void desktopWriteDailyBackup(nextEntry);
  }
}

export function listDailyBackups(projectKey: string): DailyBackupRecord[] {
  if (!projectKey) return [];
  return safeReadJson<DailyBackupRecord[]>(`${DAILY_BACKUP_PREFIX}${projectKey}`, []);
}

// --- Home (Cmd+0) Cross-Project Summary ---
export interface HomeSummaryCard {
  projectKey: string;
  projectName: string;
  projectIcon: string;
  projectAccent: string;
  columnName: string;
  card: KanbanCard;
}

export function computeHomeSummary(projects: LocalProjectRecord[]) {
  const today = new Date().toISOString().slice(0, 10);
  const weekAhead = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

  const overdue: HomeSummaryCard[] = [];
  const dueThisWeek: HomeSummaryCard[] = [];
  const inProgress: HomeSummaryCard[] = [];
  const pinned: HomeSummaryCard[] = [];

  for (const proj of projects) {
    const cols = Array.isArray(proj.data?.columns) ? proj.data.columns : [];
    const cards = Array.isArray(proj.data?.cards) ? proj.data.cards : [];
    const theme = proj.data?.theme || DEFAULT_PROJECT_THEME;
    const colMap = new Map(cols.map((c) => [c.id, c.name || c.id]));

    for (const card of cards) {
      if (card.archived) continue;
      const colName = colMap.get(card.columnId) || card.columnId;
      const isDone = /done|selesai|complete|verified|launched/i.test(`${card.columnId} ${colName}`);
      const item: HomeSummaryCard = {
        projectKey: proj.project_key,
        projectName: proj.name,
        projectIcon: theme.icon || '⚡',
        projectAccent: theme.accentColor || '#5B55EA',
        columnName: colName,
        card,
      };
      if (card.pinned) pinned.push(item);
      if (isDone) continue;
      if (card.dueDate && card.dueDate < today) {
        overdue.push(item);
      } else if (card.dueDate && card.dueDate >= today && card.dueDate <= weekAhead) {
        dueThisWeek.push(item);
      }
      if (/progress|doing|dikerjakan|executing|review/i.test(`${card.columnId} ${colName}`)) {
        inProgress.push(item);
      }
    }
  }

  return { overdue, dueThisWeek, inProgress, pinned };
}

// --- Cross-project local search (for Cmd+K in local/offline mode) ---
export function searchProjectsLocally(projects: LocalProjectRecord[], query: string) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: Array<{
    kind: string;
    id: string;
    projectKey: string;
    projectName: string;
    title: string;
    subtitle: string;
    href: string;
  }> = [];

  for (const proj of projects) {
    const cards = Array.isArray(proj.data?.cards) ? proj.data.cards : [];
    const cols = Array.isArray(proj.data?.columns) ? proj.data.columns : [];
    const colMap = new Map(cols.map((c) => [c.id, c.name || c.id]));
    for (const card of cards) {
      if (card.archived) continue;
      const labelsText = Array.isArray(card.labels) ? card.labels.map((l) => l.name).join(' ') : '';
      const haystack = `${card.id} ${card.title} ${card.description} ${card.epic} ${labelsText} ${card.workType || ''}`.toLowerCase();
      if (tokens.every((tk) => haystack.includes(tk))) {
        hits.push({
          kind: 'item',
          id: card.id,
          projectKey: proj.project_key,
          projectName: proj.name,
          title: card.title,
          subtitle: `${card.workType || 'task'} · ${colMap.get(card.columnId) || card.columnId}`,
          href: `/board?project=${encodeURIComponent(proj.project_key)}&item=${encodeURIComponent(card.id)}`,
        });
      }
    }
  }
  return hits.slice(0, 30);
}

// --- Snapshot Revision History & Time-Travel Checkpoints (up to 25 per project) ---
export interface BoardRevisionCheckpoint {
  id: string;
  projectKey: string;
  revision: number;
  label: string;
  summary: string;
  cardCount: number;
  savedAt: string;
  snapshot: BoardSnapshot;
}

const REVISION_HISTORY_PREFIX = 'flowboard.revisionCheckpoints.';
const CONFIDENTIAL_PASSPHRASE_PREFIX = 'flowboard.confPassphrase.';
const LOCAL_NOTIF_READ_PREFIX = 'flowboard.localNotifRead.';

export function listRevisionCheckpoints(projectKey: string): BoardRevisionCheckpoint[] {
  if (!projectKey) return [];
  return safeReadJson<BoardRevisionCheckpoint[]>(`${REVISION_HISTORY_PREFIX}${projectKey}`, []);
}

export function saveRevisionCheckpoint(
  projectKey: string,
  revision: number,
  snapshot: BoardSnapshot,
  label = 'Auto checkpoint',
  summary = ''
): BoardRevisionCheckpoint[] {
  if (!projectKey || typeof window === 'undefined') return [];
  const list = listRevisionCheckpoints(projectKey);
  const activeCount = (snapshot.cards || []).filter((c) => !c.archived && !c.deletedAt).length;
  const latest = list[0];
  if (latest && latest.revision === revision && latest.cardCount === activeCount && label === 'Auto checkpoint') {
    return list;
  }
  const nextEntry: BoardRevisionCheckpoint = {
    id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    projectKey,
    revision,
    label,
    summary: summary || `${activeCount} kartu aktif`,
    cardCount: activeCount,
    savedAt: new Date().toISOString(),
    snapshot,
  };
  const next = [nextEntry, ...list].slice(0, 25);
  safeWriteJson(`${REVISION_HISTORY_PREFIX}${projectKey}`, next);
  return next;
}

// --- Local Confidential Card Passphrase Lock ---
function hashPassphraseSync(projectKey: string, passphrase: string): string {
  const input = `${projectKey}::flowboard-conf::${passphrase}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `fb-v1-${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

export function hasConfidentialPassphrase(projectKey: string): boolean {
  if (!projectKey || typeof window === 'undefined') return false;
  return Boolean(window.localStorage.getItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}${projectKey}`));
}

export function setConfidentialPassphrase(projectKey: string, passphrase: string): void {
  if (!projectKey || typeof window === 'undefined') return;
  const trimmed = passphrase.trim();
  if (!trimmed) {
    window.localStorage.removeItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}${projectKey}`);
    window.sessionStorage.removeItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}unlocked.${projectKey}`);
    return;
  }
  window.localStorage.setItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}${projectKey}`, hashPassphraseSync(projectKey, trimmed));
  window.sessionStorage.setItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}unlocked.${projectKey}`, '1');
}

export function verifyConfidentialPassphrase(projectKey: string, passphrase: string): boolean {
  if (!projectKey || typeof window === 'undefined') return false;
  const expected = window.localStorage.getItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}${projectKey}`);
  if (!expected) return true;
  const matched = hashPassphraseSync(projectKey, passphrase.trim()) === expected;
  if (matched) {
    window.sessionStorage.setItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}unlocked.${projectKey}`, '1');
  }
  return matched;
}

export function isConfidentialUnlocked(projectKey: string): boolean {
  if (!projectKey || typeof window === 'undefined') return true;
  if (!hasConfidentialPassphrase(projectKey)) return true;
  return window.sessionStorage.getItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}unlocked.${projectKey}`) === '1';
}

export function lockConfidentialSession(projectKey: string): void {
  if (!projectKey || typeof window === 'undefined') return;
  window.sessionStorage.removeItem(`${CONFIDENTIAL_PASSPHRASE_PREFIX}unlocked.${projectKey}`);
}

// --- Read-state tracking for Local Smart Notifications (@mentions + Deadline H-1) ---
export function getReadLocalNotificationIds(projectKey: string): Set<string> {
  if (!projectKey || typeof window === 'undefined') return new Set();
  const ids = safeReadJson<string[]>(`${LOCAL_NOTIF_READ_PREFIX}${projectKey}`, []);
  return new Set(ids);
}

export function markLocalNotificationRead(projectKey: string, notifId: string): Set<string> {
  if (!projectKey || typeof window === 'undefined') return new Set();
  const current = getReadLocalNotificationIds(projectKey);
  current.add(notifId);
  const pruned = Array.from(current).slice(-200);
  safeWriteJson(`${LOCAL_NOTIF_READ_PREFIX}${projectKey}`, pruned);
  return new Set(pruned);
}

// --- LAN Host Handover Bundle Export/Import ---
export function exportLanWorkspaceBundle(projectKey?: string): string {
  const projects = getBrowserLocalProjects();
  const selected = projectKey ? projects.filter((p) => p.project_key === projectKey) : projects;
  return JSON.stringify(
    {
      format: 'flowboard-lan-handover-v1',
      exportedAt: new Date().toISOString(),
      projects: selected.length > 0 ? selected : projects,
    },
    null,
    2
  );
}

export function importLanWorkspaceBundle(rawJson: string): { importedCount: number; projectKeys: string[] } {
  const parsed = JSON.parse(rawJson) as { projects?: LocalProjectRecord[]; project_key?: string };
  const incoming: LocalProjectRecord[] = Array.isArray(parsed.projects)
    ? parsed.projects
    : parsed && typeof parsed.project_key === 'string'
      ? [parsed as LocalProjectRecord]
      : [];
  const valid = incoming.filter((p) => p && typeof p.project_key === 'string' && p.data && Array.isArray(p.data.cards));
  for (const proj of valid) {
    const existing = getBrowserLocalProject(proj.project_key);
    const nextRevision = Math.max(Number(proj.revision || 1), Number(existing?.revision || 0) + 1);
    upsertBrowserLocalProject({
      ...proj,
      role: 'admin',
      revision: nextRevision,
      updated_at: new Date().toISOString(),
    });
  }
  return { importedCount: valid.length, projectKeys: valid.map((p) => p.project_key) };
}
