import test from 'node:test';
import assert from 'node:assert/strict';
import { canVerifyBug } from '../lib/bug-policy.mjs';

const base = { status: 'fix_submitted', hasPermission: true, fixedByUserId: 'dev-1', actorUserId: 'qa-1', requireSeparateVerifier: true };

test('only submitted fixes with permission can be verified', () => {
  assert.equal(canVerifyBug(base), true);
  assert.equal(canVerifyBug({ ...base, status: 'open' }), false);
  assert.equal(canVerifyBug({ ...base, status: 'verified' }), false);
  assert.equal(canVerifyBug({ ...base, hasPermission: false }), false);
});

test('separation of duties blocks the developer who submitted the fix', () => {
  assert.equal(canVerifyBug({ ...base, actorUserId: 'dev-1' }), false);
  assert.equal(canVerifyBug({ ...base, fixedByUserId: null }), true);
});

test('project can explicitly disable separation of duties', () => {
  assert.equal(canVerifyBug({ ...base, actorUserId: 'dev-1', requireSeparateVerifier: false }), true);
});
