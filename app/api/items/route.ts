import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { normalizeBoardSnapshot } from '../../../lib/board-schema';
import { notifyItemEvent } from '../../../lib/notifications';

const validProjectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const validItemKey = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9]{1,12}-[1-9]\d{0,11}$/.test(value) ? value : null;
const itemTypes = new Set(['epic', 'story', 'task', 'subtask', 'bug', 'test_case', 'design_task', 'incident', 'risk', 'finding']);
const priorities = new Set(['low', 'medium', 'high', 'critical']);
const visibilities = new Set(['internal', 'shared', 'confidential']);

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'FB';
}

function projection(projectKey: string) {
  const compact = projectKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return compact || 'FB';
}

async function loadVisibleItem(projectKey: string, itemKey: string, auth: { userId: string; email: string }) {
  const [item] = await sql!`SELECT id, item_key, visibility, legacy_card_id FROM flowboard_items WHERE project_key = ${projectKey} AND UPPER(item_key) = ${itemKey.toUpperCase()} AND deleted_at IS NULL`;
  if (!item) return null;
  const visible = await visibleItemIds(auth, projectKey, [String(item.id)]);
  return visible.has(String(item.id)) ? item : null;
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const since = url.searchParams.get('since');
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  if (since && Number.isNaN(Date.parse(since))) return json({ error: 'Parameter since harus berupa tanggal ISO.' }, 400);
  try {
    const rows = since
      ? await sql`SELECT id, item_key, legacy_card_id, type, title, description, status, priority, estimate, due_date, visibility, revision, labels, component, service, environment, updated_at FROM flowboard_items WHERE project_key = ${projectKey} AND deleted_at IS NULL AND updated_at > ${since}::timestamptz ORDER BY updated_at`
      : await sql`SELECT id, item_key, legacy_card_id, type, title, description, status, priority, estimate, due_date, visibility, revision, labels, component, service, environment, updated_at FROM flowboard_items WHERE project_key = ${projectKey} AND deleted_at IS NULL ORDER BY updated_at`;
    const visible = await visibleItemIds(authenticated.auth, projectKey, rows.map((row) => String(row.id)));
    return json({
      items: rows.filter((row) => visible.has(String(row.id))).map((row) => ({
        key: row.item_key, cardId: row.legacy_card_id, type: row.type, title: row.title,
        description: row.description, status: row.status, priority: row.priority, estimate: row.estimate,
        dueDate: row.due_date, visibility: row.visibility, revision: Number(row.revision),
        labels: row.labels || [], component: row.component, service: row.service, environment: row.environment,
        updatedAt: row.updated_at,
      })),
      since: since || null,
    });
  } catch (error) {
    if (migrationMissing(error)) return json({ items: [], migrationRequired: true });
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
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 500) : '';
  const type = typeof body.type === 'string' && itemTypes.has(body.type) ? body.type : 'task';
  const priority = typeof body.priority === 'string' && priorities.has(body.priority) ? body.priority : 'medium';
  const visibility = typeof body.visibility === 'string' && visibilities.has(body.visibility) ? body.visibility : 'internal';
  const columnId = typeof body.columnId === 'string' && /^[\w-]{1,100}$/.test(body.columnId) ? body.columnId : 'backlog';
  if (!projectKey || !title) return json({ error: 'Project dan judul item wajib diisi.' }, 400);
  if (!await can(authenticated.auth, projectKey, 'item.create')) return json({ error: 'Anda tidak berhak membuat item.' }, 403);
  if (visibility === 'confidential' && !await can(authenticated.auth, projectKey, 'item.view_confidential')) return json({ error: 'Anda tidak berhak membuat item confidential.' }, 403);
  try {
    const [project] = await sql`SELECT project_key, data, revision FROM flowboard_projects WHERE project_key = ${projectKey}`;
    if (!project) return json({ error: 'Proyek tidak ditemukan.' }, 404);
    const board = normalizeBoardSnapshot(project.data);
    if (!board.columns.some((column) => (column as { id?: unknown }).id === columnId)) {
      return json({ error: 'Kolom tujuan tidak ada di board.' }, 400);
    }
    await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${projectKey}, 1) ON CONFLICT (project_key) DO NOTHING`;
    const [counter] = await sql`UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${projectKey} RETURNING next_number - 1 AS number`;
    const itemKey = `${projection(projectKey)}-${counter.number}`;
    const itemId = randomUUID();
    const cardId = randomUUID();
    const now = new Date().toISOString();
    const card = {
      id: cardId, columnId, title, description: typeof body.description === 'string' ? body.description.slice(0, 20_000) : '',
      epic: typeof body.epic === 'string' ? body.epic.slice(0, 120) : 'General', priority,
      assignee: { name: typeof body.assignee === 'string' ? body.assignee.slice(0, 120) : 'Belum ditugaskan', initials: initials(typeof body.assignee === 'string' ? body.assignee : 'FB') },
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.slice(0, 10) : '', checklist: [], createdAt: now, updatedAt: now, visibility,
    };
    const [item] = await sql`
      INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, estimate, due_date, visibility, labels, component, service, environment, created_by, attributes)
      VALUES (${itemId}, ${projectKey}, ${itemKey}, ${cardId}, ${type}, ${title}, ${card.description}, ${columnId}, ${priority}, ${typeof body.estimate === 'number' ? body.estimate : null}, ${typeof body.dueDate === 'string' ? body.dueDate.slice(0, 10) : null}, ${visibility}, ${Array.isArray(body.labels) ? body.labels.filter((label): label is string => typeof label === 'string').slice(0, 30) : []}, ${typeof body.component === 'string' ? body.component.slice(0, 120) : ''}, ${typeof body.service === 'string' ? body.service.slice(0, 120) : ''}, ${typeof body.environment === 'string' ? body.environment.slice(0, 120) : ''}, ${authenticated.auth.userId}, ${JSON.stringify(card)}::jsonb)
      RETURNING id, item_key, legacy_card_id, type, title, description, status, priority, estimate, due_date, visibility, revision, labels, updated_at
    `;
    const nextBoard = { ...board, cards: [...board.cards, card] };
    const [updated] = await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(nextBoard)}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${projectKey} AND revision = ${project.revision} RETURNING revision`;
    if (!updated) {
      await sql`DELETE FROM flowboard_items WHERE id = ${itemId}`;
      return json({ error: 'Board berubah saat item dibuat. Muat ulang lalu coba lagi.' }, 409);
    }
    await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${itemId}, ${authenticated.auth.userId}, 'item.created', ${JSON.stringify({ itemKey })}::jsonb)`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'item.created', 'item', ${itemId}, ${JSON.stringify({ itemKey })}::jsonb)`;
    return json({ item: { ...item, cardId }, card, revision: updated.revision }, 201);
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Membuat item memerlukan migration 006.' }, 503);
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
  const itemKey = validItemKey(body.itemKey);
  const cardId = typeof body.cardId === 'string' && /^[\w-]{1,100}$/.test(body.cardId) ? body.cardId : null;
  if (!projectKey || (!itemKey && !cardId)) return json({ error: 'Project atau item key/cardId tidak valid.' }, 400);
  try {
    let item = itemKey ? await loadVisibleItem(projectKey, itemKey, authenticated.auth) : null;
    if (!item && cardId) {
      const [byCard] = await sql`SELECT id, item_key, visibility, legacy_card_id FROM flowboard_items WHERE project_key = ${projectKey} AND legacy_card_id = ${cardId} AND deleted_at IS NULL LIMIT 1`;
      if (byCard) {
        const visible = await visibleItemIds(authenticated.auth, projectKey, [String(byCard.id)]);
        if (visible.has(String(byCard.id))) item = byCard;
      }
    }
    if (!item) return json({ error: 'Item tidak ditemukan.' }, 404);
    if (!await can(authenticated.auth, projectKey, 'item.edit', String(item.id))) return json({ error: 'Anda tidak berhak mengubah item.' }, 403);
    const [project] = await sql`SELECT data, revision FROM flowboard_projects WHERE project_key = ${projectKey}`;
    if (!project) return json({ error: 'Proyek tidak ditemukan.' }, 404);
    const board = normalizeBoardSnapshot(project.data);
    const cardIndex = board.cards.findIndex((card) => (card as { id?: unknown }).id === item.legacy_card_id);
    if (cardIndex < 0) return json({ error: 'Kartu board untuk item ini tidak ditemukan.' }, 404);
    const current = board.cards[cardIndex] as unknown as Record<string, unknown>;
    const nextColumn = typeof body.columnId === 'string' && /^[\w-]{1,100}$/.test(body.columnId) ? body.columnId : String(current.columnId || 'backlog');
    const nextTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 500) : String(current.title || '');
    const nextDescription = typeof body.description === 'string' ? body.description.slice(0, 20_000) : String(current.description || '');
    const nextPriority = typeof body.priority === 'string' && priorities.has(body.priority) ? body.priority : String(current.priority || 'medium');
    const nextVisibility = typeof body.visibility === 'string' && visibilities.has(body.visibility) ? body.visibility : String(current.visibility || 'internal');
    const nextStartDate = typeof body.startDate === 'string' ? body.startDate.slice(0, 10) : String(current.startDate || '');
    const nextDueDate = typeof body.dueDate === 'string' ? body.dueDate.slice(0, 10) : String(current.dueDate || '');
    const nextEstimatedHours = typeof body.estimatedHours === 'number' && Number.isFinite(body.estimatedHours) ? Math.max(0, body.estimatedHours) : current.estimatedHours;
    const nextLoggedHours = typeof body.loggedHours === 'number' && Number.isFinite(body.loggedHours) ? Math.max(0, body.loggedHours) : current.loggedHours;
    const nextBlockedBy = Array.isArray(body.blockedBy) ? body.blockedBy.filter((v): v is string => typeof v === 'string').slice(0, 30) : current.blockedBy;

    if (nextVisibility === 'confidential' && !await can(authenticated.auth, projectKey, 'item.view_confidential')) return json({ error: 'Anda tidak berhak menjadikan item confidential.' }, 403);
    const nextCard = {
      ...current,
      columnId: nextColumn,
      title: nextTitle,
      description: nextDescription,
      priority: nextPriority,
      visibility: nextVisibility,
      startDate: nextStartDate,
      dueDate: nextDueDate,
      estimatedHours: nextEstimatedHours,
      loggedHours: nextLoggedHours,
      blockedBy: nextBlockedBy,
      updatedAt: new Date().toISOString(),
    };
    const nextBoard = { ...board, cards: board.cards.map((card, index) => index === cardIndex ? nextCard : card) };
    const [updatedItem] = await sql`
      UPDATE flowboard_items SET
        title = ${nextTitle}, description = ${nextDescription}, status = ${nextColumn}, priority = ${nextPriority}, visibility = ${nextVisibility},
        due_date = flowboard_try_date(${nextDueDate || null}),
        labels = COALESCE(${Array.isArray(body.labels) ? body.labels.filter((label): label is string => typeof label === 'string').slice(0, 30) : null}, labels),
        component = COALESCE(${typeof body.component === 'string' ? body.component.slice(0, 120) : null}, component),
        service = COALESCE(${typeof body.service === 'string' ? body.service.slice(0, 120) : null}, service),
        environment = COALESCE(${typeof body.environment === 'string' ? body.environment.slice(0, 120) : null}, environment),
        attributes = ${JSON.stringify(nextCard)}::jsonb,
        revision = revision + 1, updated_at = now()
      WHERE id = ${item.id}
      RETURNING id, item_key, legacy_card_id, type, title, description, status, priority, estimate, due_date, visibility, revision, labels, updated_at
    `;
    const [updated] = await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(nextBoard)}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${projectKey} AND revision = ${project.revision} RETURNING revision`;
    if (!updated) return json({ error: 'Board berubah saat item diperbarui. Muat ulang lalu coba lagi.' }, 409);
    await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${authenticated.auth.userId}, ${nextColumn !== current.columnId ? 'item.moved' : 'item.updated'}, ${JSON.stringify({ from: current.columnId, to: nextColumn })}::jsonb)`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${projectKey}, 'item.updated', 'item', ${item.id})`;
    if (nextColumn !== current.columnId) {
      await notifyItemEvent({
        itemId: String(item.id), projectKey, kind: 'item.status_changed', actorUserId: authenticated.auth.userId,
        payload: { cardId: item.legacy_card_id, itemKey: String(item.item_key), title: nextTitle, from: current.columnId, to: nextColumn },
      });
    }
    return json({ item: updatedItem, card: nextCard, revision: updated.revision });
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Mengubah item memerlukan migration 006.' }, 503);
    throw error;
  }
}
