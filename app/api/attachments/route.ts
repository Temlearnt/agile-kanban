import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { matchesAttachmentSignature } from '../../../lib/file-signature';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);
const MAX_BYTES = 3 * 1024 * 1024;

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const project = validProject(url.searchParams.get('project'));
  const cardId = clean(url.searchParams.get('cardId'), 120);
  if (!project || !cardId) return json({ error: 'Parameter proyek atau kartu tidak valid.' }, 400);

  try {
    const [item] = await sql`
      SELECT id, visibility FROM flowboard_items
      WHERE project_key = ${project} AND (legacy_card_id = ${cardId} OR id = ${cardId}) AND deleted_at IS NULL
      LIMIT 1
    `;
    if (!item) return json({ attachments: [] });
    const perm =
      item.visibility === 'confidential'
        ? 'item.view_confidential'
        : item.visibility === 'shared'
        ? 'item.view_shared'
        : 'item.view_internal';
    if (!(await can(auth.auth, project, perm, String(item.id)))) {
      return json({ error: 'Akses lampiran ditolak.' }, 403);
    }

    const attachments = await sql`
      SELECT id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, uploaded_by, uploaded_by_email, created_at
      FROM flowboard_item_attachments
      WHERE project_key = ${project} AND item_id = ${item.id}
      ORDER BY created_at DESC
    `;
    return json({ attachments });
  } catch (error) {
    if (missingSchema(error)) return json({ attachments: [], migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'Payload harus berupa multipart form-data.' }, 400);
  }

  const project = validProject(form.get('project'));
  const cardId = clean(form.get('cardId'), 120);
  const file = form.get('file');

  if (!project || !cardId || !(file instanceof File)) {
    return json({ error: 'Project, kartu, dan file lampiran wajib diisi.' }, 400);
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return json({ error: 'Ukuran file maksimal 3 MB.' }, 413);
  }
  if (!ALLOWED_MIMES.has(file.type)) {
    return json({ error: 'Format lampiran yang diizinkan: PNG, JPG, WEBP, PDF, TXT.' }, 400);
  }

  try {
    const [item] = await sql`
      SELECT id FROM flowboard_items
      WHERE project_key = ${project} AND (legacy_card_id = ${cardId} OR id = ${cardId}) AND deleted_at IS NULL
      LIMIT 1
    `;
    if (!item) return json({ error: 'Item proyek belum tersinkron. Simpan kartu terlebih dahulu.' }, 404);
    if (!(await can(auth.auth, project, 'item.edit', String(item.id)))) {
      return json({ error: 'Anda tidak berhak mengunggah lampiran pada item ini.' }, 403);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesAttachmentSignature(bytes, file.type)) {
      return json({ error: 'Isi file tidak cocok dengan tipe MIME yang dikirim.' }, 400);
    }

    const base64 = Buffer.from(bytes).toString('base64');
    const dataUrl = `data:${file.type};base64,${base64}`;
    const safeName = file.name.replace(/[^\w.\- ()]/g, '_').slice(0, 140) || 'attachment';

    const [attachment] = await sql`
      INSERT INTO flowboard_item_attachments
        (id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, uploaded_by, uploaded_by_email)
      VALUES
        (${randomUUID()}, ${project}, ${item.id}, ${safeName}, ${file.type}, ${bytes.byteLength}, ${dataUrl}, ${auth.auth.userId}, ${auth.auth.email})
      RETURNING *
    `;

    await sql`
      INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details)
      VALUES (${item.id}, ${auth.auth.userId}, 'attachment.uploaded', ${JSON.stringify({ fileName: safeName, mimeType: file.type })}::jsonb)
    `;

    return json({ attachment }, 201);
  } catch (error) {
    if (missingSchema(error)) {
      return json({ error: 'Fitur lampiran memerlukan migration 011_enterprise_features.sql.' }, 503);
    }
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

  try {
    const [existing] = await sql`
      SELECT id, item_id FROM flowboard_item_attachments WHERE project_key = ${project} AND id = ${id}
    `;
    if (!existing) return json({ error: 'Lampiran tidak ditemukan.' }, 404);
    if (!(await can(auth.auth, project, 'item.edit', String(existing.item_id)))) {
      return json({ error: 'Anda tidak berhak menghapus lampiran ini.' }, 403);
    }
    await sql`DELETE FROM flowboard_item_attachments WHERE project_key = ${project} AND id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    throw error;
  }
}
