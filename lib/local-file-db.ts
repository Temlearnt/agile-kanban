import { randomBytes, randomUUID } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BOARD_SCHEMA_VERSION, normalizeBoardSnapshot } from './board-schema';
import {
  assertContainedStoragePath as assertContainedPath,
  hashLanPin,
  isLoopbackRequest,
  signHmacClaims,
  verifyHmacClaims,
  verifyLanPin,
} from './lan-security.mjs';
import type { BoardSnapshot, UserRole } from './types';

export interface LocalFileProject {
  project_key: string;
  name: string;
  role: UserRole;
  data: BoardSnapshot;
  revision: number;
  release_major: number;
  release_minor: number;
  release_patch: number;
  release_revision: number;
  updated_at: string;
}

export interface LanPeerMember {
  peerId: string;
  displayName: string;
  role: UserRole;
  joinedAt: string;
  lastSeenAt: string;
  isHost?: boolean;
}

export interface LanCollaborationConfig {
  joinPinHash: string;
  hasPin: boolean;
  defaultJoinRole: 'developer' | 'viewer';
  peers: LanPeerMember[];
}

export interface WorkspaceStore {
  projects: LocalFileProject[];
  collaboration: LanCollaborationConfig;
}

export interface LanSessionClaims {
  peerId: string;
  displayName: string;
  role: UserRole;
  iat: number;
}

const DATA_ROOT = path.resolve(process.cwd(), '.flowboard-local');
const STORE_PATH = path.resolve(DATA_ROOT, 'workspace.json');
const BACKUP_DIR = path.resolve(DATA_ROOT, 'backups');
const SECRET_PATH = path.resolve(DATA_ROOT, '.lan-secret');

export { hashLanPin, isLoopbackRequest, verifyLanPin };

export function assertContainedStoragePath(targetPath: string, baseDir: string = DATA_ROOT) {
  return assertContainedPath(targetPath, baseDir);
}

export function getLocalDataRoot() {
  return DATA_ROOT;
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



async function ensureDirs() {
  await mkdir(DATA_ROOT, { recursive: true });
  await mkdir(BACKUP_DIR, { recursive: true });
}

let cachedSecret: string | null = null;
async function getLanSecret(): Promise<string> {
  if (cachedSecret) return cachedSecret;
  await ensureDirs();
  const safePath = assertContainedStoragePath(SECRET_PATH, DATA_ROOT);
  try {
    const existing = (await readFile(safePath, 'utf8')).trim();
    if (existing.length >= 32) {
      cachedSecret = existing;
      return existing;
    }
  } catch {
    // Generate new local server secret
  }
  const generated = randomBytes(32).toString('hex');
  await writeFile(safePath, generated, { encoding: 'utf8', mode: 0o600 });
  await chmod(safePath, 0o600).catch(() => undefined);
  cachedSecret = generated;
  return generated;
}

export async function signLanToken(claims: LanSessionClaims): Promise<string> {
  const secret = await getLanSecret();
  return signHmacClaims(claims, secret);
}

export async function verifyLanToken(token: string): Promise<LanSessionClaims | null> {
  const secret = await getLanSecret();
  const verified = verifyHmacClaims(token, secret);
  return verified ? (verified as LanSessionClaims) : null;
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

function defaultCollaboration(): LanCollaborationConfig {
  const now = new Date().toISOString();
  return {
    joinPinHash: '',
    hasPin: false,
    defaultJoinRole: 'developer',
    peers: [
      {
        peerId: 'host-admin',
        displayName: 'Host PC (Admin)',
        role: 'admin',
        joinedAt: now,
        lastSeenAt: now,
        isHost: true,
      },
    ],
  };
}

export async function readLocalWorkspace(): Promise<WorkspaceStore> {
  await ensureDirs();
  try {
    const raw = await readFile(assertContainedStoragePath(STORE_PATH, DATA_ROOT), 'utf8');
    const parsed = JSON.parse(raw) as Partial<WorkspaceStore>;
    if (Array.isArray(parsed?.projects) && parsed.projects.length > 0) {
      const collab = parsed.collaboration || defaultCollaboration();
      return {
        projects: parsed.projects,
        collaboration: {
          joinPinHash: typeof collab.joinPinHash === 'string' ? collab.joinPinHash : '',
          hasPin: Boolean(collab.joinPinHash),
          defaultJoinRole: collab.defaultJoinRole === 'viewer' ? 'viewer' : 'developer',
          peers: Array.isArray(collab.peers) && collab.peers.length > 0 ? collab.peers : defaultCollaboration().peers,
        },
      };
    }
  } catch {
    // Initialize starter workspace
  }
  const initial: WorkspaceStore = {
    projects: [buildStarterProject()],
    collaboration: defaultCollaboration(),
  };
  await writeLocalWorkspace(initial);
  return initial;
}

export async function writeLocalWorkspace(store: WorkspaceStore) {
  await ensureDirs();
  const normalized: WorkspaceStore = {
    projects: store.projects,
    collaboration: store.collaboration || defaultCollaboration(),
  };
  const payload = JSON.stringify(normalized, null, 2);
  await writeFile(assertContainedStoragePath(STORE_PATH, DATA_ROOT), payload, 'utf8');

  const today = new Date().toISOString().slice(0, 10);
  const dailyFile = assertContainedStoragePath(
    path.resolve(BACKUP_DIR, `workspace-${today}.json`),
    BACKUP_DIR
  );
  await writeFile(dailyFile, payload, 'utf8').catch(() => undefined);
}

export async function resolveLanCaller(request: Request): Promise<LanPeerMember> {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const store = await readLocalWorkspace();

  if (token) {
    const claims = await verifyLanToken(token);
    if (claims) {
      const livePeer = store.collaboration.peers.find((p) => p.peerId === claims.peerId);
      if (livePeer) {
        return livePeer;
      }
    }
  }

  if (isLoopbackRequest(request)) {
    const hostPeer = store.collaboration.peers.find((p) => p.peerId === 'host-admin');
    return (
      hostPeer || {
        peerId: 'host-admin',
        displayName: 'Host PC (Admin)',
        role: 'admin',
        joinedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        isHost: true,
      }
    );
  }

  const unverifiedRole = store.collaboration.joinPinHash
    ? 'viewer'
    : store.collaboration.defaultJoinRole === 'viewer'
      ? 'viewer'
      : 'developer';

  return {
    peerId: 'lan-guest',
    displayName: 'WiFi Guest',
    role: unverifiedRole,
    joinedAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  };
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
