import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { BOARD_SCHEMA_VERSION, normalizeBoardSnapshot } from '../../../lib/board-schema';
import { getAccountRole } from '../../../lib/account-role';
import { filterBoardSnapshot } from '../../../lib/board-access';
import { can } from '../../../lib/permissions';


function isMissingReleaseColumns(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return candidate.code === '42703' && typeof candidate.message === 'string' && /release_(major|minor|patch|revision)/i.test(candidate.message);
}

function databaseError(error: unknown, action: string) {
  if (isMissingReleaseColumns(error)) {
    return json({
      error: 'Database belum memiliki kolom versi rilis. Jalankan migrations/002_project_release_version.sql di Neon SQL Editor, lalu coba lagi.',
      code: 'PROJECT_RELEASE_MIGRATION_REQUIRED',
      migration: 'migrations/002_project_release_version.sql',
    }, 503);
  }
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'unknown';
  console.error('[api/projects] Database request failed', { action, code });
  return json({ error: `Gagal ${action}. Coba lagi beberapa saat.`, code: 'PROJECT_DATABASE_ERROR' }, 500);
}
async function auth(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return { response: result.response };
  if (!sql) return { response: databaseUnavailable() };
  return { userId: result.auth.userId, email: result.auth.email };
}

export async function GET(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  try {
    const accountRole = await getAccountRole({ userId: a.userId, email: a.email });
    const rows = accountRole === 'superadmin'
      ? await sql!`SELECT p.owner_id, p.project_key, p.name, p.data, p.revision, p.release_major, p.release_minor, p.release_patch, p.release_revision, p.updated_at, 'superadmin' AS role FROM flowboard_projects p ORDER BY p.updated_at DESC`
      : await sql!`SELECT p.owner_id, p.project_key, p.name, p.data, p.revision, p.release_major, p.release_minor, p.release_patch, p.release_revision, p.updated_at, CASE WHEN p.owner_id = ${a.userId} THEN 'admin' ELSE COALESCE(m.role, 'viewer') END AS role FROM flowboard_projects p LEFT JOIN flowboard_project_members m ON m.owner_id = p.owner_id AND m.project_key = p.project_key AND (m.user_id = ${a.userId} OR LOWER(m.email) = LOWER(${a.email})) WHERE p.owner_id = ${a.userId} OR m.user_id = ${a.userId} OR LOWER(m.email) = LOWER(${a.email}) ORDER BY p.updated_at DESC`;
    if (accountRole === 'superadmin') await sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, metadata) SELECT ${a.userId}, project_key, 'project.list_access', 'project', '{}'::jsonb FROM flowboard_projects`;
    const projects = await Promise.all(rows.map(async (project) => ({ ...project, data: await filterBoardSnapshot(project.data, project.project_key, { userId: a.userId, email: a.email }) })));
    return json({ projects });
  } catch (error) {
    return databaseError(error, 'memuat daftar proyek');
  }
}

export async function POST(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let body: { name?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) return json({ error: 'Nama proyek wajib diisi.' }, 400);
  const slug = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'project';
  const key = `${slug}-${randomUUID().slice(0, 8)}`;
  const columns = [{ id: 'backlog', name: 'Backlog', wipLimit: null, color: '#64748B', description: '' }, { id: 'todo', name: 'To Do', wipLimit: null, color: '#0284C7', description: '' }, { id: 'in_progress', name: 'In Progress', wipLimit: null, color: '#D97706', description: '' }, { id: 'review', name: 'Review', wipLimit: null, color: '#7C3AED', description: '' }, { id: 'done', name: 'Done', wipLimit: null, color: '#10B981', description: '' }];
  try {
    const [project] = await sql!`INSERT INTO flowboard_projects (owner_id, project_key, name, data) VALUES (${a.userId}, ${key}, ${name}, ${JSON.stringify(normalizeBoardSnapshot({ schemaVersion: BOARD_SCHEMA_VERSION, columns, cards: [], history: [], comments: [] }))}::jsonb) RETURNING project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at`;
    return json({ project }, 201);
  } catch (error) {
    return databaseError(error, 'membuat proyek');
  }
}

export async function PATCH(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole({ userId: a.userId, email: a.email }); }
  catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql di Neon SQL Editor.' }, 503); }
  let body: { projectKey?: unknown; name?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.projectKey === 'string' ? body.projectKey : '', name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || !name) return json({ error: 'Project key atau nama tidak valid.' }, 400);
  if (!await can({ userId: a.userId, email: a.email }, key, 'project.manage')) return json({ error: 'Hanya pemilik proyek atau superadmin yang dapat mengubah proyek.' }, 404);
  try {
    const rows = accountRole === 'superadmin'
      ? await sql!`UPDATE flowboard_projects SET name = ${name}, updated_at = NOW() WHERE project_key = ${key} RETURNING project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at`
      : await sql!`UPDATE flowboard_projects SET name = ${name}, updated_at = NOW() WHERE project_key = ${key} AND owner_id = ${a.userId} RETURNING project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at`;
    if (!rows[0]) return json({ error: 'Proyek tidak ditemukan atau Anda bukan pemilik.' }, 404);
    return json({ project: rows[0] });
  } catch (error) {
    return databaseError(error, 'memperbarui proyek');
  }
}

export async function DELETE(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole({ userId: a.userId, email: a.email }); }
  catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql di Neon SQL Editor.' }, 503); }
  let body: { projectKey?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.projectKey === 'string' ? body.projectKey : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) return json({ error: 'Project key tidak valid.' }, 400);
  if (!await can({ userId: a.userId, email: a.email }, key, 'project.manage')) return json({ error: 'Hanya pemilik proyek atau superadmin yang dapat menghapus proyek.' }, 404);
  try {
    const rows = accountRole === 'superadmin'
      ? await sql!`DELETE FROM flowboard_projects WHERE project_key = ${key} RETURNING project_key`
      : await sql!`DELETE FROM flowboard_projects WHERE project_key = ${key} AND owner_id = ${a.userId} RETURNING project_key`;
    if (!rows[0]) return json({ error: 'Proyek tidak ditemukan atau Anda bukan pemilik.' }, 404);
    return json({ ok: true });
  } catch (error) {
    return databaseError(error, 'menghapus proyek');
  }
}
