import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { hasProjectReadAccess, hasProjectToolsWriteAccess } from '../../../lib/project-tools-policy.mjs';

const projectKey = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : '';
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const missingSchema = (error: unknown) => ['42P01','42703'].includes(String((error as {code?:string})?.code));

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const url = new URL(request.url);
  const project = projectKey(url.searchParams.get('project'));
  if (!project) return json({ error: 'Proyek tidak ditemukan atau akses ditolak.' }, 404);
  const [canViewInternal, canViewShared] = await Promise.all([
    can(auth.auth, project, 'item.view_internal'),
    can(auth.auth, project, 'item.view_shared'),
  ]);
  if (!hasProjectReadAccess({ canViewInternal, canViewShared })) return json({ error: 'Proyek tidak ditemukan atau akses ditolak.' }, 404);
  try {
    const [items, tokens, filters, workflows] = await Promise.all([
      sql`SELECT id FROM flowboard_items WHERE project_key = ${project} AND deleted_at IS NULL`,
      sql`SELECT token_key, category, value, updated_by, updated_at FROM flowboard_design_system_tokens WHERE project_key = ${project} ORDER BY category, token_key`,
      sql`SELECT id, name, query, is_shared, owner_user_id, updated_at FROM flowboard_saved_filters WHERE project_key = ${project} AND (owner_user_id = ${auth.auth.userId} OR is_shared = true) ORDER BY name`,
      sql`SELECT workflow.id, workflow.name, workflow.item_type, workflow.is_default, COALESCE(jsonb_agg(jsonb_build_object('id', state.id, 'key', state.state_key, 'label', state.label, 'position', state.position, 'wipLimit', state.wip_limit, 'color', state.color, 'definitionOfDone', state.definition_of_done) ORDER BY state.position) FILTER (WHERE state.id IS NOT NULL), '[]'::jsonb) AS states FROM flowboard_workflows workflow LEFT JOIN flowboard_workflow_states state ON state.workflow_id = workflow.id WHERE workflow.project_key = ${project} GROUP BY workflow.id ORDER BY workflow.item_type, workflow.name`,
    ]);
    const visible = await visibleItemIds(auth.auth, project, items.map((item) => String(item.id)));
    const annotations = visible.size ? await sql`SELECT annotation.id, annotation.design_link_id, annotation.item_id, item.item_key, link.title AS design_title, annotation.author_user_id, annotation.x, annotation.y, annotation.body, annotation.resolved_at, annotation.created_at FROM flowboard_design_annotations annotation JOIN flowboard_items item ON item.id = annotation.item_id JOIN flowboard_design_links link ON link.id = annotation.design_link_id WHERE item.project_key = ${project} AND annotation.item_id = ANY(${[...visible]}) AND link.deleted_at IS NULL ORDER BY annotation.created_at DESC` : [];
    const canEditDesign = await can(auth.auth, project, 'diagram.edit');
    return json({ tokens: canEditDesign ? tokens : [], filters, workflows: canViewInternal ? workflows : [], annotations, permissions: { design: canEditDesign, workflow: await can(auth.auth, project, 'workflow.manage') } });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Modul ini memerlukan migrasi FlowBoard terbaru.', code: 'PROJECT_TOOLS_SCHEMA_REQUIRED' }, 503);
    throw error;
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = projectKey(body.project);
  const kind = clean(body.kind, 40);
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  const [canViewInternal, canViewShared] = await Promise.all([
    can(auth.auth, project, 'item.view_internal'),
    can(auth.auth, project, 'item.view_shared'),
  ]);
  if (!hasProjectToolsWriteAccess({ canViewInternal, canViewShared })) return json({ error: 'Anda tidak memiliki akses aktif ke proyek ini.' }, 403);
  try {
    if (kind === 'token') {
      if (!await can(auth.auth, project, 'diagram.edit')) return json({ error: 'Izin design system ditolak.' }, 403);
      const key = clean(body.key, 120);
      const category = clean(body.category, 30);
      if (!/^[a-zA-Z0-9._/-]+$/.test(key) || !['color','typography','spacing','component','link'].includes(category) || body.value === undefined) return json({ error: 'Key, kategori, atau nilai token tidak valid.' }, 400);
      const [token] = await sql`INSERT INTO flowboard_design_system_tokens (project_key, token_key, category, value, updated_by) VALUES (${project}, ${key}, ${category}, ${JSON.stringify(body.value)}::jsonb, ${auth.auth.userId}) ON CONFLICT (project_key, token_key) DO UPDATE SET category = EXCLUDED.category, value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now() RETURNING token_key, category, value, updated_by, updated_at`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${auth.auth.userId}, ${project}, 'design.token_updated', 'design_token', ${key})`;
      return json({ token }, 201);
    }
    if (kind === 'annotation') {
      const linkId = clean(body.designLinkId, 100);
      const itemId = clean(body.itemId, 100);
      const x = Number(body.x); const y = Number(body.y); const text = clean(body.body, 3000);
      const [link] = await sql`SELECT link.id, link.item_id, item.visibility FROM flowboard_design_links link JOIN flowboard_items item ON item.id = link.item_id WHERE link.id = ${linkId} AND link.item_id = ${itemId} AND item.project_key = ${project} AND link.deleted_at IS NULL`;
      if (!link || !await can(auth.auth, project, 'diagram.edit', String(link.item_id))) return json({ error: 'Tautan desain tidak ditemukan atau akses ditolak.' }, 404);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1 || !text) return json({ error: 'Posisi anotasi atau komentar tidak valid.' }, 400);
      const [annotation] = await sql`INSERT INTO flowboard_design_annotations (id, design_link_id, item_id, author_user_id, x, y, body) VALUES (${randomUUID()}, ${linkId}, ${itemId}, ${auth.auth.userId}, ${x}, ${y}, ${text}) RETURNING *`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${auth.auth.userId}, ${project}, 'design.annotation_created', 'design_annotation', ${annotation.id})`;
      return json({ annotation }, 201);
    }
    if (kind === 'filter') {
      const name = clean(body.name, 100);
      const query = body.query;
      if (!name || !query || typeof query !== 'object' || Array.isArray(query)) return json({ error: 'Nama dan kriteria filter wajib diisi.' }, 400);
      const [filter] = await sql`INSERT INTO flowboard_saved_filters (id, project_key, owner_user_id, name, query, is_shared) VALUES (${randomUUID()}, ${project}, ${auth.auth.userId}, ${name}, ${JSON.stringify(query)}::jsonb, ${body.isShared === true}) RETURNING *`;
      return json({ filter }, 201);
    }
    if (kind === 'workflow') {
      if (!await can(auth.auth, project, 'workflow.manage')) return json({ error: 'Izin mengelola workflow ditolak.' }, 403);
      const name = clean(body.name, 100); const itemType = clean(body.itemType, 40) || 'task';
      const states = Array.isArray(body.states) ? body.states.slice(0, 20) as Array<Record<string, unknown>> : [];
      const normalized = states.map((state, index) => ({ key: clean(state.key, 60), label: clean(state.label, 100), position: index, wip: state.wipLimit == null ? null : Math.max(1, Math.min(10000, Number(state.wipLimit) || 1)), color: /^#[0-9a-f]{6}$/i.test(String(state.color)) ? String(state.color) : '#64748B', dod: clean(state.definitionOfDone, 2000) }));
      if (!name || normalized.length < 2 || normalized.some((state) => !/^[a-z0-9][a-z0-9_-]*$/i.test(state.key) || !state.label)) return json({ error: 'Workflow memerlukan nama dan minimal dua status dengan key yang valid.' }, 400);
      const workflowId = randomUUID();
      const [workflow] = await sql`INSERT INTO flowboard_workflows (id, project_key, name, item_type, is_default) VALUES (${workflowId}, ${project}, ${name}, ${itemType}, ${body.isDefault === true}) RETURNING *`;
      const stateIds: string[] = [];
      for (const state of normalized) {
        const stateId = randomUUID(); stateIds.push(stateId);
        await sql`INSERT INTO flowboard_workflow_states (id, workflow_id, state_key, label, position, wip_limit, color, definition_of_done) VALUES (${stateId}, ${workflowId}, ${state.key}, ${state.label}, ${state.position}, ${state.wip}, ${state.color}, ${state.dod})`;
      }
      for (let index = 0; index < stateIds.length - 1; index++) await sql`INSERT INTO flowboard_workflow_transitions (id, workflow_id, from_state_id, to_state_id, required_permissions) VALUES (${randomUUID()}, ${workflowId}, ${stateIds[index]}, ${stateIds[index + 1]}, ARRAY['item.transition']::text[])`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${auth.auth.userId}, ${project}, 'workflow.created', 'workflow', ${workflowId})`;
      return json({ workflow }, 201);
    }
    return json({ error: 'Jenis data tidak dikenal.' }, 400);
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Modul ini memerlukan migrasi FlowBoard terbaru.' }, 503);
    if (String((error as { code?: string }).code) === '23505') return json({ error: 'Data dengan nama atau key tersebut sudah ada.' }, 409);
    throw error;
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = projectKey(body.project); const kind = clean(body.kind, 40); const id = clean(body.id, 100);
  if (!project || !id) return json({ error: 'Project atau ID tidak valid.' }, 400);
  const [canViewInternal, canViewShared] = await Promise.all([
    can(auth.auth, project, 'item.view_internal'),
    can(auth.auth, project, 'item.view_shared'),
  ]);
  if (!hasProjectToolsWriteAccess({ canViewInternal, canViewShared })) return json({ error: 'Anda tidak memiliki akses aktif ke proyek ini.' }, 403);
  if (kind === 'annotation') {
    const [annotation] = await sql`SELECT annotation.id, annotation.item_id FROM flowboard_design_annotations annotation JOIN flowboard_items item ON item.id = annotation.item_id WHERE annotation.id = ${id} AND item.project_key = ${project}`;
    if (!annotation || !await can(auth.auth, project, 'diagram.edit', String(annotation.item_id))) return json({ error: 'Anotasi tidak ditemukan atau akses ditolak.' }, 404);
    const [updated] = await sql`UPDATE flowboard_design_annotations SET resolved_at = CASE WHEN ${body.resolved === true} THEN now() ELSE NULL END WHERE id = ${id} RETURNING *`;
    return json({ annotation: updated });
  }
  if (kind === 'filter') {
    const [filter] = await sql`UPDATE flowboard_saved_filters SET name = COALESCE(${typeof body.name === 'string' ? clean(body.name, 100) : null}, name), query = COALESCE(${body.query && typeof body.query === 'object' ? JSON.stringify(body.query) : null}::jsonb, query), is_shared = COALESCE(${typeof body.isShared === 'boolean' ? body.isShared : null}, is_shared), updated_at = now() WHERE id = ${id} AND project_key = ${project} AND owner_user_id = ${auth.auth.userId} RETURNING *`;
    return filter ? json({ filter }) : json({ error: 'Filter tidak ditemukan.' }, 404);
  }
  return json({ error: 'Jenis data tidak dikenal.' }, 400);
}
