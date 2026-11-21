import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { can } from '../../../../lib/permissions';

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: { project?: unknown; userId?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = typeof body.project === 'string' ? body.project : '';
  const userId = typeof body.userId === 'string' ? body.userId : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(projectKey) || !userId || userId === authenticated.auth.userId) return json({ error: 'Project atau calon pemilik tidak valid.' }, 400);
  if (!await can(authenticated.auth, projectKey, 'project.manage')) return json({ error: 'Hanya pemilik proyek yang dapat mengalihkan kepemilikan.' }, 403);
  const [transfer] = await sql`
    WITH candidate AS (
      SELECT user_id, email FROM flowboard_project_members
      WHERE owner_id = ${authenticated.auth.userId} AND project_key = ${projectKey} AND user_id = ${userId}
    ), changed_project AS (
      UPDATE flowboard_projects SET owner_id = ${userId}, updated_at = now()
      WHERE project_key = ${projectKey} AND owner_id = ${authenticated.auth.userId} AND EXISTS (SELECT 1 FROM candidate)
      RETURNING project_key
    ), moved_members AS (
      UPDATE flowboard_project_members SET owner_id = ${userId}
      WHERE project_key = ${projectKey} AND owner_id = ${authenticated.auth.userId} AND user_id <> ${userId} AND user_id <> ${authenticated.auth.userId}
        AND EXISTS (SELECT 1 FROM changed_project)
      RETURNING user_id
    ), removed_candidate AS (
      DELETE FROM flowboard_project_members
      WHERE project_key = ${projectKey} AND owner_id = ${authenticated.auth.userId} AND user_id = ${userId}
        AND EXISTS (SELECT 1 FROM changed_project)
      RETURNING user_id
    ), previous_owner AS (
      INSERT INTO flowboard_project_members (owner_id, project_key, user_id, email, role, access_level, functional_roles)
      SELECT ${userId}, changed_project.project_key, ${authenticated.auth.userId}, ${authenticated.auth.email}, 'developer', 'manager', '{}'
      FROM changed_project
      ON CONFLICT (owner_id, project_key, user_id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role, access_level = EXCLUDED.access_level, functional_roles = EXCLUDED.functional_roles
      RETURNING user_id
    )
    SELECT project_key FROM changed_project
  `;
  if (!transfer) return json({ error: 'Kandidat harus menjadi anggota aktif. Proyek mungkin sudah berganti pemilik; muat ulang halaman.' }, 409);
  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'project.owner_transferred', 'project', ${projectKey}, ${JSON.stringify({ newOwnerId: userId })}::jsonb)`;
  return json({ ok: true, ownerId: userId });
}
