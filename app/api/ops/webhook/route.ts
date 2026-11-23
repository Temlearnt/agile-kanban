import { randomUUID, timingSafeEqual } from 'node:crypto';
import { authenticate, json } from '../../../../lib/api-auth';
import { runProjectAutomations } from '../../../../lib/automations';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { dispatchOutboundNotification } from '../../../../lib/outbound-notifications';
import { can } from '../../../../lib/permissions';
import { checkRateLimit } from '../../../../lib/rate-limit';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

function safeTokenMatch(secret: string, received: string | null) {
  if (!received || secret.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(secret), Buffer.from(received));
}

function projection(projectKey: string) {
  const compact = projectKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return compact || 'FB';
}

export async function POST(request: Request) {
  if (!sql) return databaseUnavailable();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON yang valid.' }, 400);
  }

  const project = validProject(body.project || new URL(request.url).searchParams.get('project'));
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);

  // Auth mode 1: Bearer PAT / Neon JWT with project permissions
  // Auth mode 2: Shared FLOWBOARD_OPS_WEBHOOK_SECRET header for CI/Alertmanager webhooks
  let actorUserId: string | null = null;
  let viaWebhookSecret = false;

  const opsSecret = process.env.FLOWBOARD_OPS_WEBHOOK_SECRET || '';
  const headerSecret = request.headers.get('x-flowboard-ops-secret');
  if (opsSecret && safeTokenMatch(opsSecret, headerSecret)) {
    viaWebhookSecret = true;
  } else {
    const authRes = await authenticate(request);
    if ('response' in authRes) return authRes.response;
    actorUserId = authRes.auth.userId;
    const eventKind = clean(body.event, 40).toLowerCase() || 'deploy';
    const requiredPerm =
      eventKind === 'incident'
        ? 'incident.manage'
        : eventKind === 'finding'
          ? 'security.manage'
          : 'release.manage';
    if (!(await can(authRes.auth, project, requiredPerm))) {
      return json({ error: `Anda tidak memiliki izin (${requiredPerm}) untuk webhook operasi ini.` }, 403);
    }
  }

  const rl = checkRateLimit(`ops:webhook:${project}`, 60, 60_000);
  if (!rl.allowed) {
    return json({ error: `Rate limit webhook tercapai. Tunggu ${rl.retryAfterSeconds} detik.` }, 429);
  }

  const [projRow] = await sql`SELECT project_key, name FROM flowboard_projects WHERE project_key = ${project}`;
  if (!projRow) return json({ error: 'Proyek tidak ditemukan.' }, 404);

  const event = clean(body.event, 40).toLowerCase() || 'deploy';

  if (event === 'deploy') {
    const envName = clean(body.environment, 120) || 'production';
    const envKindRaw = clean(body.environmentKind, 30).toLowerCase();
    const envKind = ['development', 'staging', 'production', 'custom'].includes(envKindRaw)
      ? envKindRaw
      : envName.toLowerCase().includes('prod')
        ? 'production'
        : envName.toLowerCase().includes('stag')
          ? 'staging'
          : envName.toLowerCase().includes('dev')
            ? 'development'
            : 'custom';
    const version = clean(body.version, 40) || '0.0.0';
    const status = clean(body.status, 30).toLowerCase() === 'failed' ? 'failed' : 'succeeded';
    const commitSha = clean(body.commitSha, 64);
    const pipelineUrl = clean(body.pipelineUrl, 1000);
    const appUrl = clean(body.url, 1000);
    const notesSummary = [
      `[${status.toUpperCase()} · v${version}${commitSha ? ` · ${commitSha.slice(0, 8)}` : ''}]`,
      clean(body.notes, 2000),
      `Synced ${new Date().toISOString()}`,
    ]
      .filter(Boolean)
      .join(' ');

    const [environment] = await sql`
      INSERT INTO flowboard_environments (id, project_key, name, kind, url, pipeline_url, notes, created_by)
      VALUES (${randomUUID()}, ${project}, ${envName}, ${envKind}, ${appUrl || null}, ${pipelineUrl || null}, ${notesSummary}, ${actorUserId || 'ci-webhook'})
      ON CONFLICT (project_key, name) DO UPDATE SET
        kind = EXCLUDED.kind,
        url = COALESCE(EXCLUDED.url, flowboard_environments.url),
        pipeline_url = COALESCE(EXCLUDED.pipeline_url, flowboard_environments.pipeline_url),
        notes = EXCLUDED.notes,
        updated_at = now()
      RETURNING *
    `;

    let release = null;
    if (status === 'succeeded' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
      const [existingRelease] = await sql`
        SELECT id FROM flowboard_releases WHERE project_key = ${project} AND version = ${version} LIMIT 1
      `;
      if (existingRelease) {
        const [upd] = await sql`
          UPDATE flowboard_releases
          SET status = 'released', released_at = COALESCE(released_at, now()), updated_at = now()
          WHERE id = ${existingRelease.id}
          RETURNING *
        `;
        release = upd;
      } else {
        const [ins] = await sql`
          INSERT INTO flowboard_releases (id, project_key, version, title, notes, status, released_at, created_by)
          VALUES (${randomUUID()}, ${project}, ${version}, ${`Deploy ${envName} v${version}`}, ${notesSummary}, 'released', now(), ${actorUserId || 'ci-webhook'})
          RETURNING *
        `;
        release = ins;
      }
    }

    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
      VALUES (${actorUserId}, ${project}, ${`ops.deploy_${status}`}, 'environment', ${environment.id}, ${JSON.stringify({ envName, version, commitSha, viaWebhookSecret })}::jsonb)
    `.catch(() => undefined);

    await runProjectAutomations({
      projectKey: project,
      trigger: status === 'succeeded' ? 'deploy_succeeded' : 'deploy_failed',
      actorUserId,
      contextLabel: `${envName} v${version}`,
    }).catch(() => undefined);

    await dispatchOutboundNotification({
      projectKey: project,
      kind: 'ops.deploy',
      payload: {
        title: `Deploy ${envName} v${version} (${status.toUpperCase()})${commitSha ? ` · ${commitSha.slice(0, 7)}` : ''}`,
      },
    }).catch(() => undefined);

    return json({ ok: true, environment, release }, 201);
  }

  if (event === 'incident') {
    const title = clean(body.title, 400);
    if (!title) return json({ error: 'Judul insiden wajib diisi.' }, 400);
    const severity = ['low', 'medium', 'high', 'critical'].includes(clean(body.severity, 20).toLowerCase())
      ? clean(body.severity, 20).toLowerCase()
      : 'high';
    const envName = clean(body.environment, 120) || 'production';
    const description = clean(body.description, 15_000);

    await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
    const [counter] = await sql`
      UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${project}
      RETURNING next_number - 1 AS number
    `;
    const itemKey = `${projection(project)}-${counter.number}`;
    const itemId = randomUUID();
    const timeline = [
      {
        at: new Date().toISOString(),
        by: actorUserId || 'ops-webhook',
        message: description || `Insiden otomatis dibuka dari webhook (${envName}).`,
      },
    ];

    const [incident] = await sql`
      INSERT INTO flowboard_items
        (id, project_key, item_key, type, title, description, status, priority, visibility, environment, incident_severity, incident_started_at, incident_timeline, created_by)
      VALUES
        (${itemId}, ${project}, ${itemKey}, 'incident', ${title}, ${description}, 'investigating', ${severity}, 'internal', ${envName}, ${severity}, now(), ${JSON.stringify(timeline)}::jsonb, ${actorUserId})
      RETURNING id, item_key, title, status, incident_severity, environment, incident_started_at
    `;

    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
      VALUES (${actorUserId}, ${project}, 'ops.incident_opened', 'item', ${itemId}, ${JSON.stringify({ itemKey, severity, envName })}::jsonb)
    `.catch(() => undefined);

    await runProjectAutomations({
      projectKey: project,
      trigger: 'incident_opened',
      itemIds: [itemId],
      actorUserId,
      contextLabel: `[${itemKey}] ${title}`,
    }).catch(() => undefined);

    await dispatchOutboundNotification({
      projectKey: project,
      kind: 'ops.incident',
      payload: {
        itemKey,
        title: `[${severity.toUpperCase()} · ${envName}] ${title}`,
      },
    }).catch(() => undefined);

    return json({ ok: true, incident }, 201);
  }

  if (event === 'finding') {
    const title = clean(body.title, 400);
    if (!title) return json({ error: 'Judul temuan keamanan wajib diisi.' }, 400);
    const description = clean(body.description, 15_000);
    const priority = ['low', 'medium', 'high', 'critical'].includes(clean(body.severity, 20).toLowerCase())
      ? clean(body.severity, 20).toLowerCase()
      : 'high';

    await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
    const [counter] = await sql`
      UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${project}
      RETURNING next_number - 1 AS number
    `;
    const itemKey = `${projection(project)}-${counter.number}`;
    const itemId = randomUUID();
    const [finding] = await sql`
      INSERT INTO flowboard_items
        (id, project_key, item_key, type, title, description, status, priority, visibility, cwe_id, owasp_category, created_by)
      VALUES
        (${itemId}, ${project}, ${itemKey}, 'finding', ${title}, ${description}, 'open', ${priority}, 'confidential', ${clean(body.cweId, 40)}, ${clean(body.owaspCategory, 120)}, ${actorUserId})
      RETURNING id, item_key, title, status, priority
    `;
    return json({ ok: true, finding }, 201);
  }

  return json({ error: 'Jenis event ops tidak dikenal. Gunakan: deploy | incident | finding.' }, 400);
}
