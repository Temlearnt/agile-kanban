import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inCidr4(ipInt, baseStr, prefixLen) {
  const base = ipv4ToInt(baseStr);
  if (base === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

/**
 * Returns true if the given IPv4 or IPv6 address belongs to loopback, private,
 * link-local, CGNAT, multicast, or unspecified address space.
 */
export function isPrivateOrReservedIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
  }

  if (net.isIPv4(ip)) {
    const num = ipv4ToInt(ip);
    if (num === null) return true;
    return (
      inCidr4(num, '0.0.0.0', 8) ||
      inCidr4(num, '10.0.0.0', 8) ||
      inCidr4(num, '100.64.0.0', 10) ||
      inCidr4(num, '127.0.0.0', 8) ||
      inCidr4(num, '169.254.0.0', 16) ||
      inCidr4(num, '172.16.0.0', 12) ||
      inCidr4(num, '192.0.0.0', 24) ||
      inCidr4(num, '192.0.2.0', 24) ||
      inCidr4(num, '192.168.0.0', 16) ||
      inCidr4(num, '198.18.0.0', 15) ||
      inCidr4(num, '198.51.100.0', 24) ||
      inCidr4(num, '203.0.113.0', 24) ||
      inCidr4(num, '224.0.0.0', 4) ||
      inCidr4(num, '240.0.0.0', 4)
    );
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique Local fc00::/7
    if (/^fe[89ab][0-9a-f]/i.test(ip)) return true; // Link-local fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

export function validatePublicUrlSyntax(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, reason: 'URL tidak valid. Gunakan format https://api.contoh.com/endpoint' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Hanya protokol http:// atau https:// yang diizinkan.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URL tidak boleh menyertakan kredensial user:pass.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host) {
    return { ok: false, reason: 'Hostname URL kosong.' };
  }
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.arpa')
  ) {
    return { ok: false, reason: 'Akses ke host lokal atau internal server diblokir (SSRF protection).' };
  }
  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, reason: 'IP private, loopback, atau metadata cloud tidak diizinkan.' };
  }
  return { ok: true, url: parsed };
}

export async function resolveAndValidatePublicUrl(rawUrl, lookupFn = (h) => dns.lookup(h, { all: true })) {
  const syntax = validatePublicUrlSyntax(rawUrl);
  if (!syntax.ok) return syntax;
  const host = syntax.url.hostname;
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host)
      ? { ok: false, reason: 'IP private, loopback, atau metadata cloud tidak diizinkan.' }
      : syntax;
  }
  let addresses;
  try {
    addresses = await lookupFn(host);
  } catch {
    return { ok: false, reason: 'Hostname tidak dapat di-resolve melalui DNS.' };
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return { ok: false, reason: 'DNS tidak mengembalikan alamat IP.' };
  }
  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry?.address)) {
      return {
        ok: false,
        reason: 'Domain mengarah ke jaringan private atau internal (diblokir untuk keamanan).',
      };
    }
  }
  return syntax;
}

export { evaluateApiAssertions } from './api-test-utils.mjs';
