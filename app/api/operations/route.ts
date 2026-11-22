import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { runProjectAutomations } from '../../../lib/automations';
import { notifyUsers } from '../../../lib/notifications';

const validProject = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const severityValues = new Set(['low', 'medium', 'high', 'critical']);
const uuid = () => randomUUID();

function migrationError(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === '42P01' || code === '42703';
}

function missingSchema() {
  return json({
    error: 'Modul operasi memerlukan migration 008, 009, dan/atau 010. Terapkan migrasi berurutan setelah membuat backup, lalu coba lagi.',
    code: 'OPERATIONS_MIGRATION_REQUIRED',
    migrations: ['migrations/008_phase2_work_management.sql', 'migrations/009_phase3_specialization.sql', 'migrations/010_qa_grid.sql'],
  }, 503);
}

async function createSpecialItem(project: string, type: 'finding' | 'incident' | 'test_case', title: string, description: string, visibility: string, auth: { userId: string }) {
  await sql!`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
  const [counter] = await sql!`UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${project} RETURNING next_number - 1 AS number`;
  const keyPrefix = project.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'FB';
  const itemKey = `${keyPrefix}-${counter.number}`;
  const id = uuid();
  const [item] = await sql!`INSERT INTO flowboard_items (id, project_key, item_key, type, title, description, status, priority, visibility, created_by)
    VALUES (${id}, ${project}, ${itemKey}, ${type}, ${title}, ${description}, ${type === 'incident' ? 'investigating' : type === 'test_case' ? 'backlog' : 'open'}, ${type === 'finding' ? 'high' : 'medium'}, ${visibility}, ${auth.userId})
    RETURNING id, item_key, type, title, status, priority, visibility, revision, created_at`;
  return item;
}

async function readAccess(auth: { userId: string; email: string }, project: string) {
  return can(auth, project, 'item.view_internal');
}

export async function GET(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  const project = validProject(new URL(request.url).searchParams.get('project'));
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  if (!await readAccess(result.auth, project)) return json({ error: 'Proyek tidak ditemukan atau Anda tidak memiliki akses.' }, 404);
  try {
    const [sprints, releases, environments, testPlans, testCases, testRuns, findings, incidents, traceability] = await Promise.all([
      sql`SELECT sprint.*, COALESCE(jsonb_agg(jsonb_build_object('id', item.id, 'key', item.item_key, 'title', item.title, 'estimate', item.estimate, 'status', item.status)) FILTER (WHERE item.id IS NOT NULL), '[]'::jsonb) AS items
        FROM flowboard_sprints sprint LEFT JOIN flowboard_sprint_items sprint_item ON sprint_item.sprint_id = sprint.id
        LEFT JOIN flowboard_items item ON item.id = sprint_item.item_id AND item.deleted_at IS NULL
        WHERE sprint.project_key = ${project} GROUP BY sprint.id ORDER BY sprint.start_date DESC NULLS LAST, sprint.created_at DESC`,
      sql`SELECT release.*, count(release_item.item_id)::int AS item_count
        FROM flowboard_releases release LEFT JOIN flowboard_release_items release_item ON release_item.release_id = release.id
        WHERE release.project_key = ${project} GROUP BY release.id ORDER BY release.created_at DESC`,
      sql`SELECT id, name, kind, url, pipeline_url, notes, updated_at FROM flowboard_environments WHERE project_key = ${project} ORDER BY name`,
      sql`SELECT id, title, description, status, owner_user_id, created_at, updated_at FROM flowboard_test_plans WHERE project_key = ${project} ORDER BY updated_at DESC`,
      sql`SELECT id, item_key, case_key, title, description, requirement_ref, scenario, preconditions, test_data, test_environment, steps, expected_result, priority, test_type, test_tags, test_status, test_owner, test_revision, created_by_ai, updated_at FROM flowboard_items WHERE project_key = ${project} AND type = 'test_case' AND deleted_at IS NULL ORDER BY case_key NULLS LAST, created_at`,
      sql`SELECT run.id, run.run_key, run.build_version, run.status, run.started_at, run.completed_at, COALESCE(plan.title,'Run mandiri') AS plan_title,
          count(result.id)::int AS total, count(*) FILTER (WHERE result.result = 'passed')::int AS passed,
          count(*) FILTER (WHERE result.result = 'failed')::int AS failed,
          count(*) FILTER (WHERE result.result = 'blocked')::int AS blocked
        FROM flowboard_test_runs run LEFT JOIN flowboard_test_plans plan ON plan.id = run.plan_id
        LEFT JOIN flowboard_test_results result ON result.run_id = run.id
        WHERE run.project_key = ${project} GROUP BY run.id, plan.title ORDER BY run.started_at DESC LIMIT 50`,
      await can(result.auth, project, 'security.manage')
        ? sql`SELECT id, visibility, item_key, title, status, priority, cvss_score, owasp_category, cwe_id, remediation_due_at, accepted_risk, accepted_risk_reason, remediation_evidence, updated_at FROM flowboard_items WHERE project_key = ${project} AND type = 'finding' AND deleted_at IS NULL ORDER BY accepted_risk, cvss_score DESC NULLS LAST`
        : Promise.resolve([]),
      await can(result.auth, project, 'item.view_internal')
        ? sql`SELECT id, visibility, item_key, title, status, incident_severity, incident_started_at, incident_resolved_at, incident_timeline, environment, postmortem_document_id, updated_at FROM flowboard_items WHERE project_key = ${project} AND type = 'incident' AND deleted_at IS NULL ORDER BY incident_started_at DESC NULLS LAST`
        : Promise.resolve([]),
      sql`SELECT link.link_type, source.id AS source_id, source.item_key AS source_key, source.title AS source_title, source.visibility AS source_visibility,
          target.id AS target_id, target.item_key AS target_key, target.title AS target_title, target.visibility AS target_visibility
        FROM flowboard_item_links link JOIN flowboard_items source ON source.id = link.source_item_id
        JOIN flowboard_items target ON target.id = link.target_item_id
        WHERE source.project_key = ${project} AND target.project_key = ${project} AND source.deleted_at IS NULL AND target.deleted_at IS NULL LIMIT 1000`,
    ]);

    const sprintItems = sprints.flatMap((sprint) => (Array.isArray(sprint.items) ? sprint.items : []).map((item: { id: string }) => item.id));
    const traceItemIds = traceability.flatMap((link) => [String(link.source_id), String(link.target_id)]);
    const visible = new Set(await visibleItemIds(result.auth, project, [...new Set([...sprintItems, ...testCases.map((item) => String(item.id)), ...findings.map((item) => String(item.id)), ...incidents.map((item) => String(item.id)), ...traceItemIds])]));
    const safeSprints = sprints.map((sprint) => ({ ...sprint, items: (Array.isArray(sprint.items) ? sprint.items : []).filter((item: { id: string }) => visible.has(item.id)) }));
    const [projSnapshotRow, openCriticalBugs, sprintSnapshots, rawProjectItems, rawTestResults] = await Promise.all([
      sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`.catch(() => []),
      sql`SELECT count(*)::int AS cnt FROM flowboard_item_bugs WHERE project_key = ${project} AND status IN ('open','reopened') AND severity IN ('critical','high')`.catch(() => [{ cnt: 0 }]),
      sql`SELECT sprint_id, snapshot_date, total_points, completed_points, open_cards, in_progress_cards, done_cards
          FROM flowboard_sprint_snapshots
          WHERE project_key = ${project}
          ORDER BY snapshot_date ASC LIMIT 60`.catch(() => []),
      sql`SELECT id, item_key, title, type, status, legacy_card_id
          FROM flowboard_items
          WHERE project_key = ${project} AND type <> 'test_case' AND deleted_at IS NULL
          ORDER BY created_at DESC LIMIT 200`.catch(() => []),
      sql`SELECT r.id, r.run_id, tr.run_key, r.test_case_item_id, item.case_key, item.item_key, r.result, r.actual_result, r.executed_at
          FROM flowboard_test_results r
          JOIN flowboard_test_runs tr ON tr.id = r.run_id
          JOIN flowboard_items item ON item.id = r.test_case_item_id
          WHERE tr.project_key = ${project} AND item.deleted_at IS NULL
          ORDER BY r.executed_at DESC LIMIT 500`.catch(() => []),
    ]);
    const extraVisible = new Set(
      await visibleItemIds(result.auth, project, [
        ...rawProjectItems.map((i) => String(i.id)),
        ...rawTestResults.map((r) => String(r.test_case_item_id)),
      ])
    );
    const projectItems = rawProjectItems
      .filter((i) => extraVisible.has(String(i.id)))
      .map((i) => ({
        id: String(i.id),
        item_key: String(i.item_key),
        title: String(i.title),
        type: String(i.type),
        status: String(i.status),
        legacy_card_id: i.legacy_card_id ? String(i.legacy_card_id) : null,
      }));
    const testResults = rawTestResults
      .filter((r) => extraVisible.has(String(r.test_case_item_id)))
      .map((r) => ({
        id: String(r.id),
        run_id: String(r.run_id),
        run_key: String(r.run_key),
        test_case_item_id: String(r.test_case_item_id),
        case_key: r.case_key ? String(r.case_key) : null,
        item_key: String(r.item_key),
        result: String(r.result),
        actual_result: String(r.actual_result || ''),
        executed_at: String(r.executed_at || ''),
      }));
    const rawBoard = (projSnapshotRow[0]?.data as { cards?: unknown[]; columns?: unknown[] }) || {};
    const rawCards = Array.isArray(rawBoard.cards) ? (rawBoard.cards as Array<Record<string, unknown>>) : [];
    const rawCols = Array.isArray(rawBoard.columns) ? (rawBoard.columns as Array<Record<string, unknown>>) : [];
    const colNameById = new Map(rawCols.map((c) => [String(c.id || ''), String(c.name || c.id || '')]));
    const canSeeConf = await can(result.auth, project, 'item.view_confidential');
    const boardCards = rawCards
      .filter((c) => String(c.visibility || 'internal') !== 'confidential' || canSeeConf)
      .map((c) => ({
        id: String(c.id || ''),
        title: String(c.title || ''),
        epic: String(c.epic || ''),
        columnId: String(c.columnId || ''),
        columnName: colNameById.get(String(c.columnId || '')) || String(c.columnId || ''),
        priority: String(c.priority || 'medium'),
        assigneeName: String(((c.assignee as { name?: unknown })?.name) || 'Unassigned'),
        startDate: typeof c.startDate === 'string' ? c.startDate : '',
        dueDate: typeof c.dueDate === 'string' ? c.dueDate : '',
        blockedBy: Array.isArray(c.blockedBy) ? c.blockedBy.map(String) : [],
        estimatedHours: Number(c.estimatedHours || 0),
        loggedHours: Number(c.loggedHours || 0),
        createdAt: String(c.createdAt || ''),
      }));

    return json({
      sprints: safeSprints, releases, environments, testPlans, testRuns,
      testResults,
      projectItems,
      sprintSnapshots,
      boardCards,
      openCriticalBugs: Number(openCriticalBugs[0]?.cnt || 0),
      testCases: testCases.filter((item) => visible.has(String(item.id))),
      findings: findings.filter((item) => visible.has(String(item.id))).map((item) => ({ item_key: item.item_key, title: item.title, status: item.status, priority: item.priority, cvss_score: item.cvss_score, owasp_category: item.owasp_category, cwe_id: item.cwe_id, remediation_due_at: item.remediation_due_at, accepted_risk: item.accepted_risk, accepted_risk_reason: item.accepted_risk_reason, remediation_evidence: item.remediation_evidence, updated_at: item.updated_at })),
      incidents: incidents.filter((item) => visible.has(String(item.id))).map((item) => ({ item_key: item.item_key, title: item.title, status: item.status, incident_severity: item.incident_severity, incident_started_at: item.incident_started_at, incident_resolved_at: item.incident_resolved_at, incident_timeline: item.incident_timeline, environment: item.environment, postmortem_document_id: item.postmortem_document_id, updated_at: item.updated_at })),
      traceability: traceability.filter((link) => visible.has(String(link.source_id)) && visible.has(String(link.target_id))).map((link) => ({ link_type: link.link_type, source_key: link.source_key, source_title: link.source_title, target_key: link.target_key, target_title: link.target_title })),
      permissions: {
        sprintManage: await can(result.auth, project, 'sprint.manage'),
        testManage: await can(result.auth, project, 'test.manage'),
        qaManage: await can(result.auth, project, 'qa.manage'),
        qaExecute: await can(result.auth, project, 'qa.execute'),
        releaseManage: await can(result.auth, project, 'release.manage'),
        securityManage: await can(result.auth, project, 'security.manage'),
        incidentManage: await can(result.auth, project, 'incident.manage'),
      },
      releaseNotice: 'FlowBoard mencatat rilis dan tidak menjalankan deployment kecuali integrasi pipeline diaktifkan secara terpisah.',
    });
  } catch (error) {
    if (migrationError(error)) return missingSchema();
    throw error;
  }
}

