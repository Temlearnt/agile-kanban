import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateApiAssertions,
  isPrivateOrReservedIp,
  resolveAndValidatePublicUrl,
  validatePublicUrlSyntax,
} from '../lib/ssrf-guard.mjs';
import {
  extractJsonPathValue,
  interpolateEnvVars,
  parseCurlCommand,
  parsePostmanOrOpenApi,
} from '../lib/api-test-utils.mjs';
import {
  computeContrastInfo,
  exportDesignTokens,
  matchesSmartBoardQuery,
  mergeBoardSnapshots,
  validateSafeImageSource,
} from '../lib/ux-helpers.mjs';

test('isPrivateOrReservedIp blocks loopback, private, CGNAT, link-local, and metadata IPs', () => {
  const blocked = [
    '127.0.0.1',
    '127.10.20.30',
    '10.0.0.1',
    '172.16.5.4',
    '172.31.255.254',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111'];
  for (const ip of allowed) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Expected ${ip} to be allowed`);
  }
});

test('validatePublicUrlSyntax blocks internal hosts, credentials, non-http protocols, and private IPs', () => {
  assert.equal(validatePublicUrlSyntax('http://localhost:3000/api/health').ok, false);
  assert.equal(validatePublicUrlSyntax('http://127.0.0.1:8080/admin').ok, false);
  assert.equal(validatePublicUrlSyntax('http://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validatePublicUrlSyntax('http://metadata.google.internal/computeMetadata').ok, false);
  assert.equal(validatePublicUrlSyntax('https://service.internal/v1').ok, false);
  assert.equal(validatePublicUrlSyntax('https://user:secret@api.example.com/v1').ok, false);
  assert.equal(validatePublicUrlSyntax('file:///etc/passwd').ok, false);

  const valid = validatePublicUrlSyntax('https://jsonplaceholder.typicode.com/todos/1');
  assert.equal(valid.ok, true);
  assert.equal(valid.url.hostname, 'jsonplaceholder.typicode.com');
});

test('resolveAndValidatePublicUrl guards against DNS rebinding to private IPs', async () => {
  const blockedDns = await resolveAndValidatePublicUrl('https://evil-rebind.example.com/hook', async () => [
    { address: '10.0.12.4', family: 4 },
  ]);
  assert.equal(blockedDns.ok, false);

  const blockedMetaDns = await resolveAndValidatePublicUrl('https://meta.example.com/', async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '169.254.169.254', family: 4 },
  ]);
  assert.equal(blockedMetaDns.ok, false);

  const publicDns = await resolveAndValidatePublicUrl('https://api.example.com/status', async () => [
    { address: '93.184.216.34', family: 4 },
  ]);
  assert.equal(publicDns.ok, true);
});

test('evaluateApiAssertions verifies HTTP status, latency, substring, and nested JSON paths', () => {
  const passing = evaluateApiAssertions({
    status: 200,
    latencyMs: 145,
    bodyText: JSON.stringify({ ok: true, data: { user: { role: 'qa' } } }),
    assertions: {
      expectedStatus: 200,
      maxLatencyMs: 500,
      bodyContains: '"role":"qa"',
      jsonPath: 'data.user.role',
      jsonExpected: 'qa',
    },
  });
  assert.equal(passing.passed, true);
  assert.equal(passing.results.length, 4);
  assert.equal(passing.results.every((r) => r.passed), true);

  const failing = evaluateApiAssertions({
    status: 500,
    latencyMs: 920,
    bodyText: JSON.stringify({ ok: false, error: 'Database timeout' }),
    assertions: {
      expectedStatus: 200,
      maxLatencyMs: 500,
      bodyContains: '"ok":true',
      jsonPath: 'data.user.role',
      jsonExpected: 'qa',
    },
  });
  assert.equal(failing.passed, false);
  assert.equal(failing.results.every((r) => !r.passed), true);
});

test('interpolateEnvVars substitutes variables recursively while preserving unmatched placeholders', () => {
  const vars = { baseUrl: 'https://api.example.com', token: 'secret-123' };
  const resolved = interpolateEnvVars(
    {
      url: '{{baseUrl}}/v1/users/{{missingVar}}',
      headers: { Authorization: 'Bearer {{token}}' },
      tags: ['{{token}}', 'static'],
    },
    vars
  );
  assert.equal(resolved.url, 'https://api.example.com/v1/users/{{missingVar}}');
  assert.equal(resolved.headers.Authorization, 'Bearer secret-123');
  assert.deepEqual(resolved.tags, ['secret-123', 'static']);
});

test('extractJsonPathValue resolves nested objects and array indices', () => {
  const payload = JSON.stringify({ data: { items: [{ id: 'item-0', status: 'pass' }, { id: 'item-1', status: 'fail' }] } });
  assert.deepEqual(extractJsonPathValue(payload, 'data.items.1.id'), { found: true, value: 'item-1' });
  assert.deepEqual(extractJsonPathValue(payload, 'data.items.5.id'), { found: false, value: undefined });
  assert.deepEqual(extractJsonPathValue('not-json', 'data.id'), { found: false, value: undefined });
});

test('parseCurlCommand extracts method, URL, headers, and JSON body', () => {
  const parsed = parseCurlCommand(
    `curl -X POST "https://api.example.com/v1/orders" -H "Authorization: Bearer tok_abc" -H "Content-Type: application/json" -d '{"amount":42}'`
  );
  assert.equal(parsed.method, 'POST');
  assert.equal(parsed.url, 'https://api.example.com/v1/orders');
  assert.equal(parsed.headers.Authorization, 'Bearer tok_abc');
  assert.equal(parsed.headers['Content-Type'], 'application/json');
  assert.equal(parsed.body, '{"amount":42}');
});

test('parsePostmanOrOpenApi imports both Postman v2.1 collections and OpenAPI 3 specs', () => {
  const postmanEndpoints = parsePostmanOrOpenApi({
    info: { name: 'Billing Suite' },
    item: [
      {
        name: 'Auth Folder',
        item: [
          {
            name: 'Get Profile',
            request: {
              method: 'GET',
              url: { raw: '{{baseUrl}}/me' },
              header: [{ key: 'Accept', value: 'application/json' }],
            },
          },
        ],
      },
    ],
  });
  assert.equal(postmanEndpoints.length, 1);
  assert.equal(postmanEndpoints[0].folder, 'Auth Folder');
  assert.equal(postmanEndpoints[0].url, '{{baseUrl}}/me');

  const openapiEndpoints = parsePostmanOrOpenApi({
    openapi: '3.0.3',
    servers: [{ url: 'https://api.example.com/' }],
    paths: {
      '/health': {
        get: { tags: ['System'], summary: 'Health check' },
      },
    },
  });
  assert.equal(openapiEndpoints.length, 1);
  assert.equal(openapiEndpoints[0].folder, 'System');
  assert.equal(openapiEndpoints[0].url, 'https://api.example.com/health');
});

test('validateSafeImageSource permits safe HTTPS and raster data URLs while rejecting unsafe sources', () => {
  assert.equal(validateSafeImageSource('https://cdn.example.com/mockup.png'), 'https://cdn.example.com/mockup.png');
  assert.equal(validateSafeImageSource('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(validateSafeImageSource('data:image/jpeg;base64,/9j/4AAQ='), 'data:image/jpeg;base64,/9j/4AAQ=');
  assert.equal(validateSafeImageSource(''), '');

  assert.equal(validateSafeImageSource('javascript:alert(1)'), null);
  assert.equal(validateSafeImageSource('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(validateSafeImageSource('ftp://files.example.com/a.png'), null);
});

test('computeContrastInfo calculates accurate WCAG AA pass/fail ratios', () => {
  const lightSurface = computeContrastInfo('#ffffff');
  assert.ok(lightSurface);
  assert.equal(lightSurface.textColor, '#0f172a');
  assert.ok(lightSurface.contrastRatio >= 15);
  assert.equal(lightSurface.wcagAa, true);

  const indigo = computeContrastInfo('#635bff');
  assert.ok(indigo);
  assert.equal(indigo.hex, '#635bff');
  assert.equal(indigo.textColor, '#ffffff');
  assert.ok(indigo.contrastRatio >= 4.5);
  assert.equal(indigo.wcagAa, true);

  assert.equal(computeContrastInfo('not-a-hex'), null);
});

test('exportDesignTokens generates CSS variables, Tailwind theme, and JSON formats', () => {
  const sample = [
    { category: 'color', token_key: 'primary', value: '#635bff' },
    { category: 'color', token_key: 'surface', value: '#ffffff' },
    { category: 'typography', token_key: 'font-display', value: '"Plus Jakarta Sans"' },
  ];
  const css = exportDesignTokens(sample, 'css');
  assert.ok(css.includes(':root {'));
  assert.ok(css.includes('--primary: #635bff;'));

  const tailwind = exportDesignTokens(sample, 'tailwind');
  assert.ok(tailwind.includes('@theme {'));
  assert.ok(tailwind.includes('--font-display: "Plus Jakarta Sans";'));

  const jsonOut = exportDesignTokens(sample, 'json');
  const parsed = JSON.parse(jsonOut);
  assert.equal(parsed.color.primary, '#635bff');
});

test('matchesSmartBoardQuery supports type, label, pinned, and 5-level priority filters', () => {
  const card = {
    id: 'c-101',
    title: 'Fix local WiFi sync race condition',
    description: 'Check revision validation before writing workspace.json',
    epic: 'Sync Engine',
    workType: 'bug',
    priority: 'urgent',
    pinned: true,
    labels: [{ id: 'lbl-api', name: 'API', color: '#0284C7' }],
    dueDate: '2026-12-01',
    assignee: { name: 'Rina', initials: 'RN' },
  };

  assert.equal(matchesSmartBoardQuery(card, 'prio:urgent type:bug label:api pinned:yes', 1, '2026-12-06'), true);
  assert.equal(matchesSmartBoardQuery(card, 'due:overdue bug:yes epic:sync assignee:rina', 1, '2026-12-06'), true);
  assert.equal(matchesSmartBoardQuery(card, 'type:feature', 1, '2026-12-06'), false);
  assert.equal(matchesSmartBoardQuery(card, 'pinned:no', 1, '2026-12-06'), false);
  assert.equal(matchesSmartBoardQuery(card, 'label:security', 1, '2026-12-06'), false);
});

test('mergeBoardSnapshots preserves current newer cards and merges incoming additions cleanly', () => {
  const current = {
    columns: [{ id: 'todo', name: 'To Do', wipLimit: null, color: '#0284C7' }],
    cards: [
      { id: 'c1', columnId: 'todo', title: 'Local newer title', updatedAt: '2026-12-06T12:00:00.000Z' },
      { id: 'c2', columnId: 'todo', title: 'Older existing', updatedAt: '2026-12-05T10:00:00.000Z' },
    ],
    history: [{ id: 'h1', action: 'created' }],
    comments: [{ id: 'cm1', text: 'first' }],
    labels: [{ id: 'l1', name: 'API', color: '#0284C7' }],
    modules: [{ id: 'm1', name: 'Core' }],
  };
  const incoming = {
    columns: [
      { id: 'todo', name: 'To Do', wipLimit: null, color: '#0284C7' },
      { id: 'done', name: 'Done', wipLimit: null, color: '#10B981' },
    ],
    cards: [
      { id: 'c1', columnId: 'todo', title: 'Stale backup title', updatedAt: '2026-12-01T00:00:00.000Z' },
      { id: 'c2', columnId: 'done', title: 'Updated from backup', updatedAt: '2026-12-06T14:00:00.000Z' },
      { id: 'c3', columnId: 'done', title: 'Brand new imported card', updatedAt: '2026-12-06T11:00:00.000Z' },
    ],
    history: [{ id: 'h1', action: 'created' }, { id: 'h2', action: 'moved' }],
    comments: [{ id: 'cm2', text: 'second' }],
    labels: [{ id: 'l2', name: 'Docs', color: '#059669' }],
    modules: [{ id: 'm2', name: 'Docs' }],
  };

  const merged = mergeBoardSnapshots(current, incoming);
  assert.equal(merged.columns.length, 2);
  assert.equal(merged.cards.length, 3);
  assert.equal(merged.cards.find((c) => c.id === 'c1')?.title, 'Local newer title');
  assert.equal(merged.cards.find((c) => c.id === 'c2')?.title, 'Updated from backup');
  assert.equal(merged.cards.find((c) => c.id === 'c3')?.title, 'Brand new imported card');
  assert.equal(merged.history.length, 2);
  assert.equal(merged.comments.length, 2);
  assert.equal(merged.labels.length, 2);
  assert.equal(merged.modules.length, 2);
});


