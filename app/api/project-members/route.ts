import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { getAccountRole } from '../../../lib/account-role';

async function owned(request: Request, key: string) {
  const result = await authenticate(request);
  if ('response' in result) return { response: result.response };
  if (!sql) return { response: databaseUnavailable() };
  const [project] = await sql`SELECT owner_id, project_key, name FROM flowboard_projects WHERE project_key = ${key}`;
  if (!project) return { response: json({ error: 'Proyek tidak ditemukan.' }, 404) };
  try {
    const role = await getAccountRole(result.auth);
    if (project.owner_id !== result.auth.userId && role !== 'superadmin') return { response: json({ error: 'Hanya pemilik proyek atau superadmin yang dapat mengelola anggota.' }, 403) };
    if (project.owner_id === result.auth.userId && role !== 'admin' && role !== 'superadmin') return { response: json({ error: 'Role akun tidak dapat mengelola anggota proyek.' }, 403) };
  } catch { return { response: json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503) }; }
  return { auth: result.auth, project };
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('project') || '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  const members = await sql!`SELECT user_id, email, role, created_at FROM flowboard_project_members WHERE owner_id = ${result.project.owner_id} AND project_key = ${key} ORDER BY created_at`;
  return json({ project: result.project, members });
}

export async function POST(request: Request) {
  let body: { project?: unknown; email?: unknown; role?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.project === 'string' ? body.project : '', email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = body.role === 'developer' || body.role === 'viewer' ? body.role : null;
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || !/^\S+@\S+\.\S+$/.test(email) || !role) return json({ error: 'Project, email, atau role tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  if (email === result.auth.email.toLowerCase()) return json({ error: 'Email tersebut adalah akun admin proyek.' }, 400);
  const [member] = await sql!`INSERT INTO flowboard_project_members (owner_id, project_key, user_id, email, role) VALUES (${result.project.owner_id}, ${key}, ${email}, ${email}, ${role}) ON CONFLICT (owner_id, project_key, user_id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role RETURNING user_id, email, role`;
  return json({ member, invited: false }, 200);
}

export async function DELETE(request: Request) {
  let body: { project?: unknown; userId?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.project === 'string' ? body.project : '', userId = typeof body.userId === 'string' ? body.userId : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || !userId) return json({ error: 'Project atau user tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  await sql!`DELETE FROM flowboard_project_members WHERE owner_id = ${result.project.owner_id} AND project_key = ${key} AND user_id = ${userId}`;
  return json({ ok: true });
}
