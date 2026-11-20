import { createClient } from '@neon/neon-js/supabase';

export type ApiAuth = { client: ReturnType<typeof createClient>; userId: string; email: string };

export function getNeonUrl() {
  return process.env.NEXT_PUBLIC_NEON_URL || process.env.NEON_URL || '';
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function authenticate(request: Request): Promise<{ auth: ApiAuth } | { response: Response }> {
  const url = getNeonUrl();
  if (!url) return { response: json({ error: 'Neon Auth belum dikonfigurasi.' }, 503) };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { response: json({ error: 'Login diperlukan.' }, 401) };
  const client = createClient(url, { auth: { fetchOptions: { headers: { Authorization: `Bearer ${token}` } } } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { response: json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' }, 401) };
  return { auth: { client, userId: data.user.id, email: data.user.email || '' } };
}
