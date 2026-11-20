import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { getAccountRole, isSelfSelectableRole } from '../../../../lib/account-role';

async function requireSuperadmin(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return { response: auth.response };
  if (!sql) return { response: databaseUnavailable() };
  try {
    if (await getAccountRole(auth.auth) !== 'superadmin') return { response: json({ error: 'Akses khusus superadmin.' }, 403) };
    return { auth: auth.auth };
  } catch { return { response: json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503) }; }
}

export async function GET(request: Request) {
  const access = await requireSuperadmin(request);
  if ('response' in access) return access.response;
  const users = await sql!`SELECT user_id, email, role, created_at FROM flowboard_user_roles ORDER BY created_at DESC`;
  const [projectCount] = await sql!`SELECT COUNT(*)::int AS count FROM flowboard_projects`;
  return json({ users, projectCount: projectCount.count });
}

export async function PATCH(request: Request) {
  const access = await requireSuperadmin(request);
  if ('response' in access) return access.response;
  let body: { userId?: unknown; role?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  if (typeof body.userId !== 'string' || !body.userId || !isSelfSelectableRole(body.role)) return json({ error: 'User ID atau role tidak valid.' }, 400);
  if (body.userId === access.auth.userId) return json({ error: 'Role akun superadmin yang sedang dipakai tidak dapat diubah.' }, 400);
  const rows = await sql!`UPDATE flowboard_user_roles SET role = ${body.role}, updated_at = NOW() WHERE user_id = ${body.userId} AND role <> 'superadmin' RETURNING user_id, email, role, created_at`;
  if (!rows[0]) return json({ error: 'User tidak ditemukan atau merupakan superadmin.' }, 404);
  return json({ user: rows[0] });
}
