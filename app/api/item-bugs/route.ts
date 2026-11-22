import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { matchesImageSignature } from '../../../lib/file-signature';
import { addItemWatcher, notifyItemEvent } from '../../../lib/notifications';
import { canVerifyBug, isBugStatusTransitionAllowed } from '../../../lib/bug-policy.mjs';
import { runProjectAutomations } from '../../../lib/automations';

const validProjectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const validCardId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,100}$/.test(value) ? value : null;
const severities = new Set(['low', 'medium', 'high', 'critical']);

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

function migrationResponse() {
  return json({
    error: 'Fitur bug terstruktur memerlukan migration 007. Jalankan migrations/007_phase1_completion.sql lalu coba lagi.',
    code: 'PHASE1_COMPLETION_MIGRATION_REQUIRED',
    migration: 'migrations/007_phase1_completion.sql',
  }, 503);
}

async function itemForCard(projectKey: string, cardId: string) {
  const [item] = await sql!`SELECT id, visibility FROM flowboard_items WHERE project_key = ${projectKey} AND legacy_card_id = ${cardId} AND deleted_at IS NULL`;
  return item as { id: string; visibility: string } | undefined;
}

async function visibilityPermission(item: { id: string; visibility: string }) {
  return item.visibility === 'confidential' ? 'item.view_confidential' as const
    : item.visibility === 'shared' ? 'item.view_shared' as const
      : 'item.view_internal' as const;
}

async function separateVerifierRequired(projectKey: string) {
  try {
    const [settings] = await sql!`SELECT require_separate_bug_verifier FROM flowboard_project_settings WHERE project_key = ${projectKey}`;
    return settings ? settings.require_separate_bug_verifier !== false : true;
  } catch (error) {
    if (!migrationMissing(error)) throw error;
    return true;
  }
}

