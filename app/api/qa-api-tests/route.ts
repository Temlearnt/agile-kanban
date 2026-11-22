import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import {
  evaluateApiAssertions,
  extractJsonPathValue,
  interpolateEnvVars,
} from '../../../lib/api-test-utils.mjs';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';
import { checkRateLimit } from '../../../lib/rate-limit';
import { resolveAndValidatePublicUrl } from '../../../lib/ssrf-guard.mjs';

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
    let collections: Array<Record<string, unknown>> = [];
    try {
      collections = await sql`
        SELECT id, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, extract_var_name, extract_json_path, created_at, updated_at
        FROM flowboard_api_collections
        WHERE project_key = ${project}
        ORDER BY folder, updated_at DESC
      `;
    } catch (err) {
      if (missingSchema(err)) {
        // Fallback when migration 012 columns aren't applied yet
        collections = await sql`
          SELECT id, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, created_at, updated_at
          FROM flowboard_api_collections
          WHERE project_key = ${project}
          ORDER BY folder, updated_at DESC
        `;
      } else {
        throw err;
      }
    }

    const [runs, environments, canManage, canExecute] = await Promise.all([
      sql`SELECT id, collection_id, request_name, method, url, status_code, latency_ms, passed, assertion_results, response_headers, response_preview, error_message, executed_by, executed_at
          FROM flowboard_api_runs WHERE project_key = ${project} ORDER BY executed_at DESC LIMIT 40`,
      sql`SELECT id, name, variables, is_default, updated_at
          FROM flowboard_api_environments WHERE project_key = ${project} ORDER BY is_default DESC, name`.catch(() => []),
      can(auth.auth, project, 'qa.manage'),
      can(auth.auth, project, 'qa.execute'),
    ]);

    return json({
      collections,
      runs,
      environments,
      permissions: { qaManage: canManage, qaExecute: canExecute },
    });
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
  const kind = clean(body.kind, 40);
  if (!project) return json({ error: 'Project key tidak valid.' }, 400);

  try {
    if (kind === 'save_environment') {
      if (!(await can(auth.auth, project, 'qa.manage')) && !(await can(auth.auth, project, 'qa.execute'))) {
        return json({ error: 'Anda tidak berhak mengelola environment API.' }, 403);
      }
      const name = clean(body.name, 80);
      if (!name) return json({ error: 'Nama environment wajib diisi.' }, 400);
      const vars =
        body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)
          ? Object.fromEntries(
              Object.entries(body.variables as Record<string, unknown>)
                .filter(([k]) => k.trim())
                .slice(0, 60)
                .map(([k, v]) => [k.trim().slice(0, 80), String(v ?? '').slice(0, 2000)])
            )
          : {};
      const id = clean(body.id, 80) || randomUUID();
      if (body.isDefault === true) {
        await sql`UPDATE flowboard_api_environments SET is_default = false WHERE project_key = ${project}`.catch(() => undefined);
      }
      const [env] = await sql`
        INSERT INTO flowboard_api_environments (id, project_key, name, variables, is_default, created_by)
        VALUES (${id}, ${project}, ${name}, ${JSON.stringify(vars)}::jsonb, ${body.isDefault === true}, ${auth.auth.userId})
        ON CONFLICT (project_key, name) DO UPDATE SET
          variables = EXCLUDED.variables,
          is_default = EXCLUDED.is_default,
          updated_at = now()
        RETURNING *
      `;
      return json({ environment: env }, 201);
    }

    if (kind === 'delete_environment') {
      if (!(await can(auth.auth, project, 'qa.manage'))) {
        return json({ error: 'Izin ditolak.' }, 403);
      }
      const id = clean(body.id, 80);
      if (!id) return json({ error: 'ID environment wajib diisi.' }, 400);
      await sql`DELETE FROM flowboard_api_environments WHERE project_key = ${project} AND id = ${id}`;
      return json({ ok: true });
    }

    if (kind === 'bulk_import') {
      if (!(await can(auth.auth, project, 'qa.manage')) && !(await can(auth.auth, project, 'qa.execute'))) {
        return json({ error: 'Anda tidak berhak mengimpor koleksi API.' }, 403);
      }
      const items = Array.isArray(body.endpoints) ? body.endpoints.slice(0, 80) : [];
      if (!items.length) return json({ error: 'Daftar endpoint impor kosong.' }, 400);
      let imported = 0;
      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const ep = raw as Record<string, unknown>;
        const name = clean(ep.name, 140);
        const folder = clean(ep.folder, 80) || 'Imported';
        const method = clean(ep.method, 10).toUpperCase();
        const rawUrl = clean(ep.url, 1500);
        if (!name || !METHODS.has(method) || !rawUrl) continue;
        const headersObj = ep.headers && typeof ep.headers === 'object' && !Array.isArray(ep.headers) ? ep.headers : {};
        const queryObj = ep.query_params && typeof ep.query_params === 'object' && !Array.isArray(ep.query_params) ? ep.query_params : {};
        const assertionsObj = ep.assertions && typeof ep.assertions === 'object' && !Array.isArray(ep.assertions) ? ep.assertions : {};
        const reqBody = typeof ep.body === 'string' ? ep.body.slice(0, 50_000) : '';
        await sql`
          INSERT INTO flowboard_api_collections
            (id, project_key, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, created_by)
          VALUES
            (${randomUUID()}, ${project}, ${name}, ${folder}, ${method}, ${rawUrl}, ${JSON.stringify(headersObj)}::jsonb, ${JSON.stringify(queryObj)}::jsonb, ${reqBody}, ${JSON.stringify(assertionsObj)}::jsonb, '', ${auth.auth.userId})
        `;
        imported += 1;
      }
      return json({ imported }, 201);
    }

    if (kind === 'save_endpoint') {
      if (!(await can(auth.auth, project, 'qa.manage')) && !(await can(auth.auth, project, 'qa.execute'))) {
        return json({ error: 'Anda tidak berhak menyimpan endpoint QA.' }, 403);
      }
      const name = clean(body.name, 140);
      const folder = clean(body.folder, 80) || 'General';
      const method = clean(body.method, 10).toUpperCase();
      const rawUrl = clean(body.url, 1500);
      const linkedItemKey = clean(body.linkedItemKey, 40).toUpperCase();
      const extractVarName = clean(body.extractVarName, 80).replace(/[^\w.-]/g, '');
      const extractJsonPath = clean(body.extractJsonPath, 160);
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

      let saved: Record<string, unknown>;
      try {
        const [row] = await sql`
          INSERT INTO flowboard_api_collections
            (id, project_key, name, folder, method, url, headers, query_params, body, assertions, linked_item_key, extract_var_name, extract_json_path, created_by)
          VALUES
            (${id}, ${project}, ${name}, ${folder}, ${method}, ${rawUrl}, ${JSON.stringify(headersObj)}::jsonb, ${JSON.stringify(queryObj)}::jsonb, ${requestBody}, ${JSON.stringify(assertionsObj)}::jsonb, ${linkedItemKey}, ${extractVarName}, ${extractJsonPath}, ${auth.auth.userId})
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
            extract_var_name = EXCLUDED.extract_var_name,
            extract_json_path = EXCLUDED.extract_json_path,
            updated_at = now()
          WHERE flowboard_api_collections.project_key = ${project}
          RETURNING *
        `;
        saved = row;
      } catch (err) {
        if (!missingSchema(err)) throw err;
        const [row] = await sql`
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
        saved = row;
      }
      return json({ endpoint: saved }, 201);
    }

    if (kind === 'run') {
      if (!(await can(auth.auth, project, 'qa.execute')) && !(await can(auth.auth, project, 'qa.manage'))) {
        return json({ error: 'Anda tidak berhak menjalankan API test.' }, 403);
      }

      const rl = checkRateLimit(`qa:run:${auth.auth.userId}`, 30, 60_000);
      if (!rl.allowed) {
        return json({ error: `Batas eksekusi API tercapai (30/menit). Tunggu ${rl.retryAfterSeconds} detik.` }, 429);
      }

      const envVars =
        body.envVariables && typeof body.envVariables === 'object' && !Array.isArray(body.envVariables)
          ? (body.envVariables as Record<string, string>)
          : {};

      const method = clean(body.method, 10).toUpperCase();
      const rawUrl = clean(interpolateEnvVars(clean(body.url, 1500), envVars), 1500);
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
        const interpolatedParams = interpolateEnvVars(body.queryParams, envVars) as Record<string, unknown>;
        for (const [k, v] of Object.entries(interpolatedParams)) {
          if (k.trim() && v !== undefined && v !== null && String(v) !== '') {
            targetUrl.searchParams.set(k.trim(), String(v));
          }
        }
      }

      const safeHeaders = new Headers();
      if (body.headers && typeof body.headers === 'object' && !Array.isArray(body.headers)) {
        const interpolatedHeaders = interpolateEnvVars(body.headers, envVars) as Record<string, unknown>;
        for (const [k, v] of Object.entries(interpolatedHeaders)) {
          const hk = k.trim();
          if (!hk || hk.length > 80 || typeof v !== 'string') continue;
          if (/^(host|connection|content-length|transfer-encoding)$/i.test(hk)) continue;
          safeHeaders.set(hk, v.slice(0, 2000));
        }
      }

      const bodyFormat = clean(body.bodyFormat, 20).toLowerCase();
      const rawReqBody =
        method !== 'GET' && method !== 'DELETE' && typeof body.body === 'string' && body.body.trim()
          ? String(interpolateEnvVars(body.body, envVars)).slice(0, 50_000)
          : undefined;
      if (rawReqBody && !safeHeaders.has('content-type')) {
        safeHeaders.set(
          'content-type',
          bodyFormat === 'form' ? 'application/x-www-form-urlencoded' : 'application/json'
        );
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
          body: rawReqBody,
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

      let extracted: { varName: string; value: string } | null = null;
      const extractVarName = clean(body.extractVarName, 80).replace(/[^\w.-]/g, '');
      const extractJsonPath = clean(body.extractJsonPath, 160);
      if (extractVarName && extractJsonPath && responseText) {
        const resExtract = extractJsonPathValue(responseText, extractJsonPath);
        if (resExtract.found && resExtract.value !== undefined && resExtract.value !== null) {
          extracted = {
            varName: extractVarName,
            value: typeof resExtract.value === 'object' ? JSON.stringify(resExtract.value) : String(resExtract.value),
          };
        }
      }

      const runId = randomUUID();
      const [run] = await sql`
        INSERT INTO flowboard_api_runs
          (id, project_key, collection_id, request_name, method, url, status_code, latency_ms, passed, assertion_results, response_headers, response_preview, error_message, executed_by)
        VALUES
          (${runId}, ${project}, ${collectionId}, ${requestName}, ${method}, ${targetUrl.toString().slice(0, 1500)}, ${statusCode}, ${latencyMs}, ${evalResult.passed}, ${JSON.stringify(evalResult.results)}::jsonb, ${JSON.stringify(responseHeaders)}::jsonb, ${responseText.slice(0, 12_000)}, ${errorMessage.slice(0, 1000)}, ${auth.auth.userId})
        RETURNING *
      `;
      return json({ run, extracted });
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
