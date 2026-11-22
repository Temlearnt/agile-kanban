import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { validateSafeImageSource } from '../../../lib/ux-helpers.mjs';

const validProjectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const validCardId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,100}$/.test(value) ? value : null;
const validItemId = (value: unknown) => typeof value === 'string' && /^[0-9a-f-]{8,64}$/i.test(value.trim()) ? value.trim() : null;
const reviewStatuses = new Set(['pending', 'approved', 'changes_requested']);

function migrationMissing(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

function normalizeUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function providerFor(url: string) {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes('figma.com')) return 'figma';
  if (host.includes('zeplin.io')) return 'zeplin';
  if (host.includes('framer.com')) return 'framer';
  if (host.includes('sketch.com')) return 'sketch';
  return 'other';
}

async function itemForCard(projectKey: string, cardId: string) {
  const [item] = await sql!`SELECT id, legacy_card_id, visibility FROM flowboard_items WHERE project_key = ${projectKey} AND legacy_card_id = ${cardId} AND deleted_at IS NULL`;
  return item as { id: string; legacy_card_id: string | null; visibility: string } | undefined;
}

async function itemById(projectKey: string, itemId: string) {
  const [item] = await sql!`SELECT id, legacy_card_id, visibility FROM flowboard_items WHERE project_key = ${projectKey} AND id = ${itemId} AND deleted_at IS NULL`;
  return item as { id: string; legacy_card_id: string | null; visibility: string } | undefined;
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
      if (!item) return json({ links: [] });
      const permission = item.visibility === 'confidential' ? 'item.view_confidential' : item.visibility === 'shared' ? 'item.view_shared' : 'item.view_internal';
      if (!await can(authenticated.auth, projectKey, permission, item.id)) return json({ links: [] });
      itemIds = [item.id];
    } else {
      const items = await sql`SELECT id FROM flowboard_items WHERE project_key = ${projectKey} AND deleted_at IS NULL`;
      itemIds = [...await visibleItemIds(authenticated.auth, projectKey, items.map((item) => String(item.id)))];
    }
    if (!itemIds.length) return json({ links: [] });
    let links: Array<Record<string, unknown>>;
    try {
      links = await sql`
        SELECT link.id, link.item_id, item.legacy_card_id AS card_id, link.url, link.provider, link.title,
          link.thumbnail_url, link.frame_image_url, link.review_status, link.version, link.reviewed_by, link.reviewed_at,
          link.created_by, link.created_at, link.updated_at
        FROM flowboard_design_links link
        JOIN flowboard_items item ON item.id = link.item_id
        WHERE item.project_key = ${projectKey} AND link.item_id = ANY(${itemIds}) AND link.deleted_at IS NULL
        ORDER BY link.created_at DESC
      `;
    } catch (error) {
      if (!migrationMissing(error)) throw error;
      links = await sql`
        SELECT link.id, link.item_id, item.legacy_card_id AS card_id, link.url, link.provider, link.title,
          link.thumbnail_url, '' AS frame_image_url, link.review_status, link.version, link.reviewed_by, link.reviewed_at,
          link.created_by, link.created_at, link.updated_at
        FROM flowboard_design_links link
        JOIN flowboard_items item ON item.id = link.item_id
        WHERE item.project_key = ${projectKey} AND link.item_id = ANY(${itemIds}) AND link.deleted_at IS NULL
        ORDER BY link.created_at DESC
      `;
    }
    return json({ links });
  } catch (error) {
    if (migrationMissing(error)) return json({ links: [], migrationRequired: true });
    throw error;
  }
}

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const projectKey = validProjectKey(body.project);
  const cardId = validCardId(body.cardId);
  const itemId = validItemId(body.itemId);
  const linkUrl = normalizeUrl(body.url);
  if (!projectKey || (!cardId && !itemId) || !linkUrl) return json({ error: 'Project, item/task, atau URL desain tidak valid.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
  const thumbnail = normalizeUrl(body.thumbnailUrl);
  const frameImageRaw = typeof body.frameImageUrl === 'string' ? body.frameImageUrl : '';
  const frameImageUrl = validateSafeImageSource(frameImageRaw);
  if (frameImageRaw.trim() && frameImageUrl === null) {
    return json({ error: 'Gambar frame harus berupa URL HTTPS atau unggahan PNG/JPG/WEBP maksimal 2 MB.' }, 400);
  }
  try {
    const item = itemId ? await itemById(projectKey, itemId) : await itemForCard(projectKey, cardId!);
    if (!item || !await can(authenticated.auth, projectKey, 'item.edit', item.id)) {
      return json({ error: 'Anda tidak berhak menambahkan tautan desain pada item ini.' }, 403);
    }
    const safeFrame = frameImageUrl || '';
    let link: Record<string, unknown>;
    try {
      const [inserted] = await sql`
        INSERT INTO flowboard_design_links (id, project_key, item_id, url, provider, title, thumbnail_url, frame_image_url, created_by)
        VALUES (${randomUUID()}, ${projectKey}, ${item.id}, ${linkUrl}, ${providerFor(linkUrl)}, ${title}, ${thumbnail}, ${safeFrame}, ${authenticated.auth.userId})
        RETURNING id, item_id, url, provider, title, thumbnail_url, frame_image_url, review_status, version, created_at, updated_at
      `;
      link = inserted;
    } catch (error) {
      if (!migrationMissing(error)) throw error;
      const [inserted] = await sql`
        INSERT INTO flowboard_design_links (id, project_key, item_id, url, provider, title, thumbnail_url, created_by)
        VALUES (${randomUUID()}, ${projectKey}, ${item.id}, ${linkUrl}, ${providerFor(linkUrl)}, ${title}, ${thumbnail}, ${authenticated.auth.userId})
        RETURNING id, item_id, url, provider, title, thumbnail_url, review_status, version, created_at, updated_at
      `;
      link = { ...inserted, frame_image_url: '' };
    }
    await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${authenticated.auth.userId}, 'design.link_added', ${JSON.stringify({ linkId: link.id })}::jsonb)`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${projectKey}, 'design.link_created', 'design_link', ${link.id})`;
    return json({ link: { ...link, cardId: item.legacy_card_id || cardId || '' } }, 201);
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Tautan desain memerlukan migration 006.' }, 503);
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
  const id = typeof body.id === 'string' ? body.id : '';
  if (!projectKey || !id) return json({ error: 'Project atau tautan tidak valid.' }, 400);
  const frameImageRaw = typeof body.frameImageUrl === 'string' ? body.frameImageUrl : undefined;
  const frameImageUrl = frameImageRaw !== undefined ? validateSafeImageSource(frameImageRaw) : undefined;
  if (frameImageRaw !== undefined && frameImageRaw.trim() && frameImageUrl === null) {
    return json({ error: 'Gambar frame harus berupa URL HTTPS atau unggahan PNG/JPG/WEBP maksimal 2 MB.' }, 400);
  }
  try {
    const [link] = await sql`
      SELECT link.id, link.item_id, link.review_status FROM flowboard_design_links link
      JOIN flowboard_items item ON item.id = link.item_id
      WHERE link.id = ${id} AND item.project_key = ${projectKey} AND link.deleted_at IS NULL
    `;
    if (!link) return json({ error: 'Tautan desain tidak ditemukan.' }, 404);
    if (!await can(authenticated.auth, projectKey, 'item.edit', String(link.item_id))) return json({ error: 'Anda tidak berhak mengubah tautan desain.' }, 403);
    const reviewStatus = typeof body.reviewStatus === 'string' && reviewStatuses.has(body.reviewStatus) ? body.reviewStatus : link.review_status;
    let updated: Record<string, unknown>;
    try {
      const [row] = await sql`
        UPDATE flowboard_design_links SET
          title = COALESCE(${typeof body.title === 'string' ? body.title.trim().slice(0, 180) : null}, title),
          thumbnail_url = COALESCE(${normalizeUrl(body.thumbnailUrl)}, thumbnail_url),
          frame_image_url = COALESCE(${frameImageUrl !== undefined ? frameImageUrl : null}, frame_image_url),
          review_status = ${reviewStatus},
          reviewed_by = CASE WHEN ${reviewStatus} <> ${link.review_status} THEN ${authenticated.auth.userId} ELSE reviewed_by END,
          reviewed_at = CASE WHEN ${reviewStatus} <> ${link.review_status} THEN now() ELSE reviewed_at END,
          version = version + 1, updated_at = now()
        WHERE id = ${id}
        RETURNING id, item_id, url, provider, title, thumbnail_url, frame_image_url, review_status, version, reviewed_by, reviewed_at, updated_at
      `;
      updated = row;
    } catch (error) {
      if (!migrationMissing(error)) throw error;
      const [row] = await sql`
        UPDATE flowboard_design_links SET
          title = COALESCE(${typeof body.title === 'string' ? body.title.trim().slice(0, 180) : null}, title),
          thumbnail_url = COALESCE(${normalizeUrl(body.thumbnailUrl)}, thumbnail_url),
          review_status = ${reviewStatus},
          reviewed_by = CASE WHEN ${reviewStatus} <> ${link.review_status} THEN ${authenticated.auth.userId} ELSE reviewed_by END,
          reviewed_at = CASE WHEN ${reviewStatus} <> ${link.review_status} THEN now() ELSE reviewed_at END,
          version = version + 1, updated_at = now()
        WHERE id = ${id}
        RETURNING id, item_id, url, provider, title, thumbnail_url, review_status, version, reviewed_by, reviewed_at, updated_at
      `;
      updated = { ...row, frame_image_url: '' };
    }
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${projectKey}, 'design.link_reviewed', 'design_link', ${id}, ${JSON.stringify({ reviewStatus })}::jsonb)`;
    return json({ link: updated });
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Tautan desain memerlukan migration 007.' }, 503);
    throw error;
  }
}

export async function DELETE(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const projectKey = validProjectKey(url.searchParams.get('project'));
  const id = url.searchParams.get('id') || '';
  if (!projectKey || !id) return json({ error: 'Project atau tautan tidak valid.' }, 400);
  try {
    const [link] = await sql`SELECT link.id, link.item_id FROM flowboard_design_links link JOIN flowboard_items item ON item.id = link.item_id WHERE link.id = ${id} AND item.project_key = ${projectKey}`;
    if (!link) return json({ error: 'Tautan desain tidak ditemukan.' }, 404);
    if (!await can(authenticated.auth, projectKey, 'item.edit', String(link.item_id))) return json({ error: 'Anda tidak berhak menghapus tautan desain.' }, 403);
    await sql`UPDATE flowboard_design_links SET deleted_at = now(), updated_at = now() WHERE id = ${id}`;
    await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${projectKey}, 'design.link_deleted', 'design_link', ${id})`;
    return json({ ok: true });
  } catch (error) {
    if (migrationMissing(error)) return json({ error: 'Tautan desain memerlukan migration 007.' }, 503);
    throw error;
  }
}
