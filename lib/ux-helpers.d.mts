export function validateSafeImageSource(raw: unknown): string | null;

export function computeContrastInfo(rawHex: unknown): {
  hex: string;
  textColor: string;
  contrastRatio: number;
  wcagAa: boolean;
} | null;

export function exportDesignTokens(
  tokens: Array<{ category?: unknown; token_key?: unknown; value?: unknown }>,
  format?: 'css' | 'tailwind' | 'json'
): string;

export function matchesSmartBoardQuery(
  card: {
    id?: string;
    title?: string;
    description?: string;
    epic?: string;
    workType?: string;
    priority?: string;
    pinned?: boolean;
    labels?: Array<{ id?: string; name?: string; color?: string }>;
    dueDate?: string;
    assignee?: { name?: string; initials?: string };
  },
  rawQuery: string,
  bugCount?: number,
  todayIso?: string
): boolean;

export function mergeBoardSnapshots<T extends Record<string, unknown>>(
  current: T,
  incoming: Partial<T>
): T;
