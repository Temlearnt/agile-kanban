import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { isBugStatusTransitionAllowed } from '../../../lib/bug-policy.mjs';

const validProjectKey = (value: string | null) => value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

async function itemForLegacyCard(projectKey: string, cardId: string) {
  const [item] = await sql!`SELECT id FROM flowboard_items WHERE project_key = ${projectKey} AND legacy_card_id = ${cardId} AND deleted_at IS NULL`;
  return item?.id as string | undefined;
}

async function separateVerifierRequired(projectKey: string) {
  try {
    const [settings] = await sql!`SELECT require_separate_bug_verifier FROM flowboard_project_settings WHERE project_key = ${projectKey}`;
    return settings ? settings.require_separate_bug_verifier !== false : true;
  } catch (error) {
    if (['42P01','42703'].includes(String((error as { code?: string })?.code))) return true;
    throw error;
  }
}

function matchesImageSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'image/png') return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/webp') return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  return false;
}

export async function GET(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const projectKey = validProjectKey(new URL(request.url).searchParams.get('project'));
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  const cardId = new URL(request.url).searchParams.get('cardId');
  const rows = cardId
    ? await sql`SELECT card_id, description, CASE WHEN image_data IS NULL THEN NULL ELSE 'data:' || image_mime || ';base64,' || encode(image_data, 'base64') END AS image_data_url, reporter_email, reporter_user_id, fixed_by_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`
    : await sql`SELECT card_id, description, NULL AS image_data_url, reporter_email, reporter_user_id, fixed_by_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey}`;
  const itemRows = rows.length ? await sql`SELECT id, legacy_card_id FROM flowboard_items WHERE project_key = ${projectKey} AND legacy_card_id = ANY(${rows.map((row) => row.card_id)}) AND deleted_at IS NULL` : [];
  const visible = await visibleItemIds(result.auth, projectKey, itemRows.map((item) => item.id));
  const visibleRows = rows.filter((row) => itemRows.some((item) => item.legacy_card_id === row.card_id && visible.has(item.id)));
  const messages = visibleRows.length ? await sql`SELECT id, card_id, user_id, user_email, message, created_at FROM flowboard_card_bug_messages WHERE project_key = ${projectKey} AND card_id = ANY(${visibleRows.map((row) => row.card_id)}) ORDER BY created_at` : [];
  const requireSeparateVerifier = await separateVerifierRequired(projectKey);
  const reports = await Promise.all(visibleRows.map(async (row) => {
    const itemId = itemRows.find((item) => item.legacy_card_id === row.card_id)?.id;
    return {
      cardId: row.card_id, description: row.description, imageDataUrl: row.image_data_url,
      reporterEmail: row.reporter_email, reporterUserId: row.reporter_user_id,
      canVerify: Boolean(itemId && isBugStatusTransitionAllowed({ action: 'verify', currentStatus: String(row.status), hasVerifyPermission: await can(result.auth, projectKey, 'bug.verify', itemId), fixedByUserId: row.fixed_by_user_id ? String(row.fixed_by_user_id) : null, actorUserId: result.auth.userId, requireSeparateVerifier })),
      status: row.status, fixDescription: row.fix_description, fixedByEmail: row.fixed_by_email, fixedAt: row.fixed_at, updatedAt: row.updated_at,
      messages: messages.filter((message) => message.card_id === row.card_id).map((message) => ({ id: Number(message.id), userId: message.user_id, userEmail: message.user_email, message: message.message, createdAt: message.created_at })),
    };
  }));
  return json({ reports });
}

