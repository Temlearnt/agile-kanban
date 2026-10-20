import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

function databaseError(error: { code?: string; message: string }) {
  if (error.code === 'PGRST205' || error.message.includes("Could not find the table 'public.flowboard_projects'")) {
    return json({ error: 'Tabel flowboard_projects belum tersedia di Supabase. Jalankan supabase/migrations/202610200001_flowboard_sync.sql di SQL Editor, lalu muat ulang halaman.' }, 503);
  }
  return json({ error: error.message }, 500);
}

async function getUserClient(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { error: json({ error: 'Supabase belum dikonfigurasi.' }, 503) };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: json({ error: 'Login diperlukan.' }, 401) };
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { error: json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' }, 401) };
  return { client, userId: data.user.id };
}

export async function GET(request: Request) {
  const auth = await getUserClient(request);
  if ('error' in auth) return auth.error;
  const { data, error } = await auth.client
    .from('flowboard_projects')
    .select('owner_id,project_key,name,data,revision,updated_at')
    .order('updated_at', { ascending: false });
  if (error) return databaseError(error);
  const { data: memberships, error: membershipError } = await auth.client
    .from('flowboard_project_members')
    .select('owner_id,project_key,role')
    .eq('user_id', auth.userId);
  if (membershipError) return databaseError(membershipError);
  const projects = (data || []).map((project) => ({
    ...project,
    role: project.owner_id === auth.userId
      ? 'admin'
      : memberships?.find((membership) => membership.owner_id === project.owner_id && membership.project_key === project.project_key)?.role || 'viewer',
  }));
  return json({ projects });
}

export async function POST(request: Request) {
  const auth = await getUserClient(request);
  if ('error' in auth) return auth.error;
  let body: { name?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) return json({ error: 'Nama proyek wajib diisi.' }, 400);

  const slug = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'project';
  const projectKey = `${slug}-${randomUUID().slice(0, 8)}`;
  const columns = [
    { id: 'backlog', name: 'Backlog', wipLimit: null, color: '#64748B', description: '' },
    { id: 'todo', name: 'To Do', wipLimit: null, color: '#0284C7', description: '' },
    { id: 'in_progress', name: 'In Progress', wipLimit: null, color: '#D97706', description: '' },
    { id: 'review', name: 'Review', wipLimit: null, color: '#7C3AED', description: '' },
    { id: 'done', name: 'Done', wipLimit: null, color: '#10B981', description: '' },
  ];
  const { data, error } = await auth.client
    .from('flowboard_projects')
    .insert({
      owner_id: auth.userId,
      project_key: projectKey,
      name,
      data: { columns, cards: [], history: [], comments: [] },
    })
    .select('project_key,name,data,revision,updated_at')
    .single();
  if (error) return databaseError(error);
  return json({ project: data }, 201);
}
