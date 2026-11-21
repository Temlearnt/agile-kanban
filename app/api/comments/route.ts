import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';
import { addItemWatcher, notifyUsers } from '../../../lib/notifications';

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: { project?: unknown; cardId?: unknown; itemKey?: unknown; text?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = typeof body.project === 'string' ? body.project : '';
  const cardId = typeof body.cardId === 'string' ? body.cardId : '';
  const itemKey = typeof body.itemKey === 'string' ? body.itemKey : '';
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(project) || (!cardId && !itemKey) || !text || text.length > 3000) return json({ error: 'Proyek, item, atau komentar tidak valid (maksimal 3.000 karakter).' }, 400);
  if (cardId && !/^[\w-]{1,100}$/.test(cardId)) return json({ error: 'Task tidak valid.' }, 400);
  if (itemKey && !/^[A-Za-z0-9]{1,12}-[1-9]\d{0,11}$/.test(itemKey)) return json({ error: 'Item key tidak valid.' }, 400);
  const [item] = itemKey
    ? await sql`SELECT id, legacy_card_id FROM flowboard_items WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey.toUpperCase()} AND deleted_at IS NULL`
    : await sql`SELECT id, legacy_card_id FROM flowboard_items WHERE project_key = ${project} AND legacy_card_id = ${cardId} AND deleted_at IS NULL`;
  if (!item) return json({ error: 'Item tidak ditemukan. Jalankan migration 006 dan sinkronkan board terlebih dahulu.' }, 404);
  if (!await can(authenticated.auth, project, 'item.comment', item.id)) return json({ error: 'Anda tidak memiliki izin berkomentar pada item ini.' }, 403);
  const id = randomUUID();
  const name = authenticated.auth.email.split('@')[0] || 'Pengguna';
  const [comment] = await sql`INSERT INTO flowboard_comments (id, project_key, item_id, author_user_id, author_name, body) VALUES (${id}, ${project}, ${item.id}, ${authenticated.auth.userId}, ${name}, ${text}) RETURNING id, author_user_id, author_name, body, created_at`;
  await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${authenticated.auth.userId}, 'comment.created', ${JSON.stringify({ commentId: id })}::jsonb)`;
  await addItemWatcher(item.id, authenticated.auth.userId);
  const recipients = await sql`SELECT user_id FROM flowboard_item_assignees WHERE item_id = ${item.id} UNION SELECT user_id FROM flowboard_item_watchers WHERE item_id = ${item.id}`;
  const mentionHandles = [...new Set((text.match(/@([a-zA-Z0-9._-]{2,60})/g) || []).map((m) => m.slice(1).toLowerCase()))];
  const mentionedUserIds: string[] = [];
  if (mentionHandles.length > 0) {
    const members = await sql`
      SELECT user_id, LOWER(split_part(email, '@', 1)) AS handle
      FROM flowboard_project_members
      WHERE project_key = ${project} AND user_id IS NOT NULL
    `;
    for (const m of members) {
      if (m.user_id && mentionHandles.includes(String(m.handle))) {
        mentionedUserIds.push(String(m.user_id));
      }
    }
  }
  await notifyUsers({
    userIds: recipients.map((row) => String(row.user_id)),
    projectKey: project,
    itemId: item.id,
    kind: 'item.comment',
    payload: { commentId: id, author: name, itemKey: itemKey || null, cardId: item.legacy_card_id || cardId },
    excludeUserId: authenticated.auth.userId,
  });
  if (mentionedUserIds.length > 0) {
    await notifyUsers({
      userIds: mentionedUserIds,
      projectKey: project,
      itemId: item.id,
      kind: 'item.mention',
      payload: { commentId: id, author: name, itemKey: itemKey || null, cardId: item.legacy_card_id || cardId, snippet: text.slice(0, 120) },
      excludeUserId: authenticated.auth.userId,
    });
  }
  return json({ comment: { id: comment.id, cardId: item.legacy_card_id || cardId, itemKey: itemKey || null, userName: comment.author_name, userRole: 'developer', text: comment.body, createdAt: comment.created_at } }, 201);
}