export async function POST(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const form = await request.formData();
  const projectKey = validProjectKey(typeof form.get('project') === 'string' ? form.get('project') as string : null);
  const cardId = form.get('cardId');
  const description = form.get('description');
  const image = form.get('image');
  if (!projectKey || typeof cardId !== 'string' || !/^[\w-]{1,100}$/.test(cardId)) return json({ error: 'Proyek atau task tidak valid.' }, 400);
  if (typeof description !== 'string' || !description.trim() || description.length > 3000) return json({ error: 'Deskripsi bug wajib diisi (maksimal 3000 karakter).' }, 400);
  const itemId = await itemForLegacyCard(projectKey, cardId);
  if (!itemId || !await can(result.auth, projectKey, 'item.comment', itemId)) return json({ error: 'Anda tidak memiliki izin untuk melihat atau mengirim laporan pada item ini.' }, 403);
  const [existingReport] = await sql`SELECT reporter_user_id, reporter_email FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  if (existingReport && existingReport.reporter_user_id !== result.auth.userId && existingReport.reporter_email?.toLowerCase() !== result.auth.email.toLowerCase() && !await can(result.auth, projectKey, 'item.edit', itemId)) {
    return json({ error: 'Hanya pelapor atau Developer proyek yang dapat mengubah laporan ini.' }, 403);
  }
  const [project] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${projectKey}`;
  const projectData = project?.data as { cards?: Array<{ id?: unknown }> } | undefined;
  if (!projectData?.cards?.some((card) => card?.id === cardId)) return json({ error: 'Task tidak ditemukan di proyek ini.' }, 404);
  let imageBytes: Uint8Array | null = null;
  let imageMime: string | null = null;
  if (image instanceof File && image.size > 0) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(image.type)) return json({ error: 'File harus berupa PNG, JPG, atau WEBP.' }, 400);
    if (image.size > 1_500_000) return json({ error: 'Ukuran gambar maksimal 1,5 MB.' }, 400);
    imageBytes = new Uint8Array(await image.arrayBuffer());
    if (!matchesImageSignature(imageBytes, image.type)) return json({ error: 'Isi file tidak cocok dengan format gambar yang dipilih.' }, 400);
    imageMime = image.type;
  } else if (image && !(image instanceof File)) return json({ error: 'Lampiran harus berupa file gambar.' }, 400);
  await sql`INSERT INTO flowboard_card_bug_reports (project_key, card_id, description, image_data, image_mime, reporter_email, reporter_user_id) VALUES (${projectKey}, ${cardId}, ${description.trim()}, ${imageBytes}, ${imageMime}, ${result.auth.email}, ${result.auth.userId}) ON CONFLICT (project_key, card_id) DO UPDATE SET description = EXCLUDED.description, image_data = COALESCE(EXCLUDED.image_data, flowboard_card_bug_reports.image_data), image_mime = COALESCE(EXCLUDED.image_mime, flowboard_card_bug_reports.image_mime), reporter_email = COALESCE(NULLIF(flowboard_card_bug_reports.reporter_email, ''), EXCLUDED.reporter_email), reporter_user_id = COALESCE(flowboard_card_bug_reports.reporter_user_id, EXCLUDED.reporter_user_id), updated_at = now()`;
  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${projectKey}, 'bug.report_created_or_updated', 'legacy_card_bug', ${cardId})`;
  const [row] = await sql`SELECT card_id, description, CASE WHEN image_data IS NULL THEN NULL ELSE 'data:' || image_mime || ';base64,' || encode(image_data, 'base64') END AS image_data_url, reporter_email, reporter_user_id, fixed_by_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  const requireSeparateVerifier = await separateVerifierRequired(projectKey);
  return json({ report: { cardId: row.card_id, description: row.description, imageDataUrl: row.image_data_url, reporterEmail: row.reporter_email, reporterUserId: row.reporter_user_id, canVerify: isBugStatusTransitionAllowed({ action: 'verify', currentStatus: String(row.status), hasVerifyPermission: await can(result.auth, projectKey, 'bug.verify', itemId), fixedByUserId: row.fixed_by_user_id ? String(row.fixed_by_user_id) : null, actorUserId: result.auth.userId, requireSeparateVerifier }), status: row.status, fixDescription: row.fix_description, fixedByEmail: row.fixed_by_email, fixedAt: row.fixed_at, updatedAt: row.updated_at, messages: [] } });
}

