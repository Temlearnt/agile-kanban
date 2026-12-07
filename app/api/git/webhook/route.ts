import { randomUUID } from 'node:crypto';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { extractItemKeys, pullRequestStatus } from '../../../../lib/git-utils.mjs';
import { verifyGitWebhookAuth } from '../../../../lib/git-webhook-auth.mjs';
import { runProjectAutomations } from '../../../../lib/automations';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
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
  const raw = await request.text();

  const isGitLab = Boolean(request.headers.get('x-gitlab-event'));
  const isBitbucket = Boolean(request.headers.get('x-event-key'));

  let provider: 'github' | 'gitlab' | 'bitbucket' = 'github';
  let event = '';
  let delivery = '';

  if (isGitLab) {
    provider = 'gitlab';
    event = request.headers.get('x-gitlab-event') || '';
    delivery = request.headers.get('x-gitlab-event-uuid') || randomUUID();
  } else if (isBitbucket) {
    provider = 'bitbucket';
    event = request.headers.get('x-event-key') || '';
    delivery = request.headers.get('x-request-uuid') || randomUUID();
  } else {
    event = request.headers.get('x-github-event') || '';
    delivery = request.headers.get('x-github-delivery') || '';
    if (!delivery) return json({ error: 'Delivery ID tidak ada.' }, 400);
  }

  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return json({ error: 'Payload harus berupa objek JSON.' }, 400);
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'Payload bukan JSON.' }, 400);
  }

  const repository = payload.repository as { full_name?: string; path_with_namespace?: string } | undefined;
  const projectObj = payload.project as { path_with_namespace?: string } | undefined;
  const fullName = repository?.full_name || repository?.path_with_namespace || projectObj?.path_with_namespace || '';
  if (!fullName) return json({ ok: true, ignored: 'repository' });

  let repos: Array<Record<string, unknown>> = [];
  try {
    repos = await sql`
      SELECT id, project_key, automation_enabled, webhook_secret
      FROM flowboard_git_repos
      WHERE provider = ${provider} AND LOWER(full_name) = LOWER(${fullName})
    `;
  } catch (error) {
    const code = String((error as { code?: string })?.code || '');
    if (code === '42P01' || code === '42703') {
      return json({ error: 'Secret webhook per repositori memerlukan migration 016.' }, 503);
    }
    throw error;
  }
  if (!repos.length) return json({ ok: true, ignored: 'repo-not-linked' });

  const signature =
    provider === 'github'
      ? request.headers.get('x-hub-signature-256')
      : provider === 'bitbucket'
        ? request.headers.get('x-hub-signature')
        : null;
  const token = provider === 'gitlab' ? request.headers.get('x-gitlab-token') : null;
  const configuredRepos = repos.filter(
    (candidate) => typeof candidate.webhook_secret === 'string' && candidate.webhook_secret
  );
  if (!configuredRepos.length) {
    return json({ error: 'Secret webhook untuk repositori ini belum dikonfigurasi.' }, 503);
  }
  const matchedRepos = configuredRepos.filter((candidate) =>
    verifyGitWebhookAuth(provider, String(candidate.webhook_secret), raw, signature, token)
  );
  if (!matchedRepos.length) {
    return json({ error: 'Secret atau signature webhook tidak valid.' }, 401);
  }
  if (matchedRepos.length > 1) {
    return json({ error: 'Secret harus unik untuk setiap tautan repositori FlowBoard.' }, 409);
  }
  const repo = matchedRepos[0];

  try {
    const inserted = await sql`INSERT INTO flowboard_github_deliveries (delivery_id, event) VALUES (${`${provider}:${delivery}`}, ${event}) ON CONFLICT DO NOTHING RETURNING delivery_id`;
    if (!inserted.length) return json({ ok: true, duplicate: true });
  } catch (error) {
    if ((error as { code?: string })?.code === '42P01') return json({ error: 'Migration 007 diperlukan.' }, 503);
    throw error;
  }

  let linked = 0;
  const matchedItemIds = new Set<string>();
  let detectedTrigger: 'pr_opened' | 'pr_merged' | 'commit_push' | null = null;

  // Normalize push events (GitHub "push", GitLab "Push Hook", Bitbucket "repo:push")
  if (event === 'push' || event === 'Push Hook' || event === 'repo:push') {
    detectedTrigger = 'commit_push';
    const branch = typeof payload.ref === 'string' ? payload.ref.replace(/^refs\/heads\//, '') : '';
    const commits = Array.isArray(payload.commits) ? (payload.commits as Array<Record<string, unknown>>) : [];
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
          metadata: { provider, sha, author: commit.author, message: message.slice(0, 2000) },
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
          title: `Branch ${branch}`, url: null, metadata: { provider, branch },
        });
      }
    }
  } else if (event === 'pull_request' || event === 'Merge Request Hook' || event.startsWith('pullrequest:')) {
    // Normalize GitHub PR / GitLab MR / Bitbucket PR
    const ghPr = payload.pull_request as Record<string, unknown> | undefined;
    const glMr = payload.object_attributes as Record<string, unknown> | undefined;
    const bbPr = payload.pullrequest as Record<string, unknown> | undefined;

    let prId = '';
    let title = '';
    let bodyText = '';
    let branch = '';
    let htmlUrl: string | null = null;
    let action = 'opened';
    let merged = false;
    let updatedAt: string | null = null;

    if (ghPr) {
      action = typeof payload.action === 'string' ? payload.action : 'opened';
      merged = ghPr.merged === true;
      prId = String(ghPr.id || '');
      title = typeof ghPr.title === 'string' ? ghPr.title : '';
      bodyText = typeof ghPr.body === 'string' ? ghPr.body : '';
      branch = (ghPr.head as { ref?: string } | undefined)?.ref || '';
      htmlUrl = typeof ghPr.html_url === 'string' ? ghPr.html_url : null;
      updatedAt = typeof ghPr.updated_at === 'string' ? ghPr.updated_at : null;
    } else if (glMr) {
      action = typeof glMr.action === 'string' ? glMr.action : 'open';
      merged = glMr.state === 'merged' || action === 'merge';
      prId = String(glMr.iid || glMr.id || '');
      title = typeof glMr.title === 'string' ? glMr.title : '';
      bodyText = typeof glMr.description === 'string' ? glMr.description : '';
      branch = typeof glMr.source_branch === 'string' ? glMr.source_branch : '';
      htmlUrl = typeof glMr.url === 'string' ? glMr.url : null;
      updatedAt = typeof glMr.updated_at === 'string' ? glMr.updated_at : null;
    } else if (bbPr) {
      action = event.split(':')[1] || 'created';
      merged = event === 'pullrequest:fulfilled' || bbPr.state === 'MERGED';
      prId = String(bbPr.id || '');
      title = typeof bbPr.title === 'string' ? bbPr.title : '';
      bodyText = typeof bbPr.description === 'string' ? bbPr.description : '';
      branch = String((bbPr.source as { branch?: { name?: string } } | undefined)?.branch?.name || '');
      htmlUrl = String((bbPr.links as { html?: { href?: string } } | undefined)?.html?.href || '') || null;
      updatedAt = typeof bbPr.updated_on === 'string' ? bbPr.updated_on : null;
    }

    if (prId) {
      const status = pullRequestStatus(action, merged);
      if (merged || status === 'merged') detectedTrigger = 'pr_merged';
      else if (action === 'opened' || action === 'reopened' || action === 'open' || action === 'created') detectedTrigger = 'pr_opened';
      const keys = [...new Set([...extractItemKeys(title), ...extractItemKeys(bodyText), ...extractItemKeys(branch)])];
      for (const key of keys) {
        const item = await linkedItem(String(repo.project_key), key);
        if (!item) continue;
        matchedItemIds.add(String(item.id));
        await recordEvent({
          repoId: String(repo.id), itemId: String(item.id), eventType: 'pull_request',
          externalId: `${provider}:${prId}:${item.id}`, branchName: branch,
          title: title.slice(0, 300), url: htmlUrl,
          status, metadata: { provider, action, merged },
          occurredAt: updatedAt,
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
          metadata: { provider, tag: release.tag_name },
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
      contextLabel: `${provider}:${fullName}`,
    });
  }

  await sql`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata)
    VALUES (NULL, ${repo.project_key}, 'git.webhook_received', 'git_repo', ${repo.id}, ${JSON.stringify({ provider, event, delivery, linked, automationSummary })}::jsonb)`;
  return json({ ok: true, provider, event, linked, automationSummary });
}
