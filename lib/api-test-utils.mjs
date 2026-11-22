/**
 * Browser- and Node-safe API test utilities:
 * - Assertion evaluation
 * - {{VAR}} environment variable interpolation
 * - Chained JSON path value extraction
 * - cURL command & Postman Collection v2.1 / OpenAPI 3.x importers
 */

export function extractJsonPathValue(bodyText, path) {
  const cleanPath = String(path || '').trim();
  if (!cleanPath) return { found: false, value: undefined };
  try {
    let current = JSON.parse(String(bodyText || ''));
    for (const segment of cleanPath.split('.').filter(Boolean)) {
      if (current && typeof current === 'object' && segment in current) {
        current = current[segment];
      } else if (Array.isArray(current) && /^\d+$/.test(segment)) {
        current = current[Number(segment)];
      } else {
        return { found: false, value: undefined };
      }
    }
    return { found: current !== undefined, value: current };
  } catch {
    return { found: false, value: undefined };
  }
}

export function interpolateEnvVars(input, variables) {
  const vars = variables && typeof variables === 'object' ? variables : {};
  const replaceStr = (str) =>
    String(str).replace(/\{\{([a-zA-Z0-9_.-]+)\}\}/g, (match, key) => {
      return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
    });

  if (typeof input === 'string') return replaceStr(input);
  if (Array.isArray(input)) return input.map((v) => interpolateEnvVars(v, vars));
  if (input && typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      out[replaceStr(k)] = interpolateEnvVars(v, vars);
    }
    return out;
  }
  return input;
}

export function evaluateApiAssertions({ status, latencyMs, bodyText, assertions }) {
  const rules = assertions && typeof assertions === 'object' ? assertions : {};
  const results = [];

  if (rules.expectedStatus !== undefined && rules.expectedStatus !== null && rules.expectedStatus !== '') {
    const expected = Number(rules.expectedStatus);
    if (Number.isFinite(expected)) {
      results.push({
        rule: 'status',
        label: `HTTP Status == ${expected}`,
        actual: String(status),
        passed: status === expected,
      });
    }
  }

  if (rules.maxLatencyMs !== undefined && rules.maxLatencyMs !== null && rules.maxLatencyMs !== '') {
    const maxMs = Number(rules.maxLatencyMs);
    if (Number.isFinite(maxMs) && maxMs > 0) {
      results.push({
        rule: 'latency',
        label: `Latency <= ${maxMs} ms`,
        actual: `${latencyMs} ms`,
        passed: latencyMs <= maxMs,
      });
    }
  }

  if (typeof rules.bodyContains === 'string' && rules.bodyContains.trim()) {
    const needle = rules.bodyContains.trim();
    const found = String(bodyText || '').includes(needle);
    results.push({
      rule: 'bodyContains',
      label: `Body contains "${needle}"`,
      actual: found ? 'Matched' : 'Not found',
      passed: found,
    });
  }

  if (typeof rules.jsonPath === 'string' && rules.jsonPath.trim()) {
    const path = rules.jsonPath.trim();
    let passed = false;
    let actual = 'Invalid JSON';
    try {
      JSON.parse(String(bodyText || ''));
      const extracted = extractJsonPathValue(bodyText, path);
      if (extracted.found) {
        const current = extracted.value;
        if (rules.jsonExpected !== undefined && rules.jsonExpected !== '') {
          passed = String(current) === String(rules.jsonExpected);
          actual = String(current);
        } else {
          passed = true;
          actual = typeof current === 'object' ? JSON.stringify(current).slice(0, 80) : String(current);
        }
      } else {
        actual = 'Missing';
      }
    } catch {
      passed = false;
    }
    results.push({
      rule: 'jsonPath',
      label:
        rules.jsonExpected !== undefined && rules.jsonExpected !== ''
          ? `JSON ${path} == ${rules.jsonExpected}`
          : `JSON ${path} exists`,
      actual,
      passed,
    });
  }

  const allPassed = results.length > 0 ? results.every((r) => r.passed) : status >= 200 && status < 400;
  return { passed: allPassed, results };
}

