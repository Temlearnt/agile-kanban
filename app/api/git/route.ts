import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProjectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const repoPattern = /^[\w.-]+\/[\w.-]+$/;

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const projectKey = validProjectKey(new URL(request.url).searchParams.get('project'));
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  try {
    const canRead = await can(authenticated.auth, projectKey, 'item.view_internal')
      || await can(authenticated.auth, projectKey, 'item.view_shared');
    if (!canRead) return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);
    const repos = await sql`
      SELECT id, provider, external_repo_id, full_name, default_branch, automation_enabled,
        (webhook_secret IS NOT NULL AND webhook_secret <> '') AS webhook_secret_configured,
        connected_by, connected_at
      FROM flowboard_git_repos
      WHERE project_key = ${projectKey}
      ORDER BY connected_at DESC
    `;
    const events = await sql`
      SELECT event.id, event.repo_id, event.item_id, event.event_type, event.external_id,
        event.branch_name, event.title, event.url, event.status, event.metadata, event.occurred_at,
        item.item_key, item.title AS item_title, repo.full_name AS repo_full_name
      FROM flowboard_git_events event
      JOIN flowboard_git_repos repo ON repo.id = event.repo_id
      LEFT JOIN flowboard_items item ON item.id = event.item_id
      WHERE repo.project_key = ${projectKey}
      ORDER BY event.occurred_at DESC
      LIMIT 100
    `;
    return json({ repos, events });
  } catch (error) {
    if (migrationMissing(error)) return json({ repos: [], events: [], migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = validProjectKey(body.project);
  const provider =
    body.provider === 'github' || body.provider === 'gitlab' || body.provider === 'bitbucket'
      ? body.provider
      : null;
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const defaultBranch = typeof body.defaultBranch === 'string' && body.defaultBranch.trim() ? body.defaultBranch.trim().slice(0, 120) : 'main';
  if (!projectKey || !provider || !repoPattern.test(fullName)) return json({ error: 'Project, provider, atau nama repositori tidak valid.' }, 400);
  if (!await can(authenticated.auth, projectKey, 'integration.manage')) return json({ error: 'Anda tidak berhak mengelola integrasi Git.' }, 403);
  try {
    const [repo] = await sql`
      INSERT INTO flowboard_git_repos (id, project_key, provider, external_repo_id, full_name, default_branch, connected_by)
      VALUES (${randomUUID()}, ${projectKey}, ${provider}, ${typeof body.externalRepoId === 'string' && body.externalRepoId.trim() ? body.externalRepoId.trim() : fullName}, ${fullName}, ${defaultBranch}, ${authenticated.auth.userId})
      ON CONFLICT (project_key, provider, external_repo_id)
      DO UPDATE SET full_name = EXCLUDED.full_name, default_branch = EXCLUDED.default_branch
      RETURNING id, provider, external_repo_id, full_name, default_branch, automation_enabled, connected_at
    `;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'git.repo_connected', 'git_repo', ${repo.id}, ${JSON.stringify({ provider, fullName })}::jsonb)`;
    return json({ repo }, 201);
  } catch (error) {
    if ((error as { code?: string })?.code === '23514' && provider === 'bitbucket') {
      return json({ error: 'Dukungan Bitbucket memerlukan migration 016.' }, 503);
    }
    if (migrationMissing(error)) return json({ error: 'Integrasi Git memerlukan migration 006.' }, 503);
    throw error;
  }
}

export async function PATCH(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = validProjectKey(body.project);
  const id = typeof body.id === 'string' ? body.id : '';
  if (!projectKey || !id) return json({ error: 'Project atau repositori tidak valid.' }, 400);
  if (!await can(authenticated.auth, projectKey, 'integration.manage')) return json({ error: 'Anda tidak berhak mengelola integrasi Git.' }, 403);
  if (typeof body.webhookSecret === 'string') {
    const webhookSecret = body.webhookSecret.trim();
    if (webhookSecret.length < 16 || webhookSecret.length > 255) {
      return json({ error: 'Secret webhook harus berisi 16 sampai 255 karakter.' }, 400);
    }
    try {
      const [repo] = await sql`
        UPDATE flowboard_git_repos
        SET webhook_secret = ${webhookSecret}
        WHERE id = ${id} AND project_key = ${projectKey}
        RETURNING id
      `;
      if (!repo) return json({ error: 'Repositori tidak ditemukan.' }, 404);
      return json({ repo: { id: repo.id, webhook_secret_configured: true } });
    } catch (error) {
      if (migrationMissing(error)) return json({ error: 'Pengaturan secret webhook memerlukan migration 016.' }, 503);
      throw error;
    }
  }
  try {
    const [repo] = await sql`
      UPDATE flowboard_git_repos SET automation_enabled = ${body.automationEnabled !== false}
      WHERE id = ${id} AND project_key = ${projectKey}
      RETURNING id, automation_enabled
    `;
    if (!repo) return json({ error: 'Repositori tidak ditemukan.' }, 404);
    return json({ repo });
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Integrasi Git memerlukan migration 007.' }, 503);
    throw error;
  }
}

export async function DELETE(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const id = url.searchParams.get('id') || '';
  if (!projectKey || !id) return json({ error: 'Project atau repositori tidak valid.' }, 400);
  if (!await can(authenticated.auth, projectKey, 'integration.manage')) return json({ error: 'Anda tidak berhak mengelola integrasi Git.' }, 403);
  try {
    const [repo] = await sql`DELETE FROM flowboard_git_repos WHERE id = ${id} AND project_key = ${projectKey} RETURNING id, full_name`;
    if (!repo) return json({ error: 'Repositori tidak ditemukan.' }, 404);
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'git.repo_disconnected', 'git_repo', ${id}, ${JSON.stringify({ fullName: repo.full_name })}::jsonb)`;
    return json({ ok: true });
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Integrasi Git memerlukan migration 006.' }, 503);
    throw error;
  }
}
