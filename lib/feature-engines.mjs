function parseIsoDateMs(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T00:00:00.000Z`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function toIsoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isDoneStage(columnId, columnName = '') {
  return /(done|complete|selesai|closed|verified|launched)/i.test(`${columnId || ''} ${columnName || ''}`);
}

export function shiftIsoDate(isoDate, deltaDays) {
  const baseMs = parseIsoDateMs(isoDate) ?? parseIsoDateMs(new Date().toISOString().slice(0, 10));
  return toIsoDay(baseMs + deltaDays * 86_400_000);
}

/**
 * Computes full Gantt Chart timeline geometry, SVG dependency connectors,
 * Critical Path longest dependency chain, and zoom axis ticks.
 */
export function computeGanttTimelineData({
  cards = [],
  columns = [],
  zoom = 'week',
  todayIso = new Date().toISOString().slice(0, 10),
}) {
  const DAY_MS = 86_400_000;
  const colMap = new Map(
    (Array.isArray(columns) ? columns : []).map((c) => [String(c?.id || ''), c])
  );
  const activeCards = (Array.isArray(cards) ? cards : []).filter(
    (c) => c && typeof c.id === 'string' && !c.archived && !c.deletedAt
  );

  const todayMs = parseIsoDateMs(todayIso) ?? parseIsoDateMs(new Date().toISOString().slice(0, 10));

  const datedCards = activeCards.map((card, idx) => {
    const col = colMap.get(String(card.columnId || ''));
    const done = isDoneStage(card.columnId, col?.name || '');
    const explicitStart = parseIsoDateMs(card.startDate);
    const explicitDue = parseIsoDateMs(card.dueDate);
    const createdMs = parseIsoDateMs(card.createdAt) ?? todayMs;

    let startMs = explicitStart ?? (explicitDue ? explicitDue - 3 * DAY_MS : createdMs);
    let endMs = explicitDue ?? (explicitStart ? explicitStart + 3 * DAY_MS : startMs + 3 * DAY_MS);
    if (card.isMilestone) {
      const mMs = explicitDue ?? explicitStart ?? todayMs;
      startMs = mMs;
      endMs = mMs;
    } else if (endMs < startMs) {
      endMs = startMs + DAY_MS;
    }

    const durationDays = card.isMilestone ? 1 : Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1);
    const checklist = Array.isArray(card.checklist) ? card.checklist : [];
    const progressPct = done
      ? 100
      : checklist.length > 0
        ? Math.round((checklist.filter((i) => i?.completed).length / checklist.length) * 100)
        : /progress|review|executing|qa/i.test(String(card.columnId || ''))
          ? 55
          : 0;

    return {
      id: card.id,
      rowIndex: idx,
      title: String(card.title || card.id),
      columnId: String(card.columnId || ''),
      columnName: String(col?.name || card.columnId || ''),
      columnColor: String(col?.color || '#64748B'),
      priority: String(card.priority || 'none'),
      epic: String(card.epic || ''),
      assigneeName: String(card.assignee?.name || 'Unassigned'),
      isDone: done,
      isMilestone: Boolean(card.isMilestone),
      hasExplicitDates: Boolean(explicitStart || explicitDue),
      startDate: toIsoDay(startMs),
      dueDate: toIsoDay(endMs),
      startMs,
      endMs,
      durationDays,
      progressPct,
      blockedBy: Array.isArray(card.blockedBy) ? card.blockedBy.filter((x) => typeof x === 'string') : [],
      overdue: !done && endMs < todayMs,
      card,
    };
  });

  // Compute Critical Path via longest cumulative duration along active dependency DAG
  const itemById = new Map(datedCards.map((item) => [item.id, item]));
  const memoDepth = new Map();
  const bestPrev = new Map();
  const visiting = new Set();

  function longestEndScore(id) {
    if (memoDepth.has(id)) return memoDepth.get(id);
    if (visiting.has(id)) return 0;
    const node = itemById.get(id);
    if (!node) return 0;
    visiting.add(id);
    let maxParent = 0;
    let parentId = null;
    for (const blockerId of node.blockedBy) {
      if (!itemById.has(blockerId)) continue;
      const score = longestEndScore(blockerId);
      if (score > maxParent) {
        maxParent = score;
        parentId = blockerId;
      }
    }
    visiting.delete(id);
    const total = maxParent + node.durationDays;
    memoDepth.set(id, total);
    if (parentId) bestPrev.set(id, parentId);
    return total;
  }

  let peakId = null;
  let peakScore = 0;
  for (const item of datedCards) {
    const score = longestEndScore(item.id);
    const hasLink =
      item.blockedBy.some((b) => itemById.has(b)) ||
      datedCards.some((other) => other.blockedBy.includes(item.id));
    if (hasLink && score > peakScore) {
      peakScore = score;
      peakId = item.id;
    }
  }

  const criticalPathIds = new Set();
  let cursor = peakId;
  const guard = new Set();
  while (cursor && !guard.has(cursor)) {
    guard.add(cursor);
    criticalPathIds.add(cursor);
    cursor = bestPrev.get(cursor) || null;
  }

  // Fallback critical path: if no explicit dependencies exist, mark overdue urgent items
  if (criticalPathIds.size === 0) {
    for (const item of datedCards) {
      if (!item.isDone && (item.overdue || item.priority === 'urgent')) {
        criticalPathIds.add(item.id);
      }
    }
  }

  const allStartMs = datedCards.map((i) => i.startMs);
  const allEndMs = datedCards.map((i) => i.endMs);
  const minMs = allStartMs.length > 0 ? Math.min(...allStartMs, todayMs) - 3 * DAY_MS : todayMs - 7 * DAY_MS;
  const maxMs = allEndMs.length > 0 ? Math.max(...allEndMs, todayMs) + 7 * DAY_MS : todayMs + 21 * DAY_MS;

  const dayWidthMap = {
    day: 42,
    week: 22,
    month: 10,
    quarter: 5,
  };
  const dayWidthPx = dayWidthMap[zoom] || 22;
  const totalDays = Math.max(14, Math.ceil((maxMs - minMs) / DAY_MS) + 1);
  const timelineWidthPx = totalDays * dayWidthPx;

  const ticks = [];
  const stepDays = zoom === 'day' ? 1 : zoom === 'week' ? 7 : zoom === 'month' ? 14 : 30;
  for (let offset = 0; offset < totalDays; offset += stepDays) {
    const tickMs = minMs + offset * DAY_MS;
    const d = new Date(tickMs);
    const label =
      zoom === 'day'
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
        : zoom === 'quarter'
          ? `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}`
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    ticks.push({
      dayOffset: offset,
      xPx: offset * dayWidthPx,
      dateIso: toIsoDay(tickMs),
      label,
    });
  }

  const bars = datedCards.map((item, rowIndex) => {
    const startOffsetDays = Math.round((item.startMs - minMs) / DAY_MS);
    const leftPx = startOffsetDays * dayWidthPx;
    const widthPx = item.isMilestone ? 18 : Math.max(dayWidthPx, item.durationDays * dayWidthPx);
    return {
      ...item,
      rowIndex,
      leftPx,
      widthPx,
      isCritical: criticalPathIds.has(item.id),
    };
  });

  const barById = new Map(bars.map((b) => [b.id, b]));
  const dependencies = [];
  for (const target of bars) {
    for (const blockerId of target.blockedBy) {
      const source = barById.get(blockerId);
      if (!source) continue;
      dependencies.push({
        id: `${source.id}->${target.id}`,
        fromId: source.id,
        toId: target.id,
        fromRow: source.rowIndex,
        toRow: target.rowIndex,
        fromX: source.leftPx + source.widthPx,
        toX: target.leftPx,
        isCritical: target.isCritical && source.isCritical,
      });
    }
  }

  const todayOffsetDays = Math.round((todayMs - minMs) / DAY_MS);
  const todayXPx = todayOffsetDays >= 0 && todayOffsetDays <= totalDays ? todayOffsetDays * dayWidthPx : null;

  return {
    zoom,
    dayWidthPx,
    totalDays,
    timelineWidthPx,
    minDateIso: toIsoDay(minMs),
    maxDateIso: toIsoDay(maxMs),
    todayXPx,
    ticks,
    bars,
    dependencies,
    criticalCount: bars.filter((b) => b.isCritical).length,
    milestoneCount: bars.filter((b) => b.isMilestone).length,
  };
}

/**
 * Computes Velocity, Cumulative Flow distribution, Cycle/Lead Time,
 * and Team Workload Capacity metrics directly from a board + sprints.
 */
export function computeAnalyticsDashboard({
  board = { columns: [], cards: [], history: [] },
  sprints = [],
  weeklyCapacityHours = 36,
}) {
  const columns = Array.isArray(board.columns) ? board.columns : [];
  const activeCards = (Array.isArray(board.cards) ? board.cards : []).filter(
    (c) => c && !c.archived && !c.deletedAt
  );
  const history = Array.isArray(board.history) ? board.history : [];

  const colDistribution = columns.map((col) => {
    const cardsInCol = activeCards.filter((c) => c.columnId === col.id);
    const points = cardsInCol.reduce((sum, c) => sum + (Number(c.estimatedHours) || 1), 0);
    return {
      columnId: col.id,
      columnName: col.name || col.id,
      color: col.color || '#64748B',
      count: cardsInCol.length,
      points: Math.round(points * 10) / 10,
      wipLimit: col.wipLimit ?? null,
    };
  });

  // Cycle & Lead Time from card timestamps & history transitions
  const colNameMap = new Map(columns.map((c) => [c.id, c.name || c.id]));
  const doneCards = activeCards.filter((c) => isDoneStage(c.columnId, colNameMap.get(c.columnId)));

  const leadHoursList = [];
  const cycleHoursList = [];
  for (const card of doneCards) {
    const createdMs = Date.parse(card.createdAt || '');
    const doneEvent = [...history]
      .reverse()
      .find((h) => h?.cardId === card.id && isDoneStage(h?.toColumn || '', h?.toColumn || ''));
    const inProgEvent = history.find(
      (h) => h?.cardId === card.id && /progress|doing|dikerjakan/i.test(String(h?.toColumn || ''))
    );
    const doneMs = Date.parse(doneEvent?.timestamp || card.updatedAt || '');
    if (Number.isFinite(createdMs) && Number.isFinite(doneMs) && doneMs >= createdMs) {
      leadHoursList.push((doneMs - createdMs) / 3_600_000);
    }
    const startMs = Date.parse(inProgEvent?.timestamp || card.startDate || card.createdAt || '');
    if (Number.isFinite(startMs) && Number.isFinite(doneMs) && doneMs >= startMs) {
      cycleHoursList.push((doneMs - startMs) / 3_600_000);
    }
  }

  const avg = (arr) => (arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0);
  const avgLeadTimeHours = avg(leadHoursList);
  const avgCycleTimeHours = avg(cycleHoursList);

  // Sprint Velocity series
  const velocitySeries = (Array.isArray(sprints) ? sprints : []).slice(0, 6).map((s) => {
    const items = Array.isArray(s.items) ? s.items : [];
    const committedPts = items.reduce((sum, i) => sum + (Number(i.estimate) || 1), 0);
    const completedPts = items
      .filter((i) => isDoneStage(i.status, i.status))
      .reduce((sum, i) => sum + (Number(i.estimate) || 1), 0);
    return {
      name: String(s.name || 'Sprint'),
      status: String(s.status || 'planned'),
      committedPoints: Math.round(committedPts * 10) / 10,
      completedPoints: Math.round(completedPts * 10) / 10,
      itemCount: items.length,
    };
  });

  // Fallback velocity buckets by Epic if no sprints created yet
  const epicVelocity = [];
  if (velocitySeries.length === 0) {
    const epicGroups = new Map();
    for (const c of activeCards) {
      const key = String(c.epic || 'Core');
      const cur = epicGroups.get(key) || { name: key, committedPoints: 0, completedPoints: 0, itemCount: 0 };
      const pts = Number(c.estimatedHours) || 2;
      cur.committedPoints += pts;
      cur.itemCount += 1;
      if (isDoneStage(c.columnId, colNameMap.get(c.columnId))) {
        cur.completedPoints += pts;
      }
      epicGroups.set(key, cur);
    }
    for (const entry of epicGroups.values()) {
      epicVelocity.push({ ...entry, status: 'epic' });
    }
  }

  // Team Workload Capacity
  const workloadByMember = new Map();
  for (const card of activeCards) {
    if (isDoneStage(card.columnId, colNameMap.get(card.columnId))) continue;
    const name = String(card.assignee?.name || 'Unassigned');
    const cur = workloadByMember.get(name) || {
      name,
      activeCards: 0,
      estimatedHours: 0,
      loggedHours: 0,
      urgentCount: 0,
    };
    cur.activeCards += 1;
    cur.estimatedHours += Number(card.estimatedHours) || 4;
    cur.loggedHours += Number(card.loggedHours) || 0;
    if (card.priority === 'urgent' || card.priority === 'high') cur.urgentCount += 1;
    workloadByMember.set(name, cur);
  }

  const teamWorkload = Array.from(workloadByMember.values())
    .map((m) => {
      const utilizationPct = Math.round((m.estimatedHours / Math.max(1, weeklyCapacityHours)) * 100);
      return {
        ...m,
        estimatedHours: Math.round(m.estimatedHours * 10) / 10,
        loggedHours: Math.round(m.loggedHours * 10) / 10,
        capacityHours: weeklyCapacityHours,
        utilizationPct,
        overloaded: utilizationPct > 100,
      };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct);

  const totalEstimated = activeCards.reduce((s, c) => s + (Number(c.estimatedHours) || 0), 0);
  const totalLogged = activeCards.reduce((s, c) => s + (Number(c.loggedHours) || 0), 0);

  return {
    totalActiveCards: activeCards.length,
    doneCount: doneCards.length,
    completionPct: activeCards.length > 0 ? Math.round((doneCards.length / activeCards.length) * 100) : 0,
    avgLeadTimeHours,
    avgCycleTimeHours,
    totalEstimatedHours: Math.round(totalEstimated * 10) / 10,
    totalLoggedHours: Math.round(totalLogged * 10) / 10,
    colDistribution,
    velocitySeries: velocitySeries.length > 0 ? velocitySeries : epicVelocity,
    velocityMode: velocitySeries.length > 0 ? 'sprint' : 'epic',
    teamWorkload,
    overloadedCount: teamWorkload.filter((m) => m.overloaded).length,
  };
}

/**
 * Security SLA countdown (Critical 7d, High 14d, Medium 30d, Low 60d).
 */
export function getSecuritySlaStatus(severity, createdAt, resolvedStatus, nowMs = Date.now()) {
  const sev = String(severity || 'medium').toLowerCase();
  const windowDays = sev === 'critical' || sev === 'urgent' ? 7 : sev === 'high' ? 14 : sev === 'medium' ? 30 : 60;
  const startMs = Date.parse(createdAt || '') || nowMs;
  const dueMs = startMs + windowDays * 86_400_000;
  const daysRemaining = Math.ceil((dueMs - nowMs) / 86_400_000);
  const isClosed = /verified|resolved|fixed|mitigated|accepted/i.test(String(resolvedStatus || ''));
  return {
    windowDays,
    dueDateIso: toIsoDay(dueMs),
    daysRemaining,
    breached: !isClosed && daysRemaining < 0,
    atRisk: !isClosed && daysRemaining >= 0 && daysRemaining <= 2,
    isClosed,
  };
}

/**
 * Cross-Role Release Go / No-Go Gatekeeper aggregating QA, Security,
 * Incidents, DevOps Environments, Design Sign-Off, and Blockers.
 */
export function computeReleaseGatekeeper({
  openCriticalBugs = 0,
  failedTestCount = 0,
  totalTests = 0,
  breachedSecurityCount = 0,
  openFindingsCount = 0,
  activeIncidentCount = 0,
  changesRequestedDesigns = 0,
  pendingSharedSignoffs = 0,
  blockedCardCount = 0,
  environmentsCount = 0,
}) {
  const checks = [
    {
      key: 'qa_bugs',
      role: 'QA',
      label: 'Critical & High Bugs',
      passed: openCriticalBugs === 0 && failedTestCount === 0,
      severity: openCriticalBugs > 0 ? 'blocker' : failedTestCount > 0 ? 'warning' : 'pass',
      detail:
        openCriticalBugs > 0
          ? `${openCriticalBugs} Critical/High bug masih terbuka.`
          : failedTestCount > 0
            ? `${failedTestCount} hasil test run terakhir gagal.`
            : totalTests > 0
              ? `${totalTests} test case terverifikasi tanpa bug kritikal.`
              : 'Belum ada bug kritikal terbuka.',
    },
    {
      key: 'security_sla',
      role: 'Security',
      label: 'Temuan & SLA Remediasi',
      passed: breachedSecurityCount === 0 && openFindingsCount === 0,
      severity: breachedSecurityCount > 0 ? 'blocker' : openFindingsCount > 0 ? 'warning' : 'pass',
      detail:
        breachedSecurityCount > 0
          ? `${breachedSecurityCount} temuan keamanan melewati batas SLA.`
          : openFindingsCount > 0
            ? `${openFindingsCount} temuan masih dalam masa SLA perbaikan.`
            : 'Tidak ada temuan keamanan terbuka.',
    },
    {
      key: 'incidents',
      role: 'DevOps',
      label: 'Stabilitas Insiden & Environment',
      passed: activeIncidentCount === 0 && environmentsCount > 0,
      severity: activeIncidentCount > 0 ? 'blocker' : environmentsCount === 0 ? 'warning' : 'pass',
      detail:
        activeIncidentCount > 0
          ? `${activeIncidentCount} insiden produksi masih aktif.`
          : environmentsCount === 0
            ? 'Belum ada environment staging/production terdaftar.'
            : `${environmentsCount} environment aktif dan insiden nihil.`,
    },
    {
      key: 'design_uat',
      role: 'UI/UX & PM',
      label: 'Review Desain & Stakeholder Sign-off',
      passed: changesRequestedDesigns === 0 && blockedCardCount === 0,
      severity: changesRequestedDesigns > 0 ? 'blocker' : pendingSharedSignoffs > 0 || blockedCardCount > 0 ? 'warning' : 'pass',
      detail:
        changesRequestedDesigns > 0
          ? `${changesRequestedDesigns} mockup desain berstatus "Perlu Revisi".`
          : blockedCardCount > 0
            ? `${blockedCardCount} kartu di board masih terblokir dependensi.`
            : pendingSharedSignoffs > 0
              ? `${pendingSharedSignoffs} item UAT shared menunggu persetujuan akhir.`
              : 'Review desain & sign-off siap.',
    },
  ];

  const blockerCount = checks.filter((c) => c.severity === 'blocker').length;
  const warningCount = checks.filter((c) => c.severity === 'warning').length;
  const decision = blockerCount > 0 ? 'NO-GO' : warningCount > 0 ? 'CAUTION' : 'GO';

  return {
    decision,
    blockerCount,
    warningCount,
    checks,
  };
}

/**
 * Generates a structured Incident Post-Mortem Markdown document.
 */
export function buildPostMortemMarkdown(incident, projectName = 'FlowBoard Project') {
  const started = incident?.incident_started_at ? String(incident.incident_started_at).slice(0, 19).replace('T', ' ') : '-';
  const resolved = incident?.incident_resolved_at ? String(incident.incident_resolved_at).slice(0, 19).replace('T', ' ') : 'Masih berlangsung';
  const startMs = Date.parse(incident?.incident_started_at || '');
  const endMs = Date.parse(incident?.incident_resolved_at || '');
  const mttrMins =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.round((endMs - startMs) / 60_000)
      : null;

  const timelineLines = Array.isArray(incident?.incident_timeline)
    ? incident.incident_timeline
        .map((entry) => `- \`${String(entry?.at || '').slice(0, 19).replace('T', ' ')}\` — ${entry?.message || ''}`)
        .join('\n')
    : '- Belum ada entri timeline.';

  return `# Post-Mortem Insiden: ${incident?.title || incident?.item_key || 'Insiden'}

**Proyek:** ${projectName}
**ID Insiden:** ${incident?.item_key || '-'}
**Severity:** ${String(incident?.incident_severity || 'medium').toUpperCase()}
**Environment:** ${incident?.environment || 'production'}
**Waktu Mulai:** ${started}
**Waktu Selesai:** ${resolved}
**MTTR (Mean Time To Resolve):** ${mttrMins !== null ? `${mttrMins} menit` : 'Belum dihitung'}

## 1. Ringkasan Eksekutif
Jelaskan dampak ke pengguna akhir, layanan yang terganggu, dan bagaimana insiden pertama kali terdeteksi.

## 2. Kronologi & Timeline Kejadian
${timelineLines}

## 3. Root Cause Analysis (5 Whys)
1. Why: ...
2. Why: ...
3. Why: ...

## 4. Tindakan Mitigasi & Pencegahan
- [ ] Perbaikan kode / konfigurasi permanen
- [ ] Tambahan alert / monitoring
- [ ] Regression test case baru di modul QA`;
}

