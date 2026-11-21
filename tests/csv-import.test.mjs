import test from 'node:test';
import assert from 'node:assert/strict';
import { csvValue, parseFlowBoardCsv } from '../lib/csv-import.mjs';

test('CSV parser handles quoted commas, escaped quotes, and Windows line endings', () => {
  const rows = parseFlowBoardCsv('\uFEFFSummary,Description\r\n"Login, refresh", "Says ""hello"""\r\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].summary, 'Login, refresh');
  assert.equal(rows[0].description, 'Says "hello"');
});

test('CSV headers normalize and values support Jira and Linear export fields', () => {
  const [row] = parseFlowBoardCsv('Issue Title,Due Date\n"Checkout bug",2026-12-21');
  assert.equal(csvValue(row, 'summary', 'title', 'issue title'), 'Checkout bug');
  assert.equal(csvValue(row, 'duedate', 'due date'), '2026-12-21');
});

test('CSV parser caps imported rows to the safe batch limit', () => {
  const source = `Title\n${Array.from({ length: 120 }, (_, index) => `Task ${index}`).join('\n')}`;
  assert.equal(parseFlowBoardCsv(source).length, 100);
  assert.equal(parseFlowBoardCsv(source, 5).length, 5);
});
