/** Check magic bytes so clients cannot spoof a file extension or MIME type. */
export function matchesImageSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'image/png') {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  }
  if (mime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return bytes.length >= 12
      && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }
  return false;
}

export function matchesAttachmentSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'application/pdf') {
    return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (mime === 'text/plain') {
    // Plain text has no magic bytes. Reject binary control bytes, but accept UTF-8 text.
    return !bytes.some((value, index) => value === 0 && index < Math.min(bytes.length, 4096));
  }
  return matchesImageSignature(bytes, mime);
}
