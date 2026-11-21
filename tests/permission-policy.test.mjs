import test from 'node:test';
import assert from 'node:assert/strict';
import { permitsProjectAction, permitsStakeholderAction } from '../lib/permission-policy.mjs';
import { hasCardRevisionConflict, mergeChangedCards } from '../lib/board-merge.mjs';
import { findBacklogSecrets } from '../cli/lib/security.mjs';

test('stakeholders can comment only on shared items', () => {
  const permissions = ['item.comment', 'item.view_shared'];
  assert.equal(permitsProjectAction({ permission: 'item.comment', visibility: 'shared', permissions }), true);
  assert.equal(permitsProjectAction({ permission: 'item.edit', visibility: 'shared', permissions }), false);
  assert.equal(permitsProjectAction({ permission: 'item.comment', visibility: 'internal', permissions }), false);
  assert.equal(permitsProjectAction({ permission: 'item.view_shared', visibility: 'confidential', permissions }), false);
});

test('direct item grants cannot expand stakeholder access or reveal internal items', () => {
  assert.equal(permitsStakeholderAction('item.comment', 'shared'), true);
  assert.equal(permitsStakeholderAction('item.edit', 'shared'), false);
  assert.equal(permitsStakeholderAction('item.view_internal', 'internal'), false);
  assert.equal(permitsStakeholderAction('item.view_confidential', 'confidential'), false);
});

test('functional permissions grant internal and confidential capability only when present', () => {
  assert.equal(permitsProjectAction({ permission: 'item.edit', visibility: 'internal', permissions: ['item.view_internal', 'item.edit'] }), true);
  assert.equal(permitsProjectAction({ permission: 'item.view_confidential', visibility: 'confidential', permissions: ['item.view_internal'] }), false);
  assert.equal(permitsProjectAction({ permission: 'item.view_confidential', visibility: 'confidential', permissions: ['item.view_internal', 'item.view_confidential'] }), true);
});

test('superadmin without project membership can read public project content but cannot edit or see confidential items', () => {
  const externalSuperadmin = true;
  assert.equal(permitsProjectAction({ permission: 'item.view_internal', visibility: 'internal', externalSuperadmin }), true);
  assert.equal(permitsProjectAction({ permission: 'item.edit', visibility: 'internal', externalSuperadmin }), false);
  assert.equal(permitsProjectAction({ permission: 'item.view_confidential', visibility: 'confidential', externalSuperadmin }), false);
});

test('project owners can edit confidential items', () => {
  assert.equal(permitsProjectAction({ permission: 'item.edit', visibility: 'confidential', owner: true }), true);
});

test('distinct card edits merge and preserve both changes and activity', () => {
  const current = { columns: [], cards: [{ id: 'A', title: 'server edit' }, { id: 'B', title: 'old' }], history: [{ id: 'hA', cardId: 'A' }] };
  const staleIncoming = { columns: [], cards: [{ id: 'A', title: 'old' }, { id: 'B', title: 'client edit' }], history: [{ id: 'hB', cardId: 'B' }] };
  const merged = mergeChangedCards(current, staleIncoming, ['B']);
  assert.deepEqual(merged.cards, [{ id: 'A', title: 'server edit' }, { id: 'B', title: 'client edit' }]);
  assert.deepEqual(merged.history.map((item) => item.id), ['hA', 'hB']);
});

test('same-card revision changes conflict while independent item revisions do not', () => {
  const revisions = new Map([['A', 4], ['B', 9]]);
  const existing = new Set(['A', 'B']);
  assert.equal(hasCardRevisionConflict(['A'], { A: 3 }, revisions, existing), true);
  assert.equal(hasCardRevisionConflict(['B'], { B: 9 }, revisions, existing), false);
  assert.equal(hasCardRevisionConflict(['C'], {}, revisions, existing), false);
});

test('CLI push preflight detects common secret formats but ignores normal task text', () => {
  assert.deepEqual(findBacklogSecrets({ cards: [{ title: 'Use API key rotation' }] }), []);
  assert.deepEqual(findBacklogSecrets({ cards: [{ credentials: { password: 'not-a-real-but-long-secret' } }] }), ['cards[0].credentials.password']);
  assert.deepEqual(findBacklogSecrets({ notes: '-----BEGIN PRIVATE KEY-----\nabc' }), ['notes']);
});
