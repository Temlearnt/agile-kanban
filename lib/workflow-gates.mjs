export function normalizeWorkflowKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Evaluates configured workflow stage gates (require_qa_pass & require_design_approved)
 * against cards moving between columns on the board.
 */
export function evaluateWorkflowGateFailures({
  workflowStates = [],
  bugsByCardId = {},
  designsByCardId = {},
  movedCards = [],
}) {
  const states = Array.isArray(workflowStates) ? workflowStates : [];
  const cards = Array.isArray(movedCards) ? movedCards : [];
  if (states.length === 0 || cards.length === 0) {
    return { blocked: false, failures: [] };
  }

  const getList = (collection, cardId) => {
    if (collection instanceof Map) return collection.get(cardId) || [];
    if (collection && typeof collection === 'object') return collection[cardId] || [];
    return [];
  };

  const failures = [];

  for (const card of cards) {
    if (!card || !card.id || !card.toColumnId || card.fromColumnId === card.toColumnId) {
      continue;
    }

    const toKeyNorm = normalizeWorkflowKey(card.toColumnId);
    const toNameNorm = normalizeWorkflowKey(card.targetColumnName || '');
    const matchedState = states.find((state) => {
      const stateKeyNorm = normalizeWorkflowKey(state.state_key);
      const stateLabelNorm = normalizeWorkflowKey(state.label);
      return (
        stateKeyNorm === toKeyNorm ||
        stateLabelNorm === toKeyNorm ||
        (toNameNorm && (stateKeyNorm === toNameNorm || stateLabelNorm === toNameNorm))
      );
    });

    if (!matchedState) continue;

    if (matchedState.require_qa_pass === true) {
      const bugs = getList(bugsByCardId, card.id);
      const unverifiedBugs = bugs.filter((b) => String(b?.status || '') !== 'verified');
      if (unverifiedBugs.length > 0) {
        failures.push({
          cardId: card.id,
          cardTitle: card.title || card.id,
          columnId: card.toColumnId,
          columnLabel: card.targetColumnName || matchedState.label || card.toColumnId,
          gate: 'require_qa_pass',
          reason: `Masih terdapat ${unverifiedBugs.length} bug yang belum berstatus terverifikasi QA.`,
        });
      }
    }

    if (matchedState.require_design_approved === true) {
      const designs = getList(designsByCardId, card.id);
      const hasChangesRequested = designs.some(
        (d) => String(d?.review_status || '') === 'changes_requested'
      );
      const hasApproved = designs.some((d) => String(d?.review_status || '') === 'approved');
      if (hasChangesRequested) {
        failures.push({
          cardId: card.id,
          cardTitle: card.title || card.id,
          columnId: card.toColumnId,
          columnLabel: card.targetColumnName || matchedState.label || card.toColumnId,
          gate: 'require_design_approved',
          reason: 'Desain pada kartu ini masih berstatus "Perlu revisi".',
        });
      } else if (!hasApproved) {
        failures.push({
          cardId: card.id,
          cardTitle: card.title || card.id,
          columnId: card.toColumnId,
          columnLabel: card.targetColumnName || matchedState.label || card.toColumnId,
          gate: 'require_design_approved',
          reason: 'Diperlukan minimal 1 tautan desain berstatus Disetujui sebelum masuk tahap ini.',
        });
      }
    }
  }

  return {
    blocked: failures.length > 0,
    failures,
  };
}
