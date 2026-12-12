import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildAiTaskHandoffPrompt,
  buildGitBranchSlug,
  buildPostMortemMarkdown,
  computeAnalyticsDashboard,
  computeGanttTimelineData,
  computeImpactBlastRadius,
  computeReleaseGatekeeper,
  getSecuritySlaStatus,
  getUpcomingDeadlineCards,
  parseMentionHandles,
  shiftIsoDate,
  spawnNextRecurringCard,
} from '../lib/feature-engines.mjs';
import { evaluateWorkflowGateFailures } from '../lib/workflow-gates.mjs';
import {
  buildCliGitBranchSlug,
  buildCliHandoffPrompt,
  evaluateCliCardVerify,
} from '../cli/lib/kanban-guide.mjs';

const root = process.cwd();
const cliBin = path.join(root, 'cli', 'bin', 'flowboard.mjs');

function runCli(args, cwd, homeDir) {
  return execFileSync(process.execPath, [cliBin, ...args], {
    cwd,
    env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir, NO_COLOR: '1' },
    encoding: 'utf8',
  });
}

test('computeGanttTimelineData calculates Critical Path, dependencies, milestones, and zoom widths', () => {
  const columns = [
    { id: 'todo', name: 'To Do', color: '#64748B' },
    { id: 'in_progress', name: 'In Progress', color: '#3B82F6' },
    { id: 'done', name: 'Done', color: '#10B981' },
  ];
  const cards = [
    {
      id: 'FB-1',
      title: 'Schema Payments Table',
      columnId: 'in_progress',
      priority: 'high',
      startDate: '2026-12-01',
      dueDate: '2026-12-06',
      checklist: [{ id: '1', text: 'DDL', completed: true }],
    },
    {
      id: 'FB-2',
      title: 'QRIS Webhook Handler',
      columnId: 'todo',
      priority: 'urgent',
      startDate: '2026-12-07',
      dueDate: '2026-12-12',
      blockedBy: ['FB-1'],
      checklist: [{ id: '2', text: 'SHA-512 verify', completed: false }],
    },
    {
      id: 'FB-3',
      title: 'Production Cutover Milestone',
      columnId: 'todo',
      priority: 'urgent',
      dueDate: '2026-12-15',
      isMilestone: true,
      blockedBy: ['FB-2'],
    },
    {
      id: 'FB-SOFT-DELETED',
      title: 'Deleted Trash Item',
      columnId: 'todo',
      deletedAt: '2026-12-02T00:00:00.000Z',
    },
  ];

  const dayZoom = computeGanttTimelineData({ cards, columns, zoom: 'day', todayIso: '2026-12-05' });
  const quarterZoom = computeGanttTimelineData({ cards, columns, zoom: 'quarter', todayIso: '2026-12-05' });

  assert.equal(dayZoom.bars.length, 3, 'soft-deleted card should be excluded from Gantt');
  assert.equal(dayZoom.dependencies.length, 2);
  assert.equal(dayZoom.milestoneCount, 1);
  assert.equal(dayZoom.criticalCount, 3, 'FB-1 -> FB-2 -> FB-3 dependency chain should all be critical');
  assert.ok(dayZoom.dayWidthPx > quarterZoom.dayWidthPx);
  assert.equal(shiftIsoDate('2026-12-10', 5), '2026-12-15');
});

