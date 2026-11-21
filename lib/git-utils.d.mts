export function extractItemKeys(value: string): string[];
export function pullRequestStatus(action: string, merged?: boolean): 'open' | 'review' | 'merged' | 'closed';
export function pushEventContributors(payload: unknown): Array<Record<string, unknown>>;
