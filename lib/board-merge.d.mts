export function hasCardRevisionConflict(changedIds: string[], baseRevisions: Record<string, number> | undefined, currentRevisions: Map<string, number>, existingCardIds: Set<string>): boolean;
export function mergeChangedCards<T extends { cards: unknown[]; history: unknown[] }>(currentBoard: T, incomingBoard: T, changedIds: string[]): T;
