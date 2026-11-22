import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { checkRateLimit } from '../../../lib/rate-limit';

const ALLOWED_SCOPES = new Set(['board:read', 'board:write', 'qa:run', 'cli:sync', 'export:audit']);

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  try {
    const tokens = await sql`
      SELECT id, name, token_prefix, scopes, last_used_at, expires_at, revoked_at, created_at
      FROM flowboard_api_tokens
      WHERE user_id = ${auth.auth.userId}
      ORDER BY created_at DESC
      LIMIT 50
    `;
    return json({ tokens });
  } catch (error) {
    if (missingSchema(error)) {
      return json({
        tokens: [],
        migrationRequired: true,
        migrations: ['migrations/012_production_upgrade.sql'],
      });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  const rl = checkRateLimit(`pat:create:${auth.auth.userId}`, 10, 60_000);
  if (!rl.allowed) {
    return json({ error: `Terlalu banyak permintaan token. Coba lagi dalam ${rl.retryAfterSeconds} detik.` }, 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON.' }, 400);
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  if (!name) return json({ error: 'Nama Personal Access Token wajib diisi.' }, 400);

  const scopes = Array.isArray(body.scopes)
    ? [...new Set(body.scopes.map(String).filter((s) => ALLOWED_SCOPES.has(s)))]
    : ['board:read', 'board:write'];
  if (!scopes.length) return json({ error: 'Pilih minimal satu scope token yang valid.' }, 400);

  const expiresDays = Number(body.expiresDays);
  const expiresAt =
    Number.isFinite(expiresDays) && expiresDays > 0 && expiresDays <= 365
      ? new Date(Date.now() + expiresDays * 86_400_000).toISOString()
      : null;

  const rawSecret = `fb_pat_${randomBytes(24).toString('base64url')}`;
  const tokenPrefix = rawSecret.slice(0, 14);
  const tokenHash = createHash('sha256').update(rawSecret).digest('hex');

  try {
    const [created] = await sql`
      INSERT INTO flowboard_api_tokens (id, user_id, user_email, name, token_prefix, token_hash, scopes, expires_at)
      VALUES (${randomUUID()}, ${auth.auth.userId}, ${auth.auth.email}, ${name}, ${tokenPrefix}, ${tokenHash}, ${scopes}, ${expiresAt}::timestamptz)
      RETURNING id, name, token_prefix, scopes, expires_at, created_at
    `;
    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
      VALUES (${auth.auth.userId}, null, 'token.created', 'api_token', ${created.id}, ${JSON.stringify({ name, scopes })}::jsonb)
    `.catch(() => undefined);

    return json({ token: created, plaintextToken: rawSecret }, 201);
  } catch (error) {
    if (missingSchema(error)) {
      return json({ error: 'Tabel PAT memerlukan migrations/012_production_upgrade.sql.' }, 503);
    }
    throw error;
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const id = new URL(request.url).searchParams.get('id')?.trim() || '';
  if (!id) return json({ error: 'ID token wajib disertakan.' }, 400);
  try {
    const [revoked] = await sql`
      UPDATE flowboard_api_tokens
      SET revoked_at = now()
      WHERE id = ${id} AND user_id = ${auth.auth.userId} AND revoked_at IS NULL
      RETURNING id
    `;
    if (!revoked) return json({ error: 'Token tidak ditemukan atau sudah dicabut.' }, 404);
    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id)
      VALUES (${auth.auth.userId}, null, 'token.revoked', 'api_token', ${id})
    `.catch(() => undefined);
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 012 diperlukan.' }, 503);
    throw error;
  }
}
