import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BOARD_SCHEMA_VERSION, normalizeBoardSnapshot } from './board-schema';
import type { BoardSnapshot } from './types';

export interface LocalFileProject {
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

interface WorkspaceStore {
  projects: LocalFileProject[];
}

const DATA_ROOT = path.resolve(process.cwd(), '.flowboard-local');
const STORE_PATH = path.resolve(DATA_ROOT, 'workspace.json');
const BACKUP_DIR = path.resolve(DATA_ROOT, 'backups');

function assertContained(targetPath: string, baseDir: string) {
  const resolved = path.resolve(targetPath);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path boundary.');
  }
  return resolved;
}

export function isLocalFileModeAllowed(): boolean {
  const hasDb = Boolean(
    process.env.DATABASE_URL &&
      /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL) &&
      !/your-|example|placeholder/i.test(process.env.DATABASE_URL)
  );
  const hasNeon = Boolean(
    (process.env.NEXT_PUBLIC_NEON_URL || process.env.NEON_URL || '').startsWith('https://')
  );
  if (process.env.FLOWBOARD_LOCAL_LAN === '1') return true;
  return !hasDb && !hasNeon;
}

function buildStarterProject(): LocalFileProject {
  const now = new Date().toISOString();
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  return {
    project_key: 'local-lan-workspace',
    name: 'Workspace Lokal & WiFi',
    role: 'admin',
    data: normalizeBoardSnapshot({
      schemaVersion: BOARD_SCHEMA_VERSION,
      columns: [
        { id: 'backlog', name: 'Backlog', wipLimit: null, color: '#64748B', description: 'Ide & backlog masuk' },
        { id: 'todo', name: 'To Do', wipLimit: 6, color: '#0284C7', description: 'Siap dikerjakan' },
        { id: 'in_progress', name: 'In Progress', wipLimit: 4, color: '#D97706', description: 'Sedang dikerjakan' },
        { id: 'review', name: 'Review & QA', wipLimit: 4, color: '#7C3AED', description: 'Review & verifikasi' },
        { id: 'done', name: 'Done', wipLimit: null, color: '#10B981', description: 'Selesai' },
      ],
      cards: [
        {
          id: 'lan-1',
          columnId: 'in_progress',
          title: 'Bagikan board lokal ke perangkat lain lewat WiFi',
          description:
            'Buka URL LAN (`http://<IP-Laptop>:3000`) dari HP atau laptop rekan satu WiFi.\n\n```bash\nnpm run start:lan\n```',
          epic: 'Local Network',
          workType: 'feature',
          priority: 'high',
          labels: [{ id: 'lbl-lan', name: 'WiFi LAN', color: '#0284C7' }],
          pinned: true,
          visibility: 'internal',
          assignee: { name: 'Host PC', initials: 'PC' },
          startDate: inDays(0),
          dueDate: inDays(2),
          checklist: [],
          createdAt: now,
          updatedAt: now,
        },
      ],
      history: [],
      comments: [],
      labels: [
        { id: 'lbl-lan', name: 'WiFi LAN', color: '#0284C7' },
        { id: 'lbl-ui', name: 'UI/UX', color: '#6366F1' },
        { id: 'lbl-bug', name: 'Hotfix', color: '#DC2626' },
      ],
      modules: [{ id: 'mod-lan', name: 'Local Network', color: '#0284C7', pinned: true }],
      theme: { icon: '📡', accentColor: '#5B55EA', secondaryColor: '#0284C7', sidebarTone: 'tinted', grain: false },
    }),
    revision: 1,
    release_major: 1,
    release_minor: 0,
    release_patch: 0,
    release_revision: 1,
    updated_at: now,
  };
}

async function ensureDirs() {
  await mkdir(DATA_ROOT, { recursive: true });
  await mkdir(BACKUP_DIR, { recursive: true });
}

export async function readLocalWorkspace(): Promise<WorkspaceStore> {
  await ensureDirs();
  try {
    const raw = await readFile(assertContained(STORE_PATH, DATA_ROOT), 'utf8');
    const parsed = JSON.parse(raw) as WorkspaceStore;
    if (Array.isArray(parsed?.projects) && parsed.projects.length > 0) {
      return parsed;
    }
  } catch {
    // Initialize starter workspace
  }
  const initial: WorkspaceStore = { projects: [buildStarterProject()] };
  await writeLocalWorkspace(initial);
  return initial;
}

export async function writeLocalWorkspace(store: WorkspaceStore) {
  await ensureDirs();
  const payload = JSON.stringify(store, null, 2);
  await writeFile(assertContained(STORE_PATH, DATA_ROOT), payload, 'utf8');

  // Automatic daily JSON backup on disk (keeps daily file YYYY-MM-DD.json)
  const today = new Date().toISOString().slice(0, 10);
  const dailyFile = assertContained(path.resolve(BACKUP_DIR, `workspace-${today}.json`), BACKUP_DIR);
  await writeFile(dailyFile, payload, 'utf8').catch(() => undefined);
}

export async function createLocalProject(name: string): Promise<LocalFileProject> {
  const store = await readLocalWorkspace();
  const now = new Date().toISOString();
  const slug =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'project';
  const key = `${slug}-${randomUUID().slice(0, 6)}`;
  const starter = buildStarterProject();
  const proj: LocalFileProject = {
    ...starter,
    project_key: key,
    name,
    data: normalizeBoardSnapshot({ ...starter.data, cards: [], history: [], comments: [] }),
    revision: 1,
    updated_at: now,
  };
  store.projects.unshift(proj);
  await writeLocalWorkspace(store);
  return proj;
}
