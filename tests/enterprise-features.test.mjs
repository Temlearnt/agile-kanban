import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateApiAssertions,
  isPrivateOrReservedIp,
  resolveAndValidatePublicUrl,
  validatePublicUrlSyntax,
} from '../lib/ssrf-guard.mjs';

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
