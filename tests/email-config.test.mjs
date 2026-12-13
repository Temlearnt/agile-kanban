import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEmailTransportConfigured,
  normalizeSmtpPassword,
  resolveEmailTransportConfig,
} from '../lib/email-config.mjs';

test('normalizeSmtpPassword removes visual spaces from Gmail 16-char App Passwords only', () => {
  assert.equal(normalizeSmtpPassword('abcd efgh ijkl mnop', 'smtp.gmail.com'), 'abcdefghijklmnop');
  assert.equal(normalizeSmtpPassword('  custom pass with spaces ', 'smtp.example.com'), 'custom pass with spaces');
});

test('resolveEmailTransportConfig defaults Gmail SMTP host, port 465 SSL, and from address', () => {
  const cfg = resolveEmailTransportConfig({
    SMTP_USER: 'flowboard7@gmail.com',
    SMTP_PASS: 'abcd efgh ijkl mnop',
  });
  assert.ok(cfg);
  assert.equal(cfg.provider, 'smtp');
  assert.equal(cfg.from, 'FlowBoard <flowboard7@gmail.com>');
  assert.equal(cfg.smtp.host, 'smtp.gmail.com');
  assert.equal(cfg.smtp.port, 465);
  assert.equal(cfg.smtp.secure, true);
  assert.equal(cfg.smtp.pass, 'abcdefghijklmnop');
});

test('resolveEmailTransportConfig falls back to Resend and returns null when unconfigured', () => {
  assert.equal(isEmailTransportConfigured({}), false);

  const resend = resolveEmailTransportConfig({
    RESEND_API_KEY: 're_test_123',
    FLOWBOARD_EMAIL_FROM: 'FlowBoard <no-reply@example.com>',
  });
  assert.ok(resend);
  assert.equal(resend.provider, 'resend');
  assert.equal(resend.from, 'FlowBoard <no-reply@example.com>');
});