/**
 * Analyzes which Kanban cards, QA test cases, and API endpoints reference
 * modified schema tables/columns or specification terms ("Impact / Blast Radius Simulator").
 */
export function computeImpactBlastRadius({
  queryText = '',
  cards = [],
  testCases = [],
  apiEndpoints = [],
}) {
  const rawTokens = String(queryText || '')
    .replace(/[`'"();,{}[\]]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3 && !/^(create|table|select|from|where|alter|index|varchar|integer|boolean|timestamp|primary|default|unique|not|null|and|the|for|with|into|that|this)$/i.test(t));

  const keywords = [...new Set(rawTokens)].slice(0, 16);
  if (keywords.length === 0) {
    return { keywords: [], impactedCards: [], impactedTests: [], impactedEndpoints: [], totalHits: 0 };
  }

  const findMatches = (haystack) => {
    const low = String(haystack || '').toLowerCase();
    return keywords.filter((kw) => low.includes(kw));
  };

  const impactedCards = (Array.isArray(cards) ? cards : [])
    .filter((c) => c && !c.archived && !c.deletedAt)
    .map((c) => {
      const matchedKeywords = findMatches(
        `${c.id} ${c.title} ${c.description || ''} ${c.epic || ''} ${(c.labels || []).map((l) => l.name).join(' ')}`
      );
      return {
        id: c.id,
        title: c.title,
        columnId: c.columnId,
        epic: c.epic || '',
        priority: c.priority || 'none',
        matchedKeywords,
      };
    })
    .filter((hit) => hit.matchedKeywords.length > 0)
    .sort((a, b) => b.matchedKeywords.length - a.matchedKeywords.length);

  const impactedTests = (Array.isArray(testCases) ? testCases : [])
    .map((tc) => {
      const matchedKeywords = findMatches(
        `${tc.case_key || tc.id || ''} ${tc.title || tc.scenario || ''} ${tc.requirement_ref || ''} ${tc.expected_result || ''}`
      );
      return {
        id: String(tc.case_key || tc.item_key || tc.id || ''),
        title: String(tc.title || tc.scenario || 'Test Case'),
        status: String(tc.test_status || 'ready'),
        matchedKeywords,
      };
    })
    .filter((hit) => hit.matchedKeywords.length > 0)
    .sort((a, b) => b.matchedKeywords.length - a.matchedKeywords.length);

  const impactedEndpoints = (Array.isArray(apiEndpoints) ? apiEndpoints : [])
    .map((ep) => {
      const matchedKeywords = findMatches(`${ep.name || ''} ${ep.method || ''} ${ep.url || ''} ${ep.body || ''}`);
      return {
        id: String(ep.id || ep.name || ep.url || ''),
        method: String(ep.method || 'GET'),
        url: String(ep.url || ''),
        name: String(ep.name || ep.url || 'Endpoint'),
        matchedKeywords,
      };
    })
    .filter((hit) => hit.matchedKeywords.length > 0);

  return {
    keywords,
    impactedCards: impactedCards.slice(0, 20),
    impactedTests: impactedTests.slice(0, 20),
    impactedEndpoints: impactedEndpoints.slice(0, 15),
    totalHits: impactedCards.length + impactedTests.length + impactedEndpoints.length,
  };
}

export function buildGitBranchSlug(cardId, title) {
  const safeId = String(cardId || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  const slug = String(title || 'update')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return `feat/${safeId}${slug ? `-${slug}` : ''}`;
}

export function buildAiTaskHandoffPrompt(card, board = { columns: [], cards: [] }, projectKey = 'workspace') {
  const columns = Array.isArray(board.columns) ? board.columns : [];
  const allCards = Array.isArray(board.cards) ? board.cards : [];
  const colName = columns.find((c) => c.id === card.columnId)?.name || card.columnId;
  const checklistLines = Array.isArray(card.checklist) && card.checklist.length > 0
    ? card.checklist
        .map((i) => `- [${i.completed ? 'x' : ' '}] ${i.text}${i.assignee ? ` (@${i.assignee})` : ''}`)
        .join('\n')
    : '- (Tidak ada subtask)';
  const blockerLines = Array.isArray(card.blockedBy) && card.blockedBy.length > 0
    ? card.blockedBy
        .map((bid) => {
          const b = allCards.find((c) => c.id === bid);
          return `- ${bid}: ${b?.title || 'Card'} (${b?.columnId || '?'})`;
        })
        .join('\n')
    : '- Tidak ada blocker';

  const customFieldLines =
    card.customFields && Object.keys(card.customFields).length > 0
      ? Object.entries(card.customFields)
          .map(([k, v]) => `- ${k}: ${v}`)
          .join('\n')
      : '';

  return [
    `# AI Coding Task Handoff — [${card.id}] ${card.title}`,
    '',
    `- **Project:** \`${projectKey}\``,
    `- **Suggested Branch:** \`git checkout -b ${buildGitBranchSlug(card.id, card.title)}\``,
    `- **Stage:** ${colName} | **Priority:** ${card.priority || 'medium'} | **Type:** ${card.workType || 'task'}`,
    `- **Epic/Module:** ${card.epic || '-'} | **Assignee:** ${card.assignee?.name || 'Unassigned'}`,
    `- **Schedule:** ${card.startDate || '-'} -> ${card.dueDate || '-'} | **Estimate:** ${card.estimatedHours ?? '-'}h`,
    '',
    '## Specification & Acceptance Context',
    card.description?.trim() || '_No detailed description provided yet._',
    '',
    '## Definition of Done / Checklist',
    checklistLines,
    '',
    '## Upstream Dependencies / Blockers',
    blockerLines,
    ...(customFieldLines ? ['', '## Custom Fields', customFieldLines] : []),
    '',
    '## Guardrails for Implementation',
    '- Preserve existing `.kanban/backlog.json` schema fields and run `flowboard verify ' + card.id + '` before pushing.',
    '- Do not commit secrets, API keys, or `.env` files.',
  ].join('\n');
}

export function parseMentionHandles(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const matches = text.match(/@([a-zA-Z0-9._-]{2,32})/g) || [];
  return [...new Set(matches.map((m) => m.slice(1)))];
}

export function getUpcomingDeadlineCards(cards = [], columns = [], todayIso = new Date().toISOString().slice(0, 10)) {
  const tomorrowIso = shiftIsoDate(todayIso, 1);
  const colMap = new Map((Array.isArray(columns) ? columns : []).map((c) => [c.id, c.name || c.id]));
  return (Array.isArray(cards) ? cards : [])
    .filter((c) => {
      if (!c || c.archived || c.deletedAt || !c.dueDate) return false;
      if (isDoneStage(c.columnId, colMap.get(c.columnId))) return false;
      return c.dueDate <= tomorrowIso;
    })
    .map((c) => ({
      card: c,
      status: c.dueDate < todayIso ? 'overdue' : c.dueDate === todayIso ? 'today' : 'tomorrow',
    }));
}

export function spawnNextRecurringCard(card, fallbackBacklogColumnId = 'todo') {
  const freq = card?.recurrence?.frequency;
  if (!freq || freq === 'none') return null;
  const interval = Math.max(1, Number(card.recurrence?.interval || 1));
  const deltaDays = freq === 'daily' ? interval : freq === 'weekly' ? interval * 7 : interval * 30;
  const nowIso = new Date().toISOString();
  const baseStart = card.startDate || nowIso.slice(0, 10);
  const baseDue = card.dueDate || nowIso.slice(0, 10);

  return {
    ...card,
    id: `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    columnId: fallbackBacklogColumnId,
    startDate: card.startDate ? shiftIsoDate(baseStart, deltaDays) : undefined,
    dueDate: card.dueDate ? shiftIsoDate(baseDue, deltaDays) : shiftIsoDate(nowIso.slice(0, 10), deltaDays),
    loggedHours: 0,
    timeEntries: [],
    checklist: Array.isArray(card.checklist)
      ? card.checklist.map((item) => ({ ...item, completed: false }))
      : [],
    recurrence: {
      frequency: freq,
      interval,
      lastSpawnedAt: nowIso,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
