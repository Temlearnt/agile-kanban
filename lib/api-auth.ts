import { createHash } from 'node:crypto';
import { defaultDeriveNeonUrls } from '@neon/neon-js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { sql } from './db';

export type ApiAuth = { userId: string; email: string; tokenScopes?: string[] };

export function getNeonUrl() {
  return process.env.NEXT_PUBLIC_NEON_URL || process.env.NEON_URL || '';
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

function getNeonJwksUrl() {
  if (process.env.NEON_AUTH_JWKS_URL) return process.env.NEON_AUTH_JWKS_URL;
  const authBaseUrl = process.env.NEON_AUTH_BASE_URL || defaultDeriveNeonUrls(getNeonUrl()).auth;
  return `${authBaseUrl.replace(/\/+$/, '')}/.well-known/jwks`;
}

let cachedJwksUrl = '';
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function getNeonJwks() {
  const url = getNeonJwksUrl();
  if (!cachedJwks || cachedJwksUrl !== url) {
    cachedJwksUrl = url;
    cachedJwks = createRemoteJWKSet(new URL(url));
  }
  return cachedJwks;
}

async function authenticatePersonalToken(rawToken: string): Promise<ApiAuth | null> {
  if (!sql || !rawToken.startsWith('fb_pat_') || rawToken.length < 24 || rawToken.length > 200) {
    return null;
  }
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  try {
    const [row] = await sql`
      SELECT id, user_id, user_email, scopes
      FROM flowboard_api_tokens
      WHERE token_hash = ${tokenHash}
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
      LIMIT 1
    `;
    if (!row) return null;
    await sql`UPDATE flowboard_api_tokens SET last_used_at = now() WHERE id = ${row.id}`.catch(() => undefined);
    return {
      userId: String(row.user_id),
      email: String(row.user_email || ''),
      tokenScopes: Array.isArray(row.scopes) ? row.scopes.map(String) : ['board:read'],
    };
  } catch {
    return null;
  }
}

export async function authenticate(request: Request): Promise<{ auth: ApiAuth } | { response: Response }> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { response: json({ error: 'Login diperlukan.' }, 401) };

  if (token.startsWith('fb_pat_')) {
    const pat = await authenticatePersonalToken(token);
    if (!pat) return { response: json({ error: 'Personal Access Token tidak valid atau telah dicabut.' }, 401) };
    return { auth: pat };
  }

  if (!getNeonUrl()) return { response: json({ error: 'Neon Auth belum dikonfigurasi.' }, 503) };
  try {
    const { payload } = await jwtVerify(token, getNeonJwks());
    if (typeof payload.sub !== 'string' || !payload.sub) {
      return { response: json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' }, 401) };
    }
    return {
      auth: {
        userId: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : '',
      },
    };
  } catch (cause) {
    console.error('[api-auth] Neon JWT verification failed', {
      errorName: cause instanceof Error ? cause.name : 'UnknownError',
      errorMessage: cause instanceof Error ? cause.message : 'Unknown error',
    });
    return { response: json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' }, 401) };
  }
}
