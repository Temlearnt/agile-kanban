import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildKanbanAiContextMarkdown,
  buildKanbanReadmeMarkdown,
  normalizeCliRole,
  ROLE_PLAYBOOKS,
  SUPPORTED_ROLES,
  syncKanbanGuides,
  validateBacklogSnapshot,
} from '../cli/lib/kanban-guide.mjs';

const root = process.cwd();
const cliBin = path.join(root, 'cli', 'bin', 'flowboard.mjs');

function makeSampleSnapshot() {
  const baseBoard = {
    schemaVersion: 2,
    columns: [
      { id: 'backlog', name: 'Backlog', wipLimit: null },
      { id: 'todo', name: 'To Do', wipLimit: 10 },
      { id: 'in_progress', name: 'In Progress', wipLimit: 5 },
      { id: 'review', name: 'Review & QA', wipLimit: 5 },
      { id: 'done', name: 'Done', wipLimit: null },
    ],
    modules: [
      { id: 'mod-pay', name: 'Payment Gateway', color: '#5B55EA', pinned: false },
    ],
    labels: [
      { id: 'lbl-api', name: 'API', color: '#0284C7' },
    ],
    cards: [
      {
        id: 'PP-001',
        title: 'Integrasi webhook Midtrans QRIS',
        description: 'Validasi signature key dan update status transaksi.',
        columnId: 'todo',
        priority: 'high',
        workType: 'feature',
        module: 'Payment Gateway',
        assignee: 'Putu',
        labels: ['API', 'backend'],
        checklist: [{ id: 'c1', text: 'Verify SHA-512 signature', completed: false }],
      },
      {
        id: 'PP-002',
        title: 'Perbaiki timeout callback staging',
        description: 'Naikkan retry webhook.',
        columnId: 'in_progress',
        priority: 'urgent',
        workType: 'bug',
        epic: 'Payment Gateway',
        assignee: { name: 'Raka', initials: 'RK' },
        labels: [{ id: 'lbl-api', name: 'API', color: '#0284C7' }],
        checklist: [],
      },
    ],
  };

  return {
    format: 'flowboard-backlog/v1',
    project: { key: 'primepay-test', name: 'Primepay' },
    revision: 6,
    pulledAt: '2026-12-10T01:00:00.000Z',
    baseBoard: structuredClone(baseBoard),
    board: structuredClone(baseBoard),
  };
}

function runCli(args, cwd, homeDir) {
  return execFileSync(process.execPath, [cliBin, ...args], {
    cwd,
    env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir, NO_COLOR: '1' },
    encoding: 'utf8',
  });
}

test('normalizeCliRole supports Linux/role aliases and ROLE_PLAYBOOKS covers all supported roles', () => {
  assert.equal(normalizeCliRole('ops'), 'devops');
  assert.equal(normalizeCliRole('SRE'), 'devops');
  assert.equal(normalizeCliRole('dev'), 'developer');
  assert.equal(normalizeCliRole('tester'), 'qa');
  assert.equal(normalizeCliRole('sec'), 'security');
  assert.equal(normalizeCliRole('pm'), 'pm_po');
  assert.equal(normalizeCliRole('ba'), 'analyst');
  assert.equal(normalizeCliRole('ui'), 'designer');
  assert.equal(normalizeCliRole('unknown-role', null), null);

  for (const role of SUPPORTED_ROLES) {
    assert.ok(ROLE_PLAYBOOKS[role], `ROLE_PLAYBOOKS missing ${role}`);
    assert.ok(ROLE_PLAYBOOKS[role].dailyFlow.length >= 3);
    assert.ok(ROLE_PLAYBOOKS[role].pipeExamples.length >= 1);
  }
});

