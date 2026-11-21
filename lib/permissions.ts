import { sql } from './db';
import { getAccountRole } from './account-role';
import type { ApiAuth } from './api-auth';
import { permitsProjectAction, permitsStakeholderAction } from './permission-policy.mjs';

export type Permission =
  | 'project.manage' | 'members.manage' | 'item.create' | 'item.edit' | 'item.transition'
  | 'item.comment' | 'item.view_internal' | 'item.view_shared' | 'item.view_confidential'
  | 'bug.verify' | 'doc.create' | 'doc.approve' | 'diagram.edit' | 'release.manage'
  | 'security.manage' | 'incident.manage' | 'integration.manage' | 'sprint.manage' | 'test.manage' | 'qa.execute' | 'qa.manage' | 'workflow.manage'
  | 'cli.push' | 'cli.pull' | 'export.data';

const LEGACY_PERMISSIONS: Record<string, Permission[]> = {
  owner: ['project.manage','members.manage','item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','item.view_confidential','bug.verify','doc.create','doc.approve','diagram.edit','release.manage','security.manage','incident.manage','integration.manage','sprint.manage','test.manage','qa.execute','qa.manage','workflow.manage','cli.push','cli.pull','export.data'],
  manager: ['members.manage','item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','item.view_confidential','bug.verify','doc.create','doc.approve','diagram.edit','release.manage','security.manage','incident.manage','integration.manage','sprint.manage','test.manage','qa.execute','qa.manage','workflow.manage','cli.push','cli.pull','export.data'],
  member: ['item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','doc.create','diagram.edit','cli.push','cli.pull'],
  stakeholder: ['item.comment','item.view_shared'],
};

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  developer: ['item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','cli.push','cli.pull'],
  qa: ['item.comment','item.view_internal','item.view_shared','bug.verify','test.manage','qa.execute','qa.manage','cli.pull'],
  devops: ['item.comment','item.view_internal','item.view_shared','release.manage','incident.manage','cli.push','cli.pull'],
  designer: ['item.create','item.edit','item.comment','item.view_internal','item.view_shared','diagram.edit','doc.create'],
  analyst: ['item.create','item.edit','item.comment','item.view_internal','item.view_shared','doc.create','doc.approve','diagram.edit'],
  security: ['item.comment','item.view_internal','item.view_shared','item.view_confidential','bug.verify','security.manage','cli.pull'],
  pm_po: ['item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','doc.create','doc.approve','release.manage','sprint.manage','test.manage','qa.manage','workflow.manage','export.data'],
};

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

