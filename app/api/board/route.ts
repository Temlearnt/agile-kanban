import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getPublishableKey, getSupabaseUrl } from '../../../lib/api-auth';

type BoardSnapshot = {
  columns: unknown[];
  cards: unknown[];
  history: unknown[];
  comments: unknown[];
};

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}

function databaseError(error: { code?: string; message: string }) {
  if (error.code === 'PGRST205' || error.message.includes("Could not find the table 'public.flowboard_projects'")) {
    return json({ error: 'Tabel flowboard_projects belum tersedia di Supabase. Jalankan supabase/migrations/202610200001_flowboard_sync.sql di SQL Editor, lalu muat ulang halaman.' }, 503);
  }
  return json({ error: error.message }, 500);
}

function getProjectKey(request: Request) {
  const key = new URL(request.url).searchParams.get('project') || 'default';
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(key) ? key : null;
}

async function getUserClient(request: Request) {
  const url = getSupabaseUrl();
  const anonKey = getPublishableKey();
  if (!url || !anonKey) {
    return { error: json({ error: 'Supabase belum dikonfigurasi di environment server.' }, 503) };
  }

  const authorization = request.headers.get('authorization') || '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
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
  const projectKey = getProjectKey(request);
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  const auth = await getUserClient(request);
  if ('error' in auth) return auth.error;

  const { data, error } = await auth.client
    .from('flowboard_projects')
    .select('owner_id,project_key,name,data,revision,updated_at')
    .eq('project_key', projectKey)
    .maybeSingle();

  if (error) return databaseError(error);
  if (!data) return json({ project: null });
  const role = data.owner_id === auth.userId ? 'admin' : await getMemberRole(auth.client, data.owner_id, projectKey, auth.userId);
  return json({ project: { ...data, role } });
}

async function getMemberRole(client: SupabaseClient<any>, ownerId: string, projectKey: string, userId: string) {
  const { data } = await client.from('flowboard_project_members').select('role')
    .eq('owner_id', ownerId).eq('project_key', projectKey).eq('user_id', userId).maybeSingle();
  return data?.role || 'viewer';
}

export async function PUT(request: Request) {
  const projectKey = getProjectKey(request);
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  const auth = await getUserClient(request);
  if ('error' in auth) return auth.error;

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 1_000_000) return json({ error: 'Snapshot melebihi batas 1 MB.' }, 413);

  let body: { data?: BoardSnapshot; expectedRevision?: number; name?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON yang valid.' }, 400);
  }

  if (!body || typeof body !== 'object') return json({ error: 'Body harus berupa object JSON.' }, 400);

  const snapshot = body.data;
  const expectedRevision = body.expectedRevision;
  if (
    !snapshot
    || !Array.isArray(snapshot.columns)
    || !Array.isArray(snapshot.cards)
    || !Array.isArray(snapshot.history)
    || !Array.isArray(snapshot.comments)
    || typeof expectedRevision !== 'number'
    || !Number.isSafeInteger(expectedRevision)
    || expectedRevision < 0
  ) {
    return json({ error: 'Format snapshot atau revision tidak valid.' }, 400);
  }

  const { data: currentProject, error: lookupError } = await auth.client
    .from('flowboard_projects').select('owner_id').eq('project_key', projectKey).maybeSingle();
  if (lookupError) return databaseError(lookupError);
  if (expectedRevision !== 0 && !currentProject) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  if (expectedRevision === 0 && currentProject) return json({ error: 'Board sudah ada. Muat ulang halaman.' }, 409);
  if (currentProject && currentProject.owner_id !== auth.userId) {
    const role = await getMemberRole(auth.client, currentProject.owner_id, projectKey, auth.userId);
    if (role !== 'developer') return json({ error: 'Role Viewer hanya memiliki akses baca.' }, 403);
  }

  if (expectedRevision === 0) {
    const { data, error } = await auth.client
      .from('flowboard_projects')
      .insert({
        owner_id: auth.userId,
        project_key: projectKey,
        name: typeof body.name === 'string' ? body.name.slice(0, 120) : 'Proyek baru',
        data: snapshot,
      })
      .select('revision')
      .maybeSingle();

    if (error?.code === '23505') return json({ error: 'Board sudah dibuat di sesi lain. Muat ulang halaman.' }, 409);
    if (error) return databaseError(error);
    return json({ revision: data?.revision ?? 1 }, 201);
  }

  const { data, error } = await auth.client
    .from('flowboard_projects')
    .update({ data: snapshot, revision: expectedRevision + 1, updated_at: new Date().toISOString() })
    .eq('project_key', projectKey)
    .eq('revision', expectedRevision)
    .select('revision')
    .maybeSingle();

  if (error) return databaseError(error);
  if (!data) return json({ error: 'Konflik revision. Muat ulang board untuk mengambil perubahan terbaru.' }, 409);
  return json({ revision: data.revision });
}