test('validateBacklogSnapshot accepts shorthand cards, rejects invalid columns, duplicate IDs, and secrets', () => {
  const validSnap = makeSampleSnapshot();
  const okRes = validateBacklogSnapshot(validSnap);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.errors.length, 0);
  assert.equal(okRes.warnings.length, 1);
  assert.equal(okRes.stats.cards, 2);

  const badColSnap = makeSampleSnapshot();
  badColSnap.board.cards[0].columnId = 'non_existent_col';
  const badColRes = validateBacklogSnapshot(badColSnap);
  assert.equal(badColRes.ok, false);
  assert.match(badColRes.errors.join(' '), /non_existent_col/);

  const dupSnap = makeSampleSnapshot();
  dupSnap.board.cards[1].id = 'PP-001';
  const dupRes = validateBacklogSnapshot(dupSnap);
  assert.equal(dupRes.ok, false);
  assert.match(dupRes.errors.join(' '), /Duplikat id kartu "PP-001"/);

  const secretSnap = makeSampleSnapshot();
  secretSnap.board.cards[0].description = 'token ghp_abcdefghijklmnopqrstuvwxyz1234567890';
  const secretRes = validateBacklogSnapshot(secretSnap);
  assert.equal(secretRes.ok, false);
  assert.match(secretRes.errors.join(' '), /secret/i);
});

