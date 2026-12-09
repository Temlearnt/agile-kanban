const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_DATA_IMAGE_LENGTH = 2_800_000; // ~2 MB decoded image

/**
 * Validates that a screenshot or design frame URL is either a clean HTTPS URL
 * or a base64 PNG/JPEG/WEBP data URL within safe byte limits.
 */
export function validateSafeImageSource(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed.length <= MAX_DATA_IMAGE_LENGTH ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 2000);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Computes WCAG relative luminance & optimal foreground contrast text color
 * for a #RRGGBB or #RGB hex color string.
 */
export function computeContrastInfo(rawHex) {
  if (typeof rawHex !== 'string') return null;
  const clean = rawHex.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(clean);
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratioWhite = (1 + 0.05) / (L + 0.05);
  const ratioDark = (L + 0.05) / (0.017 + 0.05); // #0f172a approx
  const useWhiteText = ratioWhite >= ratioDark;
  const bestRatio = Math.max(ratioWhite, ratioDark);
  return {
    hex: `#${hex.toLowerCase()}`,
    textColor: useWhiteText ? '#ffffff' : '#0f172a',
    contrastRatio: Number(bestRatio.toFixed(2)),
    wcagAa: bestRatio >= 4.5,
  };
}

function toCssVarName(tokenKey) {
  return String(tokenKey || 'token')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Exports design tokens into CSS custom properties, Tailwind v4 @theme block, or structured JSON.
 */
export function exportDesignTokens(tokens, format = 'css') {
  const rows = Array.isArray(tokens) ? tokens : [];
  if (format === 'json') {
    const out = {};
    for (const row of rows) {
      const cat = String(row.category || 'other');
      if (!out[cat]) out[cat] = {};
      out[cat][String(row.token_key || '')] = row.value;
    }
    return JSON.stringify(out, null, 2);
  }

  const lines = rows.map((row) => {
    const varName = toCssVarName(row.token_key);
    const val = typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
    return `  --${varName}: ${val};`;
  });

  if (format === 'tailwind') {
    return `@theme {\n${lines.join('\n')}\n}`;
  }
  return `:root {\n${lines.join('\n')}\n}`;
}

/**
 * Matches Kanban cards against free text AND smart Jira/Linear/OpenBoard search operators:
 * prio:urgent|high|medium|low|none, type:feature|bug|task|spike, label:<name>,
 * pinned:yes|no, bug:yes|no, due:overdue|today|none, assignee:<name>, epic:<name>
 */
export function matchesSmartBoardQuery(
  card,
  rawQuery,
  bugCount = 0,
  todayIso = new Date().toISOString().slice(0, 10)
) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return true;

  const tokens = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  const title = String(card?.title || '').toLowerCase();
  const desc = String(card?.description || '').toLowerCase();
  const epic = String(card?.epic || card?.module || '').toLowerCase();
  const assigneeName = String(
    typeof card?.assignee === 'string' ? card.assignee : card?.assignee?.name || ''
  ).toLowerCase();
  const id = String(card?.id || '').toLowerCase();
  const dueDate = typeof card?.dueDate === 'string' ? card.dueDate.trim() : '';
  const priority = String(card?.priority || '').toLowerCase();
  const workType = String(card?.workType || 'task').toLowerCase();
  const labelText = Array.isArray(card?.labels)
    ? card.labels
        .map((l) => String(typeof l === 'string' ? l : l?.name || '').toLowerCase())
        .join(' ')
    : '';
  const isPinned = Boolean(card?.pinned);

  return tokens.every((rawToken) => {
    const token = rawToken.replace(/^"|"$/g, '').toLowerCase();
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0) {
      const op = token.slice(0, colonIdx);
      const val = token.slice(colonIdx + 1).trim();
      if (!val) return true;

      if (op === 'prio' || op === 'priority') {
        return priority === val;
      }
      if (op === 'type' || op === 'worktype') {
        return workType === val;
      }
      if (op === 'label' || op === 'tag') {
        return labelText.includes(val);
      }
      if (op === 'pinned' || op === 'pin') {
        if (val === 'yes' || val === 'true' || val === '1') return isPinned;
        if (val === 'no' || val === 'false' || val === '0') return !isPinned;
      }
      if (op === 'bug' || op === 'bugs') {
        if (val === 'yes' || val === 'true' || val === '1') return bugCount > 0;
        if (val === 'no' || val === 'false' || val === '0') return bugCount === 0;
      }
      if (op === 'due') {
        if (val === 'overdue') return Boolean(dueDate && dueDate < todayIso);
        if (val === 'today') return dueDate === todayIso;
        if (val === 'none' || val === 'empty') return !dueDate;
        return dueDate.includes(val);
      }
      if (op === 'assignee' || op === 'pic') {
        if (val === 'none' || val === 'unassigned') return !assigneeName || assigneeName === 'unassigned';
        return assigneeName.includes(val);
      }
      if (op === 'epic' || op === 'module') {
        return epic.includes(val);
      }
    }

    return (
      title.includes(token) ||
      desc.includes(token) ||
      epic.includes(token) ||
      labelText.includes(token) ||
      workType.includes(token) ||
      assigneeName.includes(token) ||
      id.includes(token)
    );
  });
}

