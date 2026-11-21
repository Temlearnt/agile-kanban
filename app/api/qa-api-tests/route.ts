import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';
import { evaluateApiAssertions, resolveAndValidatePublicUrl } from '../../../lib/ssrf-guard.mjs';

const validProject = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

function migrationNeeded() {
  return json(
    {
      error: 'Fitur QA API Testing memerlukan migration 011_enterprise_features.sql.',
      code: 'MIGRATION_011_REQUIRED',
      migrations: ['migrations/011_enterprise_features.sql'],
    },
    503
  );
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();
  const project = validProject(new URL(request.url).searchParams.get('project'));
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);
  if (!(await can(auth.auth, project, 'item.view_internal'))) {
    return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);
  }
  try {
    const [collections, runs, canManage, canExecute] = await Promise.all([
      sql`SELECT id, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, created_at, updated_at
          FROM flowboard_api_collections WHERE project_key = ${project} ORDER BY folder, updated_at DESC`,
      sql`SELECT id, collection_id, request_name, method, url, status_code, latency_ms, passed, assertion_results, response_headers, response_preview, error_message, executed_by, executed_at
          FROM flowboard_api_runs WHERE project_key = ${project} ORDER BY executed_at DESC LIMIT 40`,
      can(auth.auth, project, 'qa.manage'),
      can(auth.auth, project, 'qa.execute'),
    ]);
    return json({ collections, runs, permissions: { qaManage: canManage, qaExecute: canExecute } });
  } catch (error) {
    if (missingSchema(error)) return migrationNeeded();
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
  const kind = clean(body.kind, 30);
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);

  try {
    if (kind === 'save_endpoint') {
      if (!(await can(auth.auth, project, 'qa.manage')) && !(await can(auth.auth, project, 'qa.execute'))) {
        return json({ error: 'Anda tidak berhak menyimpan endpoint QA.' }, 403);
      }
      const name = clean(body.name, 140);
      const folder = clean(body.folder, 80) || 'General';
      const method = clean(body.method, 10).toUpperCase();
      const rawUrl = clean(body.url, 1500);
      const linkedItemKey = clean(body.linkedItemKey, 40).toUpperCase();
      if (!name || !METHODS.has(method) || !rawUrl) {
        return json({ error: 'Nama endpoint, method HTTP, dan URL wajib diisi.' }, 400);
      }

      const headersObj =
        body.headers && typeof body.headers === 'object' && !Array.isArray(body.headers) ? body.headers : {};
      const queryObj =
        body.queryParams && typeof body.queryParams === 'object' && !Array.isArray(body.queryParams)
          ? body.queryParams
          : {};
      const assertionsObj =
        body.assertions && typeof body.assertions === 'object' && !Array.isArray(body.assertions)
          ? body.assertions
          : {};
      const requestBody = typeof body.body === 'string' ? body.body.slice(0, 50_000) : '';
      const id = clean(body.id, 80) || randomUUID();

      const [saved] = await sql`
        INSERT INTO flowboard_api_collections
          (id, project_key, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, created_by)
        VALUES
          (${id}, ${project}, ${name}, ${folder}, ${method}, ${rawUrl}, ${JSON.stringify(headersObj)}::jsonb, ${JSON.stringify(queryObj)}::jsonb, ${requestBody}, ${JSON.stringify(assertionsObj)}::jsonb, ${linkedItemKey}, ${auth.auth.userId})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          folder = EXCLUDED.folder,
          method = EXCLUDED.method,
          url = EXCLUDED.url,
          headers = EXCLUDED.headers,
          query_params = EXCLUDED.query_params,
          body = EXCLUDED.body,
          assertions = EXCLUDED.assertions,
          linked_item_key = EXCLUDED.linked_item_key,
          updated_at = now()
        WHERE flowboard_api_collections.project_key = ${project}
        RETURNING *
      `;
      return json({ endpoint: saved }, 201);
    }

    if (kind === 'run') {
      if (!(await can(auth.auth, project, 'qa.execute')) && !(await can(auth.auth, project, 'qa.manage'))) {
        return json({ error: 'Anda tidak berhak menjalankan API test.' }, 403);
      }
      const method = clean(body.method, 10).toUpperCase();
      const rawUrl = clean(body.url, 1500);
      const requestName = clean(body.requestName, 140) || `${method} Request`;
      const collectionId = clean(body.collectionId, 80) || null;
      if (!METHODS.has(method) || !rawUrl) {
        return json({ error: 'Method HTTP dan URL wajib valid.' }, 400);
      }

      const check = await resolveAndValidatePublicUrl(rawUrl);
      if (!check.ok || !check.url) {
        return json({ error: check.reason || 'URL ditolak oleh kebijakan keamanan SSRF.' }, 400);
      }

      const targetUrl = new URL(check.url.toString());
      if (body.queryParams && typeof body.queryParams === 'object' && !Array.isArray(body.queryParams)) {
        for (const [k, v] of Object.entries(body.queryParams as Record<string, unknown>)) {
          if (k.trim() && v !== undefined && v !== null && String(v) !== '') {
            targetUrl.searchParams.set(k.trim(), String(v));
          }
        }
      }

      const safeHeaders = new Headers();
      if (body.headers && typeof body.headers === 'object' && !Array.isArray(body.headers)) {
        for (const [k, v] of Object.entries(body.headers as Record<string, unknown>)) {
          const hk = k.trim();
          if (!hk || hk.length > 80 || typeof v !== 'string') continue;
          if (/^(host|connection|content-length|transfer-encoding)$/i.test(hk)) continue;
          safeHeaders.set(hk, v.slice(0, 2000));
        }
      }

      const reqBody =
        method !== 'GET' && method !== 'DELETE' && typeof body.body === 'string' && body.body.trim()
          ? body.body.slice(0, 50_000)
          : undefined;
      if (reqBody && !safeHeaders.has('content-type')) {
        safeHeaders.set('content-type', 'application/json');
      }

      const started = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      let statusCode: number | null = null;
      let responseText = '';
      const responseHeaders: Record<string, string> = {};
      let errorMessage = '';

      try {
        const res = await fetch(targetUrl.toString(), {
          method,
          headers: safeHeaders,
          body: reqBody,
          redirect: 'error',
          signal: controller.signal,
        });
        statusCode = res.status;
        res.headers.forEach((value, key) => {
          if (Object.keys(responseHeaders).length < 30) {
            responseHeaders[key] = value.slice(0, 400);
          }
        });
        const buf = await res.arrayBuffer();
        const capped = new Uint8Array(buf.slice(0, 65_536));
        responseText = new TextDecoder().decode(capped);
      } catch (err) {
        errorMessage =
          err instanceof Error
            ? err.name === 'AbortError'
              ? 'Request timeout (>10s).'
              : err.message
            : 'Gagal menghubungi endpoint target.';
      } finally {
        clearTimeout(timeout);
      }

      const latencyMs = Date.now() - started;
      const evalResult =
        statusCode !== null
          ? evaluateApiAssertions({
              status: statusCode,
              latencyMs,
              bodyText: responseText,
              assertions: body.assertions,
            })
          : { passed: false, results: [{ rule: 'network', label: 'Network Reachable', actual: errorMessage, passed: false }] };

      const runId = randomUUID();
      const [run] = await sql`
        INSERT INTO flowboard_api_runs
          (id, project_key, collection_id, request_name, method, url, status_code, latency_ms, passed, assertion_results, response_headers, response_preview, error_message, executed_by)
        VALUES
          (${runId}, ${project}, ${collectionId}, ${requestName}, ${method}, ${targetUrl.toString().slice(0, 1500)}, ${statusCode}, ${latencyMs}, ${evalResult.passed}, ${JSON.stringify(evalResult.results)}::jsonb, ${JSON.stringify(responseHeaders)}::jsonb, ${responseText.slice(0, 12_000)}, ${errorMessage.slice(0, 1000)}, ${auth.auth.userId})
        RETURNING *
      `;
      return json({ run });
    }

    if (kind === 'record_browser_run') {
      if (!(await can(auth.auth, project, 'qa.execute')) && !(await can(auth.auth, project, 'qa.manage'))) {
        return json({ error: 'Anda tidak berhak menyimpan log API test.' }, 403);
      }
      const method = clean(body.method, 10).toUpperCase();
      const rawUrl = clean(body.url, 1500);
      if (!METHODS.has(method) || !rawUrl.startsWith('/api/')) {
        return json({ error: 'Mode browser hanya menerima relative endpoint /api/*.' }, 400);
      }
      const statusCode = Number.isInteger(Number(body.statusCode)) ? Number(body.statusCode) : null;
      const latencyMs = Math.max(0, Number(body.latencyMs) || 0);
      const preview = typeof body.responsePreview === 'string' ? body.responsePreview.slice(0, 12_000) : '';
      const evalResult =
        statusCode !== null
          ? evaluateApiAssertions({
              status: statusCode,
              latencyMs,
              bodyText: preview,
              assertions: body.assertions,
            })
          : { passed: false, results: [{ rule: 'network', label: 'Local API Reachable', actual: clean(body.errorMessage, 300), passed: false }] };
      const [run] = await sql`
        INSERT INTO flowboard_api_runs
          (id, project_key, collection_id, request_name, method, url, status_code, latency_ms, passed, assertion_results, response_headers, response_preview, error_message, executed_by)
        VALUES
          (${randomUUID()}, ${project}, ${clean(body.collectionId, 80) || null}, ${clean(body.requestName, 140) || method}, ${method}, ${rawUrl}, ${statusCode}, ${latencyMs}, ${evalResult.passed}, ${JSON.stringify(evalResult.results)}::jsonb, '{}'::jsonb, ${preview}, ${clean(body.errorMessage, 1000)}, ${auth.auth.userId})
        RETURNING *
      `;
      return json({ run });
    }

    return json({ error: 'Jenis operasi QA API tidak dikenal.' }, 400);
  } catch (error) {
    if (missingSchema(error)) return migrationNeeded();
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
  if (!(await can(auth.auth, project, 'qa.manage'))) {
    return json({ error: 'Anda tidak berhak menghapus endpoint QA.' }, 403);
  }
  try {
    await sql`DELETE FROM flowboard_api_collections WHERE project_key = ${project} AND id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    if (missingSchema(error)) return migrationNeeded();
    throw error;
  }
}