test('syncKanbanGuides writes README.md and AI_CONTEXT.md with project context and edit rules', async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'fb-guide-'));
  try {
    const snap = makeSampleSnapshot();
    const kanbanDir = path.join(tmp, '.kanban');
    await syncKanbanGuides({ kanbanDir, snapshot: snap, activeRole: 'devops' });

    const readme = readFileSync(path.join(kanbanDir, 'README.md'), 'utf8');
    const aiCtx = readFileSync(path.join(kanbanDir, 'AI_CONTEXT.md'), 'utf8');

    assert.match(readme, /Primepay/);
    assert.match(readme, /`primepay-test`/);
    assert.match(readme, /`in_progress`/);
    assert.match(readme, /Payment Gateway/);
    assert.match(readme, /Putu/);
    assert.match(readme, /BOLEH Diubah/);
    assert.match(readme, /DILARANG Diubah/);
    assert.match(readme, /flowboard deploy production/);

    assert.match(aiCtx, /AI_CONTEXT\.md/);
    assert.match(aiCtx, /JANGAN baca `baseBoard`/);
    assert.match(aiCtx, /DILARANG KERAS diubah/);
    assert.match(aiCtx, /flowboard validate/);

    // Direct builders remain pure and safe with empty snapshot
    assert.match(buildKanbanReadmeMarkdown({ snapshot: null, projectMeta: { key: 'demo' } }), /flowboard pull/);
    assert.match(buildKanbanAiContextMarkdown({ snapshot: null, projectMeta: { key: 'demo' } }), /demo/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('CLI supports Linux-style commands, role manuals, local mv, validation, and .kanban guide generation end-to-end', () => {
  const workDir = mkdtempSync(path.join(tmpdir(), 'fb-cli-work-'));
  const homeDir = mkdtempSync(path.join(tmpdir(), 'fb-cli-home-'));
  try {
    const versionOut = runCli(['--version'], workDir, homeDir).trim();
    assert.equal(versionOut, 'flowboard/0.3.0');

    const helpOut = runCli(['ls', '--help'], workDir, homeDir);
    assert.match(helpOut, /Perintah Bergaya Linux/);
    assert.match(helpOut, /man \[role\]/);

    const manJson = JSON.parse(runCli(['man', 'ops', '--json'], workDir, homeDir));
    assert.equal(manJson.role, 'devops');
    assert.equal(manJson.label, 'DevOps / SRE');

    runCli(['link', 'primepay-test'], workDir, homeDir);
    assert.equal(existsSync(path.join(workDir, '.kanban', 'project.json')), true);
    assert.equal(existsSync(path.join(workDir, '.kanban', 'README.md')), true);
    assert.equal(existsSync(path.join(workDir, '.kanban', 'AI_CONTEXT.md')), true);

    const snap = makeSampleSnapshot();
    writeFileSync(path.join(workDir, '.kanban', 'backlog.json'), JSON.stringify(snap, null, 2));

    runCli(['role', 'devops'], workDir, homeDir);
    runCli(['guide'], workDir, homeDir);

    const readmeAfter = readFileSync(path.join(workDir, '.kanban', 'README.md'), 'utf8');
    assert.match(readmeAfter, /Peran CLI Aktif\*\*: `devops`/);
    assert.match(readmeAfter, /flowboard tail -f/);

    const validateOut = runCli(['validate'], workDir, homeDir);
    assert.match(validateOut, /OK — \.kanban\/backlog\.json valid/);

    const lsQuiet = runCli(['ls', '-s', 'todo', '-q'], workDir, homeDir).trim();
    assert.equal(lsQuiet, 'PP-001');

    const lsCols = runCli(['ls', 'cols'], workDir, homeDir);
    assert.match(lsCols, /in_progress/);

    const lsModules = runCli(['ls', 'modules'], workDir, homeDir);
    assert.match(lsModules, /Payment Gateway/);

    const catOut = runCli(['cat', 'PP-001', '--local'], workDir, homeDir);
    assert.match(catOut, /Integrasi webhook Midtrans QRIS/);
    assert.match(catOut, /Verify SHA-512 signature/);

    const grepCount = runCli(['grep', 'Midtrans', '-c'], workDir, homeDir).trim();
    assert.equal(grepCount, '1');

    const psLocal = runCli(['ps', '--local'], workDir, homeDir);
    assert.match(psLocal, /PP-002/);

    runCli(['mv', 'PP-001', 'review', '--local'], workDir, homeDir);

    const diffOut = runCli(['diff'], workDir, homeDir);
    assert.match(diffOut, /PP-001/);
    assert.match(diffOut, /todo -> review/);

    const statJson = JSON.parse(runCli(['stat', '--local', '--json'], workDir, homeDir));
    assert.equal(statJson.role, 'devops');
    assert.equal(statJson.diff.modified, 1);
    assert.equal(statJson.valid, true);
    assert.deepEqual(statJson.kanbanGuides, { readme: true, aiContext: true });

    // Invalid column should make `flowboard validate` exit non-zero
    snap.board.cards[0].columnId = 'broken_col';
    writeFileSync(path.join(workDir, '.kanban', 'backlog.json'), JSON.stringify(snap, null, 2));
    assert.throws(() => runCli(['validate'], workDir, homeDir));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
    rmSync(homeDir, { recursive: true, force: true });
  }
});

test('Landing page has no Email Configuration section, Ubuntu CLI targets ubuntu-x64, and docs catalog is comprehensive', () => {
  const landingSrc = readFileSync(path.join(root, 'components', 'LandingPageClient.tsx'), 'utf8');
  assert.equal(landingSrc.includes('Konfigurasi Email'), false);
  assert.equal(landingSrc.includes('Email Configuration'), false);
  assert.equal(landingSrc.includes('docs/EMAIL.md'), false);
  assert.match(landingSrc, /href:\s*'\/docs'/);

  const cliPkg = JSON.parse(readFileSync(path.join(root, 'cli', 'package.json'), 'utf8'));
  assert.match(cliPkg.scripts['build:ubuntu'], /flowboard-ubuntu-x64/);

  const workflowSrc = readFileSync(path.join(root, '.github', 'workflows', 'flowboard-cli-release.yml'), 'utf8');
  assert.match(workflowSrc, /ubuntu-latest/);
  assert.match(workflowSrc, /flowboard-ubuntu-x64/);

  const docsSrc = readFileSync(path.join(root, 'lib', 'docs-catalog.ts'), 'utf8');
  assert.match(docsSrc, /kanban-folder-ai/);
  assert.match(docsSrc, /troubleshooting/);
  assert.match(docsSrc, /Ubuntu/);

  const docsPageSrc = readFileSync(path.join(root, 'app', 'docs', 'page.tsx'), 'utf8');
  assert.match(docsPageSrc, /section\.table/);
});

