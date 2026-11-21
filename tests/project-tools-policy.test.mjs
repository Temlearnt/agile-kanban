import test from 'node:test';
import assert from 'node:assert/strict';
import { hasProjectReadAccess, hasProjectToolsWriteAccess } from '../lib/project-tools-policy.mjs';

test('every project-tools write kind requires active project visibility', () => {
  const kinds = ['token', 'annotation', 'filter', 'workflow'];
  for (const kind of kinds) {
    assert.equal(hasProjectToolsWriteAccess({ canViewInternal: false, canViewShared: false, kind }), false, `${kind} denies non-members`);
    assert.equal(hasProjectToolsWriteAccess({ canViewInternal: true, canViewShared: false, kind }), true, `${kind} permits an active member`);
    assert.equal(hasProjectToolsWriteAccess({ canViewInternal: false, canViewShared: true, kind }), true, `${kind} permits a project reader`);
    assert.equal(hasProjectToolsWriteAccess({ canViewInternal: false, canViewShared: false, revoked: true, kind }), false, `${kind} denies revoked members`);
    assert.equal(hasProjectReadAccess({ canViewInternal: false, canViewShared: false }), false, `${kind} denies project readers after revocation`);
  }
});