/** Central server-side permission check. Item visibility is always resolved here. */
export async function can(auth: ApiAuth, projectKey: string, permission: Permission, itemId?: string) {
  if (!sql) return false;
  const [project] = await sql`SELECT owner_id FROM flowboard_projects WHERE project_key = ${projectKey}`;
  if (!project) return false;
  let packages: Permission[] = [];
  let membershipLevel: string | null = null;
  let legacyRole: string | null = null;
  let functionalRoles: string[] = [];
  let isSuperadmin = false;
  let isProjectMember = false;
  let explicitItemPermissions: Permission[] = [];
  try {
    isSuperadmin = (await getAccountRole(auth)) === 'superadmin';
    if (project.owner_id === auth.userId) packages = LEGACY_PERMISSIONS.owner;
    else {
      try {
        const [member] = await sql`SELECT access_level, functional_roles FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${projectKey} AND (user_id = ${auth.userId} OR LOWER(email) = LOWER(${auth.email}))`;
        if (member) {
          isProjectMember = true;
          membershipLevel = String(member.access_level);
          functionalRoles = Array.isArray(member.functional_roles) ? member.functional_roles : [];
          packages = [
            ...(LEGACY_PERMISSIONS[String(member.access_level)] || []),
            ...functionalRoles.flatMap((role) => ROLE_PERMISSIONS[role] || []),
          ];
        }
      } catch (error) {
        if (!migrationMissing(error)) throw error;
      }
      if (!packages.length) {
        const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${projectKey} AND (user_id = ${auth.userId} OR LOWER(email) = LOWER(${auth.email}))`;
        isProjectMember = Boolean(member);
        legacyRole = member?.role || null;
        membershipLevel = legacyRole === 'developer' ? 'member' : legacyRole === 'viewer' ? 'stakeholder' : null;
        if (legacyRole) packages = LEGACY_PERMISSIONS[legacyRole === 'developer' ? 'member' : 'stakeholder'];
      }
    }
  } catch (error) {
    if (!migrationMissing(error)) throw error;
    if (project.owner_id === auth.userId) packages = LEGACY_PERMISSIONS.owner;
    else {
      const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${projectKey} AND (user_id = ${auth.userId} OR LOWER(email) = LOWER(${auth.email}))`;
      isProjectMember = Boolean(member);
      legacyRole = member?.role || null;
      membershipLevel = legacyRole === 'developer' ? 'member' : legacyRole === 'viewer' ? 'stakeholder' : null;
      if (legacyRole) packages = LEGACY_PERMISSIONS[legacyRole === 'developer' ? 'member' : 'stakeholder'];
    }
  }
  // Permission catalogs are authoritative after migration 006; constants above only
  // preserve compatibility while projects are being rolled out.
  try {
    const packageIds = project.owner_id === auth.userId ? ['owner'] : membershipLevel ? [membershipLevel, ...functionalRoles, ...(legacyRole === 'developer' && !functionalRoles.length ? ['developer'] : [])] : [];
    if (packageIds.length) {
      const rows = await sql`SELECT permission FROM (SELECT unnest(permissions) AS permission FROM flowboard_permission_sets WHERE id = ANY(${packageIds}) UNION SELECT unnest(permissions) AS permission FROM flowboard_functional_roles WHERE id = ANY(${packageIds})) effective_permissions`;
      if (rows.length) packages = rows.map((row) => row.permission as Permission);
    }
    if (itemId) {
      const grants = await sql`SELECT unnest(permissions) AS permission FROM flowboard_item_permissions WHERE item_id = ${itemId} AND user_id = ${auth.userId}`;
      explicitItemPermissions = grants.map((row) => row.permission as Permission);
      packages = [...new Set([...packages, ...explicitItemPermissions])];
    }
  } catch (error) {
    if (!migrationMissing(error)) throw error;
  }
  if (membershipLevel === 'stakeholder') packages = [...packages.filter((item) => item === 'item.comment' || item === 'item.view_shared'), ...explicitItemPermissions];
  if (!packages.length && !isSuperadmin) return false;

  let visibility = !itemId && permission === 'item.view_shared' ? 'shared' : !itemId && permission === 'item.view_confidential' ? 'confidential' : 'internal';
  if (itemId) {
    try {
      const [item] = await sql`SELECT visibility FROM flowboard_items WHERE project_key = ${projectKey} AND id = ${itemId} AND deleted_at IS NULL`;
      if (!item) return false;
      visibility = item.visibility;
    } catch (error) {
      if (!migrationMissing(error)) throw error;
    }
  }
  if (membershipLevel === 'stakeholder') {
    if (visibility === 'confidential') {
      try {
        await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${auth.userId}, ${projectKey}, 'confidential.access_denied', 'item', ${itemId || null}, ${JSON.stringify({ permission })}::jsonb)`;
      } catch (error) { if (!migrationMissing(error)) throw error; }
    }
    return permitsStakeholderAction(permission, visibility as 'internal' | 'shared' | 'confidential');
  }
  const externalSuperadmin = isSuperadmin && project.owner_id !== auth.userId && !isProjectMember;
  const owner = project.owner_id === auth.userId;
  const allowed = permitsProjectAction({ permission, visibility: visibility as 'internal' | 'shared' | 'confidential', permissions: packages, owner, externalSuperadmin });
  if (visibility === 'confidential' && allowed) {
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${auth.userId}, ${projectKey}, 'confidential.access', 'item', ${itemId || null}, ${JSON.stringify({ permission })}::jsonb)`;
  }
  if (visibility === 'confidential' && !allowed) {
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${auth.userId}, ${projectKey}, 'confidential.access_denied', 'item', ${itemId || null}, ${JSON.stringify({ permission })}::jsonb)`;
  }
  if (externalSuperadmin) {
    try {
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${auth.userId}, ${projectKey}, 'project.access', 'item', ${itemId || null}, ${JSON.stringify({ permission })}::jsonb)`;
    } catch (error) { if (!migrationMissing(error)) throw error; }
    return allowed;
  }
  return allowed;
}

