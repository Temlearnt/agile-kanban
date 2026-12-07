import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { normalizeBoardSnapshot } from '../../../lib/board-schema';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

const VALID_PRIORITIES = new Set(['urgent', 'high', 'medium', 'low', 'none']);
const VALID_WORK_TYPES = new Set(['feature', 'bug', 'task', 'spike']);

function toDbPriority(p: string) {
  if (p === 'urgent') return 'critical';
  if (p === 'high' || p === 'medium' || p === 'low') return p;
  return 'low';
}

function toDbType(t: string) {
  if (t === 'feature') return 'story';
  if (t === 'bug') return 'bug';
  return 'task';
}

const MCP_TOOLS = [
  {
    name: 'list_tasks',
    description: 'Daftar tugas/bug/item proyek FlowBoard (dapat difilter status, priority, atau includeArchived).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        status: { type: 'string' },
        priority: { type: 'string' },
        includeArchived: { type: 'boolean' },
        limit: { type: 'number' },
      },
      required: ['project'],
    },
  },
  {
    name: 'get_task_context',
    description: 'Ambil konteks lengkap 1 item (deskripsi, checklist, komentar, relasi, design tokens & link frame, serta endpoint QA terkait).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
      },
      required: ['project', 'itemKey'],
    },
  },
  {
    name: 'create_task',
    description: 'Buat kartu/tugas baru di papan proyek FlowBoard.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        columnId: { type: 'string' },
        priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low', 'none'] },
        workType: { type: 'string', enum: ['feature', 'bug', 'task', 'spike'] },
        epic: { type: 'string' },
        dueDate: { type: 'string' },
      },
      required: ['project', 'title'],
    },
  },
  {
    name: 'edit_task',
    description: 'Ubah judul, deskripsi, prioritas, tipe pekerjaan, epic/modul, status pinned, atau tenggat waktu kartu.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'string', enum: ['urgent', 'high', 'medium', 'low', 'none'] },
        workType: { type: 'string', enum: ['feature', 'bug', 'task', 'spike'] },
        epic: { type: 'string' },
        dueDate: { type: 'string' },
        pinned: { type: 'boolean' },
      },
      required: ['project', 'itemKey'],
    },
  },
  {
    name: 'move_task',
    description: 'Pindahkan kartu ke kolom/status baru sesuai izin pengguna.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
        columnId: { type: 'string' },
      },
      required: ['project', 'itemKey', 'columnId'],
    },
  },
  {
    name: 'archive_task',
    description: 'Arsipkan kartu agar tidak memenuhi papan aktif tanpa menghapus riwayatnya.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
      },
      required: ['project', 'itemKey'],
    },
  },
  {
    name: 'restore_task',
    description: 'Pulihkan kartu yang sebelumnya diarsipkan ke papan aktif.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
      },
      required: ['project', 'itemKey'],
    },
  },
  {
    name: 'add_comment',
    description: 'Tambahkan komentar progres atau temuan pada item.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        itemKey: { type: 'string' },
        text: { type: 'string' },
      },
      required: ['project', 'itemKey', 'text'],
    },
  },
  {
    name: 'list_modules',
    description: 'Lihat daftar modul/epic proyek beserta jumlah item dan progres penyelesaian.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
  },
  {
    name: 'list_design_tokens',
    description: 'Ambil daftar Design Tokens (warna, spasi, tipografi) proyek.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
  },
  {
    name: 'list_docs',
    description: 'Ambil daftar dokumen (BRD, SRS, ADR, Runbook, User Story) proyek.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
  },
  {
    name: 'list_environments',
    description: 'Lihat status environment (development, staging, production) dan rilis terbaru.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
  },
];

function rpcResult(id: unknown, result: unknown) {
  return json({ jsonrpc: '2.0', id: id ?? null, result });
}

function rpcError(id: unknown, code: number, message: string, status = 200) {
  return json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, status);
}

/**
 * Remote Streamable JSON-RPC MCP endpoint (authenticated with PAT fb_pat_... or Neon JWT).
 */
