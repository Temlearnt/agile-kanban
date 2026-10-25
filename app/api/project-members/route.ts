import { authenticate, getAdminClient, json } from '../../../lib/api-auth';

const PRODUCTION_SITE_ORIGIN = 'https://agilekanban.vercel.app';

function isLocalUrl(url: URL) {
  return url.hostname === 'localhost'
    || url.hostname === '127.0.0.1'
    || url.hostname === '[::1]'
    || url.hostname.endsWith('.localhost');
}

function getPublicOrigin(request: Request) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      const url = new URL(siteUrl);
      if ((url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:'))
        && (process.env.NODE_ENV !== 'production' || !isLocalUrl(url))) {
        return url.origin;
      }
    } catch {
      // Fall back to the configured Vercel deployment URL.
    }
  }

  const deploymentHost = process.env.VERCEL_ENV === 'production'
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL || PRODUCTION_SITE_ORIGIN
    : process.env.VERCEL_URL;
  if (deploymentHost) {
    try {
      const url = new URL(deploymentHost.startsWith('http') ? deploymentHost : `https://${deploymentHost}`);
      if (url.protocol === 'https:' && !isLocalUrl(url)) return url.origin;
    } catch {
      // Fall back to the known production domain or local request origin.
    }
  }

  if (process.env.NODE_ENV === 'production') return PRODUCTION_SITE_ORIGIN;
  return new URL(request.url).origin;
}

async function getOwnedProject(request: Request, projectKey: string) {
  const result = await authenticate(request);
  if ('response' in result) return result;
  const { auth } = result;
  const { data: project, error } = await auth.client
    .from('flowboard_projects')
    .select('owner_id,project_key,name')
    .eq('project_key', projectKey)
    .maybeSingle();
  if (error) return { response: json({ error: error.message }, 500) };
  if (!project) return { response: json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404) };
  if (project.owner_id !== auth.userId) return { response: json({ error: 'Hanya admin/pemilik proyek yang dapat mengelola anggota.' }, 403) };
  return { auth, project };
}

export async function GET(request: Request) {
  const projectKey = new URL(request.url).searchParams.get('project') || '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(projectKey)) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await getOwnedProject(request, projectKey);
  if ('response' in result) return result.response;
  const admin = getAdminClient();
  if (!admin) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum diatur pada environment server.' }, 503);
  const { data, error } = await admin.from('flowboard_project_members')
    .select('user_id,email,role,created_at')
    .eq('owner_id', result.project.owner_id).eq('project_key', projectKey)
    .order('created_at', { ascending: true });
  if (error) return json({ error: error.message }, 500);
  return json({ project: result.project, members: data || [] });
}

export async function POST(request: Request) {
  let body: { project?: unknown; email?: unknown; role?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = typeof body.project === 'string' ? body.project : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = body.role === 'developer' || body.role === 'viewer' ? body.role : null;
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(projectKey)) return json({ error: 'Project key tidak valid.' }, 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Alamat email tidak valid.' }, 400);
  if (!role) return json({ error: 'Pilih role Developer atau Viewer.' }, 400);

  const result = await getOwnedProject(request, projectKey);
  if ('response' in result) return result.response;
  if (email === result.auth.email.toLowerCase()) return json({ error: 'Email tersebut adalah akun admin proyek.' }, 400);
  const admin = getAdminClient();
  if (!admin) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum diatur pada environment server.' }, 503);

  let matchedUser: {
    id: string;
    email?: string;
    email_confirmed_at?: string | null;
    user_metadata?: Record<string, unknown>;
  } | undefined;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json({ error: `Gagal memeriksa akun email: ${error.message}` }, 500);
    matchedUser = data.users.find((user) => user.email?.toLowerCase() === email);
    if (matchedUser || data.users.length < 1000) break;
  }

  let invited = false;
  const origin = getPublicOrigin(request);
  const redirectTo = `${origin}/auth/callback?next=/set-password`;
  const userMetadata = {
    ...(matchedUser?.user_metadata || {}),
    invited_project: projectKey,
    invited_project_name: result.project.name,
    project_role: role,
  };

  if (!matchedUser) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: userMetadata,
    });
    if (error || !data.user) return json({ error: error?.message || 'Gagal mengirim email undangan.' }, 502);
    matchedUser = data.user;
    invited = true;
  } else if (!matchedUser.email_confirmed_at) {
    const { error: updateError } = await admin.auth.admin.updateUserById(matchedUser.id, {
      user_metadata: userMetadata,
    });
    if (updateError) return json({ error: `Gagal memperbarui data undangan: ${updateError.message}` }, 502);
    const { error } = await admin.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) return json({ error: `Gagal mengirim ulang undangan: ${error.message}` }, 502);
    invited = true;
  }

  const { error } = await admin.from('flowboard_project_members').upsert({
    owner_id: result.project.owner_id,
    project_key: projectKey,
    user_id: matchedUser.id,
    email,
    role,
  }, { onConflict: 'owner_id,project_key,user_id' });
  if (error) return json({ error: `Akun ditemukan, tetapi keanggotaan gagal disimpan: ${error.message}` }, 500);
  return json({ member: { user_id: matchedUser.id, email, role }, invited }, invited ? 201 : 200);
}

export async function DELETE(request: Request) {
  let body: { project?: unknown; userId?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = typeof body.project === 'string' ? body.project : '';
  const userId = typeof body.userId === 'string' ? body.userId : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(projectKey) || !userId) return json({ error: 'Project atau user tidak valid.' }, 400);
  const result = await getOwnedProject(request, projectKey);
  if ('response' in result) return result.response;
  const admin = getAdminClient();
  if (!admin) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum diatur pada environment server.' }, 503);
  const { error } = await admin.from('flowboard_project_members')
    .delete().eq('owner_id', result.project.owner_id).eq('project_key', projectKey).eq('user_id', userId);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}
