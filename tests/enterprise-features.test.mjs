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
