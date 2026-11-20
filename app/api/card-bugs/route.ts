import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { getAccountRole } from '../../../lib/account-role';

const validProjectKey = (value: string | null) => value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

async function canAccessProject(projectKey: string, userId: string, email: string) {
  const [project] = await sql!`SELECT owner_id FROM flowboard_projects WHERE project_key = ${projectKey}`;
  if (!project) return false;
  if (project.owner_id === userId) return true;
  const [member] = await sql!`SELECT 1 FROM flowboard_project_members WHERE project_key = ${projectKey} AND owner_id = ${project.owner_id} AND (user_id = ${userId} OR LOWER(email) = LOWER(${email}))`;
  return Boolean(member);
}

async function canSubmitFix(projectKey: string, userId: string, email: string) {
  const [project] = await sql!`SELECT owner_id FROM flowboard_projects WHERE project_key = ${projectKey}`;
  if (!project) return false;
  if (project.owner_id === userId) {
    const accountRole = await getAccountRole({ userId, email });
    return accountRole !== 'viewer';
  }
  const [member] = await sql!`SELECT role FROM flowboard_project_members WHERE project_key = ${projectKey} AND owner_id = ${project.owner_id} AND (user_id = ${userId} OR LOWER(email) = LOWER(${email}))`;
  return member?.role === 'developer';
}

