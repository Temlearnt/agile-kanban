import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type ApiAuth = { client: SupabaseClient; userId: string; email: string };

export function getSupabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || '';
}

export function getPublishableKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    || '';
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function authenticate(request: Request): Promise<{ auth: ApiAuth } | { response: Response }> {
  const url = getSupabaseUrl();
  const key = getPublishableKey();
  if (!url || !key) return { response: json({ error: 'Supabase belum dikonfigurasi.' }, 503) };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { response: json({ error: 'Login diperlukan.' }, 401) };
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { response: json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' }, 401) };
  return { auth: { client, userId: data.user.id, email: data.user.email || '' } };
}

export function getAdminClient() {
  const url = getSupabaseUrl();
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
