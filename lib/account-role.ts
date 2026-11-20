import { sql } from './db';
import type { ApiAuth } from './api-auth';

export type AccountRole = 'superadmin' | 'admin' | 'developer' | 'viewer';
export type SelfSelectableRole = Exclude<AccountRole, 'superadmin'>;

export function isSelfSelectableRole(role: unknown): role is SelfSelectableRole {
  return role === 'admin' || role === 'developer' || role === 'viewer';
}

export function isConfiguredSuperadmin(email: string) {
  const allowlist = (process.env.FLOWBOARD_SUPERADMIN_EMAILS || '')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  return allowlist.includes(email.toLowerCase());
}

export async function getAccountRole(auth: ApiAuth): Promise<AccountRole> {
  if (isConfiguredSuperadmin(auth.email)) return 'superadmin';
  if (!sql) throw new Error('DATABASE_UNAVAILABLE');
  const [row] = await sql`SELECT role FROM flowboard_user_roles WHERE user_id = ${auth.userId}`;
  if (row && (row.role === 'superadmin' || row.role === 'admin' || row.role === 'developer' || row.role === 'viewer')) return row.role;
  return 'viewer';
}