export async function GET(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const projectKey = validProjectKey(new URL(request.url).searchParams.get('project'));
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  if (!await canAccessProject(projectKey, result.auth.userId, result.auth.email)) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  const cardId = new URL(request.url).searchParams.get('cardId');
  const rows = cardId
    ? await sql`SELECT card_id, description, CASE WHEN image_data IS NULL THEN NULL ELSE 'data:' || image_mime || ';base64,' || encode(image_data, 'base64') END AS image_data_url, reporter_email, reporter_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`
    : await sql`SELECT card_id, description, NULL AS image_data_url, reporter_email, reporter_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey}`;
  const messages = rows.length ? await sql`SELECT id, card_id, user_id, user_email, message, created_at FROM flowboard_card_bug_messages WHERE project_key = ${projectKey} ORDER BY created_at` : [];
  return json({ reports: rows.map((row) => ({ cardId: row.card_id, description: row.description, imageDataUrl: row.image_data_url, reporterEmail: row.reporter_email, reporterUserId: row.reporter_user_id, canVerify: row.reporter_user_id === result.auth.userId || (!row.reporter_user_id && row.reporter_email?.toLowerCase() === result.auth.email.toLowerCase()), status: row.status, fixDescription: row.fix_description, fixedByEmail: row.fixed_by_email, fixedAt: row.fixed_at, updatedAt: row.updated_at, messages: messages.filter((message) => message.card_id === row.card_id).map((message) => ({ id: Number(message.id), userId: message.user_id, userEmail: message.user_email, message: message.message, createdAt: message.created_at })) })) });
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
  if (!await canAccessProject(projectKey, result.auth.userId, result.auth.email)) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  const [project] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${projectKey}`;
  const projectData = project?.data as { cards?: Array<{ id?: unknown }> } | undefined;
  if (!projectData?.cards?.some((card) => card?.id === cardId)) return json({ error: 'Task tidak ditemukan di proyek ini.' }, 404);
  let imageBytes: Uint8Array | null = null;
  let imageMime: string | null = null;
  if (image instanceof File && image.size > 0) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(image.type)) return json({ error: 'File harus berupa PNG, JPG, atau WEBP.' }, 400);
    if (image.size > 1_500_000) return json({ error: 'Ukuran gambar maksimal 1,5 MB.' }, 400);
    imageBytes = new Uint8Array(await image.arrayBuffer());
    imageMime = image.type;
  } else if (image && !(image instanceof File)) return json({ error: 'Lampiran harus berupa file gambar.' }, 400);
  await sql`INSERT INTO flowboard_card_bug_reports (project_key, card_id, description, image_data, image_mime, reporter_email, reporter_user_id) VALUES (${projectKey}, ${cardId}, ${description.trim()}, ${imageBytes}, ${imageMime}, ${result.auth.email}, ${result.auth.userId}) ON CONFLICT (project_key, card_id) DO UPDATE SET description = EXCLUDED.description, image_data = COALESCE(EXCLUDED.image_data, flowboard_card_bug_reports.image_data), image_mime = COALESCE(EXCLUDED.image_mime, flowboard_card_bug_reports.image_mime), reporter_email = COALESCE(NULLIF(flowboard_card_bug_reports.reporter_email, ''), EXCLUDED.reporter_email), reporter_user_id = COALESCE(flowboard_card_bug_reports.reporter_user_id, EXCLUDED.reporter_user_id), updated_at = now()`;
  const [row] = await sql`SELECT card_id, description, CASE WHEN image_data IS NULL THEN NULL ELSE 'data:' || image_mime || ';base64,' || encode(image_data, 'base64') END AS image_data_url, reporter_email, reporter_user_id, status, fix_description, fixed_by_email, fixed_at, updated_at FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  return json({ report: { cardId: row.card_id, description: row.description, imageDataUrl: row.image_data_url, reporterEmail: row.reporter_email, reporterUserId: row.reporter_user_id, canVerify: row.reporter_user_id === result.auth.userId, status: row.status, fixDescription: row.fix_description, fixedByEmail: row.fixed_by_email, fixedAt: row.fixed_at, updatedAt: row.updated_at, messages: [] } });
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
  if (!await canAccessProject(projectKey, result.auth.userId, result.auth.email)) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  const [report] = await sql`SELECT reporter_user_id, reporter_email, status FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  if (!report) return json({ error: 'Laporan bug tidak ditemukan.' }, 404);

  if (action === 'comment') {
    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 3000) return json({ error: 'Balasan wajib diisi (maksimal 3000 karakter).' }, 400);
    await sql`INSERT INTO flowboard_card_bug_messages (project_key, card_id, user_id, user_email, message) VALUES (${projectKey}, ${cardId}, ${result.auth.userId}, ${result.auth.email}, ${body.message.trim()})`;
  } else if (action === 'submit_fix') {
    if (!await canSubmitFix(projectKey, result.auth.userId, result.auth.email)) return json({ error: 'Hanya Admin atau Developer proyek yang dapat mengirim perbaikan.' }, 403);
    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 3000) return json({ error: 'Penjelasan perbaikan wajib diisi (maksimal 3000 karakter).' }, 400);
    await sql`UPDATE flowboard_card_bug_reports SET status = 'fix_submitted', fix_description = ${body.message.trim()}, fixed_by_user_id = ${result.auth.userId}, fixed_by_email = ${result.auth.email}, fixed_at = now(), verified_by_user_id = NULL, verified_at = NULL, updated_at = now() WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  } else if (action === 'verify' || action === 'reopen') {
    if (report.status !== 'fix_submitted') return json({ error: 'Belum ada perbaikan yang menunggu verifikasi.' }, 409);
    const isReporter = report.reporter_user_id === result.auth.userId || (!report.reporter_user_id && report.reporter_email?.toLowerCase() === result.auth.email.toLowerCase());
    if (!isReporter) return json({ error: 'Hanya pelapor yang dapat memverifikasi hasil fix.' }, 403);
    await sql`UPDATE flowboard_card_bug_reports SET status = ${action === 'verify' ? 'verified' : 'reopened'}, verified_by_user_id = ${result.auth.userId}, verified_at = now(), updated_at = now() WHERE project_key = ${projectKey} AND card_id = ${cardId} AND status = 'fix_submitted'`;
    await sql`INSERT INTO flowboard_card_bug_messages (project_key, card_id, user_id, user_email, message) VALUES (${projectKey}, ${cardId}, ${result.auth.userId}, ${result.auth.email}, ${action === 'verify' ? 'Memverifikasi: perbaikan sudah benar.' : 'Dibuka kembali: bug masih ditemukan setelah perbaikan.'})`;
  } else return json({ error: 'Aksi tidak dikenal.' }, 400);

  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const cardId = url.searchParams.get('cardId');
  if (!projectKey || !cardId) return json({ error: 'Project atau task tidak valid.' }, 400);
  if (!await canAccessProject(projectKey, result.auth.userId, result.auth.email)) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  await sql`DELETE FROM flowboard_card_bug_reports WHERE project_key = ${projectKey} AND card_id = ${cardId}`;
  return json({ ok: true });
}
