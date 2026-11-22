import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

function csvSafeCell(value: unknown): string {
  let str = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  const url = new URL(request.url);
  const project = validProject(url.searchParams.get('project'));
  const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';

  if (project) {
    const allowed =
      (await can(auth.auth, project, 'export.data')) ||
      (await can(auth.auth, project, 'security.manage')) ||
      (await can(auth.auth, project, 'project.manage'));
    if (!allowed) {
      return json({ error: 'Anda tidak berhak mengekspor audit log proyek ini.' }, 403);
    }
  }

  const rows = project
    ? await sql`
        SELECT id, actor_user_id, project_key, action, target_type, target_id, metadata, created_at
        FROM flowboard_audit_log
        WHERE project_key = ${project}
        ORDER BY created_at DESC
        LIMIT 1000
      `
    : await sql`
        SELECT id, actor_user_id, project_key, action, target_type, target_id, metadata, created_at
        FROM flowboard_audit_log
        WHERE actor_user_id = ${auth.auth.userId}
        ORDER BY created_at DESC
        LIMIT 500
      `;

  if (format === 'json') {
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), count: rows.length, logs: rows }, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="flowboard-audit-${project || 'personal'}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const header = ['id', 'created_at', 'project_key', 'actor_user_id', 'action', 'target_type', 'target_id', 'metadata'];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        csvSafeCell(r.id),
        csvSafeCell(r.created_at),
        csvSafeCell(r.project_key || ''),
        csvSafeCell(r.actor_user_id || ''),
        csvSafeCell(r.action),
        csvSafeCell(r.target_type || ''),
        csvSafeCell(r.target_id || ''),
        csvSafeCell(r.metadata),
      ].join(',')
    ),
  ];

  return new Response(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="flowboard-audit-${project || 'personal'}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
