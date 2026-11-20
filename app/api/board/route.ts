import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { normalizeBoardSnapshot } from '../../../lib/board-schema';
import { getAccountRole } from '../../../lib/account-role';

type Snapshot = { schemaVersion?: number; columns: unknown[]; cards: unknown[]; history: unknown[]; comments: unknown[] };
type Release = { major: number; minor: number; patch: number; revision: number };

function completedCardIds(snapshot: Partial<Snapshot> | null | undefined) {
  const columns = Array.isArray(snapshot?.columns) ? snapshot.columns : [];
  const doneColumnIds = new Set(columns.flatMap((column) => {
    if (!column || typeof column !== 'object') return [];
    const item = column as { id?: unknown; name?: unknown };
    const id = typeof item.id === 'string' ? item.id : '';
    const name = typeof item.name === 'string' ? item.name : '';
    return /done|complete|selesai/i.test(`${id} ${name}`) && id ? [id] : [];
  }));
  const cards = Array.isArray(snapshot?.cards) ? snapshot.cards : [];
  return new Set(cards.flatMap((card) => {
    if (!card || typeof card !== 'object') return [];
    const item = card as { id?: unknown; columnId?: unknown };
    return typeof item.id === 'string' && typeof item.columnId === 'string' && doneColumnIds.has(item.columnId) ? [item.id] : [];
  }));
}

function releaseAfterCompletions(current: Release, count: number): Release {
  if (count <= 0) return current;
  let { major, minor, patch } = current;
  let remaining = count;
  if (current.revision === 0) {
    major = 1; minor = 0; patch = 0;
    remaining -= 1;
  }
  patch += remaining;
  minor += Math.floor(patch / 100);
  patch %= 100;
  major += Math.floor(minor / 100);
  minor %= 100;
  return { major, minor, patch, revision: current.revision + count };
}

const releaseFromRow = (row: Record<string, unknown>): Release => ({
  major: Number(row.release_major),
  minor: Number(row.release_minor),
  patch: Number(row.release_patch),
  revision: Number(row.release_revision),
});
const projectKey = (request: Request) => {
  const key = new URL(request.url).searchParams.get('project') || 'default';
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(key) ? key : null;
};

export async function GET(request: Request) {
  const key = projectKey(request);
  if (!key) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole(result.auth); } catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503); }
  const [project] = await sql`SELECT owner_id, project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at FROM flowboard_projects WHERE project_key = ${key}`;
  if (!project) return json({ project: null });
  const [member] = accountRole === 'superadmin' || project.owner_id === result.auth.userId ? [] : await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${key} AND (user_id = ${result.auth.userId} OR LOWER(email) = LOWER(${result.auth.email}))`;
  if (accountRole !== 'superadmin' && project.owner_id !== result.auth.userId && !member) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  const projectRole = accountRole === 'superadmin' ? 'superadmin' : project.owner_id === result.auth.userId ? accountRole : accountRole === 'viewer' ? 'viewer' : member?.role || 'viewer';
  return json({ project: { ...project, data: normalizeBoardSnapshot(project.data), role: projectRole } });
}

export async function PUT(request: Request) {
  const key = projectKey(request);
  if (!key) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole(result.auth); } catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503); }
  if (Number(request.headers.get('content-length') || 0) > 1_000_000) return json({ error: 'Snapshot melebihi batas 1 MB.' }, 413);
  let body: { data?: Snapshot; expectedRevision?: number; name?: string };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON yang valid.' }, 400); }
  const snapshot = body?.data;
  const revision = body?.expectedRevision;
  if (!snapshot || !['columns', 'cards', 'history', 'comments'].every((k) => Array.isArray(snapshot[k as keyof Snapshot])) || !Number.isSafeInteger(revision) || (revision as number) < 0) return json({ error: 'Format snapshot atau revision tidak valid.' }, 400);
  const [current] = await sql`SELECT owner_id, revision, data, release_major, release_minor, release_patch, release_revision FROM flowboard_projects WHERE project_key = ${key}`;
  if ((revision !== 0 && !current) || (revision === 0 && current)) return json({ error: current ? 'Board sudah ada. Muat ulang halaman.' : 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, current ? 409 : 404);
  if (current && current.owner_id !== result.auth.userId && accountRole !== 'superadmin') {
    const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${current.owner_id} AND project_key = ${key} AND (user_id = ${result.auth.userId} OR LOWER(email) = LOWER(${result.auth.email}))`;
    if (accountRole === 'viewer' || member?.role !== 'developer') return json({ error: 'Role Viewer hanya memiliki akses baca.' }, 403);
  }
  const normalizedSnapshot = normalizeBoardSnapshot(snapshot);
  if (revision === 0 && accountRole !== 'admin' && accountRole !== 'superadmin') return json({ error: 'Hanya Admin yang dapat memulai proyek baru.' }, 403);
  if (current?.owner_id === result.auth.userId && accountRole === 'viewer') return json({ error: 'Role Viewer hanya memiliki akses baca.' }, 403);
    if (revision === 0) {
    try {
      const completedCount = completedCardIds(normalizedSnapshot).size;
      const release = releaseAfterCompletions({ major: 1, minor: 0, patch: 0, revision: 0 }, completedCount);
      const [created] = await sql`INSERT INTO flowboard_projects (owner_id, project_key, name, data, release_major, release_minor, release_patch, release_revision) VALUES (${result.auth.userId}, ${key}, ${typeof body.name === 'string' ? body.name.slice(0, 120) : 'Proyek baru'}, ${JSON.stringify(normalizedSnapshot)}::jsonb, ${release.major}, ${release.minor}, ${release.patch}, ${release.revision}) RETURNING revision, release_major, release_minor, release_patch, release_revision`;
      return json({ revision: created.revision, release: releaseFromRow(created), releasesCreated: completedCount }, 201);
    } catch (error) { if ((error as { code?: string }).code === '23505') return json({ error: 'Board sudah dibuat di sesi lain. Muat ulang halaman.' }, 409); throw error; }
  }
  const previousDoneIds = completedCardIds(current.data as Partial<Snapshot> | null);
  const nextDoneIds = completedCardIds(normalizedSnapshot);
  const completedCount = [...nextDoneIds].filter((id) => !previousDoneIds.has(id)).length;
  const release = releaseAfterCompletions(releaseFromRow(current), completedCount);
  const updated = await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(normalizedSnapshot)}::jsonb, revision = revision + 1, release_major = ${release.major}, release_minor = ${release.minor}, release_patch = ${release.patch}, release_revision = ${release.revision}, updated_at = NOW() WHERE project_key = ${key} AND revision = ${revision} RETURNING revision, release_major, release_minor, release_patch, release_revision`;
  if (!updated[0]) return json({ error: 'Konflik revision. Muat ulang board untuk mengambil perubahan terbaru.' }, 409);
  return json({ revision: updated[0].revision, release: releaseFromRow(updated[0]), releasesCreated: completedCount });
}