export function parseCurlCommand(rawCurl) {
  const input = String(rawCurl || '').replace(/\\\r?\n/g, ' ').trim();
  if (!input) throw new Error('Perintah cURL kosong.');

  const tokens = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote && input[i - 1] !== '\\') {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        i += 1;
        current += input[i];
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);

  let method = '';
  let url = '';
  const headers = {};
  let body = '';

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'curl') continue;
    if ((tok === '-X' || tok === '--request') && i + 1 < tokens.length) {
      method = tokens[++i].toUpperCase();
    } else if ((tok === '-H' || tok === '--header') && i + 1 < tokens.length) {
      const hdr = tokens[++i];
      const idx = hdr.indexOf(':');
      if (idx > 0) {
        headers[hdr.slice(0, idx).trim()] = hdr.slice(idx + 1).trim();
      }
    } else if ((tok === '-d' || tok === '--data' || tok === '--data-raw' || tok === '--data-binary') && i + 1 < tokens.length) {
      body = tokens[++i];
    } else if ((tok === '--url' || /^https?:\/\//i.test(tok) || tok.startsWith('/api/') || tok.startsWith('{{')) && !tok.startsWith('-')) {
      if (tok === '--url' && i + 1 < tokens.length) url = tokens[++i];
      else if (!url) url = tok;
    }
  }

  if (!method) method = body ? 'POST' : 'GET';
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) method = 'GET';
  if (!url) throw new Error('URL tidak ditemukan dalam perintah cURL.');

  return { method, url, headers, body };
}

export function parsePostmanOrOpenApi(rawJson) {
  const doc = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!doc || typeof doc !== 'object') throw new Error('File JSON tidak valid.');
  const endpoints = [];

  // OpenAPI 3.x
  if (doc.openapi && doc.paths && typeof doc.paths === 'object') {
    const baseServer =
      Array.isArray(doc.servers) && doc.servers[0]?.url ? String(doc.servers[0].url).replace(/\/+$/, '') : '{{BASE_URL}}';
    for (const [pathKey, methodsObj] of Object.entries(doc.paths)) {
      if (!methodsObj || typeof methodsObj !== 'object') continue;
      for (const [m, op] of Object.entries(methodsObj)) {
        const method = m.toUpperCase();
        if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) continue;
        const folder =
          Array.isArray(op?.tags) && op.tags[0] ? String(op.tags[0]) : 'OpenAPI';
        endpoints.push({
          name: String(op?.summary || op?.operationId || `${method} ${pathKey}`).slice(0, 140),
          folder: folder.slice(0, 80),
          method,
          url: `${baseServer}${pathKey}`,
          headers: { Accept: 'application/json' },
          query_params: {},
          body: '',
          assertions: { expectedStatus: '200', maxLatencyMs: '3000' },
        });
      }
    }
    return endpoints;
  }

  // Postman Collection v2.0 / v2.1
  if (Array.isArray(doc.item)) {
    const walk = (items, folderName) => {
      for (const entry of items) {
        if (!entry || typeof entry !== 'object') continue;
        if (Array.isArray(entry.item)) {
          walk(entry.item, String(entry.name || folderName));
          continue;
        }
        if (entry.request) {
          const req = entry.request;
          const method = String(req.method || 'GET').toUpperCase();
          if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) continue;
          const urlRaw =
            typeof req.url === 'string'
              ? req.url
              : req.url && typeof req.url === 'object' && typeof req.url.raw === 'string'
              ? req.url.raw
              : '';
          if (!urlRaw) continue;
          const headers = {};
          if (Array.isArray(req.header)) {
            for (const h of req.header) {
              if (h?.key && !h.disabled) headers[String(h.key)] = String(h.value || '');
            }
          }
          const bodyText =
            req.body && typeof req.body === 'object' && typeof req.body.raw === 'string'
              ? req.body.raw
              : '';
          endpoints.push({
            name: String(entry.name || `${method} ${urlRaw}`).slice(0, 140),
            folder: String(folderName || 'Imported').slice(0, 80),
            method,
            url: urlRaw,
            headers,
            query_params: {},
            body: bodyText,
            assertions: { expectedStatus: '200', maxLatencyMs: '3000' },
          });
        }
      }
    };
    walk(doc.item, doc.info?.name || 'Postman Import');
    return endpoints;
  }

  throw new Error('Format harus berupa Postman Collection v2.1 JSON atau OpenAPI 3.x JSON.');
}