export async function POST(request: Request) {
  const authRes = await authenticate(request);
  if ('response' in authRes) return authRes.response;
  if (!sql) return databaseUnavailable();

  let rpc: { id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    rpc = await request.json();
  } catch {
    return rpcError(null, -32700, 'Parse error', 400);
  }

  const method = rpc.method || '';
  if (method === 'initialize') {
    return rpcResult(rpc.id, {
      protocolVersion: '2024-11-05',
      serverInfo: { name: 'flowboard-mcp', version: '1.1.0' },
      capabilities: { tools: {} },
    });
  }

  if (method === 'tools/list') {
    return rpcResult(rpc.id, { tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = String(rpc.params?.name || '');
    const args = (rpc.params?.arguments || {}) as Record<string, unknown>;
    const project = validProject(args.project);
    if (!project) return rpcError(rpc.id, -32602, 'Parameter "project" tidak valid.');

    const canRead =
      (await can(authRes.auth, project, 'item.view_internal')) ||
      (await can(authRes.auth, project, 'item.view_shared'));
    if (!canRead) return rpcError(rpc.id, -32001, 'Akses ke proyek ditolak.');

    if (toolName === 'list_tasks') {
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 25));
      const includeArchived = Boolean(args.includeArchived);
      const rows = await sql`
        SELECT id, item_key, type, title, status, priority, due_date, updated_at, attributes
        FROM flowboard_items
        WHERE project_key = ${project} AND deleted_at IS NULL
        ORDER BY updated_at DESC
        LIMIT 120
      `;
      const allowed = await visibleItemIds(authRes.auth, project, rows.map((r) => String(r.id)));
      const statusFilter = typeof args.status === 'string' ? args.status.trim().toLowerCase() : '';
      const prioFilter = typeof args.priority === 'string' ? args.priority.trim().toLowerCase() : '';
      const filtered = rows
        .filter((r) => allowed.has(String(r.id)))
        .filter((r) => includeArchived || !Boolean((r.attributes as { archived?: boolean } | null)?.archived))
        .filter((r) => (!statusFilter || String(r.status).toLowerCase() === statusFilter))
        .filter((r) => (!prioFilter || String(r.priority).toLowerCase() === prioFilter))
        .map((r) => ({
          id: r.id,
          item_key: r.item_key,
          type: (r.attributes as { workType?: string } | null)?.workType || r.type,
          title: r.title,
          status: r.status,
          priority: (r.attributes as { priority?: string } | null)?.priority || r.priority,
          due_date: r.due_date,
          archived: Boolean((r.attributes as { archived?: boolean } | null)?.archived),
          pinned: Boolean((r.attributes as { pinned?: boolean } | null)?.pinned),
          updated_at: r.updated_at,
        }))
        .slice(0, limit);
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }],
      });
    }

    if (toolName === 'get_task_context') {
      const itemKey = String(args.itemKey || '').trim().toUpperCase();
      if (!itemKey) return rpcError(rpc.id, -32602, 'itemKey wajib diisi.');
      const [item] = await sql`
        SELECT id, item_key, legacy_card_id, type, title, description, status, priority, due_date, visibility, attributes
        FROM flowboard_items
        WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
      `;
      if (!item) return rpcError(rpc.id, -32004, 'Item tidak ditemukan.');
      const perm =
        item.visibility === 'confidential'
          ? 'item.view_confidential'
          : item.visibility === 'shared'
            ? 'item.view_shared'
            : 'item.view_internal';
      if (!(await can(authRes.auth, project, perm, String(item.id)))) {
        return rpcError(rpc.id, -32001, 'Tidak diizinkan melihat item ini.');
      }
      const [comments, designLinks, tokens, apiSpecs] = await Promise.all([
        sql`SELECT author_name, body, created_at FROM flowboard_comments WHERE item_id = ${item.id} ORDER BY created_at DESC LIMIT 20`,
        sql`SELECT title, tool, frame_name, url FROM flowboard_design_links WHERE project_key = ${project} AND (card_id = ${String(item.legacy_card_id || '')} OR card_id = ${itemKey})`.catch(() => []),
        sql`SELECT name, category, value FROM flowboard_design_tokens WHERE project_key = ${project} LIMIT 40`.catch(() => []),
        sql`SELECT name, method, url FROM flowboard_api_collections WHERE project_key = ${project} AND UPPER(COALESCE(linked_item_key, '')) = ${itemKey}`.catch(() => []),
      ]);
      return rpcResult(rpc.id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ item, comments, designLinks, designTokens: tokens, linkedApiSpecs: apiSpecs }, null, 2),
          },
        ],
      });
    }

    if (toolName === 'create_task') {
      if (!(await can(authRes.auth, project, 'item.create'))) {
        return rpcError(rpc.id, -32001, 'Tidak memiliki izin untuk membuat kartu di proyek ini.');
      }
      const title = String(args.title || '').trim().slice(0, 300);
      if (!title) return rpcError(rpc.id, -32602, 'title wajib diisi.');
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      if (!projRow) return rpcError(rpc.id, -32004, 'Proyek tidak ditemukan.');
      const board = normalizeBoardSnapshot(projRow.data);
      const colId =
        typeof args.columnId === 'string' && board.columns.some((c) => c.id === args.columnId)
          ? args.columnId
          : board.columns[0]?.id || 'backlog';
      const priority =
        typeof args.priority === 'string' && VALID_PRIORITIES.has(args.priority)
          ? args.priority
          : 'medium';
      const workType =
        typeof args.workType === 'string' && VALID_WORK_TYPES.has(args.workType)
          ? args.workType
          : 'task';
      const epic = typeof args.epic === 'string' && args.epic.trim() ? args.epic.trim().slice(0, 80) : 'General';
      const dueDate =
        typeof args.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.dueDate) ? args.dueDate : '';
      const description = typeof args.description === 'string' ? args.description.slice(0, 10_000) : '';
      const now = new Date().toISOString();
      const cardId = `card-${randomUUID().slice(0, 8)}`;
      const author = authRes.auth.email?.split('@')[0] || 'MCP Agent';
      const newCard = {
        id: cardId,
        columnId: colId,
        title,
        description,
        epic,
        workType,
        priority,
        visibility: 'internal',
        assignee: { name: author, initials: author.slice(0, 2).toUpperCase() || 'MC' },
        ...(dueDate ? { dueDate } : {}),
        checklist: [],
        createdAt: now,
        updatedAt: now,
      };
      const nextBoard = { ...board, cards: [newCard, ...board.cards] };
      await sql`UPDATE flowboard_projects SET data = ${JSON.stringify(nextBoard)}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${project}`;
      await sql`INSERT INTO flowboard_item_counters (project_key, next_number) VALUES (${project}, 1) ON CONFLICT (project_key) DO NOTHING`;
      const [created] = await sql`
        WITH allocated AS (
          UPDATE flowboard_item_counters SET next_number = next_number + 1
          WHERE project_key = ${project}
          RETURNING next_number - 1 AS item_number
        )
        INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, due_date, visibility, attributes, created_by)
        SELECT ${randomUUID()}, ${project},
          upper(COALESCE(NULLIF(left(regexp_replace(${project}, '[^a-zA-Z0-9]', '', 'g'), 3), ''), 'FB')) || '-' || allocated.item_number,
          ${cardId}, ${toDbType(workType)}, ${title}, ${description}, ${colId}, ${toDbPriority(priority)}, flowboard_try_date(${dueDate || null}), 'internal', ${JSON.stringify(newCard)}::jsonb, ${authRes.auth.userId}
        FROM allocated
        RETURNING item_key
      `;
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: `Kartu baru ${created?.item_key || cardId} ("${title}") berhasil dibuat di ${colId}.` }],
      });
    }

    if (toolName === 'edit_task') {
      const itemKey = String(args.itemKey || '').trim().toUpperCase();
      if (!itemKey) return rpcError(rpc.id, -32602, 'itemKey wajib diisi.');
      const [item] = await sql`
        SELECT id, item_key, legacy_card_id, title, description, priority, due_date, attributes
        FROM flowboard_items
        WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
      `;
      if (!item || !(await can(authRes.auth, project, 'item.edit', String(item.id)))) {
        return rpcError(rpc.id, -32001, 'Item tidak ditemukan atau tidak berhak mengubah.');
      }
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      if (!projRow) return rpcError(rpc.id, -32004, 'Proyek tidak ditemukan.');
      const board = normalizeBoardSnapshot(projRow.data);
      const now = new Date().toISOString();
      let updatedCard: Record<string, unknown> | null = null;
      const nextCards = board.cards.map((raw) => {
        const c = raw as unknown as Record<string, unknown>;
        if (String(c.id) !== String(item.legacy_card_id)) return c;
        const patch: Record<string, unknown> = { updatedAt: now };
        if (typeof args.title === 'string' && args.title.trim()) patch.title = args.title.trim().slice(0, 300);
        if (typeof args.description === 'string') patch.description = args.description.slice(0, 10_000);
        if (typeof args.priority === 'string' && VALID_PRIORITIES.has(args.priority)) patch.priority = args.priority;
        if (typeof args.workType === 'string' && VALID_WORK_TYPES.has(args.workType)) patch.workType = args.workType;
        if (typeof args.epic === 'string' && args.epic.trim()) patch.epic = args.epic.trim().slice(0, 80);
        if (typeof args.dueDate === 'string') patch.dueDate = args.dueDate;
        if (typeof args.pinned === 'boolean') patch.pinned = args.pinned;
        updatedCard = { ...c, ...patch };
        return updatedCard;
      });
      if (!updatedCard) return rpcError(rpc.id, -32004, 'Kartu tidak ditemukan pada snapshot papan.');
      const nextPrio = String((updatedCard as Record<string, unknown>).priority || item.priority || 'medium');
      const nextWorkType = String((updatedCard as Record<string, unknown>).workType || 'task');
      const nextTitle = String((updatedCard as Record<string, unknown>).title || item.title);
      const nextDesc = String((updatedCard as Record<string, unknown>).description || item.description);
      const nextDue = String((updatedCard as Record<string, unknown>).dueDate || '');
      await sql`UPDATE flowboard_projects SET data = ${JSON.stringify({ ...board, cards: nextCards })}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${project}`;
      await sql`UPDATE flowboard_items SET type = ${toDbType(nextWorkType)}, title = ${nextTitle}, description = ${nextDesc}, priority = ${toDbPriority(nextPrio)}, due_date = flowboard_try_date(${nextDue || null}), attributes = ${JSON.stringify(updatedCard)}::jsonb, revision = revision + 1, updated_at = now() WHERE id = ${item.id}`;
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: `${itemKey} berhasil diperbarui.` }],
      });
    }

    if (toolName === 'archive_task' || toolName === 'restore_task') {
      const archiveFlag = toolName === 'archive_task';
      const itemKey = String(args.itemKey || '').trim().toUpperCase();
      if (!itemKey) return rpcError(rpc.id, -32602, 'itemKey wajib diisi.');
      const [item] = await sql`
        SELECT id, item_key, legacy_card_id FROM flowboard_items
        WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
      `;
      if (!item || !(await can(authRes.auth, project, 'item.edit', String(item.id)))) {
        return rpcError(rpc.id, -32001, 'Item tidak ditemukan atau tidak berhak mengubah.');
      }
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      if (!projRow) return rpcError(rpc.id, -32004, 'Proyek tidak ditemukan.');
      const board = normalizeBoardSnapshot(projRow.data);
      const now = new Date().toISOString();
      let updatedAttr: Record<string, unknown> | null = null;
      const nextCards = board.cards.map((raw) => {
        const c = raw as unknown as Record<string, unknown>;
        if (String(c.id) !== String(item.legacy_card_id)) return c;
        updatedAttr = {
          ...c,
          archived: archiveFlag,
          archivedAt: archiveFlag ? now : undefined,
          updatedAt: now,
        };
        return updatedAttr;
      });
      await sql`UPDATE flowboard_projects SET data = ${JSON.stringify({ ...board, cards: nextCards })}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${project}`;
      if (updatedAttr) {
        await sql`UPDATE flowboard_items SET attributes = ${JSON.stringify(updatedAttr)}::jsonb, revision = revision + 1, updated_at = now() WHERE id = ${item.id}`;
      }
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: `${itemKey} ${archiveFlag ? 'diarsipkan' : 'dipulihkan ke papan aktif'}.` }],
      });
    }

    if (toolName === 'move_task') {
      const itemKey = String(args.itemKey || '').trim().toUpperCase();
      const columnId = String(args.columnId || '').trim();
      if (!itemKey || !columnId) return rpcError(rpc.id, -32602, 'itemKey dan columnId wajib diisi.');
      const [item] = await sql`
        SELECT id, item_key, legacy_card_id FROM flowboard_items
        WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
      `;
      if (!item || !(await can(authRes.auth, project, 'item.edit', String(item.id)))) {
        return rpcError(rpc.id, -32001, 'Item tidak ditemukan atau tidak berhak mengubah.');
      }
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      if (!projRow) return rpcError(rpc.id, -32004, 'Proyek tidak ditemukan.');
      const board = normalizeBoardSnapshot(projRow.data);
      const nextCards = board.cards.map((raw) => {
        const c = raw as unknown as Record<string, unknown>;
        return String(c.id) === String(item.legacy_card_id)
          ? { ...c, columnId, updatedAt: new Date().toISOString() }
          : c;
      });
      await sql`UPDATE flowboard_projects SET data = ${JSON.stringify({ ...board, cards: nextCards })}::jsonb, revision = revision + 1, updated_at = now() WHERE project_key = ${project}`;
      await sql`UPDATE flowboard_items SET status = ${columnId}, revision = revision + 1, updated_at = now() WHERE id = ${item.id}`;
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: `${itemKey} dipindahkan ke kolom ${columnId}.` }],
      });
    }

    if (toolName === 'add_comment') {
      const itemKey = String(args.itemKey || '').trim().toUpperCase();
      const text = String(args.text || '').trim().slice(0, 4000);
      if (!itemKey || !text) return rpcError(rpc.id, -32602, 'itemKey dan text wajib diisi.');
      const [item] = await sql`
        SELECT id FROM flowboard_items WHERE project_key = ${project} AND UPPER(item_key) = ${itemKey} AND deleted_at IS NULL
      `;
      if (!item || !(await can(authRes.auth, project, 'item.comment', String(item.id)))) {
        return rpcError(rpc.id, -32001, 'Tidak berhak menambahkan komentar.');
      }
      await sql`
        INSERT INTO flowboard_comments (id, project_key, item_id, author_user_id, author_name, body)
        VALUES (${randomUUID()}, ${project}, ${item.id}, ${authRes.auth.userId}, ${authRes.auth.email?.split('@')[0] || 'MCP Agent'}, ${text})
      `;
      return rpcResult(rpc.id, {
        content: [{ type: 'text', text: `Komentar ditambahkan ke ${itemKey}.` }],
      });
    }

    if (toolName === 'list_modules') {
      const [projRow] = await sql`SELECT data FROM flowboard_projects WHERE project_key = ${project}`;
      if (!projRow) return rpcError(rpc.id, -32004, 'Proyek tidak ditemukan.');
      const board = normalizeBoardSnapshot(projRow.data);
      const doneCols = new Set(
        board.columns.filter((c) => /done|complete|selesai|verified|launched/i.test(`${c.id} ${c.name}`)).map((c) => c.id)
      );
      const stats = new Map<string, { name: string; total: number; done: number }>();
      for (const c of board.cards) {
        if (c.archived) continue;
        const mod = c.epic || 'General';
        const cur = stats.get(mod) || { name: mod, total: 0, done: 0 };
        cur.total += 1;
        if (doneCols.has(c.columnId)) cur.done += 1;
        stats.set(mod, cur);
      }
      const list = Array.from(stats.values()).map((s) => ({
        ...s,
        progressPercent: s.total ? Math.round((s.done / s.total) * 100) : 0,
      }));
      return rpcResult(rpc.id, { content: [{ type: 'text', text: JSON.stringify(list, null, 2) }] });
    }

    if (toolName === 'list_design_tokens') {
      const tokens = await sql`SELECT name, category, value, description FROM flowboard_design_tokens WHERE project_key = ${project} ORDER BY category, name`.catch(() => []);
      return rpcResult(rpc.id, { content: [{ type: 'text', text: JSON.stringify(tokens, null, 2) }] });
    }

    if (toolName === 'list_docs') {
      const docs = await sql`SELECT id, title, type, status, current_version, updated_at FROM flowboard_documents WHERE project_key = ${project} AND visibility != 'confidential' ORDER BY updated_at DESC`.catch(() => []);
      return rpcResult(rpc.id, { content: [{ type: 'text', text: JSON.stringify(docs, null, 2) }] });
    }

    if (toolName === 'list_environments') {
      const [envs, releases] = await Promise.all([
        sql`SELECT name, kind, url, pipeline_url, notes, updated_at FROM flowboard_environments WHERE project_key = ${project}`.catch(() => []),
        sql`SELECT version, title, status, released_at FROM flowboard_releases WHERE project_key = ${project} ORDER BY created_at DESC LIMIT 10`.catch(() => []),
      ]);
      return rpcResult(rpc.id, { content: [{ type: 'text', text: JSON.stringify({ environments: envs, releases }, null, 2) }] });
    }

    return rpcError(rpc.id, -32601, `Tool "${toolName}" tidak dikenal.`);
  }

  return rpcError(rpc.id, -32601, `Method "${method}" tidak didukung.`);
}
