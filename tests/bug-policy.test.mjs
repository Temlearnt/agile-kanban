import test from 'node:test';
import assert from 'node:assert/strict';
import { canVerifyBug, isBugStatusTransitionAllowed } from '../lib/bug-policy.mjs';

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

test('bug update cannot change status even for an editor with bug.verify permission', () => {
  assert.equal(isBugStatusTransitionAllowed({ action: 'update', currentStatus: 'fix_submitted', requestedStatus: 'verified', hasEditPermission: true, hasVerifyPermission: true }), false);
  assert.equal(isBugStatusTransitionAllowed({ action: 'update', currentStatus: 'open', requestedStatus: 'open', hasEditPermission: true }), true);
});

test('bug status transitions enforce the permission and separation matrix', () => {
  const base = { currentStatus: 'fix_submitted', actorUserId: 'qa-1', fixedByUserId: 'dev-1', requireSeparateVerifier: true };
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'verify', hasVerifyPermission: true }), true);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'reopen', hasVerifyPermission: true }), true);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'verify', actorUserId: 'dev-1', hasVerifyPermission: true }), false);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'verify', hasVerifyPermission: false }), false);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'submit_fix', hasEditPermission: true }), false);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'verify', actorUserId: 'dev-1', hasVerifyPermission: true, requireSeparateVerifier: false }), true);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'submit_fix', currentStatus: 'open', hasEditPermission: true }), true);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'submit_fix', currentStatus: 'reopened', hasEditPermission: true }), true);
  assert.equal(isBugStatusTransitionAllowed({ ...base, action: 'verify', currentStatus: 'open', hasVerifyPermission: true }), false);
});

test('bug transitions are bounded by the effective capability for each project role', () => {
  const roles = [
    { role: 'developer', edit: true, verify: false },
    { role: 'member', edit: true, verify: false },
    { role: 'qa', edit: false, verify: true },
    { role: 'security', edit: false, verify: true },
    { role: 'stakeholder', edit: false, verify: false },
  ];
  for (const role of roles) {
    assert.equal(isBugStatusTransitionAllowed({ action: 'submit_fix', currentStatus: 'open', hasEditPermission: role.edit }), role.edit, `${role.role} submit_fix`);
    assert.equal(isBugStatusTransitionAllowed({ action: 'verify', currentStatus: 'fix_submitted', hasVerifyPermission: role.verify, fixedByUserId: 'developer-1', actorUserId: 'qa-1', requireSeparateVerifier: true }), role.verify, `${role.role} verify submitted fix`);
  }
});
