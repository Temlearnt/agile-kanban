const viewPermissions = new Set(['item.view_internal', 'item.view_shared']);

/** Pure policy shared by the API permission checker and automated unit tests. */
export function permitsProjectAction({ permission, visibility = 'internal', permissions = [], owner = false, externalSuperadmin = false }) {
  if (visibility === 'confidential' && externalSuperadmin) return false;
  if (visibility === 'confidential' && !owner && !permissions.includes('item.view_confidential')) return false;
  if (visibility === 'shared' && !owner && !externalSuperadmin && !permissions.includes('item.view_shared') && !permissions.includes('item.view_internal')) return false;
  if (visibility === 'internal' && !owner && !externalSuperadmin && !permissions.includes('item.view_internal')) return false;
  if (externalSuperadmin) return viewPermissions.has(permission);
  return owner || permissions.includes(permission);
}

// Stakeholder access is a fixed visibility boundary. Item-level grants must not
// turn a stakeholder into an editor or expose internal/confidential content.
export function permitsStakeholderAction(permission, visibility = 'shared') {
  return visibility === 'shared' && (permission === 'item.view_shared' || permission === 'item.comment');
}
