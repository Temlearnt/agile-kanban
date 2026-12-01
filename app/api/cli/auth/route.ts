import { createClient } from '@neon/neon-js/supabase';
import { parseSetCookies } from '@neon/auth/server';
import { getNeonUrl } from '../../../../lib/api-auth';
import { sql } from '../../../../lib/db';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

function createCliAuthClient(url: string, origin: string, initialCookie = '') {
  const cookies = new Map<string, string>();
  for (const pair of initialCookie.split(';')) {
    const separator = pair.indexOf('=');
    if (separator > 0) cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
  }
  const getCookieHeader = () => [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');

  const client = createClient(url, {
    auth: {
      fetchOptions: {
        headers: { Origin: origin },
        onRequest: ({ headers }) => {
          const cookieHeader = getCookieHeader();
          if (cookieHeader) headers.set('Cookie', cookieHeader);
        },
        onSuccess: ({ response }) => {
          for (const header of response.headers.getSetCookie()) {
            for (const cookie of parseSetCookies(header)) {
              if (cookie.maxAge !== undefined && cookie.maxAge <= 0
                || cookie.expires && cookie.expires.getTime() <= Date.now()) {
                cookies.delete(cookie.name);
              } else {
                cookies.set(cookie.name, cookie.value);
              }
            }
          }
        },
      },
    },
  });

  return { client, getCookieHeader };
}

export async function POST(request: Request) {
  const url = getNeonUrl();
  if (!url) return json({ error: 'Neon Auth belum dikonfigurasi.' }, 503);

  let body: { email?: unknown; password?: unknown; refreshToken?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }

  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken : '';
  const { client, getCookieHeader } = createCliAuthClient(url, new URL(request.url).origin, refreshToken);

  if (refreshToken) {
    const { data, error } = await client.auth.refreshSession();
    const nextRefreshToken = getCookieHeader();
    if (error || !data.session || !nextRefreshToken) return json({ error: 'Sesi CLI sudah kedaluwarsa. Jalankan login kembali.' }, 401);
    return json({
      session: { ...data.session, refresh_token: nextRefreshToken },
      user: { email: data.user?.email },
    });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) return json({ error: 'Email dan kata sandi wajib diisi.' }, 400);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) return json({ error: error?.message || 'Login gagal.' }, 401);
  const refreshTokenCookie = getCookieHeader();
  if (!refreshTokenCookie) return json({ error: 'Login berhasil, tetapi sesi CLI tidak dapat disimpan.' }, 502);
  if (sql && data.user?.id) {
    try { await sql`INSERT INTO flowboard_audit_log (actor_user_id, action, target_type, target_id, metadata) VALUES (${data.user.id}, 'auth.cli_session_started', 'account', ${data.user.id}, '{}'::jsonb)`; }
    catch (cause) {
      if (!['42P01', '42703'].includes((cause as { code?: string }).code || '')) return json({ error: 'Audit login CLI gagal disimpan.' }, 503);
    }
  }
  return json({
    session: { ...data.session, refresh_token: refreshTokenCookie },
    user: { email: data.user.email },
  });
}
