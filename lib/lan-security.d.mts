export interface LanSessionClaimsShape {
  peerId: string;
  displayName: string;
  role: 'superadmin' | 'admin' | 'developer' | 'viewer';
  iat: number;
}

export function assertContainedStoragePath(targetPath: string, baseDir: string): string;
export function isLoopbackRequest(request: Request): boolean;
export function hashLanPin(pin: string): string;
export function verifyLanPin(pin: string, storedHash: string): boolean;
export function signHmacClaims(claims: LanSessionClaimsShape, secret: string): string;
export function verifyHmacClaims(token: string, secret: string): LanSessionClaimsShape | null;
export function validatePostgresUrl(raw: string): string;
export function validateNeonAuthUrl(raw: string): string;
export function maskPostgresUrl(raw: string): string;
