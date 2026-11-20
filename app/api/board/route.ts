import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';

type Snapshot = { columns: unknown[]; cards: unknown[]; history: unknown[]; comments: unknown[] };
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
  const [project] = await sql`SELECT owner_id, project_key, name, data, revision, updated_at FROM flowboard_projects WHERE project_key = ${key}`;
  if (!project) return json({ project: null });
  const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${key} AND (user_id = ${result.auth.userId} OR LOWER(email) = LOWER(${result.auth.email}))`;
  if (project.owner_id !== result.auth.userId && !member) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  return json({ project: { ...project, role: project.owner_id === result.auth.userId ? 'admin' : member?.role || 'viewer' } });
}

export async function PUT(request: Request) {
  const key = projectKey(request);
  if (!key) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  if (Number(request.headers.get('content-length') || 0) > 1_000_000) return json({ error: 'Snapshot melebihi batas 1 MB.' }, 413);
  let body: { data?: Snapshot; expectedRevision?: number; name?: string };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON yang valid.' }, 400); }
  const snapshot = body?.data;
  const revision = body?.expectedRevision;
  if (!snapshot || !['columns', 'cards', 'history', 'comments'].every((k) => Array.isArray(snapshot[k as keyof Snapshot])) || !Number.isSafeInteger(revision) || (revision as number) < 0) return json({ error: 'Format snapshot atau revision tidak valid.' }, 400);
  const [current] = await sql`SELECT owner_id, revision FROM flowboard_projects WHERE project_key = ${key}`;
  if ((revision !== 0 && !current) || (revision === 0 && current)) return json({ error: current ? 'Board sudah ada. Muat ulang halaman.' : 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, current ? 409 : 404);
  if (current && current.owner_id !== result.auth.userId) {
    const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${current.owner_id} AND project_key = ${key} AND (user_id = ${result.auth.userId} OR LOWER(email) = LOWER(${result.auth.email}))`;
    if (member?.role !== 'developer') return json({ error: 'Role Viewer hanya memiliki akses baca.' }, 403);
  }
  if (revision === 0) {
    try {
      const [created] = await sql`INSERT INTO flowboard_projects (owner_id, project_key, name, data) VALUES (${result.auth.userId}, ${key}, ${typeof body.name === 'string' ? body.name.slice(0, 120) : 'Proyek baru'}, ${JSON.stringify(snapshot)}::jsonb) RETURNING revision`;
      return json({ revision: created.revision }, 201);
    } catch (error) { if ((error as { code?: string }).code === '23505') return json({ error: 'Board sudah dibuat di sesi lain. Muat ulang halaman.' }, 409); throw error; }
  }
  const updated = await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(snapshot)}::jsonb, revision = revision + 1, updated_at = NOW() WHERE project_key = ${key} AND revision = ${revision} RETURNING revision`;
  if (!updated[0]) return json({ error: 'Konflik revision. Muat ulang board untuk mengambil perubahan terbaru.' }, 409);
  return json({ revision: updated[0].revision });
}
