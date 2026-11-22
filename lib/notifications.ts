import { sql } from './db';
import { dispatchOutboundNotification } from './outbound-notifications';

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

export type NotificationInput = {
  userIds: string[];
  projectKey: string;
  itemId?: string | null;
  kind: string;
  payload?: Record<string, unknown>;
  excludeUserId?: string | null;
};

/** Insert in-app notifications while respecting per-user, per-project preferences, and dispatch configured outbound channels. */
export async function notifyUsers(input: NotificationInput) {
  if (!sql) return;
  const recipients = [...new Set(input.userIds.filter(Boolean))].filter((id) => id !== input.excludeUserId);
  try {
    if (recipients.length) {
      await sql`
        INSERT INTO flowboard_notifications (user_id, project_key, item_id, kind, payload)
        SELECT recipient, ${input.projectKey}, ${input.itemId || null}, ${input.kind}, ${JSON.stringify(input.payload || {})}::jsonb
        FROM unnest(${recipients}::text[]) AS recipient
        WHERE NOT EXISTS (
          SELECT 1 FROM flowboard_notification_prefs pref
          WHERE pref.user_id = recipient
            AND pref.project_key = ${input.projectKey}
            AND pref.kind = ${input.kind}
            AND pref.enabled = false
        )
      `;
    }

    let recipientEmails: string[] = [];
    if (recipients.length && (input.kind === 'item.mention' || input.kind === 'bug.created')) {
      const emailRows = await sql`
        SELECT DISTINCT email FROM flowboard_project_members
        WHERE project_key = ${input.projectKey} AND user_id = ANY(${recipients}) AND email <> ''
      `.catch(() => []);
      recipientEmails = emailRows.map((r) => String(r.email));
    }

    void dispatchOutboundNotification({
      projectKey: input.projectKey,
      kind: input.kind,
      payload: input.payload,
      recipientEmails,
    }).catch(() => undefined);
  } catch (error) {
    if (!migrationMissing(error)) throw error;
  }
}

/** Assignees and watchers are the default recipients for item-level events. */
export async function itemRecipientIds(itemId: string) {
  if (!sql) return [];
  try {
    const rows = await sql`
      SELECT user_id FROM flowboard_item_assignees WHERE item_id = ${itemId}
      UNION
      SELECT user_id FROM flowboard_item_watchers WHERE item_id = ${itemId}
    `;
    return rows.map((row) => String(row.user_id));
  } catch (error) {
    if (!migrationMissing(error)) throw error;
    return [];
  }
}

export async function addItemWatcher(itemId: string, userId: string) {
  if (!sql || !userId) return;
  try {
    await sql`INSERT INTO flowboard_item_watchers (item_id, user_id) VALUES (${itemId}, ${userId}) ON CONFLICT DO NOTHING`;
  } catch (error) {
    if (!migrationMissing(error)) throw error;
  }
}

export async function notifyItemEvent(input: {
  itemId: string;
  projectKey: string;
  kind: string;
  payload?: Record<string, unknown>;
  actorUserId?: string | null;
  extraUserIds?: string[];
}) {
  const recipients = [...(await itemRecipientIds(input.itemId)), ...(input.extraUserIds || [])];
  await notifyUsers({
    userIds: recipients,
    projectKey: input.projectKey,
    itemId: input.itemId,
    kind: input.kind,
    payload: input.payload,
    excludeUserId: input.actorUserId,
  });
}
