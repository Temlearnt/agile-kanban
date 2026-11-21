import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const email = authenticated.auth.email.trim().toLowerCase();
  if (!email) return json({ error: 'Akun belum memiliki email terverifikasi.' }, 400);
  let body: { token?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const token = typeof body.token === 'string' ? body.token : '';
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(token)) return json({ error: 'Tautan undangan tidak valid.' }, 400);
  const { createHash } = await import('node:crypto');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const rows = await sql`
    WITH accepted AS (
      UPDATE flowboard_invitations
      SET status = 'accepted', accepted_by = ${authenticated.auth.userId}, accepted_at = now(), updated_at = now()
      WHERE token_hash = ${tokenHash} AND LOWER(email) = ${email} AND status = 'pending' AND expires_at > now()
      RETURNING project_key, email, access_level, functional_roles
    ), added AS (
      INSERT INTO flowboard_project_members (owner_id, project_key, user_id, email, role, access_level, functional_roles)
      SELECT project.owner_id, accepted.project_key, ${authenticated.auth.userId}, accepted.email,
        CASE WHEN accepted.access_level = 'stakeholder' THEN 'viewer' ELSE 'developer' END,
        accepted.access_level, accepted.functional_roles
      FROM accepted JOIN flowboard_projects project USING (project_key)
      ON CONFLICT (owner_id, project_key, user_id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role, access_level = EXCLUDED.access_level, functional_roles = EXCLUDED.functional_roles
      RETURNING project_key, user_id
    )
    SELECT added.project_key, added.user_id FROM added
  `;
  if (!rows[0]) return json({ error: 'Undangan tidak ditemukan, kedaluwarsa, sudah dipakai, atau email akun tidak cocok.' }, 404);
  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${rows[0].project_key}, 'invitation.accepted', 'member', ${authenticated.auth.userId})`;
  const [project] = await sql`SELECT name FROM flowboard_projects WHERE project_key = ${rows[0].project_key}`;
  return json({ ok: true, projectKey: rows[0].project_key, projectName: project?.name || rows[0].project_key });
}