export async function PATCH(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let body: { project?: unknown; cardId?: unknown; action?: unknown; message?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Body JSON tidak valid.' }, 400); }
  const projectKey = validProjectKey(typeof body.project === 'string' ? body.project : null);
  const cardId = typeof body.cardId === 'string' ? body.cardId : '';
  const action = body.action;
  if (!projectKey || !/^[\w-]{1,100}$/.test(cardId)) return json({ error: 'Proyek atau task tidak valid.' }, 400);
  const itemId = await itemForLegacyCard(projectKey, cardId);
  if (!itemId) return json({ error: 'Task tidak ditemukan.' }, 404);
  const [report] = await sql`SELECT reporter_user_id, reporter_email, fixed_by_user_id, status FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  if (!report) return json({ error: 'Laporan bug tidak ditemukan.' }, 404);

  if (action === 'comment') {
    if (!await can(result.auth, projectKey, 'item.comment', itemId)) return json({ error: 'Anda tidak memiliki izin untuk mengomentari item ini.' }, 403);
    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 3000) return json({ error: 'Balasan wajib diisi (maksimal 3000 karakter).' }, 400);
    await sql`INSERT INTO flowboard_card_bug_messages (project_key, card_id, user_id, user_email, message) VALUES (${projectKey}, ${cardId}, ${result.auth.userId}, ${result.auth.email}, ${body.message.trim()})`;
  } else if (action === 'submit_fix') {
    if (!await can(result.auth, projectKey, 'item.edit', itemId)) return json({ error: 'Anda tidak memiliki izin untuk mengirim perbaikan.' }, 403);
    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 3000) return json({ error: 'Penjelasan perbaikan wajib diisi (maksimal 3000 karakter).' }, 400);
    if (!isBugStatusTransitionAllowed({ action: 'submit_fix', currentStatus: String(report.status), hasEditPermission: true })) return json({ error: 'Status bug tidak mengizinkan pengiriman perbaikan.' }, 409);
    await sql`UPDATE flowboard_card_bug_reports SET status = 'fix_submitted', fix_description = ${body.message.trim()}, fixed_by_user_id = ${result.auth.userId}, fixed_by_email = ${result.auth.email}, fixed_at = now(), verified_by_user_id = NULL, verified_at = NULL, updated_at = now() WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  } else if (action === 'verify' || action === 'reopen') {
    if (!await can(result.auth, projectKey, 'bug.verify', itemId)) return json({ error: 'Peran Anda tidak memiliki izin untuk memverifikasi bug.' }, 403);
    if (!isBugStatusTransitionAllowed({ action, currentStatus: String(report.status), hasVerifyPermission: true, fixedByUserId: report.fixed_by_user_id ? String(report.fixed_by_user_id) : null, actorUserId: result.auth.userId, requireSeparateVerifier: await separateVerifierRequired(projectKey) })) {
      if (report.status !== 'fix_submitted') return json({ error: 'Belum ada perbaikan yang menunggu verifikasi.' }, 409);
      if (await separateVerifierRequired(projectKey) && report.fixed_by_user_id === result.auth.userId) return json({ error: 'Pembuat perbaikan tidak dapat memverifikasi perbaikannya sendiri.' }, 403);
      return json({ error: 'Transisi status bug tidak diizinkan.' }, 409);
    }
    const updated = await sql`UPDATE flowboard_card_bug_reports SET status = ${action === 'verify' ? 'verified' : 'reopened'}, verified_by_user_id = ${result.auth.userId}, verified_at = now(), updated_at = now() WHERE project_key = ${projectKey} AND card_id = ${cardId} AND status = 'fix_submitted' RETURNING card_id`;
    if (!updated.length) return json({ error: 'Status laporan berubah. Muat ulang sebelum mencoba lagi.' }, 409);
    await sql`INSERT INTO flowboard_card_bug_messages (project_key, card_id, user_id, user_email, message) VALUES (${projectKey}, ${cardId}, ${result.auth.userId}, ${result.auth.email}, ${action === 'verify' ? 'Memverifikasi: perbaikan sudah benar.' : 'Dibuka kembali: bug masih ditemukan setelah perbaikan.'})`;
  } else return json({ error: 'Aksi tidak dikenal.' }, 400);

  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${result.auth.userId}, ${projectKey}, ${'bug.' + String(action)}, 'legacy_card_bug', ${cardId}, '{}'::jsonb)`;
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const cardId = url.searchParams.get('cardId');
  if (!projectKey || !cardId || !/^[\w-]{1,100}$/.test(cardId)) return json({ error: 'Project atau task tidak valid.' }, 400);
  const itemId = await itemForLegacyCard(projectKey, cardId);
  if (!itemId || !await can(result.auth, projectKey, 'item.edit', itemId)) return json({ error: 'Anda tidak memiliki izin untuk menghapus laporan.' }, 403);
  const deleted = await sql`DELETE FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId} RETURNING card_id`;
  if (deleted.length) await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${projectKey}, 'bug.report_deleted', 'legacy_card_bug', ${cardId})`;
  return json({ ok: true });
}
