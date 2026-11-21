import { sql } from './db';
import type { ApiAuth } from './api-auth';

export type AccountRole = 'superadmin' | 'user';
/** New registrations use least privilege until the access-model migration lands. */
export const DEFAULT_SIGNUP_ROLE = 'user' as const;
export const LEGACY_SIGNUP_ROLE = 'viewer' as const;

export function isConfiguredSuperadmin(email: string) {
  const allowlist = (process.env.FLOWBOARD_SUPERADMIN_EMAILS || '')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  return allowlist.includes(email.toLowerCase());
}

export async function getAccountRole(auth: ApiAuth): Promise<AccountRole> {
  if (isConfiguredSuperadmin(auth.email)) return 'superadmin';
  if (!sql) throw new Error('DATABASE_UNAVAILABLE');
  try {
    const [account] = await sql`SELECT role FROM flowboard_accounts WHERE user_id = ${auth.userId}`;
    if (account?.role === 'superadmin' || account?.role === 'user') return account.role;
  } catch (error) {
    if ((error as { code?: string })?.code !== '42P01') throw error;
  }
  const [row] = await sql`SELECT role FROM flowboard_user_roles WHERE user_id = ${auth.userId}`;
  return row?.role === 'superadmin' ? 'superadmin' : 'user';
}
