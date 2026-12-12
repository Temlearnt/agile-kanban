import type { KanbanCard, KanbanColumn } from './types';

export type GanttZoomLevel = 'day' | 'week' | 'month' | 'quarter';

export interface GanttBarItem {
  id: string;
  rowIndex: number;
  title: string;
  columnId: string;
  columnName: string;
  columnColor: string;
  priority: string;
  epic: string;
  assigneeName: string;
  isDone: boolean;
  isMilestone: boolean;
  hasExplicitDates: boolean;
  startDate: string;
  dueDate: string;
  startMs: number;
  endMs: number;
  durationDays: number;
  progressPct: number;
  blockedBy: string[];
  overdue: boolean;
  leftPx: number;
  widthPx: number;
  isCritical: boolean;
  card: KanbanCard;
}

export interface GanttDependencyEdge {
  id: string;
  fromId: string;
  toId: string;
  fromRow: number;
  toRow: number;
  fromX: number;
  toX: number;
  isCritical: boolean;
}

export interface GanttTimelineResult {
  zoom: GanttZoomLevel;
  dayWidthPx: number;
  totalDays: number;
  timelineWidthPx: number;
  minDateIso: string;
  maxDateIso: string;
  todayXPx: number | null;
  ticks: Array<{ dayOffset: number; xPx: number; dateIso: string; label: string }>;
  bars: GanttBarItem[];
  dependencies: GanttDependencyEdge[];
  criticalCount: number;
  milestoneCount: number;
}

export function isDoneStage(columnId: unknown, columnName?: unknown): boolean;
export function shiftIsoDate(isoDate: string, deltaDays: number): string;

export function computeGanttTimelineData(input: {
  cards?: KanbanCard[];
  columns?: KanbanColumn[];
  zoom?: GanttZoomLevel;
  todayIso?: string;
}): GanttTimelineResult;

export function computeAnalyticsDashboard(input: {
  board?: { columns?: KanbanColumn[]; cards?: KanbanCard[]; history?: Array<Record<string, unknown>> };
  sprints?: Array<Record<string, unknown>>;
  weeklyCapacityHours?: number;
}): {
  totalActiveCards: number;
  doneCount: number;
  completionPct: number;
  avgLeadTimeHours: number;
  avgCycleTimeHours: number;
  totalEstimatedHours: number;
  totalLoggedHours: number;
  colDistribution: Array<{
    columnId: string;
    columnName: string;
    color: string;
    count: number;
    points: number;
    wipLimit: number | null;
  }>;
  velocitySeries: Array<{
    name: string;
    status: string;
    committedPoints: number;
    completedPoints: number;
    itemCount: number;
  }>;
  velocityMode: 'sprint' | 'epic';
  teamWorkload: Array<{
    name: string;
    activeCards: number;
    estimatedHours: number;
    loggedHours: number;
    urgentCount: number;
    capacityHours: number;
    utilizationPct: number;
    overloaded: boolean;
  }>;
  overloadedCount: number;
};

export function getSecuritySlaStatus(
  severity: unknown,
  createdAt: unknown,
  resolvedStatus?: unknown,
  nowMs?: number
): {
  windowDays: number;
  dueDateIso: string;
  daysRemaining: number;
  breached: boolean;
  atRisk: boolean;
  isClosed: boolean;
};

export function computeReleaseGatekeeper(input: {
  openCriticalBugs?: number;
  failedTestCount?: number;
  totalTests?: number;
  breachedSecurityCount?: number;
  openFindingsCount?: number;
  activeIncidentCount?: number;
  changesRequestedDesigns?: number;
  pendingSharedSignoffs?: number;
  blockedCardCount?: number;
  environmentsCount?: number;
}): {
  decision: 'GO' | 'CAUTION' | 'NO-GO';
  blockerCount: number;
  warningCount: number;
  checks: Array<{
    key: string;
    role: string;
    label: string;
    passed: boolean;
    severity: 'blocker' | 'warning' | 'pass';
    detail: string;
  }>;
};

export function buildPostMortemMarkdown(incident: Record<string, unknown>, projectName?: string): string;

export function computeImpactBlastRadius(input: {
  queryText?: string;
  cards?: KanbanCard[];
  testCases?: Array<Record<string, unknown>>;
  apiEndpoints?: Array<Record<string, unknown>>;
}): {
  keywords: string[];
  impactedCards: Array<{ id: string; title: string; columnId: string; epic: string; priority: string; matchedKeywords: string[] }>;
  impactedTests: Array<{ id: string; title: string; status: string; matchedKeywords: string[] }>;
  impactedEndpoints: Array<{ id: string; method: string; url: string; name: string; matchedKeywords: string[] }>;
  totalHits: number;
};

export function buildGitBranchSlug(cardId: string, title: string): string;

export function buildAiTaskHandoffPrompt(
  card: KanbanCard,
  board?: { columns?: KanbanColumn[]; cards?: KanbanCard[] },
  projectKey?: string
): string;

export function parseMentionHandles(text: string): string[];

export function getUpcomingDeadlineCards(
  cards?: KanbanCard[],
  columns?: KanbanColumn[],
  todayIso?: string
): Array<{ card: KanbanCard; status: 'overdue' | 'today' | 'tomorrow' }>;

export function spawnNextRecurringCard(card: KanbanCard, fallbackBacklogColumnId?: string): KanbanCard | null;
