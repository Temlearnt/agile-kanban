import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyGitWebhookAuth } from '../lib/git-webhook-auth.mjs';

const body = JSON.stringify({ repository: { full_name: 'team/project' } });
const secret = 'a sufficiently long per-repository webhook secret';
const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

test('GitHub and Bitbucket verify the request body with their configured repository secret', () => {
  assert.equal(verifyGitWebhookAuth('github', secret, body, signature, null), true);
  assert.equal(verifyGitWebhookAuth('bitbucket', secret, body, signature, null), true);
  assert.equal(verifyGitWebhookAuth('github', 'a different repository secret', body, signature, null), false);
  assert.equal(verifyGitWebhookAuth('bitbucket', secret, `${body} `, signature, null), false);
});

test('GitLab verifies its per-repository token without accepting HMAC signatures', () => {
  assert.equal(verifyGitWebhookAuth('gitlab', secret, body, null, secret), true);
  assert.equal(verifyGitWebhookAuth('gitlab', secret, body, null, 'wrong token'), false);
  assert.equal(verifyGitWebhookAuth('gitlab', secret, body, signature, null), false);
});
