import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';
import { createInvitationToken, sendProjectInvitation } from '../../../lib/invitations';

async function owned(request: Request, key: string) {
  const result = await authenticate(request);
  if ('response' in result) return { response: result.response };
  if (!sql) return { response: databaseUnavailable() };
  const [project] = await sql`SELECT owner_id, project_key, name FROM flowboard_projects WHERE project_key = ${key}`;
  if (!project) return { response: json({ error: 'Proyek tidak ditemukan.' }, 404) };
  try {
    if (!await can(result.auth, key, 'members.manage')) return { response: json({ error: 'Hanya pemilik proyek atau superadmin yang dapat mengelola anggota.' }, 403) };
  } catch { return { response: json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503) }; }
  return { auth: result.auth, project };
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('project') || '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  await sql!`WITH expired AS (
    UPDATE flowboard_invitations SET status = 'expired', updated_at = now()
    WHERE project_key = ${key} AND status = 'pending' AND expires_at <= now()
    RETURNING id, invited_by, email
  )
  INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
  SELECT expired.invited_by, ${key}, 'invitation.expired', 'invitation', expired.id::text, ${JSON.stringify({ source: 'expiry' })}::jsonb FROM expired`;
  const [members, invitations] = await Promise.all([
    sql!`SELECT user_id, email, role, access_level, functional_roles, created_at FROM flowboard_project_members WHERE owner_id = ${result.project.owner_id} AND project_key = ${key} ORDER BY created_at`,
    sql!`SELECT id, email, access_level, functional_roles, status, expires_at, created_at FROM flowboard_invitations WHERE project_key = ${key} AND status = 'pending' ORDER BY created_at DESC`,
  ]);
  return json({ project: result.project, members, invitations });
}

export async function POST(request: Request) {
  let body: { project?: unknown; email?: unknown; role?: unknown; accessLevel?: unknown; functionalRoles?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.project === 'string' ? body.project : '', email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const accessLevel = body.accessLevel === 'manager' || body.accessLevel === 'member' || body.accessLevel === 'stakeholder'
    ? body.accessLevel
    : body.role === 'viewer' ? 'stakeholder' : body.role === 'developer' ? 'member' : null;
  const knownRoles = new Set(['developer', 'qa', 'devops', 'designer', 'analyst', 'security', 'pm_po']);
  const functionalRoles = Array.isArray(body.functionalRoles) ? [...new Set(body.functionalRoles as string[])] : body.role === 'developer' ? ['developer'] : [];
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || !/^\S+@\S+\.\S+$/.test(email) || !accessLevel || (body.functionalRoles !== undefined && (!Array.isArray(body.functionalRoles) || body.functionalRoles.some((role) => typeof role !== 'string' || !knownRoles.has(role))))) return json({ error: 'Project, email, tingkat akses, atau peran fungsional tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  if (email === result.auth.email.toLowerCase()) return json({ error: 'Email tersebut adalah akun admin proyek.' }, 400);
  const [existing] = await sql!`SELECT user_id FROM flowboard_project_members WHERE owner_id = ${result.project.owner_id} AND project_key = ${key} AND LOWER(email) = ${email}`;
  if (existing) return json({ error: 'Email tersebut sudah menjadi anggota proyek.' }, 409);
  await sql!`UPDATE flowboard_invitations SET status = 'revoked', updated_at = now() WHERE project_key = ${key} AND LOWER(email) = ${email} AND status = 'pending'`;
  const { token, tokenHash } = createInvitationToken();
  const [invitation] = await sql!`INSERT INTO flowboard_invitations (project_key, email, access_level, functional_roles, token_hash, invited_by, expires_at) VALUES (${key}, ${email}, ${accessLevel}, ${functionalRoles}, ${tokenHash}, ${result.auth.userId}, now() + interval '7 days') RETURNING id, email, access_level, functional_roles, expires_at`;
  try {
    await sendProjectInvitation({ email, projectName: result.project.name, inviter: result.auth.email || 'Pemilik proyek', accessLevel, roles: functionalRoles, token });
  } catch (error) {
    await sql!`UPDATE flowboard_invitations SET status = 'revoked', updated_at = now() WHERE id = ${invitation.id}`;
    return json({ error: error instanceof Error ? error.message : 'Email undangan gagal dikirim.' }, 503);
  }
  await sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${result.auth.userId}, ${key}, 'invitation.sent', 'invitation', ${invitation.id}, ${JSON.stringify({ email, accessLevel, functionalRoles })}::jsonb)`;
  return json({ invitation, invited: true }, 201);
}

export async function DELETE(request: Request) {
  let body: { project?: unknown; userId?: unknown; invitationId?: unknown }; try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const key = typeof body.project === 'string' ? body.project : '', userId = typeof body.userId === 'string' ? body.userId : '', invitationId = typeof body.invitationId === 'string' ? body.invitationId : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key) || (!userId && !invitationId)) return json({ error: 'Project atau user tidak valid.' }, 400);
  const result = await owned(request, key); if ('response' in result) return result.response;
  if (invitationId) {
    const [invitation] = await sql!`UPDATE flowboard_invitations SET status = 'revoked', updated_at = now() WHERE id = ${invitationId} AND project_key = ${key} AND status = 'pending' RETURNING id, email`;
    if (invitation) await sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${result.auth.userId}, ${key}, 'invitation.revoked', 'invitation', ${invitation.id}, ${JSON.stringify({ email: invitation.email })}::jsonb)`;
    return json({ ok: true });
  }
  const deleted = await sql!`DELETE FROM flowboard_project_members WHERE owner_id = ${result.project.owner_id} AND project_key = ${key} AND user_id = ${userId} RETURNING user_id, email`;
  if (deleted[0]) await sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${result.auth.userId}, ${key}, 'member.access_revoked', 'member', ${userId}, ${JSON.stringify({ email: deleted[0].email })}::jsonb)`;
  return json({ ok: true });
}
