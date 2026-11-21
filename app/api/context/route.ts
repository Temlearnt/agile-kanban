import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProject = (value: string | null) => value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const validRole = (value: string | null) => value && ['developer', 'qa', 'devops', 'designer', 'analyst', 'security', 'pm_po'].includes(value) ? value : 'developer';

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProject(url.searchParams.get('project'));
  const itemKey = url.searchParams.get('item') || '';
  const role = validRole(url.searchParams.get('role'));
  if (!projectKey || !/^[A-Z0-9]{1,12}-[1-9]\d{0,11}$/i.test(itemKey)) return json({ error: 'Project key atau item key tidak valid.' }, 400);
  const [item] = await sql`SELECT item.id, item.item_key, item.type, item.title, item.description, item.status, item.priority, item.estimate, item.due_date, item.visibility, item.revision, item.parent_id,
      item.attributes, project.name AS project_name, parent.item_key AS parent_key, parent.title AS parent_title
    FROM flowboard_items item JOIN flowboard_projects project USING (project_key)
    LEFT JOIN flowboard_items parent ON parent.id = item.parent_id
    WHERE item.project_key = ${projectKey} AND UPPER(item.item_key) = UPPER(${itemKey}) AND item.deleted_at IS NULL`;
  if (!item) return json({ error: 'Item tidak ditemukan.' }, 404);
  const viewPermission = item.visibility === 'confidential' ? 'item.view_confidential' : item.visibility === 'shared' ? 'item.view_shared' : 'item.view_internal';
  if (!await can(authenticated.auth, projectKey, viewPermission, item.id)) return json({ error: 'Anda tidak memiliki izin melihat konteks item ini.' }, 404);
  // This is a context lens only; authorization above always comes from can().
  const activeRole = role;
  const [comments, links] = await Promise.all([
    sql`SELECT author_name, body, created_at FROM flowboard_comments WHERE item_id = ${item.id} ORDER BY created_at DESC LIMIT 50`,
    sql`SELECT link.link_type, target.item_key, target.title, target.id, target.visibility FROM flowboard_item_links link JOIN flowboard_items target ON target.id = link.target_item_id WHERE link.source_item_id = ${item.id} AND target.deleted_at IS NULL`,
  ]);
  const visibleLinks = [];
  for (const link of links) {
    const permission = link.visibility === 'confidential' ? 'item.view_confidential' : link.visibility === 'shared' ? 'item.view_shared' : 'item.view_internal';
    if (await can(authenticated.auth, projectKey, permission, link.id)) visibleLinks.push({ type: link.link_type, key: link.item_key, title: link.title });
  }
  const attributes = item.attributes && typeof item.attributes === 'object' ? item.attributes as Record<string, unknown> : {};
  const checklist = Array.isArray(attributes.checklist) ? attributes.checklist.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const row = entry as Record<string, unknown>;
    return typeof row.text === 'string' ? [{ text: row.text, completed: row.completed === true }] : [];
  }) : [];
  const acceptanceCriteria = typeof attributes.acceptanceCriteria === 'string' ? attributes.acceptanceCriteria
    : typeof attributes.acceptance_criteria === 'string' ? attributes.acceptance_criteria
      : Array.isArray(attributes.acceptanceCriteria) ? attributes.acceptanceCriteria.filter((entry): entry is string => typeof entry === 'string') : [];
  return json({
    project: { key: projectKey, name: item.project_name },
    role: activeRole,
    item: {
      key: item.item_key, type: item.type, title: item.title, description: item.description,
      status: item.status, priority: item.priority, estimate: item.estimate, dueDate: item.due_date,
      visibility: item.visibility, revision: Number(item.revision), parent: item.parent_key ? { key: item.parent_key, title: item.parent_title } : null,
      links: visibleLinks, acceptanceCriteria, checklist,
    },
    comments: comments.map((comment) => ({ author: comment.author_name, text: comment.body, at: comment.created_at })),
  });
}
