export function canVerifyBug(input: {
  status: string;
  hasPermission: boolean;
  fixedByUserId?: string | null;
  actorUserId: string;
  requireSeparateVerifier?: boolean;
}): boolean;
