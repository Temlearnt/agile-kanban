import type { BoardSnapshot } from './types';

export const BOARD_SCHEMA_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normalize legacy board snapshots without changing their existing card data. */
export function normalizeBoardSnapshot(value: unknown): BoardSnapshot {
  const source = isRecord(value) ? value : {};
  const schemaVersion = Number.isSafeInteger(source.schemaVersion) && Number(source.schemaVersion) > 0
    ? Number(source.schemaVersion)
    : BOARD_SCHEMA_VERSION;

  return {
    ...source,
    schemaVersion,
    columns: Array.isArray(source.columns) ? source.columns as BoardSnapshot['columns'] : [],
    cards: Array.isArray(source.cards) ? source.cards as BoardSnapshot['cards'] : [],
    history: Array.isArray(source.history) ? source.history as BoardSnapshot['history'] : [],
    comments: Array.isArray(source.comments) ? source.comments as BoardSnapshot['comments'] : [],
  };
}