async function loadBugs(projectKey: string, itemIds: string[]) {
  if (!itemIds.length) return { rows: [] as Record<string, unknown>[], messages: [] as Record<string, unknown>[] };
  const rows = await sql!`
    SELECT bug.id, bug.item_id, item.legacy_card_id AS card_id, item.visibility,
      bug.title, bug.description, bug.severity, bug.reproduction_steps, bug.expected_result,
      bug.actual_result, bug.environment, bug.app_version,
      CASE WHEN bug.image_data IS NULL THEN NULL ELSE 'data:' || bug.image_mime || ';base64,' || encode(bug.image_data, 'base64') END AS image_data_url,
      bug.reporter_user_id, bug.reporter_email, bug.status, bug.fix_description,
      bug.fixed_by_user_id, bug.fixed_by_email, bug.fixed_at,
      bug.verified_by_user_id, bug.verified_by_email, bug.verified_at,
      bug.created_at, bug.updated_at
    FROM flowboard_item_bugs bug
    JOIN flowboard_items item ON item.id = bug.item_id
    WHERE item.project_key = ${projectKey} AND bug.item_id = ANY(${itemIds}) AND item.deleted_at IS NULL
    ORDER BY bug.created_at DESC
  `;
  const bugIds = rows.map((row) => String(row.id));
  const messages = bugIds.length
    ? await sql!`SELECT id, bug_id, user_id, user_email, message, created_at FROM flowboard_item_bug_messages WHERE bug_id = ANY(${bugIds}) ORDER BY created_at`
    : [];
  return { rows, messages };
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const cardId = url.searchParams.get('cardId');
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  try {
    let itemIds: string[] = [];
    if (cardId) {
      const item = await itemForCard(projectKey, validCardId(cardId) || '');
      if (!item || !await can(authenticated.auth, projectKey, await visibilityPermission(item), item.id)) return json({ bugs: [] });
      itemIds = [item.id];
    } else {
      const items = await sql`SELECT id FROM flowboard_items WHERE project_key = ${projectKey} AND deleted_at IS NULL`;
      const visible = await visibleItemIds(authenticated.auth, projectKey, items.map((item) => String(item.id)));
      itemIds = [...visible];
    }
    const { rows, messages } = await loadBugs(projectKey, itemIds);
    const requireSeparateVerifier = await separateVerifierRequired(projectKey);
    const verifyByItem = new Map<string, boolean>();
    const bugs = [];
    for (const row of rows) {
      const itemId = String(row.item_id);
      if (!verifyByItem.has(itemId)) verifyByItem.set(itemId, await can(authenticated.auth, projectKey, 'bug.verify', itemId));
      const canVerifyPermission = verifyByItem.get(itemId) === true;
      bugs.push({
        id: row.id, itemId, cardId: row.card_id,
        title: row.title || '', description: row.description, severity: row.severity,
        reproductionSteps: row.reproduction_steps, expectedResult: row.expected_result,
        actualResult: row.actual_result, environment: row.environment, appVersion: row.app_version,
        imageDataUrl: row.image_data_url, reporterEmail: row.reporter_email, reporterUserId: row.reporter_user_id,
        status: row.status, fixDescription: row.fix_description, fixedByEmail: row.fixed_by_email,
        fixedAt: row.fixed_at, verifiedByEmail: row.verified_by_email, verifiedAt: row.verified_at,
        canVerify: canVerifyBug({
          status: String(row.status),
          hasPermission: canVerifyPermission,
          fixedByUserId: row.fixed_by_user_id ? String(row.fixed_by_user_id) : null,
          actorUserId: authenticated.auth.userId,
          requireSeparateVerifier,
        }),
        messages: messages.filter((message) => message.bug_id === row.id).map((message: Record<string, unknown>) => ({
          id: Number(message.id), userId: message.user_id, userEmail: message.user_email,
          message: message.message, createdAt: message.created_at,
        })),
        createdAt: row.created_at, updatedAt: row.updated_at,
      });
    }
    return json({ bugs, settings: { requireSeparateVerifier } });
  } catch (error) {
    if (migrationMissing(error)) return migrationResponse();
    throw error;
  }
}

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let form: FormData;
  try { form = await request.formData(); } catch { return json({ error: 'Form bug tidak dapat dibaca.' }, 400); }
  const projectKey = validProjectKey(form.get('project'));
  const cardId = validCardId(form.get('cardId'));
  if (!projectKey || !cardId) return json({ error: 'Project atau task tidak valid.' }, 400);
  const text = (name: string, max: number) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
  };
  const description = text('description', 3000);
  if (!description) return json({ error: 'Deskripsi bug wajib diisi.' }, 400);
  const severityValue = text('severity', 20);
  const severity = severities.has(severityValue) ? severityValue : 'medium';
  try {
    const item = await itemForCard(projectKey, cardId);
    if (!item || !await can(authenticated.auth, projectKey, 'item.comment', item.id)) {
      return json({ error: 'Anda tidak berhak menambahkan bug pada item ini.' }, 403);
    }
    const image = form.get('image');
    let imageBytes: Uint8Array | null = null;
    let imageMime: string | null = null;
    if (image instanceof File && image.size > 0) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(image.type)) return json({ error: 'File harus PNG, JPG, atau WEBP.' }, 400);
      if (image.size > 1_500_000) return json({ error: 'Ukuran gambar maksimal 1,5 MB.' }, 400);
      imageBytes = new Uint8Array(await image.arrayBuffer());
      if (!matchesImageSignature(imageBytes, image.type)) return json({ error: 'Isi file tidak cocok dengan format gambar.' }, 400);
      imageMime = image.type;
    }
    const id = randomUUID();
    const [bug] = await sql`
      INSERT INTO flowboard_item_bugs
        (id, item_id, title, description, severity, reproduction_steps, expected_result, actual_result, environment, app_version, image_data, image_mime, reporter_user_id, reporter_email)
      VALUES
        (${id}, ${item.id}, ${text('title', 180)}, ${description}, ${severity}, ${text('reproductionSteps', 5000)}, ${text('expectedResult', 3000)}, ${text('actualResult', 3000)}, ${text('environment', 300)}, ${text('appVersion', 80)}, ${imageBytes}, ${imageMime}, ${authenticated.auth.userId}, ${authenticated.auth.email})
      RETURNING id, item_id, title, description, severity, reproduction_steps, expected_result, actual_result, environment, app_version, reporter_user_id, reporter_email, status, created_at, updated_at
    `;
    await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${authenticated.auth.userId}, 'bug.created', ${JSON.stringify({ bugId: id, severity })}::jsonb)`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'bug.created', 'item_bug', ${id}, ${JSON.stringify({ itemId: item.id, severity })}::jsonb)`;
    await addItemWatcher(item.id, authenticated.auth.userId);
    await notifyItemEvent({
      itemId: item.id, projectKey, kind: 'bug.created', actorUserId: authenticated.auth.userId,
      payload: { bugId: id, severity, cardId, reporter: authenticated.auth.email },
    });
    if (severity === 'critical') {
      void runProjectAutomations({
        projectKey,
        trigger: 'bug_critical_created',
        itemIds: [item.id],
        actorUserId: authenticated.auth.userId,
        contextLabel: text('title', 180) || description.slice(0, 80),
      }).catch(() => undefined);
    }
    return json({ bug: { ...bug, cardId, messages: [] } }, 201);
  } catch (error) {
    if (migrationMissing(error)) return migrationResponse();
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
  const bugId = typeof body.bugId === 'string' ? body.bugId : '';
  const action = typeof body.action === 'string' ? body.action : '';
  if (!projectKey || !bugId) return json({ error: 'Project atau bug tidak valid.' }, 400);
  try {
    const [bug] = await sql`
      SELECT bug.*, item.id AS item_id, item.visibility, item.legacy_card_id AS card_id
      FROM flowboard_item_bugs bug JOIN flowboard_items item ON item.id = bug.item_id
      WHERE bug.id = ${bugId} AND item.project_key = ${projectKey} AND item.deleted_at IS NULL
    `;
    if (!bug) return json({ error: 'Bug tidak ditemukan.' }, 404);
    const itemId = String(bug.item_id);
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 3000) : '';
    const actor = authenticated.auth;

    if (action === 'comment') {
      if (!message) return json({ error: 'Balasan wajib diisi.' }, 400);
      if (!await can(actor, projectKey, 'item.comment', itemId)) return json({ error: 'Anda tidak berhak mengomentari bug ini.' }, 403);
      const [comment] = await sql`INSERT INTO flowboard_item_bug_messages (bug_id, user_id, user_email, message) VALUES (${bugId}, ${actor.userId}, ${actor.email}, ${message}) RETURNING id, user_email, message, created_at`;
      await addItemWatcher(itemId, actor.userId);
      await notifyItemEvent({
        itemId, projectKey, kind: 'bug.comment', actorUserId: actor.userId,
        payload: { bugId, cardId: bug.card_id, author: actor.email, message: message.slice(0, 180) },
        extraUserIds: [bug.reporter_user_id, bug.fixed_by_user_id].filter(Boolean) as string[],
      });
      return json({ comment });
    }

    if (action === 'submit_fix') {
      if (!message) return json({ error: 'Penjelasan perbaikan wajib diisi.' }, 400);
      if (!await can(actor, projectKey, 'item.edit', itemId)) return json({ error: 'Anda tidak berhak mengirim perbaikan.' }, 403);
      if (!isBugStatusTransitionAllowed({ action, currentStatus: String(bug.status), hasEditPermission: true })) return json({ error: 'Status bug tidak mengizinkan pengiriman perbaikan.' }, 409);
      const [updated] = await sql`
        UPDATE flowboard_item_bugs
        SET status = 'fix_submitted', fix_description = ${message}, fixed_by_user_id = ${actor.userId},
          fixed_by_email = ${actor.email}, fixed_at = now(), verified_by_user_id = NULL,
          verified_by_email = NULL, verified_at = NULL, updated_at = now()
        WHERE id = ${bugId}
        RETURNING id, status, fix_description, fixed_by_email, fixed_at, updated_at
      `;
      await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${itemId}, ${actor.userId}, 'bug.fix_submitted', ${JSON.stringify({ bugId })}::jsonb)`;
      await notifyItemEvent({
        itemId, projectKey, kind: 'bug.fix_submitted', actorUserId: actor.userId,
        payload: { bugId, cardId: bug.card_id, by: actor.email },
        extraUserIds: [bug.reporter_user_id].filter(Boolean) as string[],
      });
      return json({ bug: updated });
    }

    if (action === 'verify' || action === 'reopen') {
      if (!await can(actor, projectKey, 'bug.verify', itemId)) return json({ error: 'Peran Anda tidak memiliki izin verifikasi.' }, 403);
      if (!isBugStatusTransitionAllowed({ action, currentStatus: String(bug.status), hasVerifyPermission: true, fixedByUserId: bug.fixed_by_user_id ? String(bug.fixed_by_user_id) : null, actorUserId: actor.userId, requireSeparateVerifier: await separateVerifierRequired(projectKey) })) {
        if (bug.status !== 'fix_submitted') return json({ error: 'Belum ada perbaikan yang menunggu verifikasi.' }, 409);
        if (await separateVerifierRequired(projectKey) && bug.fixed_by_user_id === actor.userId) {
        return json({ error: 'Pembuat perbaikan tidak dapat memverifikasi perbaikannya sendiri.' }, 403);
        }
        return json({ error: 'Transisi status bug tidak diizinkan.' }, 409);
      }
      const [updated] = await sql`
        UPDATE flowboard_item_bugs
        SET status = ${action === 'verify' ? 'verified' : 'reopened'}, verified_by_user_id = ${actor.userId},
          verified_by_email = ${actor.email}, verified_at = now(), updated_at = now()
        WHERE id = ${bugId} AND status = 'fix_submitted'
        RETURNING id, status, verified_by_email, verified_at, updated_at
      `;
      if (!updated) return json({ error: 'Status bug berubah. Muat ulang sebelum mencoba lagi.' }, 409);
      await sql`INSERT INTO flowboard_item_bug_messages (bug_id, user_id, user_email, message) VALUES (${bugId}, ${actor.userId}, ${actor.email}, ${action === 'verify' ? 'Memverifikasi: perbaikan sudah benar.' : 'Dibuka kembali: bug masih ditemukan setelah perbaikan.'})`;
      await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${itemId}, ${actor.userId}, ${'bug.' + action}, ${JSON.stringify({ bugId })}::jsonb)`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${actor.userId}, ${projectKey}, ${'bug.' + action}, 'item_bug', ${bugId}, ${JSON.stringify({ itemId })}::jsonb)`;
      await notifyItemEvent({
        itemId, projectKey, kind: `bug.${action}`, actorUserId: actor.userId,
        payload: { bugId, cardId: bug.card_id, by: actor.email },
        extraUserIds: [bug.reporter_user_id, bug.fixed_by_user_id].filter(Boolean) as string[],
      });
      return json({ bug: updated });
    }

    if (action === 'update') {
      if (!await can(actor, projectKey, 'item.edit', itemId)) return json({ error: 'Anda tidak berhak mengubah bug.' }, 403);
      if (Object.hasOwn(body, 'status') && !isBugStatusTransitionAllowed({ action, currentStatus: String(bug.status), requestedStatus: typeof body.status === 'string' ? body.status : '', hasEditPermission: true })) return json({ error: 'Status bug hanya dapat diubah melalui transisi submit_fix, verify, atau reopen.' }, 400);
      const severityValue = typeof body.severity === 'string' && severities.has(body.severity) ? body.severity : bug.severity;
      const [updated] = await sql`
        UPDATE flowboard_item_bugs SET
          title = COALESCE(${typeof body.title === 'string' ? body.title.trim().slice(0, 180) : null}, title),
          description = COALESCE(${typeof body.description === 'string' ? body.description.trim().slice(0, 3000) : null}, description),
          severity = ${severityValue},
          reproduction_steps = COALESCE(${typeof body.reproductionSteps === 'string' ? body.reproductionSteps.trim().slice(0, 5000) : null}, reproduction_steps),
          expected_result = COALESCE(${typeof body.expectedResult === 'string' ? body.expectedResult.trim().slice(0, 3000) : null}, expected_result),
          actual_result = COALESCE(${typeof body.actualResult === 'string' ? body.actualResult.trim().slice(0, 3000) : null}, actual_result),
          environment = COALESCE(${typeof body.environment === 'string' ? body.environment.trim().slice(0, 300) : null}, environment),
          app_version = COALESCE(${typeof body.appVersion === 'string' ? body.appVersion.trim().slice(0, 80) : null}, app_version),
          updated_at = now()
        WHERE id = ${bugId}
        RETURNING id, status, severity, updated_at
      `;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${actor.userId}, ${projectKey}, 'bug.updated', 'item_bug', ${bugId})`;
      return json({ bug: updated });
    }

    return json({ error: 'Aksi bug tidak dikenal.' }, 400);
  } catch (error) {
    if (migrationMissing(error)) return migrationResponse();
    throw error;
  }
}

export async function DELETE(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const bugId = url.searchParams.get('bugId') || '';
  if (!projectKey || !bugId) return json({ error: 'Project atau bug tidak valid.' }, 400);
  try {
    const [bug] = await sql`SELECT bug.id, bug.item_id FROM flowboard_item_bugs bug JOIN flowboard_items item ON item.id = bug.item_id WHERE bug.id = ${bugId} AND item.project_key = ${projectKey}`;
    if (!bug) return json({ error: 'Bug tidak ditemukan.' }, 404);
    if (!await can(authenticated.auth, projectKey, 'item.edit', String(bug.item_id))) return json({ error: 'Anda tidak berhak menghapus bug.' }, 403);
    await sql`DELETE FROM flowboard_item_bugs WHERE id = ${bugId}`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${projectKey}, 'bug.deleted', 'item_bug', ${bugId})`;
    return json({ ok: true });
  } catch (error) {
    if (migrationMissing(error)) return migrationResponse();
    throw error;
  }
}
