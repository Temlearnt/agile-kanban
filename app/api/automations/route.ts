import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const TRIGGERS = new Set([
  'pr_opened',
  'pr_merged',
  'commit_push',
  'bug_critical_created',
  'test_run_failed',
  'deploy_succeeded',
  'deploy_failed',
  'incident_opened',
]);
const ACTIONS = new Set(['move_column', 'notify_team', 'flag_priority_high']);

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const project = validProject(new URL(request.url).searchParams.get('project'));
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'item.view_internal'))) {
    return json({ error: 'Akses ditolak.' }, 404);
  }
  try {
    const rules = await sql`
      SELECT id, name, trigger_type, action_type, target_column_id, enabled, last_triggered_at, trigger_count, created_at
      FROM flowboard_automation_rules
      WHERE project_key = ${project}
      ORDER BY created_at DESC
    `;
    return json({ rules, canManage: await can(auth.auth, project, 'workflow.manage') });
  } catch (error) {
    if (missingSchema(error)) return json({ rules: [], canManage: false, migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON.' }, 400);
  }
  const project = validProject(body.project);
  const name = clean(body.name, 140);
  const triggerType = clean(body.triggerType, 40);
  const actionType = clean(body.actionType, 40);
  const targetColumnId = clean(body.targetColumnId, 80);

  if (!project || !name || !TRIGGERS.has(triggerType) || !ACTIONS.has(actionType)) {
    return json({ error: 'Data aturan otomasi tidak valid.' }, 400);
  }
  if (actionType === 'move_column' && !targetColumnId) {
    return json({ error: 'Pilih kolom tujuan untuk aksi pindahkan kartu.' }, 400);
  }
  if (!(await can(auth.auth, project, 'workflow.manage'))) {
    return json({ error: 'Anda tidak berhak membuat aturan otomasi.' }, 403);
  }

  try {
    const [rule] = await sql`
      INSERT INTO flowboard_automation_rules
        (id, project_key, name, trigger_type, action_type, target_column_id, created_by)
      VALUES
        (${randomUUID()}, ${project}, ${name}, ${triggerType}, ${actionType}, ${targetColumnId}, ${auth.auth.userId})
      RETURNING *
    `;
    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id)
      VALUES (${auth.auth.userId}, ${project}, 'automation.created', 'automation', ${rule.id})
    `;
    return json({ rule }, 201);
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    if ((error as { code?: string })?.code === '23514') {
      return json({ error: 'Trigger DevOps memerlukan migrations/015_devops_mcp_chatops.sql.' }, 503);
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON.' }, 400);
  }
  const project = validProject(body.project);
  const id = clean(body.id, 80);
  if (!project || !id) return json({ error: 'Parameter tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'workflow.manage'))) {
    return json({ error: 'Akses ditolak.' }, 403);
  }
  try {
    const [rule] = await sql`
      UPDATE flowboard_automation_rules
      SET enabled = ${body.enabled === true}, updated_at = now()
      WHERE project_key = ${project} AND id = ${id}
      RETURNING *
    `;
    return rule ? json({ rule }) : json({ error: 'Aturan tidak ditemukan.' }, 404);
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    throw error;
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const project = validProject(url.searchParams.get('project'));
  const id = clean(url.searchParams.get('id'), 80);
  if (!project || !id) return json({ error: 'Parameter tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'workflow.manage'))) {
    return json({ error: 'Akses ditolak.' }, 403);
  }
  try {
    await sql`DELETE FROM flowboard_automation_rules WHERE project_key = ${project} AND id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    throw error;
  }
}
