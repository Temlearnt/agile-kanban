import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { normalizeBoardSnapshot } from '../../../lib/board-schema';
import { getAccountRole } from '../../../lib/account-role';
import { filterBoardSnapshot } from '../../../lib/board-access';
import { can } from '../../../lib/permissions';
import { hasCardRevisionConflict, mergeChangedCards } from '../../../lib/board-merge.mjs';
import { notifyItemEvent } from '../../../lib/notifications';
import { evaluateWorkflowGateFailures } from '../../../lib/workflow-gates.mjs';

type Snapshot = { schemaVersion?: number; columns: unknown[]; cards: unknown[]; history: unknown[]; comments: unknown[] };
type Release = { major: number; minor: number; patch: number; revision: number };

function completedCardIds(snapshot: Partial<Snapshot> | null | undefined) {
  const columns = Array.isArray(snapshot?.columns) ? snapshot.columns : [];
  const doneColumnIds = new Set(columns.flatMap((column) => {
    if (!column || typeof column !== 'object') return [];
    const item = column as { id?: unknown; name?: unknown };
    const id = typeof item.id === 'string' ? item.id : '';
    const name = typeof item.name === 'string' ? item.name : '';
    return /done|complete|selesai/i.test(`${id} ${name}`) && id ? [id] : [];
  }));
  const cards = Array.isArray(snapshot?.cards) ? snapshot.cards : [];
  return new Set(cards.flatMap((card) => {
    if (!card || typeof card !== 'object') return [];
    const item = card as { id?: unknown; columnId?: unknown; archived?: unknown };
    if (item.archived) return [];
    return typeof item.id === 'string' && typeof item.columnId === 'string' && doneColumnIds.has(item.columnId) ? [item.id] : [];
  }));
}

function releaseAfterCompletions(current: Release, count: number): Release {
  if (count <= 0) return current;
  let { major, minor, patch } = current;
  let remaining = count;
  if (current.revision === 0) {
    major = 1; minor = 0; patch = 0;
    remaining -= 1;
  }
  patch += remaining;
  minor += Math.floor(patch / 100);
  patch %= 100;
  major += Math.floor(minor / 100);
  minor %= 100;
  return { major, minor, patch, revision: current.revision + count };
}

const releaseFromRow = (row: Record<string, unknown>): Release => ({
  major: Number(row.release_major),
  minor: Number(row.release_minor),
  patch: Number(row.release_patch),
  revision: Number(row.release_revision),
});
const projectKey = (request: Request) => {
  const key = new URL(request.url).searchParams.get('project') || 'default';
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(key) ? key : null;
};

async function notifyStatusChanges(key: string, before: Snapshot, after: Snapshot, actorUserId: string) {
  if (!sql) return;
  const beforeById = new Map(before.cards.flatMap((card) => {
    if (!card || typeof card !== 'object') return [];
    const value = card as { id?: unknown; columnId?: unknown };
    return typeof value.id === 'string' ? [[value.id, typeof value.columnId === 'string' ? value.columnId : ''] as const] : [];
  }));
  const changed = after.cards.flatMap((card) => {
    if (!card || typeof card !== 'object') return [];
    const value = card as { id?: unknown; columnId?: unknown; title?: unknown };
    if (typeof value.id !== 'string' || typeof value.columnId !== 'string') return [];
    const previous = beforeById.get(value.id);
    return previous !== undefined && previous !== value.columnId
      ? [{ id: value.id, from: previous, to: value.columnId, title: typeof value.title === 'string' ? value.title : '' }]
      : [];
  });
  if (!changed.length) return;
  const items = await sql`SELECT id, legacy_card_id FROM flowboard_items WHERE project_key = ${key} AND legacy_card_id = ANY(${changed.map((card) => card.id)}) AND deleted_at IS NULL`;
  const itemByCard = new Map(items.map((item) => [String(item.legacy_card_id), String(item.id)]));
  for (const card of changed) {
    const itemId = itemByCard.get(card.id);
    if (!itemId) continue;
    await notifyItemEvent({
      itemId, projectKey: key, kind: 'item.status_changed', actorUserId,
      payload: { cardId: card.id, title: card.title, from: card.from, to: card.to },
    });
  }
}