test('computeAnalyticsDashboard computes velocity, CFD, cycle/lead time, and overloaded capacity', () => {
  const columns = [
    { id: 'todo', name: 'To Do', wipLimit: 10 },
    { id: 'in_progress', name: 'In Progress', wipLimit: 3 },
    { id: 'done', name: 'Done', wipLimit: null },
  ];
  const cards = [
    {
      id: 'C1',
      title: 'Auth',
      columnId: 'done',
      epic: 'Core',
      estimatedHours: 8,
      loggedHours: 6,
      assignee: { name: 'Raka', initials: 'RK' },
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
    {
      id: 'C2',
      title: 'Checkout',
      columnId: 'in_progress',
      priority: 'urgent',
      epic: 'Billing',
      estimatedHours: 24,
      loggedHours: 10,
      assignee: { name: 'Putu', initials: 'PT' },
    },
    {
      id: 'C3',
      title: 'Refund API',
      columnId: 'todo',
      priority: 'high',
      epic: 'Billing',
      estimatedHours: 20,
      assignee: { name: 'Putu', initials: 'PT' },
    },
  ];
  const history = [
    { id: 'h1', cardId: 'C1', fromColumn: 'todo', toColumn: 'in_progress', timestamp: '2026-12-01T14:00:00.000Z' },
    { id: 'h2', cardId: 'C1', fromColumn: 'in_progress', toColumn: 'done', timestamp: '2026-12-02T08:00:00.000Z' },
  ];

  const analytics = computeAnalyticsDashboard({
    board: { columns, cards, history },
    sprints: [],
    weeklyCapacityHours: 36,
  });

  assert.equal(analytics.totalActiveCards, 3);
  assert.equal(analytics.doneCount, 1);
  assert.equal(analytics.completionPct, 33);
  assert.equal(analytics.avgLeadTimeHours, 24);
  assert.equal(analytics.avgCycleTimeHours, 18);
  assert.equal(analytics.velocityMode, 'epic');
  assert.equal(analytics.overloadedCount, 1);
  assert.equal(analytics.teamWorkload[0].name, 'Putu');
  assert.equal(analytics.teamWorkload[0].utilizationPct, 122);
});

test('getSecuritySlaStatus and computeReleaseGatekeeper produce accurate GO/CAUTION/NO-GO verdicts', () => {
  const nowMs = Date.parse('2026-12-12T00:00:00.000Z');
  const breached = getSecuritySlaStatus('critical', '2026-12-01T00:00:00.000Z', 'open', nowMs);
  const atRisk = getSecuritySlaStatus('critical', '2026-12-06T00:00:00.000Z', 'open', nowMs);
  const closed = getSecuritySlaStatus('critical', '2026-12-01T00:00:00.000Z', 'verified', nowMs);

  assert.equal(breached.windowDays, 7);
  assert.equal(breached.breached, true);
  assert.equal(atRisk.atRisk, true);
  assert.equal(closed.breached, false);
  assert.equal(closed.isClosed, true);

  const noGo = computeReleaseGatekeeper({ openCriticalBugs: 1, environmentsCount: 2 });
  assert.equal(noGo.decision, 'NO-GO');
  assert.equal(noGo.blockerCount, 1);

  const caution = computeReleaseGatekeeper({ openCriticalBugs: 0, failedTestCount: 1, environmentsCount: 2 });
  assert.equal(caution.decision, 'CAUTION');

  const go = computeReleaseGatekeeper({ totalTests: 14, environmentsCount: 2 });
  assert.equal(go.decision, 'GO');
  assert.equal(go.blockerCount, 0);
  assert.equal(go.warningCount, 0);
});

test('buildPostMortemMarkdown computes MTTR and includes timeline bullets', () => {
  const md = buildPostMortemMarkdown(
    {
      item_key: 'INC-7',
      title: 'Redis pool exhausted',
      incident_severity: 'critical',
      environment: 'production',
      incident_started_at: '2026-12-10T10:00:00.000Z',
      incident_resolved_at: '2026-12-10T10:45:00.000Z',
      incident_timeline: [{ at: '2026-12-10T10:15:00Z', message: 'Scaled pool connections' }],
    },
    'Primepay'
  );
  assert.match(md, /Post-Mortem Insiden: Redis pool exhausted/);
  assert.match(md, /45 menit/);
  assert.match(md, /Scaled pool connections/);
});

test('computeImpactBlastRadius finds affected cards, QA test cases, and API endpoints', () => {
  const result = computeImpactBlastRadius({
    queryText: 'ALTER TABLE qris_transactions ADD COLUMN settlement_ref VARCHAR(64);',
    cards: [
      { id: 'PP-1', title: 'Update qris_transactions callback', columnId: 'todo', priority: 'high' },
      { id: 'PP-2', title: 'Export settlement_ref CSV', columnId: 'in_progress', priority: 'medium' },
      { id: 'PP-3', title: 'Footer CSS update', columnId: 'done', priority: 'low' },
    ],
    testCases: [{ case_key: 'TC-9', title: 'Verify qris_transactions webhook payload', test_status: 'ready' }],
    apiEndpoints: [{ id: 'ep-1', method: 'POST', url: '/v1/qris_transactions/notify', name: 'QRIS Notify' }],
  });

  assert.equal(result.impactedCards.length, 2);
  assert.equal(result.impactedTests.length, 1);
  assert.equal(result.impactedEndpoints.length, 1);
  assert.equal(result.totalHits, 4);
});

test('buildGitBranchSlug, buildAiTaskHandoffPrompt, mentions, deadline alerts, and recurring spawn work', () => {
  assert.equal(buildGitBranchSlug('PP-001', 'Webhook Midtrans QRIS!'), 'feat/pp-001-webhook-midtrans-qris');

  const prompt = buildAiTaskHandoffPrompt(
    {
      id: 'PP-001',
      title: 'Webhook Midtrans QRIS',
      columnId: 'in_progress',
      priority: 'high',
      description: 'Verify SHA-512 signature.',
      checklist: [{ id: 'c1', text: 'Write unit tests', completed: false, assignee: 'Putu' }],
      blockedBy: ['PP-000'],
      customFields: { 'Cost Center': 'FIN-01' },
    },
    {
      columns: [{ id: 'in_progress', name: 'In Progress' }],
      cards: [{ id: 'PP-000', title: 'Create table', columnId: 'done' }],
    },
    'primepay'
  );
  assert.match(prompt, /git checkout -b feat\/pp-001-webhook-midtrans-qris/);
  assert.match(prompt, /PP-000: Create table \(done\)/);
  assert.match(prompt, /flowboard verify PP-001/);
  assert.match(prompt, /Cost Center: FIN-01/);

  assert.deepEqual(parseMentionHandles('Tolong cek @raka.dev dan @qa_team serta @raka.dev'), ['raka.dev', 'qa_team']);

  const upcoming = getUpcomingDeadlineCards(
    [
      { id: 'A', columnId: 'todo', dueDate: '2026-12-09' },
      { id: 'B', columnId: 'in_progress', dueDate: '2026-12-10' },
      { id: 'C', columnId: 'todo', dueDate: '2026-12-11' },
      { id: 'D', columnId: 'done', dueDate: '2026-12-09' },
    ],
    [{ id: 'done', name: 'Done' }],
    '2026-12-10'
  );
  assert.deepEqual(
    upcoming.map((u) => [u.card.id, u.status]),
    [
      ['A', 'overdue'],
      ['B', 'today'],
      ['C', 'tomorrow'],
    ]
  );

  const spawned = spawnNextRecurringCard(
    {
      id: 'REC-1',
      title: 'Weekly Dependency Audit',
      columnId: 'done',
      priority: 'medium',
      startDate: '2026-12-01',
      dueDate: '2026-12-07',
      loggedHours: 4,
      timeEntries: [{ id: 't1', hours: 4, note: 'Done', createdAt: '2026-12-07T00:00:00Z' }],
      checklist: [{ id: 'cl1', text: 'Run npm audit', completed: true }],
      recurrence: { frequency: 'weekly', interval: 1 },
    },
    'todo'
  );
  assert.ok(spawned);
  assert.equal(spawned.columnId, 'todo');
  assert.equal(spawned.startDate, '2026-12-08');
  assert.equal(spawned.dueDate, '2026-12-14');
  assert.equal(spawned.loggedHours, 0);
  assert.equal(spawned.checklist[0].completed, false);
});

test('evaluateWorkflowGateFailures blocks unfinished blockedBy cards and unchecked DoD checklist', () => {
  const columns = [
    { id: 'todo', name: 'To Do' },
    { id: 'in_progress', name: 'In Progress' },
    { id: 'done', name: 'Done' },
  ];
  const allCards = [
    { id: 'BLK-1', title: 'Setup Database', columnId: 'in_progress', blockedBy: [] },
    {
      id: 'MAIN-1',
      title: 'Build API',
      columnId: 'todo',
      blockedBy: ['BLK-1'],
      checklist: [{ id: '1', text: 'Tests passing', completed: false }],
    },
  ];
  const gateResult = evaluateWorkflowGateFailures({
    workflowStates: [{ state_key: 'done', label: 'Done', require_checklist_done: true }],
    movedCards: [{ id: 'MAIN-1', title: 'Build API', fromColumnId: 'todo', toColumnId: 'done' }],
    allCards,
    columns,
    enforceBlockers: true,
  });

  assert.equal(gateResult.blocked, true);
  assert.equal(gateResult.failures.length, 2);
  assert.ok(gateResult.failures.some((f) => f.gate === 'require_blockers_done'));
  assert.ok(gateResult.failures.some((f) => f.gate === 'require_checklist_done'));
});

test('CLI handoff and verify commands work with .kanban/backlog.json end-to-end', () => {
  const card = {
    id: 'PP-001',
    title: 'Integrasi QRIS Webhook',
    columnId: 'in_progress',
    priority: 'high',
    epic: 'Payment',
    blockedBy: ['PP-000'],
    checklist: [{ id: 'c1', text: 'Verify SHA-512', completed: false }],
  };
  const snap = {
    format: 'flowboard-backlog/v1',
    project: { key: 'primepay-test', name: 'Primepay' },
    revision: 3,
    baseBoard: {
      columns: [
        { id: 'todo', name: 'To Do' },
        { id: 'in_progress', name: 'In Progress' },
        { id: 'done', name: 'Done' },
      ],
      cards: [{ id: 'PP-000', title: 'Schema DB', columnId: 'todo' }, card],
    },
    board: {
      columns: [
        { id: 'todo', name: 'To Do' },
        { id: 'in_progress', name: 'In Progress' },
        { id: 'done', name: 'Done' },
      ],
      cards: [{ id: 'PP-000', title: 'Schema DB', columnId: 'todo' }, card],
    },
  };

  assert.equal(buildCliGitBranchSlug('PP-001', 'Integrasi QRIS Webhook'), 'feat/pp-001-integrasi-qris-webhook');
  const cliHandoff = buildCliHandoffPrompt(card, snap, { activeRole: 'developer' });
  assert.match(cliHandoff.prompt, /flowboard verify PP-001/);

  const softVerify = evaluateCliCardVerify({ cardId: 'PP-001', snapshot: snap, strict: false });
  assert.equal(softVerify.ok, true);
  assert.equal(softVerify.blockersPending.length, 1);

  const strictVerify = evaluateCliCardVerify({ cardId: 'PP-001', snapshot: snap, strict: true });
  assert.equal(strictVerify.ok, false);
  assert.equal(strictVerify.errors.length, 2);

  // CLI binary smoke test in temp workspace
  const workDir = mkdtempSync(path.join(tmpdir(), 'fb-cli-hv-'));
  const homeDir = mkdtempSync(path.join(tmpdir(), 'fb-home-hv-'));
  try {
    runCli(['link', 'primepay-test'], workDir, homeDir);
    writeFileSync(path.join(workDir, '.kanban', 'backlog.json'), JSON.stringify(snap, null, 2));

    const promptOutFile = path.join(workDir, 'HANDOFF.md');
    runCli(['handoff', 'PP-001', '--out', 'HANDOFF.md'], workDir, homeDir);
    assert.equal(existsSync(promptOutFile), true);
    assert.match(readFileSync(promptOutFile, 'utf8'), /feat\/pp-001-integrasi-qris-webhook/);

    const verifyJson = JSON.parse(runCli(['verify', 'PP-001', '--json'], workDir, homeDir));
    assert.equal(verifyJson.ok, true);
    assert.equal(verifyJson.card.id, 'PP-001');
    assert.equal(verifyJson.blockersPending.length, 1);

    assert.throws(() => runCli(['verify', 'PP-001', '--strict'], workDir, homeDir));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
    rmSync(homeDir, { recursive: true, force: true });
  }
});

test('board-schema and UI files preserve all required new fields and routes', () => {
  const schemaSrc = readFileSync(path.join(root, 'lib', 'board-schema.ts'), 'utf8');
  assert.match(schemaSrc, /deletedAt/);
  assert.match(schemaSrc, /isMilestone/);
  assert.match(schemaSrc, /customFields/);
  assert.match(schemaSrc, /recurrence/);
  assert.match(schemaSrc, /timeEntries/);
  assert.match(schemaSrc, /customFieldDefinitions/);

  const docsSrc = readFileSync(path.join(root, 'lib', 'docs-catalog.ts'), 'utf8');
  assert.match(docsSrc, /Interactive Gantt Chart/);
  assert.match(docsSrc, /Release Go\/No-Go Gatekeeper/);
  assert.match(docsSrc, /Blast Radius Simulator/);
  assert.match(docsSrc, /handoff <ID>/);
  assert.match(docsSrc, /verify \[ID\]/);
  assert.match(docsSrc, /PLATFORM_GUIDES_ID/);
  assert.match(docsSrc, /ROLE_GUIDES_ID/);
  assert.match(docsSrc, /PLATFORM_GUIDES_EN/);
  assert.match(docsSrc, /ROLE_GUIDES_EN/);

  const extraDocsSrc = readFileSync(path.join(root, 'lib', 'docs-guides-extra.ts'), 'utf8');
  for (const expectedId of [
    'platform-website',
    'platform-desktop-lan',
    'role-pm-po',
    'role-developer',
    'role-qa',
    'role-devops-sre',
    'role-security',
    'role-designer-analyst',
    'role-stakeholder',
  ]) {
    const idMatches = extraDocsSrc.match(new RegExp(`id:\\s*'${expectedId}'`, 'g')) || [];
    assert.equal(idMatches.length, 2, `${expectedId} should exist in both id and en guides`);
  }

  const docsPageSrc = readFileSync(path.join(root, 'app', 'docs', 'page.tsx'), 'utf8');
  assert.match(docsPageSrc, /platformFilter/);
  assert.match(docsPageSrc, /roleFilter/);
  assert.match(docsPageSrc, /renderInlineProse/);
});
