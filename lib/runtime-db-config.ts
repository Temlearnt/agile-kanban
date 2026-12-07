import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { BOARD_SCHEMA_VERSION, normalizeBoardSnapshot } from './board-schema';
import {
  maskPostgresUrl,
  validateNeonAuthUrl,
  validatePostgresUrl,
} from './lan-security.mjs';
import {
  assertContainedStoragePath,
  getLocalDataRoot,
  readLocalWorkspace,
  writeLocalWorkspace,
  type LocalFileProject,
} from './local-file-db';

export type CustomDbProvider = 'local_file' | 'local_postgres' | 'custom_neon';

export interface StoredDbConfig {
  provider: CustomDbProvider;
  databaseUrl: string;
  neonAuthUrl: string;
  lastCheckedAt?: string;
  lastStatus?: 'ok' | 'error';
  lastMessage?: string;
}

export interface RedactedDbConfig {
  provider: CustomDbProvider;
  hasDatabaseUrl: boolean;
  maskedDatabaseUrl: string;
  neonAuthUrl: string;
  lastCheckedAt?: string;
  lastStatus?: 'ok' | 'error';
  lastMessage?: string;
}

const DATA_ROOT = getLocalDataRoot();
const DB_CONFIG_PATH = path.resolve(DATA_ROOT, 'db-config.json');

export { maskPostgresUrl, validateNeonAuthUrl, validatePostgresUrl };

