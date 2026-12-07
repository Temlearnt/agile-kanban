import { json } from '../../../../lib/api-auth';
import { normalizeBoardSnapshot } from '../../../../lib/board-schema';
import {
  createLocalProject,
  isLocalFileModeAllowed,
  readLocalWorkspace,
  writeLocalWorkspace,
} from '../../../../lib/local-file-db';

const validKey = (val: unknown): val is string =>
  typeof val === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(val);

function forbidden() {
  return json(
    { error: 'Mode file lokal dinonaktifkan saat server berjalan dengan autentikasi cloud.' },
    403
  );
}

export async function GET(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const url = new URL(request.url);
  const key = url.searchParams.get('project');
  const store = await readLocalWorkspace();
  if (key) {
    if (!validKey(key)) return json({ error: 'Project key tidak valid.' }, 400);
    const project = store.projects.find((p) => p.project_key === key) || null;
    return json({ project });
  }
  return json({ projects: store.projects });
}

export async function POST(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) return json({ error: 'Nama proyek wajib diisi.' }, 400);
  const project = await createLocalProject(name);
  return json({ project }, 201);
}

export async function PATCH(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  let body: { projectKey?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }
  const key = body.projectKey;
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!validKey(key) || !name) return json({ error: 'Project key atau nama tidak valid.' }, 400);
  const store = await readLocalWorkspace();
  const idx = store.projects.findIndex((p) => p.project_key === key);
  if (idx < 0) return json({ error: 'Proyek lokal tidak ditemukan.' }, 404);
  store.projects[idx] = {
    ...store.projects[idx],
    name,
    updated_at: new Date().toISOString(),
  };
  await writeLocalWorkspace(store);
  return json({ project: store.projects[idx] });
}

export async function PUT(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const url = new URL(request.url);
  const key = url.searchParams.get('project');
  if (!validKey(key)) return json({ error: 'Project key tidak valid.' }, 400);

  let body: { data?: unknown; expectedRevision?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }
  const store = await readLocalWorkspace();
  const idx = store.projects.findIndex((p) => p.project_key === key);
  if (idx < 0) return json({ error: 'Proyek lokal tidak ditemukan.' }, 404);

  const cur = store.projects[idx];
  if (
    typeof body.expectedRevision === 'number' &&
    body.expectedRevision !== cur.revision
  ) {
    return json(
      { error: 'Perubahan terbaru dari perangkat lain di WiFi terdeteksi. Muat ulang papan.' },
      409
    );
  }

  const normalized = normalizeBoardSnapshot(body.data);
  const nextRevision = cur.revision + 1;
  store.projects[idx] = {
    ...cur,
    data: normalized,
    revision: nextRevision,
    updated_at: new Date().toISOString(),
  };
  await writeLocalWorkspace(store);
  return json({
    revision: nextRevision,
    data: normalized,
  });
}

export async function DELETE(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  let body: { projectKey?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }
  const key = body.projectKey;
  if (!validKey(key)) return json({ error: 'Project key tidak valid.' }, 400);
  const store = await readLocalWorkspace();
  const before = store.projects.length;
  store.projects = store.projects.filter((p) => p.project_key !== key);
  if (store.projects.length === before) return json({ error: 'Proyek lokal tidak ditemukan.' }, 404);
  await writeLocalWorkspace(store);
  return json({ ok: true });
}
