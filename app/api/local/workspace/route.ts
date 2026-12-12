import { json } from '../../../../lib/api-auth';
import { normalizeBoardSnapshot } from '../../../../lib/board-schema';
import {
  createLocalProject,
  isLocalFileModeAllowed,
  isLoopbackRequest,
  readLocalWorkspace,
  resolveLanCaller,
  writeLocalWorkspace,
} from '../../../../lib/local-file-db';
import {
  pushLocalWorkspaceToCustomDb,
  readRuntimeDbConfig,
} from '../../../../lib/runtime-db-config';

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
  const caller = await resolveLanCaller(request);
  if (store.collaboration.joinPinHash && caller.peerId === 'lan-guest' && !isLoopbackRequest(request)) {
    return json(
      { error: 'PIN WiFi LAN diperlukan untuk mengakses workspace lokal ini.', needsPin: true },
      401
    );
  }
  const cutoff = Date.now() - 35_000;
  const peers = store.collaboration.peers.map((p) => ({
    ...p,
    online: p.isHost || Date.parse(p.lastSeenAt || '') >= cutoff,
  }));

  if (key) {
    if (!validKey(key)) return json({ error: 'Project key tidak valid.' }, 400);
    const project = store.projects.find((p) => p.project_key === key) || null;
    return json({
      project: project ? { ...project, role: caller.role } : null,
      me: caller,
      peers,
    });
  }

  return json({
    projects: store.projects.map((p) => ({ ...p, role: caller.role })),
    me: caller,
    peers,
  });
}

export async function POST(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role !== 'admin') {
    return json({ error: 'Hanya Admin yang dapat membuat proyek baru di WiFi LAN.' }, 403);
  }
  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) return json({ error: 'Nama proyek wajib diisi.' }, 400);
  const project = await createLocalProject(name);
  return json({ project: { ...project, role: caller.role } }, 201);
}

export async function PATCH(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role !== 'admin') {
    return json({ error: 'Hanya Admin yang dapat mengubah nama proyek.' }, 403);
  }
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
  return json({ project: { ...store.projects[idx], role: caller.role } });
}

export async function PUT(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role === 'viewer') {
    return json(
      { error: 'Akses ditolak: Role Anda adalah Viewer (hanya baca) pada kolaborasi WiFi LAN.' },
      403
    );
  }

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
      {
        error: 'Perubahan terbaru dari perangkat lain di WiFi terdeteksi. Pilih versi lokal atau server untuk digabung.',
        serverData: cur.data,
        serverRevision: cur.revision,
      },
      409
    );
  }

  const normalized = normalizeBoardSnapshot(body.data);

  // Developers can edit cards, comments, labels, checklists & modules, while Admin controls column schema & theme
  if (caller.role === 'developer') {
    const prevCols = JSON.stringify(cur.data.columns || []);
    const nextCols = JSON.stringify(normalized.columns || []);
    if (prevCols !== nextCols) {
      return json(
        { error: 'Hanya Admin yang dapat menambah, menghapus, atau mengubah struktur kolom.' },
        403
      );
    }
  }

  const nextRevision = cur.revision + 1;
  store.projects[idx] = {
    ...cur,
    data: normalized,
    revision: nextRevision,
    updated_at: new Date().toISOString(),
  };
  await writeLocalWorkspace(store);

  // Mirror changes to user-configured custom Postgres/Neon database if enabled
  void readRuntimeDbConfig()
    .then((cfg) => {
      if (cfg.provider !== 'local_file' && cfg.databaseUrl) {
        return pushLocalWorkspaceToCustomDb(caller.peerId || 'local-host');
      }
      return undefined;
    })
    .catch(() => undefined);

  return json({
    revision: nextRevision,
    data: normalized,
    role: caller.role,
  });
}

export async function DELETE(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role !== 'admin') {
    return json({ error: 'Hanya Admin yang dapat menghapus proyek lokal.' }, 403);
  }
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
