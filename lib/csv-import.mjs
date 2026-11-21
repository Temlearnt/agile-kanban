export function parseFlowBoardCsv(source, limit = 100) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const input = String(source).replace(/^\uFEFF/, '');
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"' && quoted && input[index + 1] === '"') { cell += '"'; index++; }
    else if (char === '"' && !quoted) { if (!cell.trim()) cell = ''; quoted = true; }
    else if (char === '"') quoted = false;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[index + 1] === '\n') index++;
      row.push(cell); if (row.some((part) => part.trim())) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some((part) => part.trim())) rows.push(row);
  const headers = (rows.shift() || []).map((value) => value.trim().toLowerCase().replace(/\s+/g, ' '));
  return rows.slice(0, Math.max(0, Math.min(limit, 100))).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] || ''])));
}

export function csvValue(row, ...names) {
  const key = names.find((candidate) => row[candidate] !== undefined);
  return key ? String(row[key]).trim() : '';
}