/**
 * Merges an imported JSON backup snapshot into the current board snapshot without wiping newer cards.
 */
export function mergeBoardSnapshots(current, incoming) {
  const curCols = Array.isArray(current?.columns) ? current.columns : [];
  const incCols = Array.isArray(incoming?.columns) ? incoming.columns : [];
  const colMap = new Map(curCols.map((c) => [c.id, c]));
  for (const col of incCols) {
    if (col && typeof col.id === 'string' && !colMap.has(col.id)) {
      colMap.set(col.id, col);
    }
  }

  const curCards = Array.isArray(current?.cards) ? current.cards : [];
  const incCards = Array.isArray(incoming?.cards) ? incoming.cards : [];
  const cardMap = new Map(curCards.map((c) => [c.id, c]));
  for (const card of incCards) {
    if (!card || typeof card.id !== 'string') continue;
    const existing = cardMap.get(card.id);
    if (!existing) {
      cardMap.set(card.id, card);
    } else {
      const curTs = Date.parse(String(existing.updatedAt || '')) || 0;
      const incTs = Date.parse(String(card.updatedAt || '')) || 0;
      if (incTs > curTs) {
        cardMap.set(card.id, card);
      }
    }
  }

  const curHist = Array.isArray(current?.history) ? current.history : [];
  const incHist = Array.isArray(incoming?.history) ? incoming.history : [];
  const histSeen = new Set(curHist.map((h) => h.id));
  const mergedHistory = [...curHist, ...incHist.filter((h) => h && !histSeen.has(h.id))];

  const curComments = Array.isArray(current?.comments) ? current.comments : [];
  const incComments = Array.isArray(incoming?.comments) ? incoming.comments : [];
  const commentSeen = new Set(curComments.map((c) => c.id));
  const mergedComments = [...curComments, ...incComments.filter((c) => c && !commentSeen.has(c.id))];

  const curLabels = Array.isArray(current?.labels) ? current.labels : [];
  const incLabels = Array.isArray(incoming?.labels) ? incoming.labels : [];
  const labelSeen = new Set(
    curLabels.map((l) => (typeof l === 'string' ? l : l?.name || l?.id || '')).filter(Boolean)
  );
  const mergedLabels = [
    ...curLabels,
    ...incLabels.filter((l) => {
      const key = typeof l === 'string' ? l : l?.name || l?.id || '';
      return Boolean(key && !labelSeen.has(key));
    }),
  ];

  const curModules = Array.isArray(current?.modules) ? current.modules : [];
  const incModules = Array.isArray(incoming?.modules) ? incoming.modules : [];
  const modSeen = new Set(
    curModules.map((m) => (typeof m === 'string' ? m : m?.name || '')).filter(Boolean)
  );
  const mergedModules = [
    ...curModules,
    ...incModules.filter((m) => {
      const name = typeof m === 'string' ? m : m?.name || '';
      return Boolean(name && !modSeen.has(name));
    }),
  ];

  return {
    ...(current || {}),
    columns: Array.from(colMap.values()),
    cards: Array.from(cardMap.values()),
    history: mergedHistory,
    comments: mergedComments,
    labels: mergedLabels,
    modules: mergedModules,
    theme: current?.theme || incoming?.theme,
  };
}
