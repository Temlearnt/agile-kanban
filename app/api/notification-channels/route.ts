import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { dispatchOutboundNotification } from '../../../lib/outbound-notifications';
import { isEmailConfigured } from '../../../lib/email-sender';
import { can } from '../../../lib/permissions';
import { checkRateLimit } from '../../../lib/rate-limit';
import { resolveAndValidatePublicUrl } from '../../../lib/ssrf-guard.mjs';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const CHANNEL_TYPES = new Set(['slack', 'discord', 'telegram', 'webhook', 'email']);
const ALLOWED_EVENTS = new Set([
  '*',
  'item.mention',
  'item.status_changed',
  'bug.created',
  'automation.triggered',
  'signoff.recorded',
  'sla.overdue',
  'ops.deploy',
  'ops.incident',
]);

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
  if (!(await can(auth.auth, project, 'item.view_internal'))) {
    return json({ error: 'Akses proyek ditolak.' }, 404);
  }

  try {
    const channels = await sql`
      SELECT id, project_key, channel_type, name, target, events, enabled, last_dispatched_at, created_at
      FROM flowboard_notification_channels
      WHERE project_key = ${project}
      ORDER BY created_at DESC
    `;
    const canManage =
      (await can(auth.auth, project, 'workflow.manage')) ||
      (await can(auth.auth, project, 'project.manage'));
    return json({
      channels: channels.map((ch) => ({
        ...ch,
        // Mask webhook secret suffix in read responses for safety
        target_masked:
          ch.channel_type === 'email'
            ? String(ch.target)
            : ch.channel_type === 'telegram'
              ? (() => {
                  const parts = String(ch.target).split(':');
                  return parts.length >= 3
                    ? `bot:${parts[0]}:***:chat_${parts[2]}${parts[3] ? `:topic_${parts[3]}` : ''}`
                    : 'telegram:***';
                })()
              : `${String(ch.target).slice(0, 38)}...`,
      })),
      canManage,
      emailConfigured: isEmailConfigured(),
    });
  } catch (error) {
    if (missingSchema(error)) {
      return json({
        channels: [],
        migrationRequired: true,
        migrations: ['migrations/012_production_upgrade.sql'],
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
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'workflow.manage')) && !(await can(auth.auth, project, 'project.manage'))) {
    return json({ error: 'Hanya PM/Admin yang dapat mengatur kanal notifikasi.' }, 403);
  }

  if (body.kind === 'test') {
    const rl = checkRateLimit(`notif:test:${auth.auth.userId}`, 5, 60_000);
    if (!rl.allowed) {
      return json({ error: `Terlalu sering mengirim tes notifikasi (${rl.retryAfterSeconds}d).` }, 429);
    }
    const result = await dispatchOutboundNotification({
      projectKey: project,
      kind: 'automation.triggered',
      payload: {
        trigger: 'manual_test',
        context: `Uji koneksi Slack/Discord/Email oleh ${auth.auth.email}`,
      },
    });
    return json({ ok: true, result });
  }

  const channelType = clean(body.channelType, 20);
  const name = clean(body.name, 100);
  const target = clean(body.target, 1000);
  if (!CHANNEL_TYPES.has(channelType) || !name || !target) {
    return json({ error: 'Jenis kanal, nama, dan URL/email target wajib diisi.' }, 400);
  }

  if (channelType === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      return json({ error: 'Format alamat email tujuan tidak valid.' }, 400);
    }
  } else if (channelType === 'telegram') {
    const parts = target.split(':');
    const botToken = parts.length >= 3 ? `${parts[0]}:${parts[1]}` : '';
    const chatId = parts[2]?.trim() || '';
    const topicId = parts[3]?.trim() || '';
    if (
      !/^\d{6,16}:[A-Za-z0-9_-]{20,}$/.test(botToken) ||
      !/^-?\d{5,20}$/.test(chatId) ||
      (topicId && !/^\d{1,12}$/.test(topicId))
    ) {
      return json(
        { error: 'Format target Telegram harus: <bot_token>:<chat_id> (atau :<topic_id> untuk grup forum).' },
        400
      );
    }
  } else {
    const check = await resolveAndValidatePublicUrl(target);
    if (!check.ok) {
      return json({ error: check.reason || 'Webhook URL ditolak oleh keamanan SSRF.' }, 400);
    }
  }

  const events = Array.isArray(body.events)
    ? [...new Set(body.events.map(String).filter((e) => ALLOWED_EVENTS.has(e)))]
    : ['item.mention', 'bug.created', 'automation.triggered', 'signoff.recorded'];

  try {
    const [channel] = await sql`
      INSERT INTO flowboard_notification_channels (id, project_key, channel_type, name, target, events, enabled, created_by)
      VALUES (${randomUUID()}, ${project}, ${channelType}, ${name}, ${target}, ${events}, true, ${auth.auth.userId})
      RETURNING id, project_key, channel_type, name, events, enabled, created_at
    `;
    await sql`
      INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
      VALUES (${auth.auth.userId}, ${project}, 'notification_channel.created', 'channel', ${channel.id}, ${JSON.stringify({ channelType, name })}::jsonb)
    `.catch(() => undefined);
    return json({ channel }, 201);
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Memerlukan migrations/012_production_upgrade.sql.' }, 503);
    if ((error as { code?: string })?.code === '23514') {
      return json({ error: 'Tipe kanal Telegram memerlukan migrations/015_devops_mcp_chatops.sql.' }, 503);
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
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
  const id = clean(body.id, 80);
  if (!project || !id) return json({ error: 'Parameter tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'workflow.manage')) && !(await can(auth.auth, project, 'project.manage'))) {
    return json({ error: 'Izin ditolak.' }, 403);
  }

  try {
    const [channel] = await sql`
      UPDATE flowboard_notification_channels
      SET enabled = ${body.enabled === true}, updated_at = now()
      WHERE project_key = ${project} AND id = ${id}
      RETURNING id, enabled
    `;
    if (!channel) return json({ error: 'Kanal tidak ditemukan.' }, 404);
    return json({ channel });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 012 diperlukan.' }, 503);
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
  if (!(await can(auth.auth, project, 'workflow.manage')) && !(await can(auth.auth, project, 'project.manage'))) {
    return json({ error: 'Izin ditolak.' }, 403);
  }
  try {
    await sql`DELETE FROM flowboard_notification_channels WHERE project_key = ${project} AND id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return json({ error: 'Migration 012 diperlukan.' }, 503);
    throw error;
  }
}
