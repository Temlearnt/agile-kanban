import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';

async function auth(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return { response: result.response };
  if (!sql) return { response: databaseUnavailable() };
  return { userId: result.auth.userId, email: result.auth.email };
}

export async function GET(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  const projects = await sql!`SELECT p.owner_id, p.project_key, p.name, p.data, p.revision, p.release_major, p.release_minor, p.release_patch, p.release_revision, p.updated_at, CASE WHEN p.owner_id = ${a.userId} THEN 'admin' ELSE COALESCE(m.role, 'viewer') END AS role FROM flowboard_projects p LEFT JOIN flowboard_project_members m ON m.owner_id = p.owner_id AND m.project_key = p.project_key AND (m.user_id = ${a.userId} OR LOWER(m.email) = LOWER(${a.email})) WHERE p.owner_id = ${a.userId} OR m.user_id = ${a.userId} OR LOWER(m.email) = LOWER(${a.email}) ORDER BY p.updated_at DESC`;
  return json({ projects });
}

export async function POST(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let body: { name?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) return json({ error: 'Nama proyek wajib diisi.' }, 400);
  const slug = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'project';
  const key = `${slug}-${randomUUID().slice(0, 8)}`;
  const columns = [{ id: 'backlog', name: 'Backlog', wipLimit: null, color: '#64748B', description: '' }, { id: 'todo', name: 'To Do', wipLimit: null, color: '#0284C7', description: '' }, { id: 'in_progress', name: 'In Progress', wipLimit: null, color: '#D97706', description: '' }, { id: 'review', name: 'Review', wipLimit: null, color: '#7C3AED', description: '' }, { id: 'done', name: 'Done', wipLimit: null, color: '#10B981', description: '' }];
  const [project] = await sql!`INSERT INTO flowboard_projects (owner_id, project_key, name, data) VALUES (${a.userId}, ${key}, ${name}, ${JSON.stringify({ columns, cards: [], history: [], comments: [] })}::jsonb) RETURNING project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at`;
  return json({ project }, 201);
}

export async function PATCH(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let body: { projectKey?: unknown; name?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.projectKey === 'string' ? body.projectKey : '', name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || !name) return json({ error: 'Project key atau nama tidak valid.' }, 400);
  const rows = await sql!`UPDATE flowboard_projects SET name = ${name}, updated_at = NOW() WHERE project_key = ${key} AND owner_id = ${a.userId} RETURNING project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at`;
  if (!rows[0]) return json({ error: 'Proyek tidak ditemukan atau Anda bukan pemilik.' }, 404);
  return json({ project: rows[0] });
}

export async function DELETE(request: Request) {
  const a = await auth(request); if ('response' in a) return a.response;
  let body: { projectKey?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.projectKey === 'string' ? body.projectKey : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) return json({ error: 'Project key tidak valid.' }, 400);
  const rows = await sql!`DELETE FROM flowboard_projects WHERE project_key = ${key} AND owner_id = ${a.userId} RETURNING project_key`;
  if (!rows[0]) return json({ error: 'Proyek tidak ditemukan atau Anda bukan pemilik.' }, 404);
  return json({ ok: true });
}
