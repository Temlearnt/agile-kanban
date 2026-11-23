import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProjectKey = (value: string | null | undefined) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

const validView = new Set(['board', 'docs', 'operations', 'project-tools']);

function isMissingSchemaError(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

async function canReadProject(auth: { userId: string; email: string; tokenScopes?: string[] }, projectKey: string) {
  return (await can(auth, projectKey, 'item.view_internal')) || (await can(auth, projectKey, 'item.view_shared'));
}

async function fetchActivePresence(projectKey: string) {
  if (!sql) return { peers: [], available: false };
  try {
    const rows = await sql`
      SELECT user_id, user_name, active_view, active_target_id, last_seen_at
      FROM flowboard_project_presence
      WHERE project_key = ${projectKey}
        AND last_seen_at >= now() - interval '45 seconds'
      ORDER BY last_seen_at DESC
      LIMIT 30
    `;
    return {
      peers: rows.map((row) => ({
        userId: String(row.user_id),
        userName: String(row.user_name || 'Pengguna'),
        activeView: String(row.active_view || 'board'),
        activeTargetId: String(row.active_target_id || ''),
        lastSeenAt: String(row.last_seen_at),
      })),
      available: true,
    };
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return { peers: [], available: false };
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON yang valid.' }, 400);
  }

  const projectKey = validProjectKey(typeof body.project === 'string' ? body.project : null);
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  if (!(await canReadProject(authenticated.auth, projectKey))) {
    return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);
  }

  const rawView = typeof body.activeView === 'string' ? body.activeView.trim() : 'board';
  const activeView = validView.has(rawView) ? rawView : 'board';
  const activeTargetId =
    typeof body.activeTargetId === 'string' ? body.activeTargetId.trim().slice(0, 120) : '';
  const fallbackName = authenticated.auth.email
    ? authenticated.auth.email.split('@')[0]
    : authenticated.auth.userId.slice(0, 8);
  const rawName = typeof body.userName === 'string' && body.userName.trim() ? body.userName.trim() : fallbackName;
  const userName = rawName.slice(0, 80);

  try {
    await sql`
      INSERT INTO flowboard_project_presence (project_key, user_id, user_name, active_view, active_target_id, last_seen_at)
      VALUES (${projectKey}, ${authenticated.auth.userId}, ${userName}, ${activeView}, ${activeTargetId}, now())
      ON CONFLICT (project_key, user_id) DO UPDATE SET
        user_name = EXCLUDED.user_name,
        active_view = EXCLUDED.active_view,
        active_target_id = EXCLUDED.active_target_id,
        last_seen_at = now()
    `;
    await sql`
      DELETE FROM flowboard_project_presence
      WHERE project_key = ${projectKey}
        AND last_seen_at < now() - interval '60 seconds'
    `;
    const result = await fetchActivePresence(projectKey);
    return json({ peers: result.peers, presenceAvailable: result.available });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return json({ peers: [], presenceAvailable: false });
    }
    throw error;
  }
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();

  const projectKey = validProjectKey(new URL(request.url).searchParams.get('project'));
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  if (!(await canReadProject(authenticated.auth, projectKey))) {
    return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);
  }

  const encoder = new TextEncoder();
  let closed = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      let lastFingerprint = '';
      const tick = async () => {
        if (closed) return;
        try {
          const [project] = await sql!`SELECT revision FROM flowboard_projects WHERE project_key = ${projectKey}`;
          if (!project) {
            send('deleted', { projectKey });
            return;
          }
          const boardRevision = Number(project.revision);

          let docUpdatedAt = '';
          try {
            const [docMeta] = await sql!`
              SELECT COALESCE(MAX(updated_at)::text, '') AS latest_updated
              FROM flowboard_documents
              WHERE project_key = ${projectKey}
            `;
            docUpdatedAt = String(docMeta?.latest_updated || '');
          } catch (error) {
            if (!isMissingSchemaError(error)) throw error;
          }

          const presenceRes = await fetchActivePresence(projectKey);
          const presenceKey = presenceRes.peers
            .map((p) => `${p.userId}:${p.activeView}:${p.activeTargetId}`)
            .join('|');
          const fingerprint = `${boardRevision}|${docUpdatedAt}|${presenceKey}`;

          if (fingerprint !== lastFingerprint) {
            lastFingerprint = fingerprint;
            send('state', {
              projectKey,
              boardRevision,
              docUpdatedAt,
              presence: presenceRes.peers,
            });
          } else {
            controller.enqueue(encoder.encode(': keep-alive\n\n'));
          }
        } catch {
          send('error', { message: 'Stream live sementara tidak tersedia.' });
        }
      };

      const close = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        if (lifetime) clearTimeout(lifetime);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      request.signal.addEventListener('abort', close);
      await tick();
      interval = setInterval(() => void tick(), 2000);
      lifetime = setTimeout(close, 30_000);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
      if (lifetime) clearTimeout(lifetime);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
