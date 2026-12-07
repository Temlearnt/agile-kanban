import { json } from '../../../../lib/api-auth';
import { isLocalFileModeAllowed, resolveLanCaller } from '../../../../lib/local-file-db';
import {
  pullCustomDbToLocalWorkspace,
  pushLocalWorkspaceToCustomDb,
  readRuntimeDbConfig,
  redactDbConfig,
  testAndBootstrapCustomDb,
  validateNeonAuthUrl,
  validatePostgresUrl,
  writeRuntimeDbConfig,
  type CustomDbProvider,
} from '../../../../lib/runtime-db-config';

function forbidden(msg = 'Pengaturan database lokal tidak tersedia pada server cloud multi-tenant.') {
  return json({ error: msg }, 403);
}

export async function GET() {
  if (!isLocalFileModeAllowed()) return forbidden();
  const cfg = await readRuntimeDbConfig();
  return json({ config: redactDbConfig(cfg) });
}

export async function POST(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role !== 'admin') {
    return json({ error: 'Hanya Admin yang dapat mengubah koneksi database lokal/Neon.' }, 403);
  }

  let body: {
    action?: unknown;
    provider?: unknown;
    databaseUrl?: unknown;
    neonAuthUrl?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action : 'save_and_test';

  if (action === 'reset') {
    const nextCfg = {
      provider: 'local_file' as const,
      databaseUrl: '',
      neonAuthUrl: '',
      lastCheckedAt: new Date().toISOString(),
      lastStatus: 'ok' as const,
      lastMessage: 'Dikembalikan ke mode file lokal perangkat.',
    };
    await writeRuntimeDbConfig(nextCfg);
    return json({ config: redactDbConfig(nextCfg), message: nextCfg.lastMessage });
  }

  if (action === 'sync_up') {
    try {
      const syncedCount = await pushLocalWorkspaceToCustomDb(caller.peerId || 'local-host');
      const cur = await readRuntimeDbConfig();
      const updated = {
        ...cur,
        lastCheckedAt: new Date().toISOString(),
        lastStatus: 'ok' as const,
        lastMessage: `${syncedCount} proyek berhasil dikirim ke database kustom.`,
      };
      await writeRuntimeDbConfig(updated);
      return json({
        ok: true,
        syncedCount,
        config: redactDbConfig(updated),
        message: updated.lastMessage,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim proyek ke database.';
      return json({ error: msg }, 400);
    }
  }

  if (action === 'sync_down') {
    try {
      const projects = await pullCustomDbToLocalWorkspace();
      const cur = await readRuntimeDbConfig();
      const updated = {
        ...cur,
        lastCheckedAt: new Date().toISOString(),
        lastStatus: 'ok' as const,
        lastMessage: `${projects.length} proyek dimuat dari database ke penyimpanan lokal.`,
      };
      await writeRuntimeDbConfig(updated);
      return json({
        ok: true,
        projects,
        config: redactDbConfig(updated),
        message: updated.lastMessage,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengambil proyek dari database.';
      return json({ error: msg }, 400);
    }
  }

  const provider: CustomDbProvider =
    body.provider === 'local_postgres' || body.provider === 'custom_neon'
      ? body.provider
      : 'local_file';

  try {
    const current = await readRuntimeDbConfig();
    const rawDb = typeof body.databaseUrl === 'string' ? body.databaseUrl.trim() : '';
    const resolvedDbUrl =
      provider === 'local_file'
        ? ''
        : rawDb
          ? validatePostgresUrl(rawDb)
          : current.databaseUrl;

    const rawAuth = typeof body.neonAuthUrl === 'string' ? body.neonAuthUrl.trim() : '';
    const resolvedAuthUrl =
      provider === 'custom_neon' && rawAuth ? validateNeonAuthUrl(rawAuth) : current.neonAuthUrl;

    const result = await testAndBootstrapCustomDb(provider, resolvedDbUrl);
    const saved = {
      provider,
      databaseUrl: resolvedDbUrl,
      neonAuthUrl: resolvedAuthUrl,
      lastCheckedAt: new Date().toISOString(),
      lastStatus: 'ok' as const,
      lastMessage: result.message,
    };
    await writeRuntimeDbConfig(saved);

    return json({
      ok: true,
      projectCount: result.projectCount,
      message: result.message,
      config: redactDbConfig(saved),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Koneksi database gagal.';
    return json({ error: msg }, 400);
  }
}