export async function POST(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = validProject(body.project);
  const kind = text(body.kind, 40);
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  try {
    if (kind === 'sprint') {
      if (!await can(result.auth, project, 'sprint.manage')) return json({ error: 'Anda tidak berhak mengelola sprint.' }, 403);
      const name = text(body.name, 160);
      const goal = text(body.goal, 3000);
      const startDate = text(body.startDate, 10) || null;
      const endDate = text(body.endDate, 10) || null;
      if (!name || (startDate && Number.isNaN(Date.parse(startDate))) || (endDate && Number.isNaN(Date.parse(endDate))) || (startDate && endDate && startDate > endDate)) return json({ error: 'Nama atau rentang tanggal sprint tidak valid.' }, 400);
      const [sprint] = await sql`INSERT INTO flowboard_sprints (id, project_key, name, goal, start_date, end_date, created_by) VALUES (${uuid()}, ${project}, ${name}, ${goal}, ${startDate}, ${endDate}, ${result.auth.userId}) RETURNING *`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'sprint.created', 'sprint', ${sprint.id})`;
      return json({ sprint }, 201);
    }
    if (kind === 'sprint_item') {
      const sprintId = text(body.sprintId, 80);
      const rawItemKey = text(body.itemKey, 80);
      const itemKey = rawItemKey.toUpperCase();
      const [sprint] = await sql`SELECT id FROM flowboard_sprints WHERE id::text = ${sprintId} AND project_key = ${project}`;
      const [item] = await sql`SELECT id, visibility FROM flowboard_items WHERE project_key = ${project} AND (item_key = ${itemKey} OR id::text = ${rawItemKey}) AND deleted_at IS NULL LIMIT 1`;
      if (!sprint || !item) return json({ error: 'Sprint atau item tidak ditemukan.' }, 404);
      if (!await can(result.auth, project, 'sprint.manage') || !await can(result.auth, project, 'item.edit', String(item.id))) return json({ error: 'Anda tidak berhak menambahkan item ke sprint.' }, 403);
      await sql`INSERT INTO flowboard_sprint_items (sprint_id, item_id, added_by) VALUES (${sprint.id}, ${item.id}, ${result.auth.userId}) ON CONFLICT DO NOTHING`;
      return json({ ok: true });
    }
    if (kind === 'release_item') {
      const releaseId = text(body.releaseId, 80);
      const rawItemKey = text(body.itemKey, 80);
      const itemKey = rawItemKey.toUpperCase();
      const [release] = await sql`SELECT id FROM flowboard_releases WHERE id::text = ${releaseId} AND project_key = ${project}`;
      const [item] = await sql`SELECT id FROM flowboard_items WHERE project_key = ${project} AND (item_key = ${itemKey} OR id::text = ${rawItemKey}) AND deleted_at IS NULL LIMIT 1`;
      if (!release || !item) return json({ error: 'Rilis atau item tidak ditemukan.' }, 404);
      if (!await can(result.auth, project, 'release.manage') || !await can(result.auth, project, 'item.edit', String(item.id))) return json({ error: 'Anda tidak berhak menambahkan item ke rilis.' }, 403);
      await sql`INSERT INTO flowboard_release_items (release_id, item_id) VALUES (${release.id}, ${item.id}) ON CONFLICT DO NOTHING`;
      return json({ ok: true });
    }
    if (kind === 'release') {
      if (!await can(result.auth, project, 'release.manage')) return json({ error: 'Anda tidak berhak mengelola rilis.' }, 403);
      const version = text(body.version, 40);
      const title = text(body.title, 180);
      if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) return json({ error: 'Versi harus mengikuti format semantik, misalnya 1.2.3.' }, 400);
      const [release] = await sql`INSERT INTO flowboard_releases (id, project_key, version, title, notes, created_by) VALUES (${uuid()}, ${project}, ${version}, ${title}, ${text(body.notes, 20_000)}, ${result.auth.userId}) RETURNING *`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'release.planned', 'release', ${release.id})`;
      return json({ release, notice: 'Rilis tercatat. Deployment tidak dijalankan.' }, 201);
    }
    if (kind === 'finding') {
      if (!await can(result.auth, project, 'security.manage') || !await can(result.auth, project, 'item.view_confidential')) return json({ error: 'Anda tidak berhak membuat temuan Security confidential.' }, 403);
      const title = text(body.title, 500);
      const description = text(body.description, 20_000);
      if (!title) return json({ error: 'Judul temuan wajib diisi.' }, 400);
      const item = await createSpecialItem(project, 'finding', title, description, 'confidential', result.auth);
      await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${result.auth.userId}, 'security.finding_created', '{}'::jsonb)`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'security.finding_created', 'item', ${item.id})`;
      return json({ finding: item }, 201);
    }
    if (kind === 'incident') {
      if (!await can(result.auth, project, 'incident.manage')) return json({ error: 'Anda tidak berhak mencatat insiden.' }, 403);
      const title = text(body.title, 500);
      if (!title) return json({ error: 'Judul insiden wajib diisi.' }, 400);
      const severity = severityValues.has(String(body.severity)) ? String(body.severity) : 'medium';
      const item = await createSpecialItem(project, 'incident', title, text(body.description, 20_000), 'internal', result.auth);
      const [incident] = await sql`UPDATE flowboard_items SET incident_severity = ${severity}, incident_started_at = now(), incident_timeline = ${JSON.stringify([{ at: new Date().toISOString(), by: result.auth.userId, message: 'Insiden dicatat.' }])}::jsonb WHERE id = ${item.id} RETURNING item_key, title, status, incident_severity, incident_started_at, incident_timeline`;
      await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${result.auth.userId}, 'incident.created', ${JSON.stringify({ severity })}::jsonb)`;
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'incident.created', 'item', ${item.id})`;
      return json({ incident }, 201);
    }
    if (kind === 'environment') {
      if (!await can(result.auth, project, 'release.manage')) return json({ error: 'Anda tidak berhak mengelola environment.' }, 403);
      const name = text(body.name, 120);
      const envKind = ['development','staging','production','custom'].includes(String(body.environmentKind)) ? String(body.environmentKind) : '';
      if (!name || !envKind) return json({ error: 'Nama dan jenis environment wajib diisi.' }, 400);
      const [environment] = await sql`INSERT INTO flowboard_environments (id, project_key, name, kind, url, pipeline_url, notes, created_by) VALUES (${uuid()}, ${project}, ${name}, ${envKind}, ${text(body.url, 1000) || null}, ${text(body.pipelineUrl, 1000) || null}, ${text(body.notes, 3000)}, ${result.auth.userId}) RETURNING *`;
      return json({ environment }, 201);
    }
    if (kind === 'test_plan') {
      if (!await can(result.auth, project, 'qa.manage')) return json({ error: 'Anda tidak berhak mengelola test plan.' }, 403);
      const title = text(body.title, 180);
      if (!title) return json({ error: 'Judul test plan wajib diisi.' }, 400);
      const [plan] = await sql`INSERT INTO flowboard_test_plans (id, project_key, title, description, owner_user_id, created_by) VALUES (${uuid()}, ${project}, ${title}, ${text(body.description, 10_000)}, ${result.auth.userId}, ${result.auth.userId}) RETURNING *`;
      return json({ plan }, 201);
    }
    if (kind === 'test_case') {
      if (!await can(result.auth, project, 'qa.manage')) return json({ error: 'Anda tidak berhak membuat test case.' }, 403);
      const title = text(body.title, 500);
      if (!title) return json({ error: 'Judul test case wajib diisi.' }, 400);
      const item = await createSpecialItem(project, 'test_case', title, text(body.description, 20_000), 'internal', result.auth);
      await sql`INSERT INTO flowboard_test_case_counters(project_key,next_number) VALUES (${project},1) ON CONFLICT(project_key) DO NOTHING`;
      const [counter] = await sql`UPDATE flowboard_test_case_counters SET next_number=next_number+1 WHERE project_key=${project} RETURNING next_number-1 AS number`;
      const caseKey = `TC-${String(counter.number).padStart(3,'0')}`;
      await sql`UPDATE flowboard_items SET case_key=${caseKey}, requirement_ref=${text(body.requirementRef,500)}, scenario=${text(body.scenario,2000) || title}, preconditions=${text(body.preconditions,5000)}, test_data=${text(body.testData,5000)}, test_environment=${text(body.environment,200)}, steps=${JSON.stringify(Array.isArray(body.steps) ? body.steps.slice(0,100) : [])}::jsonb, expected_result=${text(body.expectedResult,5000)}, test_type=${['functional','regression','smoke','negative','api','ui'].includes(String(body.testType)) ? String(body.testType) : 'functional'}, test_tags=${JSON.stringify(Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === 'string').slice(0,30).map((tag) => tag.slice(0,50)) : [])}::text[], test_status='ready', test_owner=${result.auth.userId} WHERE id=${item.id}`;
      await sql`INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details) VALUES (${item.id}, ${result.auth.userId}, 'test_case.created', '{}'::jsonb)`;
      return json({ testCase: { ...item, case_key: caseKey }, }, 201);
    }
    if (kind === 'test_cases_bulk') {
      if (!await can(result.auth, project, 'qa.manage')) return json({ error: 'Anda tidak berhak mengimpor test case.' }, 403);
      if (!Array.isArray(body.cases) || body.cases.length < 1 || body.cases.length > 100) return json({ error: 'Impor harus berisi 1 sampai 100 baris.' }, 400);
      const created = [];
      for (const value of body.cases) {
        if (!value || typeof value !== 'object') continue;
        const row = value as Record<string, unknown>;
        const title = text(row.scenario,500);
        if (!title) continue;
        const sourceId = body.duplicatePolicy === 'duplicate' ? '' : text(row.testId,160);
        const steps = text(row.steps,20_000).split(/\r?\n/).filter(Boolean).slice(0,100).map((line) => ({ action:line.replace(/^\s*\d+[.)]\s*/,''), expected:'' }));
        const tags = Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === 'string').slice(0,30).map((tag) => tag.trim().slice(0,50)) : text(row.tags,1500).split(/[;,]/).map((tag) => tag.trim().slice(0,50)).filter(Boolean);
        const testStatus = ['draft','ready','obsolete'].includes(String(row.testStatus)) ? String(row.testStatus) : 'ready';
        if (sourceId) {
          const [existing] = await sql`SELECT id,test_revision FROM flowboard_items WHERE project_key=${project} AND type='test_case' AND (import_source_id=${sourceId} OR case_key=${sourceId}) AND deleted_at IS NULL`;
          if (existing) {
            if (body.duplicatePolicy === 'skip') continue;
            if (!await can(result.auth,project,'qa.manage',String(existing.id))) continue;
            await sql`UPDATE flowboard_items SET title=${title}, scenario=${text(row.scenario,2000)}, requirement_ref=${text(row.requirementRef,500)}, preconditions=${text(row.preconditions,5000)}, test_data=${text(row.testData,5000)}, test_environment=${text(row.environment,200)}, steps=${JSON.stringify(steps)}::jsonb, expected_result=${text(row.expectedResult,5000)}, priority=${['low','medium','high','urgent'].includes(String(row.priority))?String(row.priority):'medium'}, test_type=${['functional','regression','smoke','negative','api','ui'].includes(String(row.testType))?String(row.testType):'functional'}, test_tags=${JSON.stringify(tags)}::text[],test_status=${testStatus},test_revision=test_revision+1, revision=revision+1, updated_at=now() WHERE id=${existing.id}`;
            created.push({id:existing.id,updated:true,title});
            continue;
          }
        }
        const item = await createSpecialItem(project,'test_case',title,[text(row.preconditions,5000),text(row.testData,5000),text(row.expectedResult,5000)].filter(Boolean).join('\n\n'), 'internal', result.auth);
        await sql`INSERT INTO flowboard_test_case_counters(project_key,next_number) VALUES (${project},1) ON CONFLICT(project_key) DO NOTHING`;
        const [counter] = await sql`UPDATE flowboard_test_case_counters SET next_number=next_number+1 WHERE project_key=${project} RETURNING next_number-1 AS number`;
        const caseKey = `TC-${String(counter.number).padStart(3,'0')}`;
        await sql`UPDATE flowboard_items SET case_key=${caseKey}, import_source_id=${sourceId || null}, requirement_ref=${text(row.requirementRef,500)}, scenario=${title}, preconditions=${text(row.preconditions,5000)}, test_data=${text(row.testData,5000)}, test_environment=${text(row.environment,200)}, steps=${JSON.stringify(steps)}::jsonb, expected_result=${text(row.expectedResult,5000)}, test_type=${['functional','regression','smoke','negative','api','ui'].includes(String(row.testType)) ? String(row.testType) : 'functional'},test_tags=${JSON.stringify(tags)}::text[],test_status=${testStatus}, test_owner=${result.auth.userId} WHERE id=${item.id}`;
        created.push({ id:item.id, case_key:caseKey, title });
      }
      return json({ created }, 201);
    }
    if (kind === 'test_run') {
      if (!await can(result.auth, project, 'qa.execute')) return json({ error: 'Anda tidak berhak menjalankan test.' }, 403);
      const planId = text(body.planId, 80);
      if (planId) {
        const [plan] = await sql`SELECT id FROM flowboard_test_plans WHERE id = ${planId} AND project_key = ${project}`;
        if (!plan) return json({ error: 'Test plan tidak ditemukan.' }, 404);
      }
      const environmentId = text(body.environmentId, 80);
      if (environmentId) {
        const [environment] = await sql`SELECT id FROM flowboard_environments WHERE id = ${environmentId} AND project_key = ${project}`;
        if (!environment) return json({ error: 'Environment tidak ditemukan di proyek ini.' }, 404);
      }
      const runId = uuid();
      await sql`INSERT INTO flowboard_test_run_counters(project_key,next_number) VALUES (${project},1) ON CONFLICT(project_key) DO NOTHING`;
      const [counter] = await sql`UPDATE flowboard_test_run_counters SET next_number=next_number+1 WHERE project_key=${project} RETURNING next_number-1 AS number`;
      const runKey = `RUN-${String(counter.number).padStart(3,'0')}`;
      const [run] = await sql`INSERT INTO flowboard_test_runs (id, project_key, plan_id, build_version, environment_id, started_by, run_key) VALUES (${runId}, ${project}, ${planId || null}, ${text(body.buildVersion, 80)}, ${environmentId || null}, ${result.auth.userId}, ${runKey}) RETURNING *`;
      return json({ run }, 201);
    }
    if (kind === 'test_result') {
      if (!await can(result.auth, project, 'qa.execute')) return json({ error: 'Anda tidak berhak mencatat hasil test.' }, 403);
      const runId = text(body.runId, 80);
      const rawKey = text(body.testCaseKey, 80);
      const itemKey = rawKey.toUpperCase();
      const outcome = ['passed','failed','blocked','skipped'].includes(String(body.result)) ? String(body.result) : '';
      const [run] = await sql`SELECT run.id FROM flowboard_test_runs run WHERE run.project_key = ${project} AND (run.id::text = ${runId} OR run.run_key = ${runId}) LIMIT 1`;
      const [testCase] = await sql`SELECT id, type, visibility FROM flowboard_items WHERE project_key = ${project} AND (item_key = ${itemKey} OR case_key = ${itemKey} OR id::text = ${rawKey}) AND deleted_at IS NULL LIMIT 1`;
      if (!run || testCase?.type !== 'test_case' || !outcome) return json({ error: 'Run, test case, atau hasil tidak valid.' }, 400);
      const viewPermission = testCase.visibility === 'confidential' ? 'item.view_confidential' : testCase.visibility === 'shared' ? 'item.view_shared' : 'item.view_internal';
      if (!await can(result.auth, project, viewPermission, String(testCase.id))) return json({ error: 'Anda tidak berhak melihat test case ini.' }, 404);
      const [saved] = await sql`INSERT INTO flowboard_test_results (id, run_id, test_case_item_id, result, actual_result, executed_by) VALUES (${uuid()}, ${run.id}, ${testCase.id}, ${outcome}, ${text(body.actualResult, 5000)}, ${result.auth.userId}) ON CONFLICT (run_id, test_case_item_id) DO UPDATE SET result = EXCLUDED.result, actual_result = EXCLUDED.actual_result, executed_by = EXCLUDED.executed_by, executed_at = now() RETURNING *`;
      if (outcome === 'failed') {
        void runProjectAutomations({
          projectKey: project,
          trigger: 'test_run_failed',
          itemIds: [String(testCase.id)],
          actorUserId: result.auth.userId,
          contextLabel: itemKey,
        }).catch(() => undefined);
      }
      return json({ result: saved });
    }
    if (kind === 'run_sla_check') {
      if (!await can(result.auth, project, 'sprint.manage') && !await can(result.auth, project, 'project.manage')) {
        return json({ error: 'Hanya PM atau Admin yang dapat menjalankan pemindaian SLA & snapshot sprint.' }, 403);
      }
      const today = new Date().toISOString().slice(0, 10);
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      const rawBoard = (projRow?.data as { cards?: unknown[]; columns?: unknown[] }) || {};
      const rawCards = Array.isArray(rawBoard.cards) ? (rawBoard.cards as Array<Record<string, unknown>>) : [];
      const doneColIds = new Set(
        (Array.isArray(rawBoard.columns) ? (rawBoard.columns as Array<Record<string, unknown>>) : [])
          .filter((c) => /done|complete|selesai|closed|verified|launched/i.test(`${String(c.id || '')} ${String(c.name || '')}`))
          .map((c) => String(c.id || ''))
      );
      const overdueCards = rawCards.filter((c) => {
        const due = typeof c.dueDate === 'string' ? c.dueDate : '';
        return due && due < today && !doneColIds.has(String(c.columnId || ''));
      });

      const activeSprints = await sql`SELECT id FROM flowboard_sprints WHERE project_key = ${project} AND status = 'active' LIMIT 1`;
      if (activeSprints[0]) {
        const doneCount = rawCards.filter((c) => doneColIds.has(String(c.columnId || ''))).length;
        const inProgCount = rawCards.filter((c) => /progress|review|executing|fix|qa/i.test(String(c.columnId || ''))).length;
        const openCount = Math.max(0, rawCards.length - doneCount - inProgCount);
        const totalPoints = rawCards.reduce((sum, c) => sum + (Number(c.estimatedHours) || 1), 0);
        const completedPoints = rawCards
          .filter((c) => doneColIds.has(String(c.columnId || '')))
          .reduce((sum, c) => sum + (Number(c.estimatedHours) || 1), 0);
        await sql`
          INSERT INTO flowboard_sprint_snapshots (id, project_key, sprint_id, snapshot_date, total_points, completed_points, open_cards, in_progress_cards, done_cards)
          VALUES (${uuid()}, ${project}, ${String(activeSprints[0].id)}, ${today}::date, ${totalPoints}, ${completedPoints}, ${openCount}, ${inProgCount}, ${doneCount})
          ON CONFLICT (project_key, sprint_id, snapshot_date) DO UPDATE SET
            total_points = EXCLUDED.total_points,
            completed_points = EXCLUDED.completed_points,
            open_cards = EXCLUDED.open_cards,
            in_progress_cards = EXCLUDED.in_progress_cards,
            done_cards = EXCLUDED.done_cards
        `.catch(() => undefined);
      }

      const overdueItems = overdueCards.length
        ? await sql`SELECT id FROM flowboard_items WHERE project_key = ${project} AND legacy_card_id = ANY(${overdueCards.map((c) => String(c.id || ''))}) AND deleted_at IS NULL`
        : [];
      const overdueIds = overdueItems.map((i) => String(i.id));

      let automationSummary = { matchedRules: 0, movedCards: 0 };
      if (overdueIds.length > 0) {
        automationSummary = await runProjectAutomations({
          projectKey: project,
          trigger: 'sla_overdue_check',
          itemIds: overdueIds,
          actorUserId: result.auth.userId,
          contextLabel: `${overdueCards.length} kartu overdue`,
        }).catch(() => ({ matchedRules: 0, movedCards: 0 }));

        const members = await sql`SELECT DISTINCT user_id FROM flowboard_project_members WHERE project_key = ${project} AND user_id IS NOT NULL`;
        await notifyUsers({
          userIds: members.map((m) => String(m.user_id)),
          projectKey: project,
          kind: 'sla.overdue',
          payload: {
            summary: `${overdueCards.length} kartu melewati tanggal jatuh tempo (${today}).`,
          },
        });
      }

      return json({
        ok: true,
        overdueCount: overdueCards.length,
        snapshotRecorded: Boolean(activeSprints[0]),
        automationSummary,
      });
    }
    return json({ error: 'Jenis operasi tidak dikenal.' }, 400);
  } catch (error) {
    if (migrationError(error)) return missingSchema();
    if ((error as { code?: string }).code === '23505') return json({ error: 'Data dengan nama atau versi tersebut sudah ada.' }, 409);
    throw error;
  }
}

