export function canVerifyBug(input: {
  status: string;
  hasPermission: boolean;
  fixedByUserId?: string | null;
  actorUserId: string;
  requireSeparateVerifier?: boolean;
}): boolean;
export const BUG_STATUS_TRANSITIONS: ReadonlyArray<{ action: string; from: string[]; to: string; permission: string }>;
export function isBugStatusTransitionAllowed(input: {
  action: string; currentStatus: string; requestedStatus?: string | null;
  hasEditPermission?: boolean; hasVerifyPermission?: boolean;
  fixedByUserId?: string | null; actorUserId?: string | null; requireSeparateVerifier?: boolean;
}): boolean;
