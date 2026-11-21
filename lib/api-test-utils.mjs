/**
 * Browser- and Node-safe API test assertion evaluator.
 * Kept separate from Node-only SSRF/DNS utilities so client components never pull `node:*` built-ins.
 */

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
      let current = JSON.parse(String(bodyText || ''));
      for (const segment of path.split('.').filter(Boolean)) {
        if (current && typeof current === 'object' && segment in current) {
          current = current[segment];
        } else {
          current = undefined;
          break;
        }
      }
      if (current !== undefined) {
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
