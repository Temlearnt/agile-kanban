import { randomUUID, timingSafeEqual } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

export type CloudinaryResourceType = 'image' | 'video' | 'raw';

const MIME_INFO: Record<string, { resourceType: CloudinaryResourceType; format: string }> = {
  'image/png': { resourceType: 'image', format: 'png' },
  'image/jpeg': { resourceType: 'image', format: 'jpg' },
  'image/webp': { resourceType: 'image', format: 'webp' },
  'application/pdf': { resourceType: 'raw', format: 'pdf' },
  'text/plain': { resourceType: 'raw', format: 'txt' },
  'video/mp4': { resourceType: 'video', format: 'mp4' },
  'video/webm': { resourceType: 'video', format: 'webm' },
};

interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function getCredentials(): CloudinaryCredentials | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

function configureCloudinary(credentials: CloudinaryCredentials) {
  cloudinary.config({
    cloud_name: credentials.cloudName,
    api_key: credentials.apiKey,
    api_secret: credentials.apiSecret,
    secure: true,
  });
}

function safeItemSegment(itemId: string) {
  return itemId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
}

function itemPrefix(project: string, itemId: string) {
  return `flowboard/${project}/items/${safeItemSegment(itemId)}/`;
}

export function isCloudinaryConfigured() {
  return getCredentials() !== null;
}

export function getCloudinaryFileInfo(mimeType: string) {
  return MIME_INFO[mimeType] ?? null;
}

export function createCloudinaryUpload(project: string, itemId: string, mimeType: string) {
  const credentials = getCredentials();
  const fileInfo = getCloudinaryFileInfo(mimeType);
  if (!credentials || !fileInfo) return null;

  configureCloudinary(credentials);
  const publicId =
    `${itemPrefix(project, itemId)}${randomUUID()}` +
    (fileInfo.resourceType === 'raw' ? `.${fileInfo.format}` : '');
  const timestamp = Math.floor(Date.now() / 1000);
  const signedParams = { public_id: publicId, timestamp, type: 'private' };
  const signature = cloudinary.utils.api_sign_request(signedParams, credentials.apiSecret);

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/${fileInfo.resourceType}/upload`,
    uploadParams: {
      ...signedParams,
      api_key: credentials.apiKey,
      signature,
    },
    publicId,
    resourceType: fileInfo.resourceType,
  };
}

export function verifyCloudinaryUpload(
  project: string,
  itemId: string,
  mimeType: string,
  publicId: string,
  version: number,
  signature: string
) {
  const credentials = getCredentials();
  const fileInfo = getCloudinaryFileInfo(mimeType);
  const prefix = itemPrefix(project, itemId);
  const expectedSuffix =
    fileInfo?.resourceType === 'raw' ? new RegExp(`^[a-f0-9-]{36}\\.${fileInfo.format}$`) : /^[a-f0-9-]{36}$/;

  if (
    !credentials ||
    !fileInfo ||
    !publicId.startsWith(prefix) ||
    !expectedSuffix.test(publicId.slice(prefix.length)) ||
    !Number.isSafeInteger(version) ||
    version <= 0 ||
    !/^[a-f0-9]{40}$/i.test(signature)
  ) {
    return false;
  }

  configureCloudinary(credentials);
  const expected = cloudinary.utils.api_sign_request({ public_id: publicId, version }, credentials.apiSecret);
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(signature);
  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

export async function getCloudinaryAsset(
  publicId: string,
  resourceType: CloudinaryResourceType
): Promise<unknown> {
  const credentials = getCredentials();
  if (!credentials) throw new Error('Cloudinary belum dikonfigurasi.');
  configureCloudinary(credentials);
  return cloudinary.api.resource(publicId, { resource_type: resourceType, type: 'private' });
}

export function getCloudinaryDownloadUrl(objectKey: string, mimeType: string) {
  const credentials = getCredentials();
  const fileInfo = getCloudinaryFileInfo(mimeType);
  const separator = objectKey.indexOf(':');
  if (!credentials || !fileInfo || separator < 0) return null;

  const resourceType = objectKey.slice(0, separator);
  const publicId = objectKey.slice(separator + 1);
  if (resourceType !== fileInfo.resourceType || !publicId) return null;

  configureCloudinary(credentials);
  return cloudinary.utils.private_download_url(publicId, fileInfo.format, {
    resource_type: resourceType,
    type: 'private',
    expires_at: Math.floor(Date.now() / 1000) + 900,
  });
}

export async function deleteCloudinaryAsset(objectKey: string, mimeType: string) {
  const credentials = getCredentials();
  const fileInfo = getCloudinaryFileInfo(mimeType);
  const separator = objectKey.indexOf(':');
  if (!credentials || !fileInfo || separator < 0) {
    throw new Error('Konfigurasi atau identitas aset Cloudinary tidak valid.');
  }

  const resourceType = objectKey.slice(0, separator);
  const publicId = objectKey.slice(separator + 1);
  if (resourceType !== fileInfo.resourceType || !publicId) {
    throw new Error('Identitas aset Cloudinary tidak valid.');
  }

  configureCloudinary(credentials);
  return cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: 'private',
    invalidate: true,
  });
}
