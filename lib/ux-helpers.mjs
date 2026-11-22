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
