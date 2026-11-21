import { sql } from './db';
import { can, visibleItemIds } from './permissions';
import type { ApiAuth } from './api-auth';
import { normalizeBoardSnapshot } from './board-schema';

export async function filterBoardSnapshot(value: unknown, projectKey: string, auth: ApiAuth) {
  const board = normalizeBoardSnapshot(value);
  let itemIds = new Map<string, string>();
  if (sql) {
    try {
      const items = await sql`SELECT id, legacy_card_id FROM flowboard_items WHERE project_key = ${projectKey} AND deleted_at IS NULL`;
      itemIds = new Map(items.flatMap((item) => typeof item.legacy_card_id === 'string' ? [[item.legacy_card_id, item.id] as [string, string]] : []));
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== '42P01' && code !== '42703') throw error;
    }
  }
  const visibleItems = await visibleItemIds(auth, projectKey, [...itemIds.values()]);
  const visibleCards = await Promise.all(board.cards.map(async (card) => {
    const id = (card as { id?: unknown }).id;
    if (typeof id !== 'string') return false;
    const itemId = itemIds.get(id);
    if (itemId) return visibleItems.has(itemId);
    const visibility = (card as { visibility?: unknown }).visibility;
    const requested = visibility === 'confidential' ? 'item.view_confidential' : visibility === 'shared' ? 'item.view_shared' : 'item.view_internal';
    return can(auth, projectKey, requested);
  }));
  const cards = board.cards.filter((_, index) => visibleCards[index]);
  const visibleIds = new Set(cards.flatMap((card) => typeof (card as { id?: unknown }).id === 'string' ? [(card as { id: string }).id] : []));
  const filtered = {
    ...board,
    cards,
    comments: board.comments.filter((comment) => visibleIds.has((comment as { cardId?: string }).cardId || '')),
    history: board.history.filter((entry) => visibleIds.has((entry as { cardId?: string }).cardId || '')),
  };
  if (await can(auth, projectKey, 'item.view_internal')) return filtered;
  return { schemaVersion: board.schemaVersion, columns: board.columns, cards, comments: filtered.comments, history: filtered.history };
}
