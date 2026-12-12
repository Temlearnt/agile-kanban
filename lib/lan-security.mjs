import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import path from 'node:path';

/**
 * Ensures resolved file paths stay strictly inside `baseDir`.
 */
export function assertContainedStoragePath(targetPath, baseDir) {
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(targetPath);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid storage path boundary.');
  }
  return resolved;
}

/**
 * Detects whether an incoming request came from loopback (`localhost` / `127.0.0.1` / `::1`).
 */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '::ffff:127.0.0.1']);

export function isLoopbackRequest(request) {
  try {
    const url = new URL(request.url);
    const forwarded = request.headers.get('x-forwarded-for');
    const realIp = request.headers.get('x-real-ip');
    const forwardedHost = (request.headers.get('x-forwarded-host') || '').split(',')[0].split(':')[0].trim().toLowerCase();
    const hostHeader = (request.headers.get('host') || url.host || '').split(':')[0].toLowerCase();

    if (forwardedHost && !LOOPBACK_HOSTS.has(forwardedHost)) {
      return false;
    }
    if (realIp && !LOOPBACK_HOSTS.has(realIp.trim().toLowerCase())) {
      return false;
    }
    if (forwarded) {
      const hops = forwarded.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (hops.length !== 1 || !LOOPBACK_HOSTS.has(hops[0])) {
        return false;
      }
    }
    return LOOPBACK_HOSTS.has(hostHeader);
  } catch {
    return false;
  }
}

export function hashLanPin(pin) {
  const clean = String(pin || '').trim();
  if (!clean) return '';
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(clean, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyLanPin(pin, storedHash) {
  if (!storedHash) return true;
  const parts = String(storedHash).split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const actualBuf = scryptSync(String(pin || '').trim(), salt, 32);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function signHmacClaims(claims, secret) {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyHmacClaims(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig || !secret) return null;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || !parsed.peerId || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function validatePostgresUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL PostgreSQL / Neon tidak valid.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('URL database harus diawali postgres:// atau postgresql://.');
  }
  if (!parsed.hostname) {
    throw new Error('Hostname database wajib diisi.');
  }
  return trimmed;
}

export function validateNeonAuthUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Neon Auth tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Neon Auth harus menggunakan https://.');
  }
  return trimmed.replace(/\/+$/, '');
}

export function maskPostgresUrl(raw) {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const maskedAuth = parsed.username
      ? `${parsed.username}${parsed.password ? ':****' : ''}@`
      : '';
    return `${parsed.protocol}//${maskedAuth}${parsed.host}${parsed.pathname}`;
  } catch {
    return 'postgresql://****';
  }
}