export async function PATCH(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = validProject(body.project);
  const kind = text(body.kind, 40);
  const id = text(body.id, 80);
  if (!project || !id) return json({ error: 'Project atau ID tidak valid.' }, 400);
  try {
    if (kind === 'sprint') {
      if (!await can(result.auth, project, 'sprint.manage')) return json({ error: 'Anda tidak berhak mengelola sprint.' }, 403);
      const status = ['planned','active','completed','cancelled'].includes(String(body.status)) ? String(body.status) : 'planned';
      const [sprint] = await sql`UPDATE flowboard_sprints SET name = COALESCE(${typeof body.name === 'string' ? text(body.name, 160) : null}, name), goal = COALESCE(${typeof body.goal === 'string' ? text(body.goal, 3000) : null}, goal), status = ${status}, updated_at = now() WHERE id = ${id} AND project_key = ${project} RETURNING *`;
      if (!sprint) return json({ error: 'Sprint tidak ditemukan.' }, 404);
      return json({ sprint });
    }
    if (kind === 'release') {
      if (!await can(result.auth, project, 'release.manage')) return json({ error: 'Anda tidak berhak mengelola rilis.' }, 403);
      const status = ['draft','planned','released','cancelled'].includes(String(body.status)) ? String(body.status) : 'planned';
      const [release] = await sql`UPDATE flowboard_releases SET status = ${status}, notes = COALESCE(${typeof body.notes === 'string' ? text(body.notes, 20_000) : null}, notes), released_at = CASE WHEN ${status} = 'released' THEN COALESCE(released_at, now()) ELSE released_at END, updated_at = now() WHERE id = ${id} AND project_key = ${project} RETURNING *`;
      if (!release) return json({ error: 'Rilis tidak ditemukan.' }, 404);
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, ${'release.' + status}, 'release', ${id})`;
      return json({ release, notice: 'FlowBoard hanya mencatat rilis; deployment tidak dijalankan.' });
    }
    if (kind === 'test_case') {
      if (!await can(result.auth, project, 'qa.manage', id)) return json({ error: 'Test case tidak ditemukan atau Anda tidak berhak mengelolanya.' }, 404);
      const expectedRevision = Number(body.revision);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) return json({ error: 'Versi baris tidak valid; muat ulang sebelum menyimpan.' }, 400);
      const steps = Array.isArray(body.steps) ? body.steps.slice(0,100).map((step) => ({ action:text((step as Record<string,unknown>)?.action,2000), expected:text((step as Record<string,unknown>)?.expected,2000) })) : [];
      const tags = Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === 'string').slice(0,30).map((tag) => tag.trim().slice(0,50)) : [];
      const testType = ['functional','regression','smoke','negative','api','ui'].includes(String(body.testType)) ? String(body.testType) : 'functional';
      const testStatus = ['draft','ready','obsolete'].includes(String(body.testStatus)) ? String(body.testStatus) : 'ready';
      const [item] = await sql`UPDATE flowboard_items SET title=${text(body.scenario,500)}, description=COALESCE(${typeof body.description === 'string' ? text(body.description,20000) : null},description), requirement_ref=${text(body.requirementRef,500)}, scenario=${text(body.scenario,2000)}, preconditions=${text(body.preconditions,5000)}, test_data=${text(body.testData,5000)}, test_environment=${text(body.environment,200)}, steps=${JSON.stringify(steps)}::jsonb, expected_result=${text(body.expectedResult,5000)}, priority=${['low','medium','high','urgent'].includes(String(body.priority)) ? String(body.priority) : 'medium'}, test_type=${testType}, test_tags=${JSON.stringify(tags)}::text[], test_status=${testStatus}, test_revision=test_revision+1, revision=revision+1, updated_at=now() WHERE id=${id} AND project_key=${project} AND type='test_case' AND deleted_at IS NULL AND test_revision=${expectedRevision} RETURNING id, case_key, item_key, title, description, scenario, requirement_ref, preconditions, test_data, test_environment, steps, expected_result, priority, test_type, test_tags, test_status, test_revision, updated_at`;
      if (!item) return json({ error: 'Baris berubah sejak terakhir dimuat. Salin perubahan Anda, muat ulang, lalu gabungkan secara manual.', code:'QA_REVISION_CONFLICT' }, 409);
      return json({ testCase:item });
    }
    if (kind === 'finding') {
      const itemKey = text(body.itemKey, 32).toUpperCase();
      const [current] = await sql`SELECT id, visibility FROM flowboard_items WHERE project_key = ${project} AND item_key = ${itemKey} AND type = 'finding' AND deleted_at IS NULL`;
      if (!current || !await can(result.auth, project, 'security.manage', String(current.id))) return json({ error: 'Temuan tidak ditemukan atau Anda tidak berhak mengelolanya.' }, 404);
      const cvss = body.cvssScore === null || body.cvssScore === '' ? null : Number(body.cvssScore);
      if (cvss !== null && (!Number.isFinite(cvss) || cvss < 0 || cvss > 10)) return json({ error: 'CVSS harus antara 0 dan 10.' }, 400);
      const accepted = body.acceptedRisk === true;
      const acceptedRiskReason = text(body.acceptedRiskReason, 3000);
      if (accepted && !acceptedRiskReason) return json({ error: 'Alasan penerimaan risiko wajib diisi.' }, 400);
      const dueAt = text(body.remediationDueAt, 40);
      if (dueAt && Number.isNaN(Date.parse(dueAt))) return json({ error: 'Batas waktu remediasi tidak valid.' }, 400);
      const [finding] = await sql`UPDATE flowboard_items SET cvss_score = ${cvss}, owasp_category = ${text(body.owaspCategory, 120)}, cwe_id = ${text(body.cweId, 40)}, remediation_due_at = ${dueAt || null}::timestamptz, accepted_risk = ${accepted}, accepted_risk_reason = ${accepted ? acceptedRiskReason : ''}, remediation_evidence = ${text(body.remediationEvidence, 10_000)}, updated_at = now() WHERE id = ${current.id} RETURNING item_key, title, cvss_score, owasp_category, cwe_id, remediation_due_at, accepted_risk, accepted_risk_reason, remediation_evidence, updated_at`;
      if (!finding) return json({ error: 'Temuan keamanan tidak ditemukan.' }, 404);
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'security.finding_updated', 'item', ${itemKey})`;
      return json({ finding });
    }
    if (kind === 'incident') {
      const itemKey = text(body.itemKey, 32).toUpperCase();
      const [current] = await sql`SELECT id, visibility FROM flowboard_items WHERE project_key = ${project} AND item_key = ${itemKey} AND type = 'incident' AND deleted_at IS NULL`;
      if (!current || !await can(result.auth, project, 'incident.manage', String(current.id))) return json({ error: 'Insiden tidak ditemukan atau Anda tidak berhak memperbaruinya.' }, 404);
      const severity = severityValues.has(String(body.severity)) ? String(body.severity) : 'medium';
      const timelineMessage = text(body.timelineEntry, 2000);
      if (!timelineMessage && body.resolve !== true) return json({ error: 'Catatan timeline wajib diisi saat memperbarui insiden.' }, 400);
      const entry = { at: new Date().toISOString(), by: result.auth.userId, message: timelineMessage || 'Insiden ditandai selesai.' };
      const [incident] = await sql`UPDATE flowboard_items SET incident_severity = ${severity}, incident_timeline = incident_timeline || ${JSON.stringify(entry)}::jsonb, incident_resolved_at = CASE WHEN ${body.resolve === true} THEN now() ELSE incident_resolved_at END, status = CASE WHEN ${body.resolve === true} THEN 'resolved' ELSE status END, updated_at = now() WHERE id = ${current.id} RETURNING item_key, title, status, incident_severity, incident_started_at, incident_resolved_at, incident_timeline, updated_at`;
      if (!incident) return json({ error: 'Insiden tidak ditemukan.' }, 404);
      await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${result.auth.userId}, ${project}, 'incident.updated', 'item', ${incident.item_key})`;
      return json({ incident });
    }
    return json({ error: 'Jenis operasi tidak dikenal.' }, 400);
  } catch (error) {
    if (migrationError(error)) return missingSchema();
    throw error;
  }
}
