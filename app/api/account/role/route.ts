import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { DEFAULT_SIGNUP_ROLE, LEGACY_SIGNUP_ROLE, getAccountRole, isConfiguredSuperadmin } from '../../../../lib/account-role';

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
  try {
    const body = await request.json();
    if (body !== null && (typeof body !== 'object' || Array.isArray(body))) return json({ error: 'Body harus berupa JSON object.' }, 400);
  } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const recordLogin = async () => {
    try { await sql!`INSERT INTO flowboard_audit_log (actor_user_id, action, target_type, target_id) VALUES (${auth.auth.userId}, 'auth.session_started', 'account', ${auth.auth.userId})`; }
    catch (error) { if (!['42P01', '42703'].includes((error as { code?: string }).code || '')) throw error; }
  };
  if (isConfiguredSuperadmin(auth.auth.email)) {
    try { await recordLogin(); } catch { return json({ error: 'Audit login gagal disimpan.' }, 503); }
    return json({ role: 'superadmin' });
  }
  try {
    await sql`INSERT INTO flowboard_accounts (user_id, email, role) VALUES (${auth.auth.userId}, ${auth.auth.email}, ${DEFAULT_SIGNUP_ROLE}) ON CONFLICT (user_id) DO NOTHING`;
    // Keep the legacy record during the rolling compatibility period.
    await sql`INSERT INTO flowboard_user_roles (user_id, email, role) VALUES (${auth.auth.userId}, ${auth.auth.email}, ${LEGACY_SIGNUP_ROLE}) ON CONFLICT (user_id) DO NOTHING`;
    await recordLogin();
    return json({ role: await getAccountRole(auth.auth) });
  } catch {
    return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql di Neon SQL Editor.' }, 503);
  }
}
