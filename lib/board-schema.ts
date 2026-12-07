import type { BoardSnapshot, CardLabel, ProjectModule, ProjectTheme } from './types';

export const BOARD_SCHEMA_VERSION = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normalize legacy and v2 board snapshots without changing existing card data. */
export function normalizeBoardSnapshot(value: unknown): BoardSnapshot {
  const source = isRecord(value) ? value : {};
  const schemaVersion =
    Number.isSafeInteger(source.schemaVersion) && Number(source.schemaVersion) > 0
      ? Number(source.schemaVersion)
      : BOARD_SCHEMA_VERSION;

  const labels = Array.isArray(source.labels) ? (source.labels as CardLabel[]) : undefined;
  const modules = Array.isArray(source.modules) ? (source.modules as ProjectModule[]) : undefined;
  const theme = isRecord(source.theme) ? (source.theme as unknown as ProjectTheme) : undefined;

  return {
    ...source,
    schemaVersion,
    columns: Array.isArray(source.columns) ? (source.columns as BoardSnapshot['columns']) : [],
    cards: Array.isArray(source.cards) ? (source.cards as BoardSnapshot['cards']) : [],
    history: Array.isArray(source.history) ? (source.history as BoardSnapshot['history']) : [],
    comments: Array.isArray(source.comments) ? (source.comments as BoardSnapshot['comments']) : [],
    ...(labels ? { labels } : {}),
    ...(modules ? { modules } : {}),
    ...(theme ? { theme } : {}),
  };
}