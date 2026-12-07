import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import {
  createCloudinaryUpload,
  deleteCloudinaryAsset,
  getCloudinaryAsset,
  getCloudinaryDownloadUrl,
  getCloudinaryFileInfo,
  isCloudinaryConfigured,
  verifyCloudinaryUpload,
} from '../../../lib/cloudinary-storage';
import { createPresignedObjectUrl } from '../../../lib/object-storage';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const MAX_CLOUDINARY_BYTES = 25 * 1024 * 1024;

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

function missingCloudinaryConstraint(error: unknown) {
  const details = error as { code?: string; constraint?: string };
  return details?.code === '23514' && details.constraint === 'flowboard_item_attachments_size_check';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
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
    if (!item) return json({ attachments: [], cloudinaryEnabled: isCloudinaryConfigured() });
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

    if (
      rows.some((row) => row.storage_provider === 'cloudinary') &&
      !isCloudinaryConfigured()
    ) {
      return json({ error: 'Lampiran Cloudinary belum dapat dibuka karena konfigurasi server belum lengkap.' }, 503);
    }

    const attachments = rows.map((r) => {
      if (r.storage_provider === 'cloudinary' && r.object_key) {
        const signedUrl = getCloudinaryDownloadUrl(String(r.object_key), String(r.mime_type));
        if (!signedUrl) {
          throw new Error('Gagal membuat URL unduhan Cloudinary untuk lampiran.');
        }
        return { ...r, content_data_url: signedUrl };
      }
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

    return json({ attachments, cloudinaryEnabled: isCloudinaryConfigured() });
  } catch (error) {
    if (missingSchema(error)) return json({ attachments: [], migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON.' }, 400);
  }
  if (!isCloudinaryConfigured()) {
    return json({ error: 'Cloudinary belum dikonfigurasi di server. Isi CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET.' }, 503);
  }

  const action = body.action;
  const project = validProject(body.project);
  const cardId = clean(body.cardId, 120);
  const fileName = clean(body.fileName, 140).replace(/[^\w.\- ()]/g, '_') || 'attachment';
  const mimeType = clean(body.mimeType, 80);
  const sizeBytes = Number(body.sizeBytes);
  const fileInfo = getCloudinaryFileInfo(mimeType);

  if (
    !project ||
    !cardId ||
    !fileInfo ||
    !Number.isFinite(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_CLOUDINARY_BYTES
  ) {
    return json({ error: 'Format file (PNG/JPG/WEBP/PDF/TXT/MP4/WEBM) atau ukuran (maks. 25 MB) tidak valid.' }, 400);
  }
  if (action !== 'prepare' && action !== 'complete') {
    return json({ error: 'Aksi unggahan tidak valid.' }, 400);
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

    if (action === 'prepare') {
      const upload = createCloudinaryUpload(project, String(item.id), mimeType);
      if (!upload) return json({ error: 'Gagal menyiapkan unggahan Cloudinary.' }, 503);
      return json(upload, 200);
    }

    const upload = body.upload;
    if (!isRecord(upload)) {
      return json({ error: 'Data hasil unggahan Cloudinary tidak valid.' }, 400);
    }
    const publicId = clean(upload.publicId, 300);
    const version = Number(upload.version);
    const signature = clean(upload.signature, 100);
    if (
      !verifyCloudinaryUpload(project, String(item.id), mimeType, publicId, version, signature)
    ) {
      return json({ error: 'Respons unggahan Cloudinary tidak valid.' }, 400);
    }

    const asset = await getCloudinaryAsset(publicId, fileInfo.resourceType);
    if (!isRecord(asset)) {
      return json({ error: 'Cloudinary tidak mengembalikan metadata aset yang valid.' }, 502);
    }
    const actualSize = Number(asset.bytes);
    if (
      asset.public_id !== publicId ||
      asset.resource_type !== fileInfo.resourceType ||
      asset.type !== 'private' ||
      asset.format !== fileInfo.format ||
      !Number.isSafeInteger(actualSize) ||
      actualSize <= 0
    ) {
      return json({ error: 'Metadata file di Cloudinary tidak cocok dengan unggahan.' }, 400);
    }
    if (actualSize > MAX_CLOUDINARY_BYTES) {
      await deleteCloudinaryAsset(`${fileInfo.resourceType}:${publicId}`, mimeType);
      return json({ error: 'Ukuran file maksimal 25 MB.' }, 413);
    }

    const attachmentId = randomUUID();
    const objectKey = `${fileInfo.resourceType}:${publicId}`;
    const [attachment] = await sql`
      INSERT INTO flowboard_item_attachments
        (id, project_key, item_id, file_name, mime_type, size_bytes, content_data_url, storage_provider, object_key, external_url, uploaded_by, uploaded_by_email)
      VALUES
        (${attachmentId}, ${project}, ${item.id}, ${fileName}, ${mimeType}, ${actualSize}, '', 'cloudinary', ${objectKey}, '', ${auth.auth.userId}, ${auth.auth.email})
      RETURNING *
    `;

    await sql`
      INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details)
      VALUES (${item.id}, ${auth.auth.userId}, 'attachment.uploaded', ${JSON.stringify({ fileName, mimeType })}::jsonb)
    `;

    return json({ attachment }, 201);
  } catch (error) {
    if (missingSchema(error) || missingCloudinaryConstraint(error)) {
      return json({ error: 'Fitur lampiran memerlukan migration 017_cloudinary_attachments.sql.' }, 503);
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
      SELECT id, item_id, mime_type, storage_provider, object_key
      FROM flowboard_item_attachments WHERE project_key = ${project} AND id = ${id}
    `;
    if (!existing) return json({ error: 'Lampiran tidak ditemukan.' }, 404);
    if (!(await can(auth.auth, project, 'item.edit', String(existing.item_id)))) {
      return json({ error: 'Anda tidak berhak menghapus lampiran ini.' }, 403);
    }
    if (existing.storage_provider === 'cloudinary' && existing.object_key) {
      const result = await deleteCloudinaryAsset(String(existing.object_key), String(existing.mime_type));
      if (result.result !== 'ok' && result.result !== 'not found') {
        return json({ error: 'Cloudinary gagal menghapus file lampiran.' }, 502);
      }
    }
    await sql`DELETE FROM flowboard_item_attachments WHERE project_key = ${project} AND id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    throw error;
  }
}
