import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { getAccountRole } from '../../../../lib/account-role';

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
  const allowlist = (process.env.FLOWBOARD_SUPERADMIN_EMAILS || '').split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const users = await sql!`SELECT user_id, email, CASE WHEN LOWER(email) = ANY(${allowlist}) THEN 'superadmin' ELSE role END AS role, created_at FROM flowboard_accounts ORDER BY created_at DESC`;
  const [projectCount] = await sql!`SELECT COUNT(*)::int AS count FROM flowboard_projects`;
  return json({ users, projectCount: projectCount.count });
}
