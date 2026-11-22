import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { matchesAttachmentSignature } from '../../../lib/file-signature';
import { createPresignedObjectUrl, isObjectStorageConfigured } from '../../../lib/object-storage';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const INLINE_ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);
const S3_ALLOWED_MIMES = new Set([
  ...INLINE_ALLOWED_MIMES,
  'video/mp4',
  'video/webm',
]);
const MAX_INLINE_BYTES = 3 * 1024 * 1024;
const MAX_OBJECT_BYTES = 25 * 1024 * 1024;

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
    if (!item) return json({ attachments: [], objectStorageEnabled: isObjectStorageConfigured() });
    const perm =
      item.visibility === 'confidential'
        ? 'item.view_confidential'
        : item.visibility === 'shared'
        ? 'item.view_shared'
        : 'item.view_internal';
    if (!(await can(auth.auth, project, perm, String(item.id)))) {
      return json({ error: 'Akses lampiran ditolak.' }, 403);
    }

    let rows: Array<Record<string, unknown>>;
    try {
      rows = await sql`
        SELECT id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, storage_provider, object_key, external_url, uploaded_by, uploaded_by_email, created_at
        FROM flowboard_item_attachments
        WHERE project_key = ${project} AND item_id = ${item.id}
        ORDER BY created_at DESC
      `;
    } catch (err) {
      if (!missingSchema(err)) throw err;
      rows = await sql`
        SELECT id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, uploaded_by, uploaded_by_email, created_at
        FROM flowboard_item_attachments
        WHERE project_key = ${project} AND item_id = ${item.id}
        ORDER BY created_at DESC
      `;
    }

    const attachments = rows.map((r) => {
      if (r.storage_provider === 'object_storage' && r.object_key) {
        const signed = createPresignedObjectUrl({
          method: 'GET',
          objectKey: String(r.object_key),
          expiresSeconds: 900,
        });
        return {
          ...r,
          content_data_url: signed?.url || String(r.external_url || ''),
        };
      }
      return r;
    });

    return json({ attachments, objectStorageEnabled: isObjectStorageConfigured() });
  } catch (error) {
    if (missingSchema(error)) return json({ attachments: [], migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  const contentType = request.headers.get('content-type') || '';

  // Direct S3/R2 Presigned Upload Flow (supports larger files & QA screen recordings up to 25 MB)
  if (contentType.includes('application/json')) {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Body harus berupa JSON.' }, 400);
    }
    if (!isObjectStorageConfigured()) {
      return json({ error: 'Object storage S3/R2 belum dikonfigurasi di server.' }, 503);
    }
    const project = validProject(body.project);
    const cardId = clean(body.cardId, 120);
    const fileName = clean(body.fileName, 140).replace(/[^\w.\- ()]/g, '_') || 'attachment';
    const mimeType = clean(body.mimeType, 80);
    const sizeBytes = Number(body.sizeBytes);

    if (!project || !cardId || !S3_ALLOWED_MIMES.has(mimeType) || !Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_OBJECT_BYTES) {
      return json({ error: 'Format file (PNG/JPG/WEBP/PDF/TXT/MP4/WEBM) atau ukuran (maks 25 MB) tidak valid.' }, 400);
    }

    try {
      const [item] = await sql`
        SELECT id FROM flowboard_items
        WHERE project_key = ${project} AND (legacy_card_id = ${cardId} OR id = ${cardId}) AND deleted_at IS NULL
        LIMIT 1
      `;
      if (!item) return json({ error: 'Item proyek belum tersinkron.' }, 404);
      if (!(await can(auth.auth, project, 'item.edit', String(item.id)))) {
        return json({ error: 'Anda tidak berhak mengunggah lampiran pada item ini.' }, 403);
      }

      const id = randomUUID();
      const objectKey = `projects/${project}/items/${item.id}/${id}-${fileName}`;
      const signedPut = createPresignedObjectUrl({
        method: 'PUT',
        objectKey,
        contentType: mimeType,
        expiresSeconds: 300,
      });
      if (!signedPut) {
        return json({ error: 'Gagal membuat URL unggah S3/R2.' }, 500);
      }

      const [attachment] = await sql`
        INSERT INTO flowboard_item_attachments
          (id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, storage_provider, object_key, external_url, uploaded_by, uploaded_by_email)
        VALUES
          (${id}, ${project}, ${item.id}, ${fileName}, ${mimeType}, ${sizeBytes}, '', 'object_storage', ${objectKey}, ${signedPut.publicUrl}, ${auth.auth.userId}, ${auth.auth.email})
        RETURNING *
      `;

      return json({ attachment, uploadUrl: signedPut.url }, 201);
    } catch (error) {
      if (missingSchema(error)) {
        return json({ error: 'Mode object storage memerlukan migration 012_production_upgrade.sql.' }, 503);
      }
      throw error;
    }
  }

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
  if (file.size <= 0 || file.size > MAX_INLINE_BYTES) {
    return json({ error: 'Ukuran file maksimal 3 MB untuk unggah langsung (atau aktifkan S3/R2 hingga 25 MB).' }, 413);
  }
  if (!INLINE_ALLOWED_MIMES.has(file.type)) {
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
