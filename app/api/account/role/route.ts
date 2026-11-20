import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { getAccountRole, isConfiguredSuperadmin, isSelfSelectableRole } from '../../../../lib/account-role';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  try {
    return json({ role: await getAccountRole(auth.auth) });
  } catch {
    return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql di Neon SQL Editor.' }, 503);
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  let body: { role?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  if (!isSelfSelectableRole(body.role)) return json({ error: 'Role pendaftaran tidak valid.' }, 400);
  if (isConfiguredSuperadmin(auth.auth.email)) return json({ role: 'superadmin' });
  try {
    await sql`INSERT INTO flowboard_user_roles (user_id, email, role) VALUES (${auth.auth.userId}, ${auth.auth.email}, ${body.role}) ON CONFLICT (user_id) DO NOTHING`;
    return json({ role: await getAccountRole(auth.auth) });
  } catch {
    return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql di Neon SQL Editor.' }, 503);
  }
}