export async function visibleItemIds(auth: ApiAuth, projectKey: string, itemIds: string[]) {
  if (!sql || !itemIds.length) return new Set<string>();
  const [project] = await sql`SELECT owner_id FROM flowboard_projects WHERE project_key = ${projectKey}`;
  if (!project) return new Set<string>();
  const owner = project.owner_id === auth.userId;
  const accountSuperadmin = !owner && (await getAccountRole(auth)) === 'superadmin';
  let superadmin = accountSuperadmin;
  let allowed: Permission[] = owner ? LEGACY_PERMISSIONS.owner : [];
  let membershipLevel: string | null = null;
  if (!owner) {
    let accessLevel: string | null = null;
    let functionalRoles: string[] = [];
    try {
      const [member] = await sql`SELECT access_level, functional_roles FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${projectKey} AND (user_id = ${auth.userId} OR LOWER(email) = LOWER(${auth.email}))`;
      accessLevel = member?.access_level || null;
      membershipLevel = accessLevel;
      functionalRoles = Array.isArray(member?.functional_roles) ? member.functional_roles : [];
    } catch (error) { if (!migrationMissing(error)) throw error; }
    if (!accessLevel) {
      const [member] = await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${projectKey} AND (user_id = ${auth.userId} OR LOWER(email) = LOWER(${auth.email}))`;
      accessLevel = member?.role === 'developer' ? 'member' : member?.role === 'viewer' ? 'stakeholder' : null;
      membershipLevel = accessLevel;
      functionalRoles = member?.role === 'developer' ? ['developer'] : [];
    }
    superadmin = accountSuperadmin && !accessLevel;
    if (accessLevel) {
      try {
        const rows = await sql`SELECT permission FROM (SELECT unnest(permissions) AS permission FROM flowboard_permission_sets WHERE id = ANY(${[accessLevel]}) UNION SELECT unnest(permissions) AS permission FROM flowboard_functional_roles WHERE id = ANY(${functionalRoles})) effective_permissions`;
        allowed = rows.map((row) => row.permission as Permission);
      } catch (error) {
        if (!migrationMissing(error)) throw error;
        allowed = [...(LEGACY_PERMISSIONS[accessLevel] || []), ...functionalRoles.flatMap((role) => ROLE_PERMISSIONS[role] || [])];
      }
    }
  }
  if (membershipLevel === 'stakeholder') allowed = allowed.filter((item) => item === 'item.comment' || item === 'item.view_shared');
  if (owner) {
    try {
      const rows = await sql`SELECT unnest(permissions) AS permission FROM flowboard_permission_sets WHERE id = 'owner'`;
      if (rows.length) allowed = rows.map((row) => row.permission as Permission);
    } catch (error) { if (!migrationMissing(error)) throw error; }
  }
  const rows = await sql`SELECT id, visibility FROM flowboard_items WHERE project_key = ${projectKey} AND id = ANY(${itemIds}) AND deleted_at IS NULL`;
  let explicitRows: Array<{ item_id: string; permission: Permission }> = [];
  try { explicitRows = (await sql`SELECT item_id, unnest(permissions) AS permission FROM flowboard_item_permissions WHERE user_id = ${auth.userId} AND item_id = ANY(${itemIds})`).map((row) => ({ item_id: String(row.item_id), permission: row.permission as Permission })); }
  catch (error) { if (!migrationMissing(error)) throw error; }
  if (superadmin) {
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) SELECT ${auth.userId}, ${projectKey}, 'project.access', 'item', id FROM flowboard_items WHERE project_key = ${projectKey} AND id = ANY(${itemIds}) AND visibility <> 'confidential'`;
  }
  return new Set(rows.flatMap((row) => {
    const visibility = row.visibility;
    if (membershipLevel === 'stakeholder' && !permitsStakeholderAction('item.view_shared', row.visibility as 'internal' | 'shared' | 'confidential')) return [];
    const direct = membershipLevel === 'stakeholder' ? [] : explicitRows.filter((grant) => grant.item_id === row.id).map((grant) => grant.permission);
    const effective = [...allowed, ...direct];
    const visible = owner || (visibility === 'confidential'
      ? (superadmin ? false : effective.includes('item.view_confidential'))
      : visibility === 'shared'
        ? superadmin || effective.includes('item.view_shared') || effective.includes('item.view_internal')
        : superadmin || effective.includes('item.view_internal'));
    return visible ? [row.id as string] : [];
  }));
}
