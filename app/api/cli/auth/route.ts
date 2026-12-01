import { createClient } from '@neon/neon-js/supabase';
import { getNeonUrl } from '../../../../lib/api-auth';
import { sql } from '../../../../lib/db';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function POST(request: Request) {
  const url = getNeonUrl();
  if (!url) return json({ error: 'Neon Auth belum dikonfigurasi.' }, 503);

  let body: { email?: unknown; password?: unknown; refreshToken?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }

  const client = createClient(url, {
    auth: { fetchOptions: { headers: { Origin: new URL(request.url).origin } } },
  });

  if (typeof body.refreshToken === 'string' && body.refreshToken) {
    const { data, error } = await client.auth.refreshSession({ refresh_token: body.refreshToken });
    if (error || !data.session) return json({ error: 'Sesi CLI sudah kedaluwarsa. Jalankan login kembali.' }, 401);
    return json({ session: data.session, user: { email: data.user?.email } });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) return json({ error: 'Email dan kata sandi wajib diisi.' }, 400);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) return json({ error: error?.message || 'Login gagal.' }, 401);
  if (sql && data.user?.id) {
    try { await sql`INSERT INTO flowboard_audit_log (actor_user_id, action, target_type, target_id, metadata) VALUES (${data.user.id}, 'auth.cli_session_started', 'account', ${data.user.id}, '{}'::jsonb)`; }
    catch (cause) {
      if (!['42P01', '42703'].includes((cause as { code?: string }).code || '')) return json({ error: 'Audit login CLI gagal disimpan.' }, 503);
    }
  }
  return json({ session: data.session, user: { email: data.user.email } });
}
