import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { extractItemKeys, pullRequestStatus } from '../../../../lib/git-utils.mjs';
import { runProjectAutomations } from '../../../../lib/automations';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function verifySignature(secret: string, body: string, header: string | null) {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(body).digest('hex');
  const received = header.slice(7);
  if (expected.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

async function linkedItem(projectKey: string, itemKey: string) {
  const [item] = await sql!`SELECT id, item_key FROM flowboard_items WHERE project_key = ${projectKey} AND UPPER(item_key) = ${itemKey.toUpperCase()} AND deleted_at IS NULL`;
  return item;
}

async function recordEvent(input: {
  repoId: string;
  itemId: string;
  eventType: 'commit' | 'branch' | 'pull_request' | 'ci' | 'release';
  externalId: string;
  branchName?: string | null;
  title?: string;
  url?: string | null;
  status?: string;
  metadata?: Record<string, unknown>;
  occurredAt?: string | null;
}) {
  await sql!`
    INSERT INTO flowboard_git_events (id, repo_id, item_id, event_type, external_id, branch_name, title, url, status, metadata, occurred_at)
    VALUES (${randomUUID()}, ${input.repoId}, ${input.itemId}, ${input.eventType}, ${input.externalId}, ${input.branchName || null}, ${input.title || ''}, ${input.url || null}, ${input.status || ''}, ${JSON.stringify(input.metadata || {})}::jsonb, COALESCE(${input.occurredAt || null}::timestamptz, now()))
    ON CONFLICT (repo_id, event_type, external_id) DO NOTHING
  `;
}

export async function POST(request: Request) {
  if (!sql) return databaseUnavailable();
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return json({ error: 'GITHUB_WEBHOOK_SECRET belum dikonfigurasi.' }, 503);
  const raw = await request.text();
  if (!verifySignature(secret, raw, request.headers.get('x-hub-signature-256'))) {
    return json({ error: 'Signature webhook tidak valid.' }, 401);
  }
  const event = request.headers.get('x-github-event') || '';
  const delivery = request.headers.get('x-github-delivery') || '';
  if (!delivery) return json({ error: 'Delivery ID tidak ada.' }, 400);
  try {
    const inserted = await sql`INSERT INTO flowboard_github_deliveries (delivery_id, event) VALUES (${delivery}, ${event}) ON CONFLICT DO NOTHING RETURNING delivery_id`;
    if (!inserted.length) return json({ ok: true, duplicate: true });
  } catch (error) {
    if ((error as { code?: string })?.code === '42P01') return json({ error: 'Migration 007 diperlukan.' }, 503);
    throw error;
  }

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return json({ error: 'Payload bukan JSON.' }, 400); }
  const repository = payload.repository as { full_name?: string } | undefined;
  const fullName = repository?.full_name || '';
  if (!fullName) return json({ ok: true, ignored: 'repository' });

  const [repo] = await sql`
    SELECT id, project_key, automation_enabled FROM flowboard_git_repos
    WHERE provider = 'github' AND LOWER(full_name) = LOWER(${fullName})
  `;
  if (!repo) return json({ ok: true, ignored: 'repo-not-linked' });

  let linked = 0;
  const matchedItemIds = new Set<string>();
  let detectedTrigger: 'pr_opened' | 'pr_merged' | 'commit_push' | null = null;

  if (event === 'push') {
    detectedTrigger = 'commit_push';
    const branch = typeof payload.ref === 'string' ? payload.ref.replace(/^refs\/heads\//, '') : '';
    const commits = Array.isArray(payload.commits) ? payload.commits as Array<Record<string, unknown>> : [];
    for (const commit of commits) {
      const message = typeof commit.message === 'string' ? commit.message : '';
      const keys = [...new Set([...extractItemKeys(message), ...extractItemKeys(branch)])];
      for (const key of keys) {
        const item = await linkedItem(String(repo.project_key), key);
        if (!item) continue;
        matchedItemIds.add(String(item.id));
        const sha = typeof commit.id === 'string' ? commit.id : randomUUID();
        await recordEvent({
          repoId: String(repo.id), itemId: String(item.id), eventType: 'commit',
          externalId: `${sha}:${item.id}`, branchName: branch,
          title: message.split('\n')[0].slice(0, 300),
          url: typeof commit.url === 'string' ? commit.url : null,
          metadata: { sha, author: commit.author, message: message.slice(0, 2000) },
          occurredAt: typeof commit.timestamp === 'string' ? commit.timestamp : null,
        });
        linked += 1;
      }
    }
    if (branch) {
      for (const key of extractItemKeys(branch)) {
        const item = await linkedItem(String(repo.project_key), key);
        if (!item) continue;
        matchedItemIds.add(String(item.id));
        await recordEvent({
          repoId: String(repo.id), itemId: String(item.id), eventType: 'branch',
          externalId: `branch:${branch}:${item.id}`, branchName: branch,
          title: `Branch ${branch}`, url: null, metadata: { branch },
        });
      }
    }
  } else if (event === 'pull_request') {
    const pr = payload.pull_request as Record<string, unknown> | undefined;
    if (pr) {
      const action = typeof payload.action === 'string' ? payload.action : 'opened';
      const merged = pr.merged === true;
      const status = pullRequestStatus(action, merged);
      if (merged || status === 'merged') detectedTrigger = 'pr_merged';
      else if (action === 'opened' || action === 'reopened') detectedTrigger = 'pr_opened';
      const head = pr.head as { ref?: string } | undefined;
      const title = typeof pr.title === 'string' ? pr.title : '';
      const bodyText = typeof pr.body === 'string' ? pr.body : '';
      const branch = head?.ref || '';
      const keys = [...new Set([...extractItemKeys(title), ...extractItemKeys(bodyText), ...extractItemKeys(branch)])];
      for (const key of keys) {
        const item = await linkedItem(String(repo.project_key), key);
        if (!item) continue;
        matchedItemIds.add(String(item.id));
        await recordEvent({
          repoId: String(repo.id), itemId: String(item.id), eventType: 'pull_request',
          externalId: `${String(pr.id)}:${item.id}`, branchName: branch,
          title: title.slice(0, 300), url: typeof pr.html_url === 'string' ? pr.html_url : null,
          status, metadata: { action, merged, number: pr.number },
          occurredAt: typeof pr.updated_at === 'string' ? pr.updated_at : null,
        });
        linked += 1;
      }
    }
  } else if (event === 'release') {
    const release = payload.release as Record<string, unknown> | undefined;
    if (release) {
      const title = typeof release.name === 'string' ? release.name : typeof release.tag_name === 'string' ? release.tag_name : '';
      for (const key of extractItemKeys(title)) {
        const item = await linkedItem(String(repo.project_key), key);
        if (!item) continue;
        await recordEvent({
          repoId: String(repo.id), itemId: String(item.id), eventType: 'release',
          externalId: `${String(release.id)}:${item.id}`, title: title.slice(0, 300),
          url: typeof release.html_url === 'string' ? release.html_url : null,
          status: typeof release.tag_name === 'string' ? release.tag_name : '',
          metadata: { tag: release.tag_name },
          occurredAt: typeof release.published_at === 'string' ? release.published_at : null,
        });
        linked += 1;
      }
    }
  }

  let automationSummary = { matchedRules: 0, movedCards: 0 };
  if (repo.automation_enabled && detectedTrigger && matchedItemIds.size > 0) {
    automationSummary = await runProjectAutomations({
      projectKey: String(repo.project_key),
      trigger: detectedTrigger,
      itemIds: [...matchedItemIds],
      contextLabel: fullName,
    });
  }

  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
    VALUES (NULL, ${repo.project_key}, 'git.webhook_received', 'git_repo', ${repo.id}, ${JSON.stringify({ event, delivery, linked, automationSummary })}::jsonb)`;
  return json({ ok: true, event, linked, automationSummary });
}
