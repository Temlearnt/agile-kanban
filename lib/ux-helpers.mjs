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
 * Matches Kanban cards against free text AND smart Jira/Linear-style search operators:
 * prio:high|medium|low, bug:yes|no, due:overdue|today|none, assignee:<name>, epic:<name>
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
  const epic = String(card?.epic || '').toLowerCase();
  const assigneeName = String(card?.assignee?.name || '').toLowerCase();
  const id = String(card?.id || '').toLowerCase();
  const dueDate = typeof card?.dueDate === 'string' ? card.dueDate.trim() : '';
  const priority = String(card?.priority || '').toLowerCase();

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
      if (op === 'epic') {
        return epic.includes(val);
      }
    }

    return (
      title.includes(token) ||
      desc.includes(token) ||
      epic.includes(token) ||
      assigneeName.includes(token) ||
      id.includes(token)
    );
  });
}

