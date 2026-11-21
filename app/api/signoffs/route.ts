import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const project = validProject(new URL(request.url).searchParams.get('project'));
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  const hasAccess =
    (await can(auth.auth, project, 'item.view_internal')) ||
    (await can(auth.auth, project, 'item.view_shared'));
  if (!hasAccess) return json({ error: 'Proyek tidak ditemukan atau akses ditolak.' }, 404);

  try {
    const [signoffs, projectRow, sharedDocs, releases] = await Promise.all([
      sql`SELECT id, target_type, target_id, target_label, decision, comment, signed_by_email, created_at
          FROM flowboard_signoffs WHERE project_key = ${project} ORDER BY created_at DESC LIMIT 60`,
      sql`SELECT data, release_major, release_minor, release_patch FROM flowboard_projects WHERE project_key = ${project}`,
      sql`SELECT id, title, type, status, current_version, updated_at
          FROM flowboard_documents WHERE project_key = ${project} AND visibility IN ('shared','internal') ORDER BY updated_at DESC LIMIT 20`,
      sql`SELECT id, version, title, status, released_at FROM flowboard_releases WHERE project_key = ${project} ORDER BY created_at DESC LIMIT 15`,
    ]);

    const cards = Array.isArray((projectRow[0]?.data as { cards?: unknown[] })?.cards)
      ? ((projectRow[0].data as { cards: Array<Record<string, unknown>> }).cards)
      : [];
    const cols = Array.isArray((projectRow[0]?.data as { columns?: unknown[] })?.columns)
      ? ((projectRow[0].data as { columns: Array<{ id?: string; name?: string }> }).columns)
      : [];
    const doneIds = new Set(
      cols.filter((c) => /done|selesai|complete/i.test(`${c.id || ''} ${c.name || ''}`)).map((c) => String(c.id))
    );
    const doneCards = cards.filter((c) => doneIds.has(String(c.columnId || ''))).length;

    return json({
      signoffs,
      summary: {
        totalCards: cards.length,
        doneCards,
        completionRate: cards.length ? Math.round((doneCards / cards.length) * 100) : 0,
        sharedDocs,
        releases,
      },
    });
  } catch (error) {
    if (missingSchema(error)) {
      return json({
        signoffs: [],
        summary: { totalCards: 0, doneCards: 0, completionRate: 0, sharedDocs: [], releases: [] },
        migrationRequired: true,
      });
    }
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
  const project = validProject(body.project);
  const targetType = clean(body.targetType, 20);
  const targetId = clean(body.targetId, 120) || 'project-uat';
  const targetLabel = clean(body.targetLabel, 200);
  const decision = clean(body.decision, 30);
  const comment = clean(body.comment, 2000);

  if (
    !project ||
    !['document', 'release', 'uat'].includes(targetType) ||
    !['approved', 'changes_requested'].includes(decision) ||
    !targetLabel
  ) {
    return json({ error: 'Data sign-off tidak lengkap atau tidak valid.' }, 400);
  }

  const canSign =
    (await can(auth.auth, project, 'doc.approve')) ||
    (await can(auth.auth, project, 'item.view_shared')) ||
    (await can(auth.auth, project, 'qa.execute'));
  if (!canSign) return json({ error: 'Anda tidak memiliki akses memberikan sign-off.' }, 403);

  try {
    const [signoff] = await sql`
      INSERT INTO flowboard_signoffs
        (id, project_key, target_type, target_id, target_label, decision, comment, signed_by_user_id, signed_by_email)
      VALUES
        (${randomUUID()}, ${project}, ${targetType}, ${targetId}, ${targetLabel}, ${decision}, ${comment}, ${auth.auth.userId}, ${auth.auth.email})
      RETURNING *
    `;
    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
      VALUES (${auth.auth.userId}, ${project}, ${`signoff.${decision}`}, ${targetType}, ${targetId}, ${JSON.stringify({ targetLabel })}::jsonb)
    `;
    return json({ signoff }, 201);
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 011 diperlukan.' }, 503);
    throw error;
  }
}
