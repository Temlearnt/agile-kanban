import { createHmac, createHash } from 'node:crypto';

function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function isObjectStorageConfigured(): boolean {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ENDPOINT &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY
  );
}

/**
 * Generates an AWS Signature V4 presigned PUT or GET URL compatible with
 * AWS S3, Cloudflare R2, Backblaze B2, and MinIO without extra SDK packages.
 */
export function createPresignedObjectUrl(input: {
  method: 'GET' | 'PUT';
  objectKey: string;
  contentType?: string;
  expiresSeconds?: number;
}): { url: string; publicUrl: string } | null {
  if (!isObjectStorageConfigured()) return null;

  const bucket = process.env.S3_BUCKET!.trim();
  const endpoint = process.env.S3_ENDPOINT!.trim().replace(/\/+$/, '');
  const accessKeyId = process.env.S3_ACCESS_KEY_ID!.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY!.trim();
  const region = (process.env.S3_REGION || 'auto').trim();
  const expires = Math.max(60, Math.min(3600, input.expiresSeconds ?? 300));

  const parsedEndpoint = new URL(endpoint);
  const host = parsedEndpoint.host;
  const cleanKey = input.objectKey.replace(/^\/+/, '');
  const encodedKey = cleanKey.split('/').map(encodeRfc3986).join('/');
  const canonicalUri = `/${encodeRfc3986(bucket)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;

  const signedHeaders = input.method === 'PUT' && input.contentType ? 'content-type;host' : 'host';
  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': signedHeaders,
  });

  const sortedQuery = [...queryParams.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders =
    input.method === 'PUT' && input.contentType
      ? `content-type:${input.contentType}\nhost:${host}\n`
      : `host:${host}\n`;

  const canonicalRequest = [
    input.method,
    canonicalUri,
    sortedQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const url = `${parsedEndpoint.origin}${canonicalUri}?${sortedQuery}&X-Amz-Signature=${signature}`;
  const publicBase = process.env.S3_PUBLIC_URL?.trim().replace(/\/+$/, '');
  const publicUrl = publicBase ? `${publicBase}/${encodedKey}` : `${parsedEndpoint.origin}${canonicalUri}`;

  return { url, publicUrl };
}
