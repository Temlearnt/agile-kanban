export function normalizeWorkflowKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isDoneColumnLike(columnId, columnName = '') {
  return /(done|complete|selesai|closed|verified|launched)/i.test(`${columnId || ''} ${columnName || ''}`);
}

/**
 * Evaluates configured workflow stage gates (require_qa_pass, require_design_approved,
 * require_checklist_done, and unresolved blockedBy dependencies) against cards moving between columns.
 */
export function evaluateWorkflowGateFailures({
  workflowStates = [],
  bugsByCardId = {},
  designsByCardId = {},
  movedCards = [],
  allCards = [],
  columns = [],
  enforceBlockers = false,
}) {
  const states = Array.isArray(workflowStates) ? workflowStates : [];
  const cards = Array.isArray(movedCards) ? movedCards : [];
  if (cards.length === 0) {
    return { blocked: false, failures: [] };
  }

  const getList = (collection, cardId) => {
    if (collection instanceof Map) return collection.get(cardId) || [];
    if (collection && typeof collection === 'object') return collection[cardId] || [];
    return [];
  };

  const colNameMap = new Map(
    (Array.isArray(columns) ? columns : []).map((col) => [String(col?.id || ''), String(col?.name || col?.id || '')])
  );
  const cardById = new Map(
    (Array.isArray(allCards) ? allCards : []).filter((c) => c && typeof c.id === 'string').map((c) => [c.id, c])
  );

  const failures = [];

  for (const card of cards) {
    if (!card || !card.id || !card.toColumnId || card.fromColumnId === card.toColumnId) {
      continue;
    }

    const toKeyNorm = normalizeWorkflowKey(card.toColumnId);
    const toNameNorm = normalizeWorkflowKey(card.targetColumnName || colNameMap.get(card.toColumnId) || '');
    const matchedState = states.find((state) => {
      const stateKeyNorm = normalizeWorkflowKey(state.state_key);
      const stateLabelNorm = normalizeWorkflowKey(state.label);
      return (
        stateKeyNorm === toKeyNorm ||
        stateLabelNorm === toKeyNorm ||
        (toNameNorm && (stateKeyNorm === toNameNorm || stateLabelNorm === toNameNorm))
      );
    });

    const isMovingOutOfQueue = !/^(backlog|todo|to_do|open)$/i.test(toKeyNorm);
    const cardRecord = cardById.get(card.id) || card;
    const blockedByIds = Array.isArray(cardRecord?.blockedBy) ? cardRecord.blockedBy : [];

    if ((enforceBlockers || matchedState?.require_blockers_done === true) && isMovingOutOfQueue && blockedByIds.length > 0 && cardById.size > 0) {
      const unfinishedBlockers = blockedByIds
        .map((bid) => cardById.get(bid))
        .filter((blocker) => {
          if (!blocker || blocker.deletedAt || blocker.archived) return false;
          const bColName = colNameMap.get(String(blocker.columnId || '')) || '';
          return !isDoneColumnLike(blocker.columnId, bColName);
        });
      if (unfinishedBlockers.length > 0) {
        failures.push({
          cardId: card.id,
          cardTitle: card.title || card.id,
          columnId: card.toColumnId,
          columnLabel: card.targetColumnName || matchedState?.label || colNameMap.get(card.toColumnId) || card.toColumnId,
          gate: 'require_blockers_done',
          reason: `Kartu masih diblokir oleh ${unfinishedBlockers.map((b) => `"${b.title || b.id}"`).join(', ')} yang belum selesai.`,
        });
      }
    }

    if (!matchedState) continue;

    if (matchedState.require_checklist_done === true) {
      const checklist = Array.isArray(cardRecord?.checklist) ? cardRecord.checklist : [];
      const pendingItems = checklist.filter((item) => !item?.completed);
      if (pendingItems.length > 0) {
        failures.push({
          cardId: card.id,
          cardTitle: card.title || card.id,
          columnId: card.toColumnId,
          columnLabel: card.targetColumnName || matchedState.label || card.toColumnId,
          gate: 'require_checklist_done',
          reason: `Masih terdapat ${pendingItems.length} item checklist Definition of Done (DoD) yang belum dicentang.`,
        });
      }
    }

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
