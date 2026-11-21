import test from 'node:test';
import assert from 'node:assert/strict';
import { extractItemKeys, pullRequestStatus, pushEventContributors } from '../lib/git-utils.mjs';

test('extractItemKeys finds unique issue keys in branches and messages', () => {
  assert.deepEqual(extractItemKeys('feat/FB-12-login'), ['FB-12']);
  assert.deepEqual(extractItemKeys('Fix FB-12 and fb-3, also FB-12'), ['FB-12', 'FB-3']);
  assert.deepEqual(extractItemKeys('ABC-1 DEF-22 GHI-333'), ['ABC-1', 'DEF-22', 'GHI-333']);
});

test('extractItemKeys ignores malformed or missing keys', () => {
  assert.deepEqual(extractItemKeys(''), []);
  assert.deepEqual(extractItemKeys(null), []);
  assert.deepEqual(extractItemKeys('FB-0 FB-01 fb- -123'), []);
});

test('pullRequestStatus maps GitHub pull_request actions', () => {
  assert.equal(pullRequestStatus('opened'), 'open');
  assert.equal(pullRequestStatus('reopened'), 'open');
  assert.equal(pullRequestStatus('review_requested'), 'review');
  assert.equal(pullRequestStatus('closed', false), 'closed');
  assert.equal(pullRequestStatus('closed', true), 'merged');
  assert.equal(pullRequestStatus('synchronize'), 'open');
});

test('pushEventContributors only returns commit arrays', () => {
  const commits = [{ id: 'a1' }];
  assert.deepEqual(pushEventContributors({ commits }), commits);
  assert.deepEqual(pushEventContributors({ commits: 'nope' }), []);
  assert.deepEqual(pushEventContributors(null), []);
});
