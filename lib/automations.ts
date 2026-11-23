import { sql } from './db';
import { normalizeBoardSnapshot } from './board-schema';
import { notifyItemEvent } from './notifications';

export type AutomationTrigger =
  | 'pr_opened'
  | 'pr_merged'
  | 'commit_push'
  | 'bug_critical_created'
  | 'test_run_failed'
  | 'deploy_succeeded'
  | 'deploy_failed'
  | 'incident_opened'
  | 'sla_overdue_check';

export async function runProjectAutomations(input: {
  projectKey: string;
  trigger: AutomationTrigger;
  itemIds?: string[];
  actorUserId?: string | null;
  contextLabel?: string;
}): Promise<{ matchedRules: number; movedCards: number }> {
  if (!sql) return { matchedRules: 0, movedCards: 0 };
  let rules: Array<Record<string, unknown>> = [];
  try {
    rules = await sql`
      SELECT id, name, action_type, target_column_id
      FROM flowboard_automation_rules
      WHERE project_key = ${input.projectKey}
        AND trigger_type = ${input.trigger}
        AND enabled = true
    `;
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === '42P01' || code === '42703') return { matchedRules: 0, movedCards: 0 };
    throw error;
  }

  if (!rules.length) return { matchedRules: 0, movedCards: 0 };

  let movedCards = 0;
  const itemIds = Array.isArray(input.itemIds) ? input.itemIds.filter(Boolean) : [];

  const moveRule = rules.find((r) => r.action_type === 'move_column' && String(r.target_column_id || '').trim());
  const flagRule = rules.find((r) => r.action_type === 'flag_priority_high');

  if ((moveRule || flagRule) && itemIds.length > 0) {
    const itemRows = await sql`
      SELECT id, item_key, legacy_card_id
      FROM flowboard_items
      WHERE project_key = ${input.projectKey} AND id = ANY(${itemIds}) AND deleted_at IS NULL
    `;
    const targetLegacyIds = new Set(
      itemRows.map((row) => String(row.legacy_card_id || '')).filter(Boolean)
    );

    if (targetLegacyIds.size > 0) {
      const [projectRow] = await sql`
        SELECT data, revision FROM flowboard_projects WHERE project_key = ${input.projectKey}
      `;
      if (projectRow) {
        const snapshot = normalizeBoardSnapshot(projectRow.data);
        const validColIds = new Set(
          snapshot.columns
            .map((c) => (c && typeof c === 'object' ? String((c as { id?: unknown }).id || '') : ''))
            .filter(Boolean)
        );
        const targetColId = moveRule ? String(moveRule.target_column_id || '') : '';
        const canMoveCol = Boolean(targetColId && validColIds.has(targetColId));

        let changed = false;
        const nextCards = snapshot.cards.map((raw) => {
          if (!raw || typeof raw !== 'object') return raw;
          const card = raw as unknown as Record<string, unknown>;
          const cid = String(card.id || '');
          if (!targetLegacyIds.has(cid)) return card;

          const updated: Record<string, unknown> = { ...card };
          if (canMoveCol && updated.columnId !== targetColId) {
            updated.columnId = targetColId;
            updated.updatedAt = new Date().toISOString();
            movedCards += 1;
            changed = true;
          }
          if (flagRule && updated.priority !== 'high') {
            updated.priority = 'high';
            updated.updatedAt = new Date().toISOString();
            changed = true;
          }
          return updated;
        });

        if (changed) {
          const nextSnapshot = { ...snapshot, cards: nextCards };
          await sql`
            UPDATE flowboard_projects
            SET data = ${JSON.stringify(nextSnapshot)}::jsonb, revision = revision + 1, updated_at = now()
            WHERE project_key = ${input.projectKey} AND revision = ${projectRow.revision}
          `;
          if (canMoveCol) {
            await sql`
              UPDATE flowboard_items
              SET status = ${targetColId}, revision = revision + 1, updated_at = now()
              WHERE project_key = ${input.projectKey} AND id = ANY(${itemIds}) AND deleted_at IS NULL
            `;
          }
        }
      }
    }

    for (const itemId of itemIds) {
      await notifyItemEvent({
        itemId,
        projectKey: input.projectKey,
        kind: 'automation.triggered',
        actorUserId: input.actorUserId || null,
        payload: {
          trigger: input.trigger,
          context: input.contextLabel || '',
          movedColumn: moveRule ? String(moveRule.target_column_id || '') : null,
        },
      });
    }
  }

  for (const rule of rules) {
    await sql`
      UPDATE flowboard_automation_rules
      SET trigger_count = trigger_count + 1, last_triggered_at = now(), updated_at = now()
      WHERE id = ${String(rule.id)}
    `;
  }

  await sql`
    INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
    VALUES (${input.actorUserId || null}, ${input.projectKey}, 'automation.executed', 'project', ${input.projectKey}, ${JSON.stringify({ trigger: input.trigger, matchedRules: rules.length, movedCards })}::jsonb)
  `;

  return { matchedRules: rules.length, movedCards };
}
