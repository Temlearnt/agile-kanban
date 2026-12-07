import { createHmac, timingSafeEqual } from 'node:crypto';

function safeEqual(expected, received) {
  if (!received) return false;
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}

export function verifyGitWebhookAuth(
  provider,
  secret,
  rawBody,
  signature,
  token
) {
  if (!secret) return false;
  if (provider === 'gitlab') return safeEqual(secret, token);
  if (!signature?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature.slice(7));
}
