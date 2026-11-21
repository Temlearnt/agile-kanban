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
