import { createClient } from '@supabase/supabase-js';
import { getPublishableKey, getSupabaseUrl } from '../../../../lib/api-auth';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function POST(request: Request) {
  const url = getSupabaseUrl();
  const anonKey = getPublishableKey();
  if (!url || !anonKey) return json({ error: 'Layanan login belum dikonfigurasi.' }, 503);

  let body: { email?: unknown; password?: unknown; refreshToken?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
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
  return json({ session: data.session, user: { email: data.user.email } });
}
