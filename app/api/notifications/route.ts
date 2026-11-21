import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';

const validProjectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const unreadOnly = url.searchParams.get('unreadOnly') === '1';
  try {
    const rows = await sql`
      SELECT notification.id, notification.project_key, notification.item_id, notification.kind,
        notification.payload, notification.read_at, notification.created_at,
        project.name AS project_name, item.item_key, item.title AS item_title
      FROM flowboard_notifications notification
      LEFT JOIN flowboard_projects project ON project.project_key = notification.project_key
      LEFT JOIN flowboard_items item ON item.id = notification.item_id
      WHERE notification.user_id = ${authenticated.auth.userId}
        AND (${unreadOnly} = false OR notification.read_at IS NULL)
      ORDER BY notification.created_at DESC
      LIMIT 50
    `;
    const [count] = await sql`SELECT COUNT(*)::int AS unread FROM flowboard_notifications WHERE user_id = ${authenticated.auth.userId} AND read_at IS NULL`;
    return json({ notifications: rows, unread: count?.unread || 0 });
  } catch (error) {
    if (migrationMissing(error)) return json({ notifications: [], unread: 0, migrationRequired: true });
    throw error;
  }
}

export async function PATCH(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  try {
    if (body.markAllRead === true) {
      await sql`UPDATE flowboard_notifications SET read_at = now() WHERE user_id = ${authenticated.auth.userId} AND read_at IS NULL`;
      return json({ ok: true });
    }
    if (typeof body.id === 'number' || typeof body.id === 'string') {
      await sql`UPDATE flowboard_notifications SET read_at = now() WHERE id = ${Number(body.id)} AND user_id = ${authenticated.auth.userId}`;
      return json({ ok: true });
    }
    const project = validProjectKey(body.project);
    const kind = typeof body.kind === 'string' ? body.kind.slice(0, 80) : '';
    if (project && kind && typeof body.enabled === 'boolean') {
      await sql`
        INSERT INTO flowboard_notification_prefs (user_id, project_key, kind, enabled)
        VALUES (${authenticated.auth.userId}, ${project}, ${kind}, ${body.enabled})
        ON CONFLICT (user_id, project_key, kind)
        DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now()
      `;
      return json({ ok: true });
    }
    return json({ error: 'Permintaan notifikasi tidak valid.' }, 400);
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Fitur notifikasi memerlukan migration 006.' }, 503);
    throw error;
  }
}
