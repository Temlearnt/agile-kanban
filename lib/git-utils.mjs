const ITEM_KEY_PATTERN = /\b[A-Z][A-Z0-9]{0,11}-[1-9]\d{0,11}\b/g;

/** Extract stable item keys such as FB-123 from a branch, commit, or PR text. */
export function extractItemKeys(value) {
  if (typeof value !== 'string' || !value) return [];
  return [...new Set((value.toUpperCase().match(ITEM_KEY_PATTERN) || []))];
}

export function pullRequestStatus(action, merged) {
  if (merged || action === 'closed') return merged ? 'merged' : 'closed';
  if (action === 'opened' || action === 'reopened') return 'open';
  if (action === 'review_requested' || action === 'review_request_removed') return 'review';
  return 'open';
}

export function pushEventContributors(payload) {
  if (!payload || typeof payload !== 'object') return [];
  return Array.isArray(payload.commits) ? payload.commits : [];
}
