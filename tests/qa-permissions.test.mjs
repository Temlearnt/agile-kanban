import test from 'node:test';
import assert from 'node:assert/strict';
import { permitsProjectAction } from '../lib/permission-policy.mjs';

test('QA execution is allowed only when qa.execute is in the effective permission package', () => {
  const qaPermissions = ['qa.execute','qa.manage','item.view_internal','item.view_shared'];
  assert.equal(permitsProjectAction({ permission:'qa.execute', permissions:qaPermissions }), true);
  assert.equal(permitsProjectAction({ permission:'qa.manage', permissions:qaPermissions }), true);
  assert.equal(permitsProjectAction({ permission:'qa.execute', permissions:['item.view_internal'] }), false);
  assert.equal(permitsProjectAction({ permission:'qa.manage', permissions:['qa.execute'] }), false);
});

test('QA permission packages do not bypass confidential item visibility', () => {
  const qaPermissions = ['qa.execute','qa.manage','item.view_internal','item.view_shared'];
  assert.equal(permitsProjectAction({ permission:'qa.manage', visibility:'confidential', permissions:qaPermissions }), false);
  assert.equal(permitsProjectAction({ permission:'qa.execute', visibility:'confidential', permissions:[...qaPermissions,'item.view_confidential'] }), true);
});
