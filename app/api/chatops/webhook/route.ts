import { randomUUID, timingSafeEqual } from 'node:crypto';
import { authenticate, json } from '../../../../lib/api-auth';
import { normalizeBoardSnapshot } from '../../../../lib/board-schema';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { dispatchOutboundNotification } from '../../../../lib/outbound-notifications';
import { can } from '../../../../lib/permissions';
import { checkRateLimit } from '../../../../lib/rate-limit';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

function safeMatch(secret: string, received: string | null) {
  if (!received || secret.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(secret), Buffer.from(received));
}

function projection(projectKey: string) {
  const compact = projectKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return compact || 'FB';
}

async function replyTelegramIfConfigured(projectKey: string, chatId: string, text: string) {
  if (!sql || !chatId) return;
  try {
    const [ch] = await sql`
      SELECT target FROM flowboard_notification_channels
      WHERE project_key = ${projectKey} AND channel_type = 'telegram' AND enabled = true
      ORDER BY created_at DESC LIMIT 1
    `;
    if (!ch) return;
    const parts = String(ch.target).split(':');
    if (parts.length < 3) return;
    const botToken = `${parts[0]}:${parts[1]}`;
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4_000),
      body: JSON.stringify({ chat_id: chatId, text }),
    }).catch(() => undefined);
  } catch {
    /* non-blocking reply */
  }
}

/**
 * Two-way ChatOps endpoint for Telegram Bot slash commands (/task, /status, /comment, /incident, /list)
 * and Discord/Generic slash command webhooks.
 */