async function syncSnapshotItems(key: string, snapshot: Snapshot) {
  if (!sql) return;
  await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${key}, 1) ON CONFLICT (project_key) DO NOTHING`;
  for (const value of snapshot.cards) {
    if (!value || typeof value !== 'object') continue;
    const card = value as Record<string, unknown>;
    const legacyId = typeof card.id === 'string' ? card.id : '';
    if (!/^[\w-]{1,100}$/.test(legacyId)) continue;
    const title = typeof card.title === 'string' ? card.title.slice(0, 500) : 'Untitled task';
    const description = typeof card.description === 'string' ? card.description : '';
    const status = typeof card.columnId === 'string' ? card.columnId : 'backlog';
    const priority =
      card.priority === 'urgent'
        ? 'critical'
        : card.priority === 'low' || card.priority === 'medium' || card.priority === 'high'
          ? card.priority
          : 'low';
    const itemType =
      card.workType === 'feature'
        ? 'story'
        : card.workType === 'bug'
          ? 'bug'
          : 'task';
    const visibility = card.visibility === 'shared' || card.visibility === 'confidential' ? card.visibility : 'internal';
    const startDate = typeof card.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(card.startDate) ? card.startDate : null;
    const dueDate = typeof card.dueDate === 'string' ? card.dueDate : null;
    const blockedByKeys = Array.isArray(card.blockedBy) ? card.blockedBy.filter((v): v is string => typeof v === 'string').slice(0, 30) : [];
    const estimatedHours = typeof card.estimatedHours === 'number' && Number.isFinite(card.estimatedHours) ? card.estimatedHours : null;
    const loggedHours = typeof card.loggedHours === 'number' && Number.isFinite(card.loggedHours) ? Math.max(0, card.loggedHours) : 0;
    try {
      await sql`WITH existing AS (
        SELECT id, item_key FROM flowboard_items WHERE project_key = ${key} AND legacy_card_id = ${legacyId}
      ), allocated AS (
        UPDATE flowboard_item_counters SET next_number = next_number + 1
        WHERE project_key = ${key} AND NOT EXISTS (SELECT 1 FROM existing)
        RETURNING next_number - 1 AS item_number
      )
      INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, due_date, start_date, blocked_by_keys, estimated_hours, logged_hours, visibility, attributes)
      SELECT COALESCE(existing.id, md5(${key} || ':' || ${legacyId})), ${key},
        COALESCE(existing.item_key, upper(COALESCE(NULLIF(left(regexp_replace(${key}, '[^a-zA-Z0-9]', '', 'g'), 3), ''), 'FB')) || '-' || allocated.item_number),
        ${legacyId}, ${itemType}, ${title}, ${description}, ${status}, ${priority}, flowboard_try_date(${dueDate}), flowboard_try_date(${startDate}), ${blockedByKeys}, ${estimatedHours}, ${loggedHours}, ${visibility}, ${JSON.stringify(card)}::jsonb
      FROM flowboard_projects project LEFT JOIN existing ON true LEFT JOIN allocated ON true
      WHERE project.project_key = ${key}
      ON CONFLICT (project_key, legacy_card_id) DO UPDATE SET
        type = EXCLUDED.type, title = EXCLUDED.title, description = EXCLUDED.description, status = EXCLUDED.status,
        priority = EXCLUDED.priority, due_date = EXCLUDED.due_date, start_date = EXCLUDED.start_date,
        blocked_by_keys = EXCLUDED.blocked_by_keys, estimated_hours = EXCLUDED.estimated_hours, logged_hours = EXCLUDED.logged_hours,
        visibility = EXCLUDED.visibility, attributes = EXCLUDED.attributes,
        revision = flowboard_items.revision + CASE WHEN (flowboard_items.type, flowboard_items.title, flowboard_items.description, flowboard_items.status, flowboard_items.priority, flowboard_items.due_date, flowboard_items.visibility, flowboard_items.attributes) IS DISTINCT FROM (EXCLUDED.type, EXCLUDED.title, EXCLUDED.description, EXCLUDED.status, EXCLUDED.priority, EXCLUDED.due_date, EXCLUDED.visibility, EXCLUDED.attributes) THEN 1 ELSE 0 END,
        updated_at = CASE WHEN (flowboard_items.type, flowboard_items.title, flowboard_items.description, flowboard_items.status, flowboard_items.priority, flowboard_items.due_date, flowboard_items.visibility, flowboard_items.attributes) IS DISTINCT FROM (EXCLUDED.type, EXCLUDED.title, EXCLUDED.description, EXCLUDED.status, EXCLUDED.priority, EXCLUDED.due_date, EXCLUDED.visibility, EXCLUDED.attributes) THEN now() ELSE flowboard_items.updated_at END`;
    } catch (error) {
      if ((error as { code?: string })?.code !== '42703') throw error;
      await sql`WITH existing AS (
        SELECT id, item_key FROM flowboard_items WHERE project_key = ${key} AND legacy_card_id = ${legacyId}
      ), allocated AS (
        UPDATE flowboard_item_counters SET next_number = next_number + 1
        WHERE project_key = ${key} AND NOT EXISTS (SELECT 1 FROM existing)
        RETURNING next_number - 1 AS item_number
      )
      INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, due_date, visibility, attributes)
      SELECT COALESCE(existing.id, md5(${key} || ':' || ${legacyId})), ${key},
        COALESCE(existing.item_key, upper(COALESCE(NULLIF(left(regexp_replace(${key}, '[^a-zA-Z0-9]', '', 'g'), 3), ''), 'FB')) || '-' || allocated.item_number),
        ${legacyId}, ${itemType}, ${title}, ${description}, ${status}, ${priority}, flowboard_try_date(${dueDate}), ${visibility}, ${JSON.stringify(card)}::jsonb
      FROM flowboard_projects project LEFT JOIN existing ON true LEFT JOIN allocated ON true
      WHERE project.project_key = ${key}
      ON CONFLICT (project_key, legacy_card_id) DO UPDATE SET
        type = EXCLUDED.type, title = EXCLUDED.title, description = EXCLUDED.description, status = EXCLUDED.status,
        priority = EXCLUDED.priority, due_date = EXCLUDED.due_date, visibility = EXCLUDED.visibility,
        attributes = EXCLUDED.attributes,
        revision = flowboard_items.revision + CASE WHEN (flowboard_items.type, flowboard_items.title, flowboard_items.description, flowboard_items.status, flowboard_items.priority, flowboard_items.due_date, flowboard_items.visibility, flowboard_items.attributes) IS DISTINCT FROM (EXCLUDED.type, EXCLUDED.title, EXCLUDED.description, EXCLUDED.status, EXCLUDED.priority, EXCLUDED.due_date, EXCLUDED.visibility, EXCLUDED.attributes) THEN 1 ELSE 0 END,
        updated_at = CASE WHEN (flowboard_items.type, flowboard_items.title, flowboard_items.description, flowboard_items.status, flowboard_items.priority, flowboard_items.due_date, flowboard_items.visibility, flowboard_items.attributes) IS DISTINCT FROM (EXCLUDED.type, EXCLUDED.title, EXCLUDED.description, EXCLUDED.status, EXCLUDED.priority, EXCLUDED.due_date, EXCLUDED.visibility, EXCLUDED.attributes) THEN now() ELSE flowboard_items.updated_at END`;
    }
  }
}

export async function GET(request: Request) {
  const key = projectKey(request);
  if (!key) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole(result.auth); } catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503); }
  const [project] = await sql`SELECT owner_id, project_key, name, data, revision, release_major, release_minor, release_patch, release_revision, updated_at FROM flowboard_projects WHERE project_key = ${key}`;
  if (!project) return json({ project: null });
  const [member] = accountRole === 'superadmin' || project.owner_id === result.auth.userId ? [] : await sql`SELECT role FROM flowboard_project_members WHERE owner_id = ${project.owner_id} AND project_key = ${key} AND (user_id = ${result.auth.userId} OR LOWER(email) = LOWER(${result.auth.email}))`;
  if (accountRole !== 'superadmin' && project.owner_id !== result.auth.userId && !member) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  const projectRole = accountRole === 'superadmin' ? 'superadmin' : project.owner_id === result.auth.userId ? 'admin' : member?.role || 'viewer';
  if (accountRole === 'superadmin' && project.owner_id !== result.auth.userId) {
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, metadata) VALUES (${result.auth.userId}, ${key}, 'project.board_read', 'project', '{}'::jsonb)`;
  }
  if (request.headers.get('x-flowboard-client') === 'cli') await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, metadata) VALUES (${result.auth.userId}, ${key}, 'cli.pull', 'project', '{}'::jsonb)`;
  const data = await filterBoardSnapshot(normalizeBoardSnapshot(project.data), key, result.auth);
  try {
    const comments = await sql`SELECT comment.id, item.legacy_card_id AS card_id, comment.author_user_id, comment.author_name, comment.body, comment.created_at
      FROM flowboard_comments comment JOIN flowboard_items item ON item.id = comment.item_id
      WHERE comment.project_key = ${key} ORDER BY comment.created_at`;
    const visibleCardIds = new Set((data.cards as Array<{ id?: unknown }>).flatMap((card) => typeof card.id === 'string' ? [card.id] : []));
    data.comments = comments.filter((comment) => visibleCardIds.has(comment.card_id)).map((comment) => ({
      id: comment.id, cardId: comment.card_id, userName: comment.author_name,
      userRole: comment.author_user_id === project.owner_id ? 'admin' : 'developer', text: comment.body, createdAt: comment.created_at,
    }));
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== '42P01' && code !== '42703') throw error;
  }
  let itemRevisions: Record<string, number> = {};
  try {
    const revisions = await sql`SELECT legacy_card_id, revision FROM flowboard_items WHERE project_key = ${key} AND deleted_at IS NULL`;
    const visible = new Set((data.cards as Array<{ id?: unknown }>).flatMap((card) => typeof card.id === 'string' ? [card.id] : []));
    itemRevisions = Object.fromEntries(revisions.filter((item) => typeof item.legacy_card_id === 'string' && visible.has(item.legacy_card_id)).map((item) => [item.legacy_card_id, Number(item.revision)]));
  } catch (error) { const code = (error as { code?: string }).code; if (code !== '42P01' && code !== '42703') throw error; }
  return json({ project: { ...project, data, role: projectRole, itemRevisions } });
}

export async function PUT(request: Request) {
  const key = projectKey(request);
  if (!key) return json({ error: 'Project key tidak valid.' }, 400);
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let accountRole: Awaited<ReturnType<typeof getAccountRole>>;
  try { accountRole = await getAccountRole(result.auth); } catch { return json({ error: 'Role akun belum tersedia. Jalankan migrations/003_account_roles.sql.' }, 503); }
  if (Number(request.headers.get('content-length') || 0) > 1_000_000) return json({ error: 'Snapshot melebihi batas 1 MB.' }, 413);
  let body: { data?: Snapshot; expectedRevision?: number; name?: string; changedCardIds?: string[]; baseItemRevisions?: Record<string, number> };
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON yang valid.' }, 400); }
  const snapshot = body?.data;
  const revision = body?.expectedRevision;
  const expectedRevision = revision as number;
  if (!snapshot || !Array.isArray(snapshot.columns) || !Array.isArray(snapshot.cards) || !Number.isSafeInteger(revision) || (revision as number) < 0) return json({ error: 'Format snapshot atau revision tidak valid.' }, 400);
  const [current] = await sql`SELECT owner_id, revision, data, release_major, release_minor, release_patch, release_revision FROM flowboard_projects WHERE project_key = ${key}`;
  if ((revision !== 0 && !current) || (revision === 0 && current)) return json({ error: current ? 'Board sudah ada. Muat ulang halaman.' : 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, current ? 409 : 404);
  if (current && current.owner_id !== result.auth.userId && !await can(result.auth, key, 'item.edit')) return json({ error: 'Akses proyek ini tidak mengizinkan perubahan item.' }, 403);
  if (current?.owner_id !== result.auth.userId && accountRole === 'superadmin') {
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, metadata) VALUES (${result.auth.userId}, ${key}, 'project.board_write', 'project', '{}'::jsonb)`;
  }
  if (request.headers.get('x-flowboard-client') === 'cli') await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, metadata) VALUES (${result.auth.userId}, ${key}, 'cli.push', 'project', '{}'::jsonb)`;
  let normalizedSnapshot = normalizeBoardSnapshot(snapshot);
  let writeRevision = expectedRevision;
  if (current) {
    const currentBoard = normalizeBoardSnapshot(current.data);
    if (Number(revision) !== Number(current.revision)) {
      const changedIds = Array.isArray(body.changedCardIds) ? [...new Set(body.changedCardIds.filter((id) => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)))] : [];
      if (!changedIds.length || !body.baseItemRevisions || typeof body.baseItemRevisions !== 'object' || Array.isArray(body.baseItemRevisions)) {
        return json({ error: 'Konflik revision. Perubahan board lain tersimpan; tinjau perbedaan sebelum menyimpan.', serverData: currentBoard, serverRevision: Number(current.revision) }, 409);
      }
      const itemRows = await sql`SELECT legacy_card_id, revision FROM flowboard_items WHERE project_key = ${key} AND legacy_card_id = ANY(${changedIds}) AND deleted_at IS NULL`;
      const itemRevisionByCard = new Map(itemRows.map((item) => [item.legacy_card_id as string, Number(item.revision)]));
      const currentCardIds = new Set(currentBoard.cards.flatMap((card) => typeof (card as { id?: unknown }).id === 'string' ? [(card as { id: string }).id] : []));
      if (hasCardRevisionConflict(changedIds, body.baseItemRevisions, itemRevisionByCard, currentCardIds)) {
        return json({ error: `Konflik pada item ${changedIds.join(', ')}. Gunakan resolver konflik untuk memilih versi lokal atau server.`, serverData: currentBoard, serverRevision: Number(current.revision), conflictCardIds: changedIds }, 409);
      }
      normalizedSnapshot = mergeChangedCards(currentBoard, normalizedSnapshot, changedIds);
      writeRevision = Number(current.revision);
    }
    const visibleCurrent = await filterBoardSnapshot(currentBoard, key, result.auth);
    const visibleIds = new Set(visibleCurrent.cards.flatMap((card) => {
      const id = card && typeof card === 'object' ? (card as { id?: unknown }).id : null;
      return typeof id === 'string' ? [id] : [];
    }));
    const incomingVisible = [];
    for (const card of normalizedSnapshot.cards) {
      const id = card && typeof card === 'object' ? (card as { id?: unknown }).id : null;
      const isNewCard = typeof id === 'string' && !currentBoard.cards.some((existing) => (existing as { id?: unknown }).id === id);
      if (typeof id !== 'string' || visibleIds.has(id) || isNewCard) {
        if (card && typeof card === 'object' && (card as { visibility?: unknown }).visibility === 'confidential'
          && !await can(result.auth, key, 'item.view_confidential')) return json({ error: 'Anda tidak dapat mengatur item sebagai confidential.' }, 403);
        incomingVisible.push(card);
      }
    }
    const writableIds = new Set([...visibleIds, ...incomingVisible.flatMap((card) => {
      const id = card && typeof card === 'object' ? (card as { id?: unknown }).id : null;
      return typeof id === 'string' ? [id] : [];
    })]);
    const hiddenIds = new Set(currentBoard.cards.flatMap((card) => {
      const id = card && typeof card === 'object' ? (card as { id?: unknown }).id : null;
      return typeof id === 'string' && !visibleIds.has(id) ? [id] : [];
    }));
    normalizedSnapshot = {
      ...normalizedSnapshot,
      cards: [...incomingVisible, ...currentBoard.cards.filter((card) => hiddenIds.has(String((card as { id?: unknown }).id || '')))],
      comments: [...normalizedSnapshot.comments.filter((entry) => writableIds.has(String((entry as { cardId?: unknown }).cardId || ''))), ...currentBoard.comments.filter((entry) => hiddenIds.has(String((entry as { cardId?: unknown }).cardId || '')))],
      history: [...normalizedSnapshot.history.filter((entry) => writableIds.has(String((entry as { cardId?: unknown }).cardId || ''))), ...currentBoard.history.filter((entry) => hiddenIds.has(String((entry as { cardId?: unknown }).cardId || '')))],
    };

    // Enforce server-side workflow quality/design gates (require_qa_pass / require_design_approved)
    const prevColByCardId = new Map(
      currentBoard.cards.flatMap((card) => {
        if (!card || typeof card !== 'object') return [];
        const c = card as { id?: unknown; columnId?: unknown };
        return typeof c.id === 'string' && typeof c.columnId === 'string' ? [[c.id, c.columnId] as const] : [];
      })
    );
    const colNameById = new Map(
      normalizedSnapshot.columns.flatMap((col) => {
        if (!col || typeof col !== 'object') return [];
        const column = col as { id?: unknown; name?: unknown };
        return typeof column.id === 'string' && typeof column.name === 'string' ? [[column.id, column.name] as const] : [];
      })
    );
    const movedCards = normalizedSnapshot.cards.flatMap((card) => {
      if (!card || typeof card !== 'object') return [];
      const c = card as { id?: unknown; columnId?: unknown; title?: unknown };
      if (typeof c.id !== 'string' || typeof c.columnId !== 'string') return [];
      const fromCol = prevColByCardId.get(c.id);
      if (!fromCol || fromCol === c.columnId) return [];
      return [
        {
          id: c.id,
          title: typeof c.title === 'string' ? c.title : c.id,
          fromColumnId: fromCol,
          toColumnId: c.columnId,
          targetColumnName: colNameById.get(c.columnId) || c.columnId,
        },
      ];
    });

    if (movedCards.length > 0) {
      let workflowStates: Array<{
        state_key?: string;
        label?: string;
        require_qa_pass?: boolean;
        require_design_approved?: boolean;
      }> = [];
      try {
        const stateRows = await sql`
          SELECT state_key, label, require_qa_pass, require_design_approved
          FROM flowboard_workflow_states
          WHERE project_key = ${key}
        `;
        workflowStates = stateRows as typeof workflowStates;
      } catch (error) {
        const code = (error as { code?: string })?.code;
        if (code !== '42P01' && code !== '42703') throw error;
      }

      const hasWorkflowGates = workflowStates.some((s) => s.require_qa_pass || s.require_design_approved);
      const bugsByCardId: Record<string, Array<{ status?: unknown }>> = {};
      const designsByCardId: Record<string, Array<{ review_status?: unknown }>> = {};

      if (hasWorkflowGates) {
        const movedIds = movedCards.map((c) => c.id);
        try {
          const bugRows = await sql`
            SELECT item.legacy_card_id AS card_id, bug.status
            FROM flowboard_item_bugs bug
            JOIN flowboard_items item ON item.id = bug.item_id
            WHERE item.project_key = ${key}
              AND item.legacy_card_id = ANY(${movedIds})
              AND item.deleted_at IS NULL
              AND bug.deleted_at IS NULL
          `;
          for (const row of bugRows) {
            const cid = String(row.card_id || '');
            if (cid) (bugsByCardId[cid] ||= []).push({ status: row.status });
          }
        } catch (error) {
          const code = (error as { code?: string })?.code;
          if (code !== '42P01' && code !== '42703') throw error;
        }

        try {
          const designRows = await sql`
            SELECT item.legacy_card_id AS card_id, link.review_status
            FROM flowboard_design_links link
            JOIN flowboard_items item ON item.id = link.item_id
            WHERE item.project_key = ${key}
              AND item.legacy_card_id = ANY(${movedIds})
              AND item.deleted_at IS NULL
              AND link.deleted_at IS NULL
          `;
          for (const row of designRows) {
            const cid = String(row.card_id || '');
            if (cid) (designsByCardId[cid] ||= []).push({ review_status: row.review_status });
          }
        } catch (error) {
          const code = (error as { code?: string })?.code;
          if (code !== '42P01' && code !== '42703') throw error;
        }
      }

      const gateResult = evaluateWorkflowGateFailures({
        workflowStates,
        bugsByCardId,
        designsByCardId,
        movedCards,
        allCards: normalizedSnapshot.cards as Array<{ id: string; title?: string; columnId?: string; blockedBy?: string[]; deletedAt?: string; archived?: boolean; checklist?: Array<{ completed?: boolean }> }>,
        columns: normalizedSnapshot.columns as Array<{ id: string; name?: string }>,
        enforceBlockers: true,
      });
      if (gateResult.blocked) {
        const first = gateResult.failures[0];
        return json(
          {
            error: `Transisi ke "${first.columnLabel}" ditolak gate alur kerja (${first.cardTitle}): ${first.reason}`,
            code: 'WORKFLOW_GATE_BLOCKED',
            gateFailures: gateResult.failures,
          },
          422
        );
      }
    }
  }
    if (revision === 0) {
    try {
      const completedCount = completedCardIds(normalizedSnapshot).size;
      const release = releaseAfterCompletions({ major: 1, minor: 0, patch: 0, revision: 0 }, completedCount);
      const [created] = await sql`INSERT INTO flowboard_projects (owner_id, project_key, name, data, release_major, release_minor, release_patch, release_revision) VALUES (${result.auth.userId}, ${key}, ${typeof body.name === 'string' ? body.name.slice(0, 120) : 'Proyek baru'}, ${JSON.stringify(normalizedSnapshot)}::jsonb, ${release.major}, ${release.minor}, ${release.patch}, ${release.revision}) RETURNING revision, release_major, release_minor, release_patch, release_revision`;
      await syncSnapshotItems(key, normalizedSnapshot);
      return json({ revision: created.revision, release: releaseFromRow(created), releasesCreated: completedCount }, 201);
    } catch (error) { if ((error as { code?: string }).code === '23505') return json({ error: 'Board sudah dibuat di sesi lain. Muat ulang halaman.' }, 409); throw error; }
  }
  const previousDoneIds = completedCardIds(current.data as Partial<Snapshot> | null);
  const nextDoneIds = completedCardIds(normalizedSnapshot);
  const completedCount = [...nextDoneIds].filter((id) => !previousDoneIds.has(id)).length;
  const release = releaseAfterCompletions(releaseFromRow(current), completedCount);
  const updated = await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(normalizedSnapshot)}::jsonb, revision = revision + 1, release_major = ${release.major}, release_minor = ${release.minor}, release_patch = ${release.patch}, release_revision = ${release.revision}, updated_at = NOW() WHERE project_key = ${key} AND revision = ${writeRevision} RETURNING revision, release_major, release_minor, release_patch, release_revision`;
  if (!updated[0]) return json({ error: 'Konflik revision. Muat ulang board untuk mengambil perubahan terbaru.' }, 409);
  await syncSnapshotItems(key, normalizedSnapshot);
  if (current) await notifyStatusChanges(key, normalizeBoardSnapshot(current.data), normalizedSnapshot as Snapshot, result.auth.userId);
  const itemRevisions = await sql`SELECT legacy_card_id, revision FROM flowboard_items WHERE project_key = ${key} AND deleted_at IS NULL`;
  const data = await filterBoardSnapshot(normalizedSnapshot, key, result.auth);
  const visibleCardIds = new Set((data.cards as Array<{ id?: unknown }>).flatMap((card) => typeof card.id === 'string' ? [card.id] : []));
  return json({ revision: updated[0].revision, release: releaseFromRow(updated[0]), releasesCreated: completedCount, itemRevisions: Object.fromEntries(itemRevisions.filter((item) => typeof item.legacy_card_id === 'string' && visibleCardIds.has(item.legacy_card_id)).map((item) => [item.legacy_card_id, Number(item.revision)])), data });
}
