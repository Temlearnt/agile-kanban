import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can, visibleItemIds } from '../../../lib/permissions';
import { checkRateLimit } from '../../../lib/rate-limit';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  const rl = checkRateLimit(`search:${auth.auth.userId}`, 60, 60_000);
  if (!rl.allowed) {
    return json({ error: `Terlalu banyak pencarian. Tunggu ${rl.retryAfterSeconds} detik.` }, 429);
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  const project = validProject(url.searchParams.get('project'));

  if (q.length < 2 || q.length > 100) {
    return json({ results: [] });
  }

  const pattern = `%${q}%`;

  // Determine accessible projects for user
  const projects = project
    ? await sql`SELECT project_key, name FROM flowboard_projects WHERE project_key = ${project}`
    : await sql`
        SELECT DISTINCT p.project_key, p.name
        FROM flowboard_projects p
        LEFT JOIN flowboard_project_members m ON m.project_key = p.project_key
        WHERE p.owner_id = ${auth.auth.userId}
           OR m.user_id = ${auth.auth.userId}
           OR LOWER(m.email) = LOWER(${auth.auth.email})
        LIMIT 25
      `;

  const results: Array<{
    kind: 'item' | 'test_case' | 'document' | 'diagram' | 'git';
    id: string;
    projectKey: string;
    projectName: string;
    key?: string;
    title: string;
    subtitle: string;
    href: string;
  }> = [];

  for (const proj of projects) {
    const pk = String(proj.project_key);
    const pname = String(proj.name);
    const canInternal = await can(auth.auth, pk, 'item.view_internal');
    const canShared = await can(auth.auth, pk, 'item.view_shared');
    if (!canInternal && !canShared) continue;

    try {
      const [items, docs, diagrams, gitEvents] = await Promise.all([
        sql`
          SELECT id, item_key, case_key, legacy_card_id, type, title, status
          FROM flowboard_items
          WHERE project_key = ${pk} AND deleted_at IS NULL
            AND COALESCE((attributes->>'archived')::boolean, false) = false
            AND (title ILIKE ${pattern} OR item_key ILIKE ${pattern} OR COALESCE(case_key,'') ILIKE ${pattern} OR description ILIKE ${pattern} OR attributes::text ILIKE ${pattern})
          ORDER BY updated_at DESC LIMIT 12
        `,
        sql`
          SELECT id, title, type, status, visibility
          FROM flowboard_documents
          WHERE project_key = ${pk} AND title ILIKE ${pattern}
          ORDER BY updated_at DESC LIMIT 8
        `,
        sql`
          SELECT id, title, kind, visibility
          FROM flowboard_diagrams
          WHERE project_key = ${pk} AND title ILIKE ${pattern}
          ORDER BY updated_at DESC LIMIT 6
        `,
        sql`
          SELECT id, item_id, event_type, title, branch_name
          FROM flowboard_git_events e
          JOIN flowboard_git_repos r ON r.id = e.repo_id
          WHERE r.project_key = ${pk} AND (e.title ILIKE ${pattern} OR COALESCE(e.branch_name,'') ILIKE ${pattern})
          ORDER BY e.occurred_at DESC LIMIT 6
        `.catch(() => []),
      ]);

      const itemIdsToFilter = [
        ...items.map((i) => String(i.id)),
        ...gitEvents.filter((g) => g.item_id).map((g) => String(g.item_id)),
      ];
      const allowedItemIds = await visibleItemIds(auth.auth, pk, [...new Set(itemIdsToFilter)]);

      for (const item of items) {
        if (!allowedItemIds.has(String(item.id))) continue;
        const isTc = item.type === 'test_case';
        results.push({
          kind: isTc ? 'test_case' : 'item',
          id: String(item.legacy_card_id || item.id),
          projectKey: pk,
          projectName: pname,
          key: String(item.case_key || item.item_key),
          title: String(item.title),
          subtitle: `${String(item.type)} · ${String(item.status)}`,
          href: isTc
            ? `/operations?project=${encodeURIComponent(pk)}&tab=qa`
            : `/board?project=${encodeURIComponent(pk)}&item=${encodeURIComponent(String(item.item_key || item.legacy_card_id || item.id))}`,
        });
      }

      for (const doc of docs) {
        const vis = String(doc.visibility);
        if (vis === 'confidential' && !(await can(auth.auth, pk, 'security.manage'))) continue;
        if (vis === 'internal' && !canInternal) continue;
        results.push({
          kind: 'document',
          id: String(doc.id),
          projectKey: pk,
          projectName: pname,
          title: String(doc.title),
          subtitle: `${String(doc.type).toUpperCase()} · ${String(doc.status)}`,
          href: `/project-content?project=${encodeURIComponent(pk)}&tab=document&doc=${encodeURIComponent(String(doc.id))}`,
        });
      }

      for (const diag of diagrams) {
        const vis = String(diag.visibility);
        if (vis === 'confidential' && !(await can(auth.auth, pk, 'security.manage'))) continue;
        if (vis === 'internal' && !canInternal) continue;
        results.push({
          kind: 'diagram',
          id: String(diag.id),
          projectKey: pk,
          projectName: pname,
          title: String(diag.title),
          subtitle: `Diagram (${String(diag.kind)})`,
          href: `/project-content?project=${encodeURIComponent(pk)}&tab=diagram&doc=${encodeURIComponent(String(diag.id))}`,
        });
      }

      for (const ev of gitEvents) {
        if (ev.item_id && !allowedItemIds.has(String(ev.item_id))) continue;
        results.push({
          kind: 'git',
          id: String(ev.id),
          projectKey: pk,
          projectName: pname,
          title: String(ev.title || ev.branch_name || 'Git Event'),
          subtitle: `${String(ev.event_type)}${ev.branch_name ? ` · ${String(ev.branch_name)}` : ''}`,
          href: `/project-content?project=${encodeURIComponent(pk)}&tab=git`,
        });
      }
    } catch {
      // Skip if project schema missing
    }
  }

  return json({ results: results.slice(0, 35) });
}