export async function POST(request: Request) {
  if (!sql) return databaseUnavailable();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body harus berupa JSON.' }, 400);
  }

  const urlProject = validProject(new URL(request.url).searchParams.get('project'));
  const project = validProject(body.project || urlProject);
  if (!project) return json({ error: 'Project key wajib disertakan (?project=...).' }, 400);

  let actorUserId = 'chatops-bot';
  let actorLabel = 'ChatOps';
  const configuredSecret = process.env.FLOWBOARD_CHATOPS_SECRET || '';
  const tgSecret = request.headers.get('x-telegram-bot-api-secret-token');
  const genericSecret = request.headers.get('x-flowboard-chatops-secret');

  if (configuredSecret && (safeMatch(configuredSecret, tgSecret) || safeMatch(configuredSecret, genericSecret))) {
    // Verified bot webhook
  } else {
    const authRes = await authenticate(request);
    if ('response' in authRes) return authRes.response;
    if (!(await can(authRes.auth, project, 'item.edit'))) {
      return json({ error: 'Anda tidak berhak menjalankan perintah ChatOps di proyek ini.' }, 403);
    }
    actorUserId = authRes.auth.userId;
    actorLabel = authRes.auth.email?.split('@')[0] || 'User';
  }

  const rl = checkRateLimit(`chatops:${project}`, 60, 60_000);
  if (!rl.allowed) return json({ error: 'Terlalu banyak perintah ChatOps.' }, 429);

  // Extract normalized command text from Telegram update OR generic ChatOps payload
  let rawText = '';
  let telegramChatId = '';
  const tgMessage = body.message && typeof body.message === 'object' ? (body.message as Record<string, unknown>) : null;
  if (tgMessage) {
    rawText = clean(tgMessage.text, 1000);
    const chat = tgMessage.chat && typeof tgMessage.chat === 'object' ? (tgMessage.chat as Record<string, unknown>) : null;
    telegramChatId = chat?.id ? String(chat.id) : '';
    const from = tgMessage.from && typeof tgMessage.from === 'object' ? (tgMessage.from as Record<string, unknown>) : null;
    if (from?.username || from?.first_name) {
      actorLabel = String(from.username ? `@${from.username}` : from.first_name).slice(0, 60);
    }
  } else {
    rawText = clean(body.commandText || body.text || body.content, 1000);
    if (typeof body.author === 'string' && body.author.trim()) {
      actorLabel = body.author.trim().slice(0, 60);
    }
  }

  if (!rawText) return json({ ok: true, ignored: true });

  const trimmed = rawText.replace(/^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?/i, '/$1').trim();
  const [cmdRaw, ...restTokens] = trimmed.split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase();
  const restText = restTokens.join(' ').trim();

  const respond = async (message: string, extra: Record<string, unknown> = {}) => {
    if (telegramChatId) {
      await replyTelegramIfConfigured(project, telegramChatId, message);
    }
    return json({ ok: true, reply: message, ...extra });
  };

  if (cmd === '/help' || cmd === '/start') {
    return respond(
      [
        `Perintah FlowBoard (${project}):`,
        '/list — Lihat 8 kartu aktif terbaru',
        '/task <judul> — Buat kartu baru di kolom pertama',
        '/status <ITEM-KEY> <kolom> — Pindahkan kartu (mis. /status FB-12 review)',
        '/comment <ITEM-KEY> <pesan> — Tambah komentar ke kartu',
        '/incident <judul> — Buka laporan insiden produksi',
      ].join('\n')
    );
  }

  if (cmd === '/list') {
    const items = await sql`
      SELECT item_key, title, status, priority
      FROM flowboard_items
      WHERE project_key = ${project} AND deleted_at IS NULL AND visibility != 'confidential'
      ORDER BY updated_at DESC
      LIMIT 8
    `;
    const lines = items.length
      ? items.map((it) => `• ${it.item_key} [${it.status}/${it.priority}] ${it.title}`).join('\n')
      : 'Belum ada item aktif.';
    return respond(`Item terbaru (${project}):\n${lines}`, { items });
  }

  if (cmd === '/task') {
    if (!restText) return respond('Format: /task <judul tugas>');
    const [projRow] = await sql`SELECT data, revision FROM flowboard_projects WHERE project_key = ${project}`;
    if (!projRow) return respond('Proyek tidak ditemukan.');
    const board = normalizeBoardSnapshot(projRow.data);
    const firstCol = String((board.columns[0] as { id?: unknown } | undefined)?.id || 'backlog');

    await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
    const [counter] = await sql`
      UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${project}
      RETURNING next_number - 1 AS number
    `;
    const itemKey = `${projection(project)}-${counter.number}`;
    const itemId = randomUUID();
    const cardId = randomUUID();
    const now = new Date().toISOString();
    const card = {
      id: cardId,
      columnId: firstCol,
      title: restText.slice(0, 300),
      description: `Dibuat lewat ChatOps oleh ${actorLabel}.`,
      epic: 'ChatOps',
      priority: 'medium',
      assignee: { name: 'Belum ditugaskan', initials: 'FB' },
      dueDate: '',
      checklist: [],
      createdAt: now,
      updatedAt: now,
      visibility: 'internal',
    };

    await sql`
      INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, visibility, created_by, attributes)
      VALUES (${itemId}, ${project}, ${itemKey}, ${cardId}, 'task', ${card.title}, ${card.description}, ${firstCol}, 'medium', 'internal', ${actorUserId}, ${JSON.stringify(card)}::jsonb)
    `;
    const nextBoard = { ...board, cards: [...board.cards, card] };
    await sql`
      UPDATE flowboard_projects
      SET data = ${JSON.stringify(nextBoard)}::jsonb, revision = revision + 1, updated_at = now()
      WHERE project_key = ${project}
    `;

    return respond(`Kartu ${itemKey} dibuat di kolom "${firstCol}": ${card.title}`, { itemKey, cardId });
  }

  if (cmd === '/status') {
    const itemKey = (restTokens[0] || '').toUpperCase();
    const targetColQuery = restTokens.slice(1).join(' ').trim().toLowerCase();
    if (!itemKey || !targetColQuery) return respond('Format: /status <FB-123> <nama/id kolom>');

    const [item] = await sql`
      SELECT id, item_key, legacy_card_id, title, status
      FROM flowboard_items
      WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
    `;
    if (!item) return respond(`Item ${itemKey} tidak ditemukan.`);

    const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
    if (!projRow) return respond('Proyek tidak ditemukan.');
    const board = normalizeBoardSnapshot(projRow.data);
    const matchedCol = board.columns.find((col) => {
      const c = col as { id?: unknown; title?: unknown };
      const idStr = String(c.id || '').toLowerCase();
      const titleStr = String(c.title || '').toLowerCase();
      return idStr === targetColQuery || titleStr === targetColQuery || titleStr.includes(targetColQuery);
    }) as { id?: unknown; title?: unknown } | undefined;

    if (!matchedCol?.id) {
      const availableCols = board.columns.map((c) => String((c as { id?: unknown }).id || '')).join(', ');
      return respond(`Kolom "${targetColQuery}" tidak ditemukan. Kolom tersedia: ${availableCols}`);
    }

    const nextColId = String(matchedCol.id);
    const nextCards = board.cards.map((raw) => {
      const c = raw as unknown as Record<string, unknown>;
      return String(c.id) === String(item.legacy_card_id)
        ? { ...c, columnId: nextColId, updatedAt: new Date().toISOString() }
        : c;
    });
    await sql`
      UPDATE flowboard_projects
      SET data = ${JSON.stringify({ ...board, cards: nextCards })}::jsonb, revision = revision + 1, updated_at = now()
      WHERE project_key = ${project}
    `;
    await sql`
      UPDATE flowboard_items
      SET status = ${nextColId}, revision = revision + 1, updated_at = now()
      WHERE id = ${item.id}
    `;
    await dispatchOutboundNotification({
      projectKey: project,
      kind: 'item.status_changed',
      payload: {
        itemKey: String(item.item_key),
        title: String(item.title),
        from: String(item.status),
        to: String(matchedCol.title || nextColId),
      },
    }).catch(() => undefined);

    return respond(`${item.item_key} dipindahkan ke "${String(matchedCol.title || nextColId)}".`, { itemKey: item.item_key, column: nextColId });
  }

  if (cmd === '/comment') {
    const itemKey = (restTokens[0] || '').toUpperCase();
    const commentText = restTokens.slice(1).join(' ').trim();
    if (!itemKey || !commentText) return respond('Format: /comment <FB-123> <isi komentar>');

    const [item] = await sql`
      SELECT id, item_key, legacy_card_id FROM flowboard_items
      WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
    `;
    if (!item) return respond(`Item ${itemKey} tidak ditemukan.`);

    await sql`
      INSERT INTO flowboard_comments (id, project_key, item_id, author_user_id, author_name, body)
      VALUES (${randomUUID()}, ${project}, ${item.id}, ${actorUserId}, ${actorLabel}, ${commentText.slice(0, 4000)})
    `;
    return respond(`Komentar ditambahkan ke ${item.item_key}.`, { itemKey: item.item_key });
  }

  if (cmd === '/incident') {
    if (!restText) return respond('Format: /incident <judul insiden>');
    await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
    const [counter] = await sql`
      UPDATE flowboard_item_counters SET next_number = next_number + 1 WHERE project_key = ${project}
      RETURNING next_number - 1 AS number
    `;
    const itemKey = `${projection(project)}-${counter.number}`;
    const itemId = randomUUID();
    const timeline = [{ at: new Date().toISOString(), by: actorLabel, message: 'Dibuka lewat perintah ChatOps.' }];
    await sql`
      INSERT INTO flowboard_items
        (id, project_key, item_key, type, title, description, status, priority, visibility, environment, incident_severity, incident_started_at, incident_timeline, created_by)
      VALUES
        (${itemId}, ${project}, ${itemKey}, 'incident', ${restText.slice(0, 300)}, ${`Dilaporkan oleh ${actorLabel} via ChatOps.`}, 'investigating', 'high', 'internal', 'production', 'high', now(), ${JSON.stringify(timeline)}::jsonb, ${actorUserId})
    `;
    return respond(`Insiden ${itemKey} tercatat (HIGH · production): ${restText}`, { itemKey });
  }

  return respond('Perintah tidak dikenali. Ketik /help untuk daftar perintah.');
}
