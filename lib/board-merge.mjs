export function hasCardRevisionConflict(changedIds, baseRevisions, currentRevisions, existingCardIds) {
  return changedIds.some((id) => {
    const actual = currentRevisions.get(id);
    const expected = baseRevisions?.[id];
    return actual === undefined ? existingCardIds.has(id) || expected !== undefined : expected !== actual;
  });
}

export function mergeChangedCards(currentBoard, incomingBoard, changedIds) {
  const changed = new Set(changedIds);
  const incomingById = new Map();
  for (const card of incomingBoard.cards) {
    if (!card || typeof card !== 'object' || typeof card.id !== 'string') continue;
    incomingById.set(card.id, card);
  }
  const cards = currentBoard.cards.filter((card) => !changed.has(String(card?.id || '')));
  for (const id of changedIds) {
    const card = incomingById.get(id);
    if (card !== undefined) cards.push(card);
  }
  const seen = new Set(currentBoard.history.flatMap((entry) => typeof entry?.id === 'string' ? [entry.id] : []));
  const history = [...currentBoard.history, ...incomingBoard.history.filter((entry) => {
    if (!changed.has(String(entry?.cardId || '')) || typeof entry?.id !== 'string' || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  })];
  return { ...currentBoard, cards, history };
}
