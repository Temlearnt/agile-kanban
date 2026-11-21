/**
 * Decide whether the current actor may verify a submitted bug fix.
 * Separation of duties prevents the developer who submitted a fix from
 * verifying it themselves, unless the project explicitly disables it.
 */
export function canVerifyBug({ status, hasPermission, fixedByUserId, actorUserId, requireSeparateVerifier = true }) {
  if (status !== 'fix_submitted' || !hasPermission) return false;
  if (!requireSeparateVerifier) return true;
  return !fixedByUserId || fixedByUserId !== actorUserId;
}

export const BUG_STATUS_TRANSITIONS = Object.freeze([
  { action: 'submit_fix', from: ['open', 'reopened'], to: 'fix_submitted', permission: 'item.edit' },
  { action: 'verify', from: ['fix_submitted'], to: 'verified', permission: 'bug.verify' },
  { action: 'reopen', from: ['fix_submitted'], to: 'reopened', permission: 'bug.verify' },
]);

export function isBugStatusTransitionAllowed({ action, currentStatus, requestedStatus, hasEditPermission = false, hasVerifyPermission = false, fixedByUserId = null, actorUserId = null, requireSeparateVerifier = true }) {
  if (action === 'update') return requestedStatus == null || requestedStatus === currentStatus;
  const transition = BUG_STATUS_TRANSITIONS.find((entry) => entry.action === action && entry.from.includes(currentStatus));
  if (!transition || (requestedStatus != null && requestedStatus !== transition.to)) return false;
  if (transition.permission === 'item.edit') return hasEditPermission;
  return canVerifyBug({ status: currentStatus, hasPermission: hasVerifyPermission, fixedByUserId, actorUserId, requireSeparateVerifier });
}