export async function readRuntimeDbConfig(): Promise<StoredDbConfig> {
  await mkdir(DATA_ROOT, { recursive: true });
  const safePath = assertContainedStoragePath(DB_CONFIG_PATH, DATA_ROOT);
  try {
    const raw = await readFile(safePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredDbConfig>;
    return {
      provider:
        parsed.provider === 'local_postgres' || parsed.provider === 'custom_neon'
          ? parsed.provider
          : 'local_file',
      databaseUrl: typeof parsed.databaseUrl === 'string' ? parsed.databaseUrl : '',
      neonAuthUrl: typeof parsed.neonAuthUrl === 'string' ? parsed.neonAuthUrl : '',
      lastCheckedAt: parsed.lastCheckedAt,
      lastStatus: parsed.lastStatus,
      lastMessage: parsed.lastMessage,
    };
  } catch {
    return {
      provider: 'local_file',
      databaseUrl: '',
      neonAuthUrl: '',
    };
  }
}

export async function writeRuntimeDbConfig(config: StoredDbConfig): Promise<void> {
  await mkdir(DATA_ROOT, { recursive: true });
  const safePath = assertContainedStoragePath(DB_CONFIG_PATH, DATA_ROOT);
  await writeFile(safePath, JSON.stringify(config, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  await chmod(safePath, 0o600).catch(() => undefined);
}

export function redactDbConfig(cfg: StoredDbConfig): RedactedDbConfig {
  return {
    provider: cfg.provider,
    hasDatabaseUrl: Boolean(cfg.databaseUrl),
    maskedDatabaseUrl: maskPostgresUrl(cfg.databaseUrl),
    neonAuthUrl: cfg.neonAuthUrl,
    lastCheckedAt: cfg.lastCheckedAt,
    lastStatus: cfg.lastStatus,
    lastMessage: cfg.lastMessage,
  };
}

function createPgPool(provider: CustomDbProvider, databaseUrl: string) {
  const needsSsl =
    provider === 'custom_neon' ||
    databaseUrl.includes('.neon.tech') ||
    /sslmode=require/i.test(databaseUrl);
  return new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 5000,
    max: 3,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
}

const BOOTSTRAP_PROJECTS_SQL = `
CREATE TABLE IF NOT EXISTS flowboard_projects (
  owner_id text NOT NULL,
  project_key text PRIMARY KEY,
  name varchar(120) NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision integer NOT NULL DEFAULT 1,
  release_major integer NOT NULL DEFAULT 1 CHECK (release_major >= 0),
  release_minor integer NOT NULL DEFAULT 0 CHECK (release_minor >= 0),
  release_patch integer NOT NULL DEFAULT 0 CHECK (release_patch >= 0),
  release_revision integer NOT NULL DEFAULT 0 CHECK (release_revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
`;

export async function testAndBootstrapCustomDb(
  provider: CustomDbProvider,
  databaseUrl: string
): Promise<{ ok: boolean; message: string; projectCount: number }> {
  if (provider === 'local_file') {
    const store = await readLocalWorkspace();
    return {
      ok: true,
      message: `Mode file lokal aktif (${store.projects.length} proyek).`,
      projectCount: store.projects.length,
    };
  }

  const validUrl = validatePostgresUrl(databaseUrl);
  if (!validUrl) {
    throw new Error('String koneksi PostgreSQL / Neon wajib diisi.');
  }

  const pool = createPgPool(provider, validUrl);
  try {
    await pool.query('SELECT 1 AS ok');
    await pool.query(BOOTSTRAP_PROJECTS_SQL);
    const countRes = await pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM flowboard_projects');
    const projectCount = Number(countRes.rows[0]?.cnt || 0);
    return {
      ok: true,
      message:
        provider === 'custom_neon'
          ? `Terhubung ke Neon PostgreSQL (${projectCount} proyek ditemukan).`
          : `Terhubung ke PostgreSQL lokal (${projectCount} proyek ditemukan).`,
      projectCount,
    };
  } finally {
    await pool.end().catch(() => undefined);
  }
}

export async function pushLocalWorkspaceToCustomDb(ownerId = 'local-host'): Promise<number> {
  const cfg = await readRuntimeDbConfig();
  if (cfg.provider === 'local_file' || !cfg.databaseUrl) {
    throw new Error('Konfigurasikan URL PostgreSQL lokal atau Neon terlebih dahulu.');
  }
  const store = await readLocalWorkspace();
  const pool = createPgPool(cfg.provider, cfg.databaseUrl);
  try {
    await pool.query(BOOTSTRAP_PROJECTS_SQL);
    let synced = 0;
    for (const proj of store.projects) {
      await pool.query(
        `INSERT INTO flowboard_projects
          (owner_id, project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, now())
         ON CONFLICT (project_key) DO UPDATE SET
           name = EXCLUDED.name,
           data = EXCLUDED.data,
           revision = GREATEST(flowboard_projects.revision, EXCLUDED.revision),
           updated_at = now()`,
        [
          ownerId,
          proj.project_key,
          proj.name,
          JSON.stringify(proj.data),
          Number(proj.revision || 1),
          Number(proj.release_major || 1),
          Number(proj.release_minor || 0),
          Number(proj.release_patch || 0),
          Number(proj.release_revision || 0),
        ]
      );
      synced += 1;
    }
    return synced;
  } finally {
    await pool.end().catch(() => undefined);
  }
}

export async function pullCustomDbToLocalWorkspace(): Promise<LocalFileProject[]> {
  const cfg = await readRuntimeDbConfig();
  if (cfg.provider === 'local_file' || !cfg.databaseUrl) {
    throw new Error('Konfigurasikan URL PostgreSQL lokal atau Neon terlebih dahulu.');
  }
  const pool = createPgPool(cfg.provider, cfg.databaseUrl);
  try {
    await pool.query(BOOTSTRAP_PROJECTS_SQL);
    const res = await pool.query<{
      project_key: string;
      name: string;
      data: unknown;
      revision: number;
      release_major: number;
      release_minor: number;
      release_patch: number;
      release_revision: number;
      updated_at: string;
    }>(
      `SELECT project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at::text
       FROM flowboard_projects
       ORDER BY updated_at DESC
       LIMIT 50`
    );

    const store = await readLocalWorkspace();
    const map = new Map<string, LocalFileProject>();
    for (const p of store.projects) {
      map.set(p.project_key, p);
    }
    for (const row of res.rows) {
      const existing = map.get(row.project_key);
      if (!existing || Number(row.revision || 1) >= Number(existing.revision || 1)) {
        map.set(row.project_key, {
          project_key: row.project_key,
          name: row.name,
          role: 'admin',
          data: normalizeBoardSnapshot({ schemaVersion: BOARD_SCHEMA_VERSION, ...(row.data as object) }),
          revision: Number(row.revision || 1),
          release_major: Number(row.release_major || 1),
          release_minor: Number(row.release_minor || 0),
          release_patch: Number(row.release_patch || 0),
          release_revision: Number(row.release_revision || 0),
          updated_at: row.updated_at || new Date().toISOString(),
        });
      }
    }
    store.projects = Array.from(map.values());
    await writeLocalWorkspace(store);
    return store.projects;
  } finally {
    await pool.end().catch(() => undefined);
  }
}
