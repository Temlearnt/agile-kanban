'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bug,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Layers,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Terminal,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { QaApiTester } from '../../components/QaApiTester';
import { QaCase, QaCaseGrid } from '../../components/QaCaseGrid';
import { SprintCharts, type SprintSnapshotRow } from '../../components/SprintCharts';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useHydrated } from '../../hooks/useHydratedReducedMotion';
import { useLanguage } from '../../lib/i18n';
import {
  isWorkspaceLocalMode,
  loadLocalModuleProject,
  mutateLocalModuleProject,
} from '../../lib/local-module-store';
import { isNeonConfigured, neon } from '../../lib/neon';
import { normalizeBoardSnapshot } from '../../lib/board-schema';
import { useProjectLive } from '../../lib/use-project-live';
import { generateId, getNowIso } from '../../lib/utils';

type Row = Record<string, unknown> & {
  id?: string;
  item_key?: string;
  title?: string;
  status?: string;
};

type BoardSummaryCard = {
  id: string;
  title: string;
  epic: string;
  columnId: string;
  columnName: string;
  priority: string;
  assigneeName: string;
  startDate: string;
  dueDate: string;
  blockedBy: string[];
  estimatedHours: number;
  loggedHours: number;
  createdAt: string;
};

type TestResultRow = {
  id: string;
  run_id: string;
  run_key: string;
  test_case_item_id: string;
  case_key: string | null;
  item_key: string;
  result: string;
  actual_result: string;
  executed_at: string;
};

type ProjectItemOption = {
  id: string;
  item_key: string;
  title: string;
  type: string;
  status: string;
  legacy_card_id: string | null;
};

type OperationsData = {
  sprints: Row[];
  releases: Row[];
  environments: Row[];
  testPlans: Row[];
  testCases: Row[];
  testRuns: Row[];
  testResults: TestResultRow[];
  projectItems: ProjectItemOption[];
  findings: Row[];
  incidents: Row[];
  traceability: Row[];
  boardCards: BoardSummaryCard[];
  sprintSnapshots?: SprintSnapshotRow[];
  openCriticalBugs: number;
  permissions: {
    sprintManage: boolean;
    testManage: boolean;
    qaManage: boolean;
    qaExecute: boolean;
    releaseManage: boolean;
    securityManage: boolean;
    incidentManage: boolean;
  };
  releaseNotice: string;
};

type Panel = 'planning' | 'qa' | 'release' | 'security' | 'signoff';

const emptyData: OperationsData = {
  sprints: [],
  releases: [],
  environments: [],
  testPlans: [],
  testCases: [],
  testRuns: [],
  testResults: [],
  projectItems: [],
  findings: [],
  incidents: [],
  traceability: [],
  boardCards: [],
  sprintSnapshots: [],
  openCriticalBugs: 0,
  permissions: {
    sprintManage: false,
    testManage: false,
    qaManage: false,
    qaExecute: false,
    releaseManage: false,
    securityManage: false,
    incidentManage: false,
  },
  releaseNotice:
    'FlowBoard mencatat rilis dan tidak menjalankan deployment kecuali integrasi pipeline diaktifkan.',
};

const COPY = {
  id: {
    backBoard: 'Kembali ke papan',
    title: 'Operasi Proyek & QA',
    subtitle:
      'Ruang kerja terpadu untuk PM, BA, QA, DevOps, dan Security — terhubung langsung ke item proyek.',
    refresh: 'Muat ulang',
    tabPlanning: 'Sprint & Backlog · PM/PO',
    tabQa: 'QA & Pengujian · QA',
    tabRelease: 'Rilis & Environment · DevOps',
    tabSecurity: 'Security & Insiden · SecOps',
    kpiSprints: 'Total sprint',
    kpiActiveSprints: 'Sprint aktif',
    kpiTraces: 'Relasi traceability',
    kpiReleases: 'Rilis tercatat',
    kpiCases: 'Total test case',
    kpiPlans: 'Test plan',
    kpiRuns: 'Total test run',
    kpiPassRate: 'Rata-rata lulus',
    kpiEnvs: 'Environment',
    kpiReleased: 'Sudah dirilis',
    kpiFindings: 'Temuan Security',
    kpiIncidents: 'Insiden tercatat',
    createSprint: 'Buat Sprint Baru',
    sprintName: 'Nama sprint',
    sprintGoal: 'Tujuan sprint',
    startDate: 'Tanggal mulai',
    endDate: 'Tanggal selesai',
    createSprintBtn: 'Buat sprint',
    sprintsList: 'Daftar Sprint Proyek',
    noSchedule: 'Belum dijadwalkan',
    itemsSuffix: 'item',
    pointsSuffix: 'poin',
    completedSuffix: 'selesai',
    progressLabel: 'Progres berbobot',
    btnComplete: 'Selesaikan Sprint',
    btnStart: 'Mulai Sprint',
    noSprints: 'Belum ada sprint untuk proyek ini.',
    traceTitle: 'Pohon Keterlacakan Item (Traceability)',
    noTrace: 'Belum ada relasi requirement → task → test case yang terhubung.',
    addSprintItem: 'Masukkan Item ke Sprint',
    sprintSelect: 'Pilih sprint',
    itemKey: 'Key item',
    addBtn: 'Tambahkan',
    createPlan: 'Buat Test Plan',
    planTitle: 'Nama test plan',
    planNotes: 'Cakupan pengujian & catatan',
    createPlanBtn: 'Buat test plan',
    savedPlans: 'Test Plan Tersimpan',
    noPlans: 'Belum ada test plan.',
    startRun: 'Mulai Eksekusi Test Run',
    planLabel: 'Test plan',
    buildVersion: 'Versi build / commit',
    startRunBtn: 'Mulai run',
    recordResult: 'Catat Hasil Pengujian',
    selectRun: 'Pilih test run',
    selectRunPlaceholder: 'Pilih run aktif…',
    selectCase: 'Pilih test case',
    selectCasePlaceholder: 'Pilih kasus uji…',
    outcome: 'Hasil eksekusi',
    outcomePassed: 'Lulus (Passed)',
    outcomeFailed: 'Gagal (Failed)',
    outcomeBlocked: 'Terblokir (Blocked)',
    outcomeSkipped: 'Dilewati (Skipped)',
    actualResult: 'Catatan hasil aktual / bukti log',
    saveResultBtn: 'Simpan hasil uji',
    runHistory: 'Riwayat Eksekusi Test Run',
    noVersion: 'tanpa versi build',
    passedLabel: 'lulus',
    failedLabel: 'gagal',
    blockedLabel: 'terblokir',
    totalLabel: 'total',
    selectRunAction: 'Pilih run ini',
    noRuns: 'Belum ada riwayat test run.',
    planRelease: 'Rencanakan Rilis',
    releaseVersion: 'Versi semantik',
    releaseTitle: 'Judul rilis',
    releaseNotes: 'Catatan rilis',
    createReleaseBtn: 'Buat rilis',
    releasesList: 'Daftar Rilis Proyek',
    markReleased: 'Tandai dirilis',
    noReleases: 'Belum ada rilis.',
    addReleaseItem: 'Masukkan Item ke Rilis',
    releaseSelect: 'Pilih rilis',
    envCard: 'Environment & Pipeline',
    envName: 'Nama environment',
    envKind: 'Jenis',
    envUrl: 'URL aplikasi',
    pipelineUrl: 'URL CI/CD pipeline',
    addEnvBtn: 'Tambah environment',
    openLink: 'Buka',
    createFinding: 'Catat Temuan Confidential',
    findingTitle: 'Judul temuan',
    findingDesc: 'Ringkasan risiko & dampak',
    createFindingBtn: 'Catat temuan',
    findingsList: 'Daftar Temuan Keamanan',
    cvssNotScored: 'belum dinilai',
    owaspUnset: 'OWASP belum diisi',
    acceptedRiskLabel: 'Risiko diterima',
    remediationOpen: 'Remediasi terbuka',
    manageMitigation: 'Kelola mitigasi',
    noFindings: 'Belum ada temuan keamanan, atau peran Anda tidak memiliki akses Security.',
    mitigationCard: 'Kelola Mitigasi',
    owaspCat: 'Kategori OWASP',
    dueDate: 'Batas waktu remediasi',
    acceptRiskCheck: 'Terima risiko (Accepted Risk)',
    acceptRiskReason: 'Alasan penerimaan risiko',
    remediationEvidence: 'Bukti remediasi',
    saveMitigationBtn: 'Simpan mitigasi',
    createIncident: 'Catat Insiden Operasional',
    incidentTitle: 'Judul insiden',
    incidentDesc: 'Ringkasan gejala & dampak layanan',
    createIncidentBtn: 'Catat insiden',
    incidentTimeline: 'Linimasa Insiden',
    startedAt: 'mulai',
    updateIncident: 'Perbarui Linimasa Insiden',
    incidentKey: 'Key insiden',
    severity: 'Tingkat keparahan',
    sevLow: 'Rendah',
    sevMedium: 'Sedang',
    sevHigh: 'Tinggi',
    sevCritical: 'Kritis',
    timelineNote: 'Catatan update timeline',
    resolveIncidentCheck: 'Tandai insiden selesai',
    updateIncidentBtn: 'Perbarui insiden',
    errNeon: 'Neon belum dikonfigurasi.',
    errSignin: 'Silakan masuk kembali.',
    errLoad: 'Data operasi proyek gagal dimuat.',
    errMissingProject: 'Project key tidak ditemukan.',
    errSave: 'Perubahan gagal disimpan.',
    noticeSprintCreated: 'Sprint berhasil dibuat.',
    noticeReleaseCreated: 'Rilis berhasil direncanakan.',
    noticeEnvCreated: 'Environment berhasil ditambahkan.',
    noticePlanCreated: 'Test plan berhasil dibuat.',
    noticeRunStarted: 'Test run dimulai:',
    noticeResultSaved: 'Hasil test tersimpan.',
    noticeSprintItem: 'Item ditambahkan ke sprint.',
    noticeReleaseItem: 'Item ditambahkan ke rilis.',
    noticeFindingCreated: 'Temuan confidential berhasil dicatat.',
    noticeFindingUpdated: 'Risiko, SLA, dan bukti remediasi diperbarui.',
    noticeIncidentCreated: 'Insiden dicatat dengan key',
    noticeIncidentUpdated: 'Timeline insiden diperbarui.',
    noticeStatusUpdated: 'Status berhasil diperbarui.',
  },
  en: {
    backBoard: 'Back to board',
    title: 'Project Operations & QA',
    subtitle:
      'Unified workspace for PMs, BAs, QA, DevOps, and Security — synced directly with project cards.',
    refresh: 'Refresh',
    tabPlanning: 'Sprints & Backlog · PM/PO',
    tabQa: 'QA & Testing · QA',
    tabRelease: 'Releases & Env · DevOps',
    tabSecurity: 'Security & Incidents · SecOps',
    kpiSprints: 'Total sprints',
    kpiActiveSprints: 'Active sprints',
    kpiTraces: 'Traceability links',
    kpiReleases: 'Tracked releases',
    kpiCases: 'Total test cases',
    kpiPlans: 'Test plans',
    kpiRuns: 'Total test runs',
    kpiPassRate: 'Avg pass rate',
    kpiEnvs: 'Environments',
    kpiReleased: 'Released',
    kpiFindings: 'Security findings',
    kpiIncidents: 'Recorded incidents',
    createSprint: 'Create New Sprint',
    sprintName: 'Sprint name',
    sprintGoal: 'Sprint goal',
    startDate: 'Start date',
    endDate: 'End date',
    createSprintBtn: 'Create sprint',
    sprintsList: 'Project Sprints',
    noSchedule: 'Unscheduled',
    itemsSuffix: 'items',
    pointsSuffix: 'pts',
    completedSuffix: 'done',
    progressLabel: 'Weighted progress',
    btnComplete: 'Complete Sprint',
    btnStart: 'Start Sprint',
    noSprints: 'No sprints created yet.',
    traceTitle: 'Item Traceability Flow',
    noTrace: 'No requirement → task → test case links recorded yet.',
    addSprintItem: 'Assign Item to Sprint',
    sprintSelect: 'Sprint',
    itemKey: 'Item key',
    addBtn: 'Add item',
    createPlan: 'Create Test Plan',
    planTitle: 'Test plan title',
    planNotes: 'Scope & QA notes',
    createPlanBtn: 'Create test plan',
    savedPlans: 'Saved Test Plans',
    noPlans: 'No test plans yet.',
    startRun: 'Start Test Run',
    planLabel: 'Test plan',
    buildVersion: 'Build version / commit',
    startRunBtn: 'Start run',
    recordResult: 'Record Test Case Result',
    selectRun: 'Test run',
    selectRunPlaceholder: 'Choose an active run…',
    selectCase: 'Test case',
    selectCasePlaceholder: 'Choose a test case…',
    outcome: 'Execution outcome',
    outcomePassed: 'Passed',
    outcomeFailed: 'Failed',
    outcomeBlocked: 'Blocked',
    outcomeSkipped: 'Skipped',
    actualResult: 'Actual result / log notes',
    saveResultBtn: 'Save test result',
    runHistory: 'Test Run Execution History',
    noVersion: 'no build version',
    passedLabel: 'passed',
    failedLabel: 'failed',
    blockedLabel: 'blocked',
    totalLabel: 'total',
    selectRunAction: 'Select this run',
    noRuns: 'No test runs executed yet.',
    planRelease: 'Plan Release',
    releaseVersion: 'Semantic version',
    releaseTitle: 'Release title',
    releaseNotes: 'Release notes',
    createReleaseBtn: 'Create release',
    releasesList: 'Project Releases',
    markReleased: 'Mark released',
    noReleases: 'No releases planned yet.',
    addReleaseItem: 'Assign Item to Release',
    releaseSelect: 'Release',
    envCard: 'Environments & Pipelines',
    envName: 'Environment name',
    envKind: 'Type',
    envUrl: 'Application URL',
    pipelineUrl: 'CI/CD pipeline URL',
    addEnvBtn: 'Add environment',
    openLink: 'Open',
    createFinding: 'Log Confidential Finding',
    findingTitle: 'Finding title',
    findingDesc: 'Risk summary & impact',
    createFindingBtn: 'Log finding',
    findingsList: 'Security Findings',
    cvssNotScored: 'not scored',
    owaspUnset: 'OWASP unset',
    acceptedRiskLabel: 'Accepted risk',
    remediationOpen: 'Open remediation',
    manageMitigation: 'Manage mitigation',
    noFindings: 'No security findings yet, or your role lacks Security access.',
    mitigationCard: 'Mitigation Details',
    owaspCat: 'OWASP category',
    dueDate: 'Remediation due date',
    acceptRiskCheck: 'Accept risk',
    acceptRiskReason: 'Accepted risk rationale',
    remediationEvidence: 'Remediation evidence',
    saveMitigationBtn: 'Save mitigation',
    createIncident: 'Log Operational Incident',
    incidentTitle: 'Incident title',
    incidentDesc: 'Symptom & service impact summary',
    createIncidentBtn: 'Log incident',
    incidentTimeline: 'Incident Timeline',
    startedAt: 'started',
    updateIncident: 'Update Incident Timeline',
    incidentKey: 'Incident key',
    severity: 'Severity',
    sevLow: 'Low',
    sevMedium: 'Medium',
    sevHigh: 'High',
    sevCritical: 'Critical',
    timelineNote: 'Timeline update note',
    resolveIncidentCheck: 'Mark incident resolved',
    updateIncidentBtn: 'Update incident',
    errNeon: 'Neon is not configured.',
    errSignin: 'Please sign in again.',
    errLoad: 'Failed to load project operations.',
    errMissingProject: 'Project key not found.',
    errSave: 'Failed to save changes.',
    noticeSprintCreated: 'Sprint created successfully.',
    noticeReleaseCreated: 'Release planned successfully.',
    noticeEnvCreated: 'Environment added.',
    noticePlanCreated: 'Test plan created.',
    noticeRunStarted: 'Test run started:',
    noticeResultSaved: 'Test result saved.',
    noticeSprintItem: 'Item added to sprint.',
    noticeReleaseItem: 'Item added to release.',
    noticeFindingCreated: 'Confidential finding logged.',
    noticeFindingUpdated: 'Risk, SLA, and remediation evidence updated.',
    noticeIncidentCreated: 'Incident logged with key',
    noticeIncidentUpdated: 'Incident timeline updated.',
    noticeStatusUpdated: 'Status updated.',
  },
} as const;

function sprintProgress(sprint: Row) {
  const items = Array.isArray(sprint.items) ? (sprint.items as Row[]) : [];
  const estimated = items.reduce(
    (total, item) => total + (typeof item.estimate === 'number' ? item.estimate : 0),
    0
  );
  const complete = items.filter((item) =>
    /done|complete|selesai|released/i.test(String(item.status || ''))
  );
  const completedEstimate = complete.reduce(
    (total, item) => total + (typeof item.estimate === 'number' ? item.estimate : 0),
    0
  );
  return {
    count: items.length,
    estimated,
    completed: complete.length,
    percent:
      estimated > 0
        ? Math.round((completedEstimate / estimated) * 100)
        : items.length
        ? Math.round((complete.length / items.length) * 100)
        : 0,
  };
}

export default function OperationsPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const hydrated = useHydrated();
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [localMode, setLocalMode] = useState(false);
  const [project, setProject] = useState('');
  const [projectName, setProjectName] = useState('');
  const [data, setData] = useState<OperationsData>(emptyData);
  const [panel, setPanel] = useState<Panel>('planning');
  const [qaSubView, setQaSubView] = useState<'grid' | 'api' | 'coverage'>('grid');
  const [signoffs, setSignoffs] = useState<Row[]>([]);
  const [signoffSummary, setSignoffSummary] = useState<{ completionRate: number; totalCards: number; doneCards: number }>({
    completionRate: 0,
    totalCards: 0,
    doneCards: 0,
  });
  const [signoffForm, setSignoffForm] = useState({
    targetType: 'uat' as 'uat' | 'document' | 'release',
    targetLabel: 'UAT Sprint Release',
    decision: 'approved' as 'approved' | 'changes_requested',
    comment: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acceptedRisk, setAcceptedRisk] = useState(false);
  const [resolveIncident, setResolveIncident] = useState(false);
  const [rowActualNotes, setRowActualNotes] = useState<Record<string, string>>({});
  const [showReportModal, setShowReportModal] = useState(false);
  const [showDevopsQuickstart, setShowDevopsQuickstart] = useState(false);
  const [openForms, setOpenForms] = useState<Record<string, boolean>>({});
  const toggleFormPanel = (key: string, currentDefault: boolean) =>
    setOpenForms((prev) => ({ ...prev, [key]: !(prev[key] ?? currentDefault) }));
  const isFormPanelOpen = (key: string, defaultOpen = false) =>
    openForms[key] ?? defaultOpen;
  const [copiedSnippetKey, setCopiedSnippetKey] = useState('');
  const [bugModal, setBugModal] = useState<{
    open: boolean;
    cardId: string;
    title: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    reproductionSteps: string;
    expectedResult: string;
    actualResult: string;
    description: string;
  }>({
    open: false,
    cardId: '',
    title: '',
    severity: 'high',
    reproductionSteps: '',
    expectedResult: '',
    actualResult: '',
    description: '',
  });
  const [form, setForm] = useState({
    sprintName: '',
    sprintGoal: '',
    sprintStart: '',
    sprintEnd: '',
    sprintId: '',
    sprintItemKey: '',
    releaseVersion: '',
    releaseTitle: '',
    releaseNotes: '',
    releaseId: '',
    releaseItemKey: '',
    environmentName: '',
    environmentKind: 'staging',
    environmentUrl: '',
    pipelineUrl: '',
    testPlanTitle: '',
    testPlanDescription: '',
    testPlanId: '',
    buildVersion: '',
    runId: '',
    testCaseKey: '',
    testOutcome: 'passed',
    actualResult: '',
    findingTitle: '',
    findingDescription: '',
    findingKey: '',
    cvssScore: '',
    owaspCategory: '',
    cweId: '',
    remediationDueAt: '',
    acceptedRiskReason: '',
    remediationEvidence: '',
    incidentTitle: '',
    incidentDescription: '',
    incidentKey: '',
    incidentUpdate: '',
    incidentSeverity: 'medium',
  });

  const token = useCallback(async () => {
    if (!neon) throw new Error(t.errNeon);
    const {
      data: { session },
    } = await neon.auth.getSession();
    if (!session) {
      router.replace('/login');
      throw new Error(t.errSignin);
    }
    return neon.auth.getJWTToken(false);
  }, [router, t.errNeon, t.errSignin]);

  const refresh = useCallback(
    async (key: string) => {
      if (isWorkspaceLocalMode()) {
        try {
          const { project: localProj, extra, myRole } = await loadLocalModuleProject(key);
          setProjectName(localProj.name || key);
          const normalizedBoard = normalizeBoardSnapshot(localProj.data);
          const cols = normalizedBoard.columns;
          const colMap = new Map<string, string>(cols.map((c) => [c.id, c.name || c.id]));
          const cards = normalizedBoard.cards;
          const boardCards: BoardSummaryCard[] = cards.map((c) => ({
            id: c.id,
            title: c.title,
            epic: c.epic || 'General',
            columnId: c.columnId,
            columnName: colMap.get(c.columnId) || c.columnId,
            priority: c.priority || 'medium',
            assigneeName: c.assignee?.name || 'Unassigned',
            startDate: c.startDate || '',
            dueDate: c.dueDate || '',
            blockedBy: Array.isArray(c.blockedBy) ? c.blockedBy : [],
            estimatedHours: Number(c.estimatedHours || 0),
            loggedHours: Number(c.loggedHours || 0),
            createdAt: c.createdAt || '',
          }));
          const projectItems: ProjectItemOption[] = cards.map((c, idx) => ({
            id: c.id,
            item_key: `LOC-${idx + 1}`,
            title: c.title,
            type: c.workType || 'task',
            status: colMap.get(c.columnId) || c.columnId,
            legacy_card_id: c.id,
          }));
          const testCases = extra.testCases as Row[];
          const traceability: Row[] = [];
          for (const tc of testCases) {
            const ref = String(tc.requirement_ref || '').trim().toLowerCase();
            if (!ref) continue;
            const matched = cards.find(
              (c) =>
                c.title.toLowerCase().includes(ref) ||
                (c.epic && c.epic.toLowerCase().includes(ref))
            );
            if (matched) {
              traceability.push({
                source_key: matched.epic || matched.id.slice(0, 8),
                source_title: matched.title,
                link_type: 'verified_by',
                target_key: String(tc.case_key || tc.id),
                target_title: String(tc.scenario || tc.title || ''),
              });
            }
          }
          const openCriticalBugs = (extra.bugReports || []).filter(
            (b) =>
              b.status !== 'resolved' &&
              ['high', 'critical'].includes(String(b.severity || '').toLowerCase())
          ).length;
          const canEdit = myRole !== 'viewer';
          setData({
            ...emptyData,
            sprints: extra.sprints as Row[],
            releases: extra.releases as Row[],
            environments: extra.environments as Row[],
            testPlans: extra.testPlans as Row[],
            testCases,
            testRuns: extra.testRuns as Row[],
            testResults: extra.testResults as TestResultRow[],
            projectItems,
            findings: extra.findings as Row[],
            incidents: extra.incidents as Row[],
            traceability,
            boardCards,
            sprintSnapshots: [],
            openCriticalBugs,
            permissions: {
              sprintManage: canEdit,
              testManage: canEdit,
              qaManage: canEdit,
              qaExecute: canEdit,
              releaseManage: canEdit,
              securityManage: canEdit,
              incidentManage: canEdit,
            },
            releaseNotice:
              lang === 'id'
                ? 'Mode Lokal aktif: Rilis, Sprint, QA, dan Environment tersimpan di perangkat & disinkronkan via WiFi LAN.'
                : 'Local Mode active: Releases, Sprints, QA, and Environments are saved locally and synced via WiFi LAN.',
          });
          setSignoffs(extra.signoffs as Row[]);
          const totalCards = boardCards.length;
          const doneCards = boardCards.filter((c) => /done|selesai|complete/i.test(c.columnName)).length;
          setSignoffSummary({
            totalCards,
            doneCards,
            completionRate: totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0,
          });
          setError('');
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : t.errLoad);
        } finally {
          setLoading(false);
        }
        return;
      }

      if (!isNeonConfigured) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      try {
        const jwt = await token();
        const [response, signoffRes] = await Promise.all([
          fetch(`/api/operations?project=${encodeURIComponent(key)}`, {
            headers: { Authorization: `Bearer ${jwt}` },
            cache: 'no-store',
          }),
          fetch(`/api/signoffs?project=${encodeURIComponent(key)}`, {
            headers: { Authorization: `Bearer ${jwt}` },
            cache: 'no-store',
          }).catch(() => null),
        ]);
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || t.errLoad);
        setData({ ...emptyData, ...body });
        if (signoffRes && signoffRes.ok) {
          const sBody = await signoffRes.json();
          setSignoffs(Array.isArray(sBody.signoffs) ? sBody.signoffs : []);
          if (sBody.summary) {
            setSignoffSummary({
              completionRate: Number(sBody.summary.completionRate || 0),
              totalCards: Number(sBody.summary.totalCards || 0),
              doneCards: Number(sBody.summary.doneCards || 0),
            });
          }
        }
        setError('');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      } finally {
        setLoading(false);
      }
    },
    [token, t.errLoad, t.errNeon, lang]
  );

  useEffect(() => {
    const syncMode = () => {
      const isLoc = isWorkspaceLocalMode();
      setLocalMode(isLoc);
      if (isLoc) {
        setQaSubView((prev) => (prev === 'api' ? 'grid' : prev));
      }
    };
    syncMode();
    window.addEventListener('flowboard:connection-mode-changed', syncMode);
    window.addEventListener('storage', syncMode);
    return () => {
      window.removeEventListener('flowboard:connection-mode-changed', syncMode);
      window.removeEventListener('storage', syncMode);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isLoc = isWorkspaceLocalMode();
    const key = params.get('project') || (isLoc ? 'local-workspace' : '');
    const rawTab = params.get('tab');
    const tabAliases: Record<string, Panel> = {
      sprints: 'planning',
      devops: 'release',
    };
    const resolvedTab = rawTab ? tabAliases[rawTab] || (rawTab as Panel) : null;
    const validTabs: Panel[] = ['planning', 'qa', 'release', 'security', 'signoff'];
    const timer = window.setTimeout(() => {
      setLocalMode(isLoc);
      setProject(key);
      if (resolvedTab && validTabs.includes(resolvedTab)) {
        setPanel(resolvedTab);
      }
      if (!key) {
        setError(t.errMissingProject);
        setLoading(false);
      } else {
        if (!isLoc && neon) {
          void neon.auth.getSession().then(({ data: sessionData }) => {
            if (sessionData.session?.user) {
              setUserId(sessionData.session.user.id);
              setUserName(sessionData.session.user.email?.split('@')[0] || sessionData.session.user.email || '');
            }
          });
        }
        void refresh(key);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, t.errMissingProject]);

  const changePanel = (next: Panel) => {
    setPanel(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  };

  const copySnippet = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSnippetKey(key);
      window.setTimeout(() => setCopiedSnippetKey((prev) => (prev === key ? '' : prev)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const { peers: livePeers, connected: liveConnected } = useProjectLive({
    projectKey: project,
    activeView: 'operations',
    activeTargetId: panel,
    userName,
    enabled: !localMode && Boolean(project) && isNeonConfigured && Boolean(neon),
    getToken: async () => {
      try {
        return await token();
      } catch {
        return null;
      }
    },
    onBoardRevisionChanged: () => {
      if (project) void refresh(project);
    },
  });

  const activeTeammates = livePeers.filter((peer) => peer.userId !== userId);

  const updateForm = (key: keyof typeof form, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const send = async (body: Record<string, unknown>, method = 'POST') => {
    if (isWorkspaceLocalMode()) {
      const kind = String(body.kind || '');
      const now = getNowIso();
      let payload: Record<string, unknown> = { ok: true };

      await mutateLocalModuleProject(project, (cur, extra) => {
        const nextExtra = { ...extra };
        const cols = Array.isArray(cur.data?.columns) ? cur.data.columns : [];
        const colMap = new Map<string, string>(cols.map((c) => [c.id, c.name || c.id]));
        const cards = Array.isArray(cur.data?.cards) ? cur.data.cards : [];

        if (kind === 'sprint') {
          if (method === 'PATCH') {
            nextExtra.sprints = extra.sprints.map((s) =>
              String(s.id) === String(body.id) ? { ...s, status: body.status } : s
            );
          } else {
            const sprint = {
              id: generateId('spr'),
              name: String(body.name || 'Sprint'),
              goal: String(body.goal || ''),
              start_date: String(body.startDate || ''),
              end_date: String(body.endDate || ''),
              status: 'planned',
              items: [],
              created_at: now,
            };
            nextExtra.sprints = [sprint, ...extra.sprints];
            payload = { sprint };
          }
        } else if (kind === 'sprint_item') {
          const itemKey = String(body.itemKey || '');
          const idx = cards.findIndex((c, i) => `LOC-${i + 1}` === itemKey || c.id === itemKey);
          const matchedCard = idx >= 0 ? cards[idx] : null;
          const itemEntry = {
            id: matchedCard?.id || generateId('si'),
            item_key: itemKey,
            title: matchedCard?.title || itemKey,
            status: matchedCard ? colMap.get(matchedCard.columnId) || matchedCard.columnId : 'planned',
            estimate: Number(matchedCard?.estimatedHours || 1),
          };
          nextExtra.sprints = extra.sprints.map((s) => {
            if (String(s.id) !== String(body.sprintId)) return s;
            const prevItems = Array.isArray(s.items) ? (s.items as Row[]) : [];
            const exists = prevItems.some((it) => String(it.item_key) === itemKey);
            return exists ? s : { ...s, items: [...prevItems, itemEntry] };
          });
        } else if (kind === 'release') {
          if (method === 'PATCH') {
            nextExtra.releases = extra.releases.map((r) =>
              String(r.id) === String(body.id) ? { ...r, status: body.status } : r
            );
          } else {
            const release = {
              id: generateId('rel'),
              version: String(body.version || '1.0.0'),
              title: String(body.title || ''),
              notes: String(body.notes || ''),
              status: 'planned',
              item_count: 0,
              items: [],
              created_at: now,
            };
            nextExtra.releases = [release, ...extra.releases];
            payload = { release };
          }
        } else if (kind === 'release_item') {
          nextExtra.releases = extra.releases.map((r) => {
            if (String(r.id) !== String(body.releaseId)) return r;
            const prevItems = Array.isArray(r.items) ? (r.items as string[]) : [];
            const keyStr = String(body.itemKey || '');
            const nextItems = prevItems.includes(keyStr) ? prevItems : [...prevItems, keyStr];
            return { ...r, items: nextItems, item_count: nextItems.length };
          });
        } else if (kind === 'environment') {
          const env = {
            id: generateId('env'),
            name: String(body.name || 'Local Env'),
            kind: String(body.environmentKind || 'staging'),
            url: String(body.url || ''),
            pipeline_url: String(body.pipelineUrl || ''),
          };
          nextExtra.environments = [...extra.environments, env];
          payload = { environment: env };
        } else if (kind === 'test_plan') {
          const plan = {
            id: generateId('tpl'),
            title: String(body.title || 'Test Plan'),
            description: String(body.description || ''),
            status: 'active',
            created_at: now,
          };
          nextExtra.testPlans = [plan, ...extra.testPlans];
          payload = { plan };
        } else if (kind === 'test_case') {
          if (method === 'PATCH') {
            let updatedCase: Record<string, unknown> | null = null;
            nextExtra.testCases = extra.testCases.map((tc) => {
              if (String(tc.id) !== String(body.id)) return tc;
              const nextRev = Number(tc.test_revision || 1) + 1;
              updatedCase = {
                ...tc,
                title: String(body.scenario || tc.title || ''),
                scenario: String(body.scenario || ''),
                requirement_ref: String(body.requirementRef || ''),
                preconditions: String(body.preconditions || ''),
                test_data: String(body.testData || ''),
                test_environment: String(body.environment || ''),
                steps: Array.isArray(body.steps) ? body.steps : [],
                expected_result: String(body.expectedResult || ''),
                priority: String(body.priority || 'medium'),
                test_type: String(body.testType || 'functional'),
                test_tags: Array.isArray(body.tags) ? body.tags : [],
                test_status: String(body.testStatus || 'ready'),
                test_revision: nextRev,
              };
              return updatedCase;
            });
            payload = { testCase: updatedCase };
          } else {
            const caseNumber = extra.testCases.length + 1;
            const caseKey = `TC-${caseNumber}`;
            const testCase = {
              id: generateId('tc'),
              case_key: caseKey,
              item_key: caseKey,
              title: String(body.scenario || body.title || 'Test Case'),
              scenario: String(body.scenario || body.title || ''),
              requirement_ref: String(body.requirementRef || ''),
              preconditions: String(body.preconditions || ''),
              test_data: String(body.testData || ''),
              test_environment: String(body.environment || ''),
              steps: Array.isArray(body.steps) ? body.steps : [],
              expected_result: String(body.expectedResult || ''),
              priority: String(body.priority || 'medium'),
              test_type: String(body.testType || 'functional'),
              test_tags: Array.isArray(body.tags) ? body.tags : [],
              test_status: 'ready',
              test_revision: 1,
            };
            nextExtra.testCases = [testCase, ...extra.testCases];
            payload = { testCase };
          }
        } else if (kind === 'test_cases_bulk') {
          const rows = Array.isArray(body.cases) ? (body.cases as Array<Record<string, unknown>>) : [];
          const policy = String(body.duplicatePolicy || 'update');
          const working = [...extra.testCases];
          const created: Array<Record<string, unknown>> = [];
          let counter = working.length + 1;
          for (const row of rows) {
            const srcKey = String(row.testId || '').trim();
            const existingIdx = srcKey
              ? working.findIndex((c) => String(c.case_key).toLowerCase() === srcKey.toLowerCase())
              : -1;
            if (existingIdx >= 0 && policy === 'skip') continue;
            const stepsArr =
              typeof row.steps === 'string'
                ? row.steps
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line) => {
                      const parts = line.split('->');
                      return {
                        action: parts[0]?.replace(/^\d+\.\s*/, '').trim() || '',
                        expected: parts[1]?.trim() || '',
                      };
                    })
                : [];
            if (existingIdx >= 0 && policy === 'update') {
              const prev = working[existingIdx];
              const next = {
                ...prev,
                title: String(row.scenario || prev.title || ''),
                scenario: String(row.scenario || ''),
                requirement_ref: String(row.requirementRef || ''),
                preconditions: String(row.preconditions || ''),
                test_data: String(row.testData || ''),
                test_environment: String(row.environment || ''),
                steps: stepsArr,
                expected_result: String(row.expectedResult || ''),
                priority: String(row.priority || 'medium'),
                test_type: String(row.testType || 'functional'),
                test_tags: Array.isArray(row.tags) ? row.tags : [],
                test_status: String(row.testStatus || 'ready'),
                test_revision: Number(prev.test_revision || 1) + 1,
              };
              working[existingIdx] = next;
              created.push(next);
            } else {
              const nextKey =
                srcKey && policy !== 'duplicate' && existingIdx < 0 ? srcKey : `TC-${counter++}`;
              const nextCase = {
                id: generateId('tc'),
                case_key: nextKey,
                item_key: nextKey,
                title: String(row.scenario || 'Imported Case'),
                scenario: String(row.scenario || ''),
                requirement_ref: String(row.requirementRef || ''),
                preconditions: String(row.preconditions || ''),
                test_data: String(row.testData || ''),
                test_environment: String(row.environment || ''),
                steps: stepsArr,
                expected_result: String(row.expectedResult || ''),
                priority: String(row.priority || 'medium'),
                test_type: String(row.testType || 'functional'),
                test_tags: Array.isArray(row.tags) ? row.tags : [],
                test_status: String(row.testStatus || 'ready'),
                test_revision: 1,
              };
              working.unshift(nextCase);
              created.push(nextCase);
            }
          }
          nextExtra.testCases = working;
          payload = { created };
        } else if (kind === 'test_run') {
          const plan = extra.testPlans.find((p) => String(p.id) === String(body.planId));
          const runKey = `RUN-${extra.testRuns.length + 1}`;
          const run = {
            id: generateId('run'),
            run_key: runKey,
            plan_id: String(body.planId || ''),
            plan_title: String(plan?.title || 'Ad-hoc Run'),
            build_version: String(body.buildVersion || ''),
            status: 'in_progress',
            total: 0,
            passed: 0,
            failed: 0,
            blocked: 0,
            created_at: now,
          };
          nextExtra.testRuns = [run, ...extra.testRuns];
          payload = { run };
        } else if (kind === 'test_result') {
          const runIdOrKey = String(body.runId || '');
          const caseKey = String(body.testCaseKey || '');
          const outcome = String(body.result || 'passed');
          const actual = String(body.actualResult || '');
          const matchedCase = extra.testCases.find(
            (tc) =>
              String(tc.case_key) === caseKey ||
              String(tc.item_key) === caseKey ||
              String(tc.id) === caseKey
          );
          const matchedRun = extra.testRuns.find(
            (r) => String(r.run_key) === runIdOrKey || String(r.id) === runIdOrKey
          );
          const runKey = String(matchedRun?.run_key || runIdOrKey);
          const runId = String(matchedRun?.id || runIdOrKey);
          const caseId = String(matchedCase?.id || caseKey);

          const filtered = extra.testResults.filter(
            (res) => !(String(res.run_key) === runKey && String(res.test_case_item_id) === caseId)
          );
          const entry = {
            id: generateId('tr'),
            run_id: runId,
            run_key: runKey,
            test_case_item_id: caseId,
            case_key: String(matchedCase?.case_key || caseKey),
            item_key: String(matchedCase?.item_key || caseKey),
            result: outcome,
            actual_result: actual,
            executed_at: now,
          };
          nextExtra.testResults = [entry, ...filtered];
          const runResults = nextExtra.testResults.filter((r) => String(r.run_key) === runKey);
          const passed = runResults.filter((r) => r.result === 'passed').length;
          const failed = runResults.filter((r) => r.result === 'failed').length;
          const blocked = runResults.filter((r) => r.result === 'blocked').length;
          nextExtra.testRuns = extra.testRuns.map((r) =>
            String(r.run_key) === runKey || String(r.id) === runId
              ? { ...r, total: runResults.length, passed, failed, blocked }
              : r
          );
        } else if (kind === 'finding') {
          if (method === 'PATCH') {
            nextExtra.findings = extra.findings.map((f) =>
              String(f.item_key) === String(body.itemKey)
                ? {
                    ...f,
                    cvss_score: body.cvssScore ? Number(body.cvssScore) : f.cvss_score,
                    owasp_category: body.owaspCategory || f.owasp_category,
                    cwe_id: body.cweId || f.cwe_id,
                    remediation_due_at: body.remediationDueAt || f.remediation_due_at,
                    accepted_risk: Boolean(body.acceptedRisk),
                    accepted_risk_reason: body.acceptedRiskReason || f.accepted_risk_reason,
                    remediation_evidence: body.remediationEvidence || f.remediation_evidence,
                  }
                : f
            );
          } else {
            const finding = {
              id: generateId('sec'),
              item_key: `SEC-${extra.findings.length + 1}`,
              title: String(body.title || 'Security Finding'),
              description: String(body.description || ''),
              cvss_score: null,
              owasp_category: '',
              cwe_id: '',
              accepted_risk: false,
              remediation_due_at: '',
              created_at: now,
            };
            nextExtra.findings = [finding, ...extra.findings];
            payload = { finding };
          }
        } else if (kind === 'incident') {
          if (method === 'PATCH') {
            nextExtra.incidents = extra.incidents.map((inc) => {
              if (
                String(inc.item_key) !== String(body.itemKey) &&
                String(inc.id) !== String(body.id)
              ) {
                return inc;
              }
              const prevTimeline = Array.isArray(inc.incident_timeline)
                ? (inc.incident_timeline as Array<{ at: string; message: string }>)
                : [];
              const nextTimeline = body.timelineEntry
                ? [...prevTimeline, { at: now, message: String(body.timelineEntry) }]
                : prevTimeline;
              const resolved = Boolean(body.resolve);
              return {
                ...inc,
                incident_severity: String(body.severity || inc.incident_severity || 'medium'),
                status: resolved ? 'resolved' : inc.status,
                incident_resolved_at: resolved ? now : inc.incident_resolved_at,
                incident_timeline: nextTimeline,
              };
            });
          } else {
            const incident = {
              id: generateId('inc'),
              item_key: `INC-${extra.incidents.length + 1}`,
              title: String(body.title || 'Incident'),
              description: String(body.description || ''),
              incident_severity: 'medium',
              status: 'investigating',
              incident_started_at: now,
              incident_resolved_at: null,
              incident_timeline: [{ at: now, message: 'Insiden dicatat (Lokal).' }],
            };
            nextExtra.incidents = [incident, ...extra.incidents];
            payload = { incident };
          }
        } else if (kind === 'run_sla_check') {
          const today = now.slice(0, 10);
          const overdueCount = cards.filter(
            (c) =>
              c.dueDate &&
              c.dueDate < today &&
              !/done|selesai|complete/i.test(colMap.get(c.columnId) || '')
          ).length;
          payload = { overdueCount };
        }

        return { extra: nextExtra };
      });
      return payload;
    }

    const response = await fetch('/api/operations', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ project, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || t.errSave);
    return result;
  };

  const submit = (action: () => Promise<void>) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await action();
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const createSprint = submit(async () => {
    await send({
      kind: 'sprint',
      name: form.sprintName,
      goal: form.sprintGoal,
      startDate: form.sprintStart,
      endDate: form.sprintEnd,
    });
    setNotice(t.noticeSprintCreated);
    setForm((previous) => ({ ...previous, sprintName: '', sprintGoal: '' }));
  });

  const createRelease = submit(async () => {
    const result = await send({
      kind: 'release',
      version: form.releaseVersion,
      title: form.releaseTitle,
      notes: form.releaseNotes,
    });
    setNotice(result.notice || t.noticeReleaseCreated);
    setForm((previous) => ({ ...previous, releaseVersion: '', releaseTitle: '', releaseNotes: '' }));
  });

  const createEnvironment = submit(async () => {
    await send({
      kind: 'environment',
      name: form.environmentName,
      environmentKind: form.environmentKind,
      url: form.environmentUrl,
      pipelineUrl: form.pipelineUrl,
    });
    setNotice(t.noticeEnvCreated);
    setForm((previous) => ({
      ...previous,
      environmentName: '',
      environmentUrl: '',
      pipelineUrl: '',
    }));
  });

  const createTestPlan = submit(async () => {
    await send({
      kind: 'test_plan',
      title: form.testPlanTitle,
      description: form.testPlanDescription,
    });
    setNotice(t.noticePlanCreated);
    setForm((previous) => ({ ...previous, testPlanTitle: '', testPlanDescription: '' }));
  });

  const startTestRun = submit(async () => {
    const result = await send({
      kind: 'test_run',
      planId: form.testPlanId,
      buildVersion: form.buildVersion,
    });
    const runKey = result.run.run_key || result.run.id;
    setForm((previous) => ({ ...previous, runId: runKey }));
    setNotice(`${t.noticeRunStarted} ${runKey}`);
  });

  const saveTestResult = submit(async () => {
    await send({
      kind: 'test_result',
      runId: form.runId,
      testCaseKey: form.testCaseKey,
      result: form.testOutcome,
      actualResult: form.actualResult,
    });
    setNotice(t.noticeResultSaved);
  });

  const addSprintItem = submit(async () => {
    await send({
      kind: 'sprint_item',
      sprintId: form.sprintId || String(data.sprints[0]?.id || ''),
      itemKey: form.sprintItemKey,
    });
    setNotice(t.noticeSprintItem);
    setForm((previous) => ({ ...previous, sprintItemKey: '' }));
  });

  const addReleaseItem = submit(async () => {
    await send({
      kind: 'release_item',
      releaseId: form.releaseId || String(data.releases[0]?.id || ''),
      itemKey: form.releaseItemKey,
    });
    setNotice(t.noticeReleaseItem);
    setForm((previous) => ({ ...previous, releaseItemKey: '' }));
  });

  const createFinding = submit(async () => {
    await send({
      kind: 'finding',
      title: form.findingTitle,
      description: form.findingDescription,
    });
    setNotice(t.noticeFindingCreated);
    setForm((previous) => ({ ...previous, findingTitle: '', findingDescription: '' }));
  });

  const updateFinding = submit(async () => {
    await send(
      {
        kind: 'finding',
        itemKey: form.findingKey,
        cvssScore: form.cvssScore,
        owaspCategory: form.owaspCategory,
        cweId: form.cweId,
        remediationDueAt: form.remediationDueAt,
        acceptedRisk,
        acceptedRiskReason: form.acceptedRiskReason,
        remediationEvidence: form.remediationEvidence,
      },
      'PATCH'
    );
    setNotice(t.noticeFindingUpdated);
  });

  const createIncident = submit(async () => {
    const result = await send({
      kind: 'incident',
      title: form.incidentTitle,
      description: form.incidentDescription,
    });
    setNotice(`${t.noticeIncidentCreated} ${result.incident.item_key}.`);
    setForm((previous) => ({
      ...previous,
      incidentTitle: '',
      incidentDescription: '',
      incidentKey: result.incident.item_key,
    }));
  });

  const updateIncident = submit(async () => {
    await send(
      {
        kind: 'incident',
        id: form.incidentKey,
        itemKey: form.incidentKey,
        timelineEntry: form.incidentUpdate,
        severity: form.incidentSeverity,
        resolve: resolveIncident,
      },
      'PATCH'
    );
    setNotice(t.noticeIncidentUpdated);
    setForm((previous) => ({ ...previous, incidentUpdate: '' }));
  });

  const transition = async (kind: 'sprint' | 'release', row: Row, status: string) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await send({ kind, id: row.id, status }, 'PATCH');
      setNotice(result.notice || t.noticeStatusUpdated);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const runSlaScan = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await send({ kind: 'run_sla_check' }, 'POST');
      const count = Number(result.overdueCount || 0);
      setNotice(
        lang === 'id'
          ? `Pemindaian SLA & snapshot selesai (${count} kartu melewati tenggat).`
          : `SLA scan & sprint snapshot saved (${count} overdue card(s)).`
      );
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const handleSignoffSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (isWorkspaceLocalMode()) {
        const entry = {
          id: generateId('sign'),
          target_type: signoffForm.targetType,
          target_id: `${signoffForm.targetType}-${Date.now()}`,
          target_label: signoffForm.targetLabel,
          decision: signoffForm.decision,
          comment: signoffForm.comment,
          signed_by_email: userName || 'Local Stakeholder',
          created_at: getNowIso(),
        };
        await mutateLocalModuleProject(project, (_cur, extra) => ({
          extra: {
            ...extra,
            signoffs: [entry, ...extra.signoffs],
          },
        }));
        setNotice(lang === 'id' ? 'Keputusan sign-off tercatat.' : 'Sign-off decision recorded.');
        setSignoffForm((prev) => ({ ...prev, comment: '' }));
        await refresh(project);
        return;
      }
      const res = await fetch('/api/signoffs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({
          project,
          targetType: signoffForm.targetType,
          targetId: `${signoffForm.targetType}-${Date.now()}`,
          targetLabel: signoffForm.targetLabel,
          decision: signoffForm.decision,
          comment: signoffForm.comment,
        }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || t.errSave);
      setNotice(lang === 'id' ? 'Keputusan sign-off tercatat.' : 'Sign-off decision recorded.');
      setSignoffForm((prev) => ({ ...prev, comment: '' }));
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const quickExecuteTestCase = async (
    runIdOrKey: string,
    caseKey: string,
    outcome: 'passed' | 'failed' | 'blocked' | 'skipped',
    actualNote: string
  ) => {
    if (!runIdOrKey) {
      setError(lang === 'id' ? 'Pilih atau mulai Test Run terlebih dahulu.' : 'Select or start a Test Run first.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await send({
        kind: 'test_result',
        runId: runIdOrKey,
        testCaseKey: caseKey,
        result: outcome,
        actualResult: actualNote,
      });
      setNotice(`${caseKey}: ${outcome.toUpperCase()}`);
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const openEscalateBugModal = (tc: Row, actualNote: string) => {
    const ref = String(tc.requirement_ref || '').toLowerCase();
    const matchedCard =
      data.boardCards.find(
        (c) =>
          (ref && (c.title.toLowerCase().includes(ref) || c.epic.toLowerCase().includes(ref))) ||
          c.title.toLowerCase().includes(String(tc.title || '').toLowerCase().slice(0, 12))
      ) || data.boardCards[0];
    const stepsText = Array.isArray(tc.steps)
      ? (tc.steps as Array<{ action?: string; expected?: string }>)
          .map((s, idx) => `${idx + 1}. ${s.action || ''}${s.expected ? ` -> ${s.expected}` : ''}`)
          .join('\n')
      : '';
    const caseCode = String(tc.case_key || tc.item_key || 'TC');
    setBugModal({
      open: true,
      cardId: matchedCard?.id || '',
      title: `[QA Fail ${caseCode}] ${String(tc.title || 'Failed Test Case')}`,
      severity: 'high',
      reproductionSteps: stepsText || `Jalankan skenario uji ${caseCode}`,
      expectedResult: String(tc.expected_result || ''),
      actualResult: actualNote || 'Pengujian gagal saat eksekusi Test Run.',
      description: `Dieskalasi otomatis dari hasil gagal Test Case ${caseCode}.`,
    });
  };

  const submitBugEscalation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!bugModal.cardId) {
      setError(lang === 'id' ? 'Pilih kartu board tujuan untuk mengaitkan bug ini.' : 'Select a target board card for this bug.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (isWorkspaceLocalMode()) {
        const now = getNowIso();
        await mutateLocalModuleProject(project, (cur, extra) => {
          const bugReport = {
            id: generateId('bug'),
            cardId: bugModal.cardId,
            title: bugModal.title,
            severity: bugModal.severity,
            reproductionSteps: bugModal.reproductionSteps,
            expectedResult: bugModal.expectedResult,
            actualResult: bugModal.actualResult,
            description: bugModal.description,
            status: 'open',
            created_at: now,
          };
          const updatedCards = (cur.data.cards || []).map((c) =>
            c.id === bugModal.cardId
              ? {
                  ...c,
                  workType: 'bug' as const,
                  priority:
                    bugModal.severity === 'critical'
                      ? ('urgent' as const)
                      : bugModal.severity === 'high'
                        ? ('high' as const)
                        : c.priority,
                  description: `${c.description ? `${c.description}\n\n` : ''}--- Bug QA ---\n${bugModal.title}\nExpected: ${bugModal.expectedResult}\nActual: ${bugModal.actualResult}`,
                  updatedAt: now,
                }
              : c
          );
          return {
            project: { ...cur, data: { ...cur.data, cards: updatedCards } },
            extra: { ...extra, bugReports: [bugReport, ...extra.bugReports] },
          };
        });
        setBugModal((prev) => ({ ...prev, open: false }));
        setNotice(lang === 'id' ? 'Bug berhasil dibuat dari test case gagal.' : 'Bug escalated from failed test case.');
        await refresh(project);
        return;
      }
      const fd = new FormData();
      fd.append('project', project);
      fd.append('cardId', bugModal.cardId);
      fd.append('title', bugModal.title);
      fd.append('severity', bugModal.severity);
      fd.append('reproductionSteps', bugModal.reproductionSteps);
      fd.append('expectedResult', bugModal.expectedResult);
      fd.append('actualResult', bugModal.actualResult);
      fd.append('description', bugModal.description);
      const res = await fetch('/api/item-bugs', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await token()}` },
        body: fd,
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || t.errSave);
      setBugModal((prev) => ({ ...prev, open: false }));
      setNotice(lang === 'id' ? 'Bug berhasil dibuat dari test case gagal.' : 'Bug escalated from failed test case.');
      await refresh(project);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errSave);
    } finally {
      setSaving(false);
    }
  };

  const buildMarkdownReport = () => {
    const activeSprint = data.sprints.find((s) => s.status === 'active') || data.sprints[0];
    const activeProg = activeSprint ? sprintProgress(activeSprint) : null;
    const latestRun = data.testRuns[0];
    const lines = [
      `# FlowBoard Executive Summary — ${project}`,
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      '',
      '## 1. Sprint & Delivery',
      activeSprint
        ? `- Active/Latest Sprint: **${String(activeSprint.name)}** (${String(activeSprint.status)}) — ${activeProg?.percent ?? 0}% complete (${activeProg?.completed ?? 0}/${activeProg?.count ?? 0} items)`
        : '- No sprint created yet.',
      `- Total Board Cards: ${data.boardCards.length}`,
      `- Traceability Links: ${data.traceability.length}`,
      '',
      '## 2. Quality Assurance & Bugs',
      `- Total Test Cases: ${data.testCases.length}`,
      `- Total Test Runs: ${data.testRuns.length} (Overall Pass Rate: ${kpis.passRate}%)`,
      latestRun
        ? `- Latest Run (${String(latestRun.run_key || latestRun.id)}): ${Number(latestRun.passed || 0)} passed / ${Number(latestRun.failed || 0)} failed / ${Number(latestRun.blocked || 0)} blocked`
        : '- No test runs yet.',
      `- Open Critical/High Bugs: ${data.openCriticalBugs}`,
      '',
      '## 3. Releases & Security',
      `- Releases Planned/Shipped: ${data.releases.length} (${kpis.releasedCount} released)`,
      `- Security Findings: ${data.findings.length}`,
      `- Active Incidents: ${data.incidents.filter((i) => i.status !== 'resolved').length}`,
      '',
    ];
    return lines.join('\n');
  };

  const downloadReportMd = () => {
    const md = buildMarkdownReport();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowboard-report-${project || 'project'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeSprints = data.sprints.filter((s) => s.status === 'active').length;
  const releasedCount = data.releases.filter((r) => r.status === 'released').length;
  const totalRunItems = data.testRuns.reduce((sum, run) => sum + Number(run.total || 0), 0);
  const totalRunPassed = data.testRuns.reduce((sum, run) => sum + Number(run.passed || 0), 0);
  const passRate = totalRunItems > 0 ? Math.round((totalRunPassed / totalRunItems) * 100) : 0;
  const kpis = { activeSprints, releasedCount, passRate };

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    props: { required?: boolean; type?: string; placeholder?: string; maxLength?: number } = {}
  ) => (
    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
      {label}
      <input
        required={props.required}
        type={props.type || 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={props.placeholder}
        maxLength={props.maxLength || 500}
        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    </label>
  );

  const area = (label: string, value: string, onChange: (value: string) => void, rows = 3) => (
    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    </label>
  );

  const card = (title: string, children: React.ReactNode) => (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
      {children}
    </section>
  );

  const submitButton = (title: string) => (
    <button
      type="submit"
      disabled={saving}
      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-indigo-700 disabled:opacity-50"
    >
      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
      <span>{title}</span>
    </button>
  );

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection="operations"
        project={project}
        projectName={projectName || undefined}
        lang={lang}
        onChangeLang={setLang}
        rightExtra={
          activeTeammates.length > 0 ? (
            <span
              title={activeTeammates.map((p) => `${p.userName || 'Rekan'} (${p.activeView})`).join(', ')}
              className="hidden items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${liveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              <Users className="h-3 w-3" />
              <span>{activeTeammates.length + 1} online</span>
            </span>
          ) : null
        }
      />

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {t.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data.permissions.sprintManage && (
              <button
                type="button"
                onClick={() => void runSlaScan()}
                disabled={saving || loading || !project}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
              >
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                <span>{lang === 'id' ? 'Pindai SLA & Snapshot' : 'Run SLA Scan & Snapshot'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              disabled={loading || !project}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
            >
              <Printer className="h-3.5 w-3.5 text-indigo-500" />
              <span>{lang === 'id' ? 'Laporan Eksekutif' : 'Executive Report'}</span>
            </button>
            <button
              type="button"
              onClick={() => void refresh(project)}
              disabled={loading || !project}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t.refresh}</span>
            </button>
          </div>
        </div>

        {/* Role-oriented Workspace Tabs */}
        <nav
          aria-label="Workspace modules"
          className="mt-6 flex flex-wrap gap-2"
        >
          {([
            ['planning', t.tabPlanning, Layers],
            ['qa', t.tabQa, ClipboardCheck],
            ['release', t.tabRelease, Rocket],
            ['security', t.tabSecurity, ShieldAlert],
            ['signoff', lang === 'id' ? 'Portal UAT & Sign-Off · Client' : 'UAT & Sign-Off Portal · Client', FileCheck2],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => changePanel(id)}
              aria-current={panel === id ? 'page' : undefined}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                panel === id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Contextual 4-KPI Summary Strip */}
        {!loading && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(panel === 'planning'
              ? [
                  { label: t.kpiSprints, value: data.sprints.length, Icon: Layers },
                  { label: t.kpiActiveSprints, value: kpis.activeSprints, Icon: Activity },
                  { label: t.kpiTraces, value: data.traceability.length, Icon: ArrowRight },
                  { label: t.kpiReleases, value: data.releases.length, Icon: Rocket },
                ]
              : panel === 'qa'
              ? [
                  { label: t.kpiCases, value: data.testCases.length, Icon: ClipboardCheck },
                  { label: t.kpiPlans, value: data.testPlans.length, Icon: Layers },
                  { label: t.kpiRuns, value: data.testRuns.length, Icon: Activity },
                  { label: t.kpiPassRate, value: `${kpis.passRate}%`, Icon: CheckCircle2 },
                ]
              : panel === 'release'
              ? [
                  { label: t.kpiReleases, value: data.releases.length, Icon: Rocket },
                  { label: t.kpiReleased, value: kpis.releasedCount, Icon: CheckCircle2 },
                  { label: t.kpiEnvs, value: data.environments.length, Icon: Layers },
                  { label: lang === 'id' ? 'Bug Kritis Terbuka' : 'Open Critical Bugs', value: data.openCriticalBugs, Icon: AlertTriangle },
                ]
              : panel === 'signoff'
              ? [
                  { label: lang === 'id' ? 'Progres Proyek' : 'Project Completion', value: `${signoffSummary.completionRate}%`, Icon: CheckCircle2 },
                  { label: lang === 'id' ? 'Kartu Selesai' : 'Done Cards', value: `${signoffSummary.doneCards}/${signoffSummary.totalCards}`, Icon: Layers },
                  { label: lang === 'id' ? 'Total Sign-Off' : 'Total Sign-Offs', value: signoffs.length, Icon: FileCheck2 },
                  { label: t.kpiReleased, value: kpis.releasedCount, Icon: Rocket },
                ]
              : [
                  { label: t.kpiFindings, value: data.findings.length, Icon: ShieldAlert },
                  { label: t.kpiIncidents, value: data.incidents.length, Icon: Activity },
                  { label: t.kpiEnvs, value: data.environments.length, Icon: Layers },
                  { label: t.kpiReleases, value: data.releases.length, Icon: Rocket },
                ]
            ).map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#111827]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8F9FB] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold leading-none tabular-nums text-slate-900 dark:text-white">
                    {value}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{label}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {notice}
          </p>
        )}

        {loading ? (
          <div className="grid min-h-64 place-items-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {panel === 'planning' && (
              <>
                <div className="lg:col-span-2">
                  <SprintCharts
                    snapshots={data.sprintSnapshots || []}
                    boardCards={data.boardCards}
                    lang={lang}
                  />
                </div>

                {card(
                  t.sprintsList,
                  data.sprints.length ? (
                    <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                      {data.sprints.map((sprint) => {
                        const progress = sprintProgress(sprint);
                        return (
                          <li key={String(sprint.id)} className="py-3.5 first:pt-1 last:pb-0">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {String(sprint.name)}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {String(sprint.start_date || t.noSchedule)} –{' '}
                                  {String(sprint.end_date || t.noSchedule)} · {progress.count}{' '}
                                  {t.itemsSuffix} · {String(sprint.status)}
                                </p>
                                {sprint.goal ? (
                                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                                    {String(sprint.goal)}
                                  </p>
                                ) : null}
                              </div>
                              {data.permissions.sprintManage &&
                                sprint.status !== 'completed' &&
                                sprint.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() =>
                                      void transition(
                                        'sprint',
                                        sprint,
                                        sprint.status === 'active' ? 'completed' : 'active'
                                      )
                                    }
                                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 whitespace-nowrap hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                  >
                                    {sprint.status === 'active' ? t.btnComplete : t.btnStart}
                                  </button>
                                )}
                            </div>
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span>
                                  {t.progressLabel} ({progress.completed}/{progress.count}{' '}
                                  {t.completedSuffix}
                                  {progress.estimated ? ` · ${progress.estimated} ${t.pointsSuffix}` : ''})
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                                  {progress.percent}%
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-indigo-600 transition-all"
                                  style={{ width: `${progress.percent}%` }}
                                />
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noSprints}</p>
                  )
                )}

                {card(
                  t.traceTitle,
                  data.traceability.length ? (
                    <ul className="mt-3 space-y-2.5">
                      {data.traceability.map((link, index) => (
                        <li
                          key={`${String(link.source_key)}-${String(link.target_key)}-${index}`}
                          className="grid items-center gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 sm:grid-cols-[1fr_auto_1fr] dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#111827]">
                            <p className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              {String(link.source_key)}
                            </p>
                            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {String(link.source_title)}
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-1 px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                            <span>{String(link.link_type).replaceAll('_', ' ')}</span>
                          </div>
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#111827]">
                            <p className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              {String(link.target_key)}
                            </p>
                            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {String(link.target_title)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noTrace}</p>
                  )
                )}

                {data.permissions.sprintManage && (
                  <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFormPanel('createSprint', data.sprints.length === 0)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isFormPanelOpen('createSprint', data.sprints.length === 0)
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t.createSprint}</span>
                    </button>
                    {data.sprints.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('addSprintItem', false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('addSprintItem', false)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.addSprintItem}</span>
                      </button>
                    )}
                  </div>
                )}

                {data.permissions.sprintManage &&
                  isFormPanelOpen('createSprint', data.sprints.length === 0) &&
                  card(
                    t.createSprint,
                    <form onSubmit={createSprint} className="mt-4 space-y-3">
                      {field(t.sprintName, form.sprintName, (v) => updateForm('sprintName', v), {
                        required: true,
                      })}
                      {area(t.sprintGoal, form.sprintGoal, (v) => updateForm('sprintGoal', v), 2)}
                      <div className="grid gap-3 sm:grid-cols-2">
                        {field(t.startDate, form.sprintStart, (v) => updateForm('sprintStart', v), {
                          type: 'date',
                        })}
                        {field(t.endDate, form.sprintEnd, (v) => updateForm('sprintEnd', v), {
                          type: 'date',
                        })}
                      </div>
                      {submitButton(t.createSprintBtn)}
                    </form>
                  )}

                {data.permissions.sprintManage &&
                  data.sprints.length > 0 &&
                  isFormPanelOpen('addSprintItem', false) &&
                  card(
                    t.addSprintItem,
                    <form onSubmit={addSprintItem} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.sprintSelect}
                        <select
                          required
                          value={form.sprintId || String(data.sprints[0]?.id || '')}
                          onChange={(event) => updateForm('sprintId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {data.sprints.map((sprint) => (
                            <option key={String(sprint.id)} value={String(sprint.id)}>
                              {String(sprint.name)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {data.projectItems.length > 0 ? (
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.itemKey}
                          <select
                            required
                            value={form.sprintItemKey}
                            onChange={(event) => updateForm('sprintItemKey', event.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">-- {lang === 'id' ? 'Pilih item' : 'Select item'} --</option>
                            {data.projectItems.map((item) => (
                              <option key={item.id} value={item.item_key}>
                                {item.item_key} · {item.title} ({item.status})
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        field(t.itemKey, form.sprintItemKey, (v) => updateForm('sprintItemKey', v), {
                          required: true,
                          placeholder: 'FB-123',
                        })
                      )}
                      {submitButton(t.addBtn)}
                    </form>
                  )}

                {/* PM/PO Analytics: Sprint Velocity & Team Workload */}
                {card(
                  lang === 'id' ? 'Grafik Velocity Sprint & Beban Tim' : 'Sprint Velocity & Team Capacity',
                  <div className="mt-4 grid gap-6 md:grid-cols-2">
                    <div>
                      <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <BarChart3 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {lang === 'id' ? 'Komitmen vs Selesai per Sprint' : 'Planned vs Completed per Sprint'}
                      </p>
                      {data.sprints.length === 0 ? (
                        <p className="text-xs text-slate-400">{t.noSprints}</p>
                      ) : (
                        <div className="space-y-2.5">
                          {data.sprints.slice(0, 6).map((sprint) => {
                            const prog = sprintProgress(sprint);
                            return (
                              <div key={String(sprint.id)} className="rounded-lg border border-slate-100 bg-[#F8F9FB] p-2.5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-slate-800 truncate dark:text-slate-100">{String(sprint.name)}</span>
                                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                    {prog.completed}/{prog.count} {t.itemsSuffix} ({prog.percent}%)
                                  </span>
                                </div>
                                <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <div className="bg-indigo-600 transition-all" style={{ width: `${prog.percent}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <UsersRound className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {lang === 'id' ? 'Distribusi Beban Kerja Anggota' : 'Team Workload Distribution'}
                      </p>
                      {data.boardCards.length === 0 ? (
                        <p className="text-xs text-slate-400">{lang === 'id' ? 'Belum ada kartu di board.' : 'No board cards yet.'}</p>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(
                            data.boardCards.reduce<Record<string, { total: number; done: number; hours: number }>>((acc, c) => {
                              const k = c.assigneeName || 'Unassigned';
                              if (!acc[k]) acc[k] = { total: 0, done: 0, hours: 0 };
                              acc[k].total += 1;
                              if (/done|selesai|complete/i.test(c.columnName)) acc[k].done += 1;
                              acc[k].hours += c.estimatedHours || 0;
                              return acc;
                            }, {})
                          )
                            .slice(0, 8)
                            .map(([person, stat]) => {
                              const activeCount = stat.total - stat.done;
                              return (
                                <div key={person} className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                                  <span className="font-medium text-slate-800 truncate dark:text-slate-200">{person}</span>
                                  <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                                    {activeCount} {lang === 'id' ? 'aktif' : 'active'} · {stat.done} {lang === 'id' ? 'selesai' : 'done'}
                                    {stat.hours > 0 ? ` · ${stat.hours}h` : ''}
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Roadmap / Gantt Timeline View */}
                <div className="lg:col-span-2">
                  {card(
                    lang === 'id' ? 'Roadmap & Linimasa Gantt Item (Dependencies)' : 'Roadmap & Gantt Timeline (with Dependencies)',
                    data.boardCards.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Tambahkan kartu di Papan Kanban untuk melihat linimasa jadwal.' : 'Add cards on the Kanban board to visualize roadmap timelines.'}
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <div className="min-w-[640px] space-y-2">
                          {data.boardCards.slice(0, 15).map((item) => {
                            const start = item.startDate || item.createdAt?.slice(0, 10) || '—';
                            const end = item.dueDate || '—';
                            const isDone = /done|selesai|complete/i.test(item.columnName);
                            const spanDays =
                              item.startDate && item.dueDate
                                ? Math.max(1, Math.ceil((Date.parse(item.dueDate) - Date.parse(item.startDate)) / 86400000))
                                : 5;
                            const widthPct = Math.min(100, Math.max(14, spanDays * 4));
                            return (
                              <div key={item.id} className="grid grid-cols-[240px_1fr_140px] items-center gap-3 rounded-lg border border-slate-100 bg-[#F8F9FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900 dark:text-white">{item.title}</p>
                                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                    {item.epic || 'General'} · {item.assigneeName}
                                    {item.blockedBy.length > 0 ? ` · Blocked by: ${item.blockedBy.join(', ')}` : ''}
                                  </p>
                                </div>
                                <div className="relative h-5 rounded-full bg-slate-200/70 p-0.5 dark:bg-slate-800">
                                  <div
                                    className={`flex h-full items-center rounded-full px-2 text-[10px] font-semibold text-white ${
                                      isDone ? 'bg-emerald-600' : item.blockedBy.length > 0 ? 'bg-amber-500' : 'bg-indigo-600'
                                    }`}
                                    style={{ width: `${widthPct}%` }}
                                  >
                                    <span className="truncate">{item.columnName}</span>
                                  </div>
                                </div>
                                <div className="flex items-center justify-end gap-1 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                  <CalendarRange className="h-3 w-3 shrink-0" />
                                  <span>{start} → {end}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )
                  )}
                </div>
              </>
            )}

                {panel === 'qa' && (
              <>
                {/* QA Studio Sub-Navigation */}
                <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] p-1 dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setQaSubView('grid')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        qaSubView === 'grid' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? 'Test Case Grid & Test Run' : 'Test Case Grid & Runs'}</span>
                    </button>
                    {!localMode && (
                      <button
                        type="button"
                        onClick={() => setQaSubView('api')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          qaSubView === 'api' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        <Terminal className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'API Testing Studio' : 'API Testing Studio'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setQaSubView('coverage')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        qaSubView === 'coverage' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? 'Matriks Cakupan Uji' : 'Requirement Coverage Matrix'}</span>
                    </button>
                  </div>
                </div>

                {qaSubView === 'api' && !localMode ? (
                  <div className="lg:col-span-2">
                    <QaApiTester
                      project={project}
                      token={async () => (await token()) || ''}
                      lang={lang}
                    />
                  </div>
                ) : qaSubView === 'coverage' ? (
                  <div className="lg:col-span-2">
                    {card(
                      lang === 'id' ? 'Matriks Cakupan Requirement → Test Case' : 'Requirement → Test Case Coverage Matrix',
                      (() => {
                        const coveredRefs = new Set(
                          data.testCases.map((tc) => String(tc.requirement_ref || '').toLowerCase()).filter(Boolean)
                        );
                        const linkedTargets = new Set(
                          data.traceability.map((l) => String(l.source_key || '').toLowerCase())
                        );
                        const totalItems = data.boardCards.length;
                        const coveredItems = data.boardCards.filter(
                          (c) =>
                            coveredRefs.has(c.title.toLowerCase()) ||
                            coveredRefs.has(c.epic.toLowerCase()) ||
                            linkedTargets.has(c.id.toLowerCase())
                        );
                        const covPct = totalItems > 0 ? Math.round((coveredItems.length / totalItems) * 100) : 0;
                        return (
                          <div className="mt-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900">
                              <div>
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  {lang === 'id' ? 'Persentase Task/Story Tercakup Test Case' : 'Board Items Covered by Test Cases'}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  {lang === 'id'
                                    ? 'Cocokkan kolom Requirement Ref pada Test Case dengan Epic atau judul task.'
                                    : 'Match Test Case Requirement Ref with your board Epic or task title.'}
                                </p>
                              </div>
                              <span className="font-display text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-400">{covPct}%</span>
                            </div>

                            {totalItems === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'id' ? 'Belum ada task di papan.' : 'No board tasks yet.'}</p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full min-w-[560px] text-left text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                      <th className="py-2 pr-3 font-semibold">Epic / Modul</th>
                                      <th className="py-2 pr-3 font-semibold">Task / Story</th>
                                      <th className="py-2 pr-3 font-semibold">Status</th>
                                      <th className="py-2 font-semibold">QA Coverage</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {data.boardCards.map((c) => {
                                      const matchingCases = data.testCases.filter((tc) => {
                                        const ref = String(tc.requirement_ref || '').toLowerCase();
                                        return ref && (c.title.toLowerCase().includes(ref) || c.epic.toLowerCase().includes(ref) || ref === c.title.toLowerCase());
                                      });
                                      return (
                                        <tr key={c.id}>
                                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.epic || 'General'}</td>
                                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">{c.title}</td>
                                          <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{c.columnName}</td>
                                          <td className="py-2">
                                            {matchingCases.length > 0 ? (
                                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                                <CheckCircle2 className="h-3 w-3" /> {matchingCases.length} test case
                                              </span>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                                <AlertTriangle className="h-3 w-3" /> {lang === 'id' ? 'Belum ada test case' : 'Uncovered'}
                                              </span>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </div>
                ) : (
                  <>
                <div className="lg:col-span-2">
                  <QaCaseGrid
                    key={data.testCases
                      .map((c) => `${String(c.id)}:${String(c.test_revision || 1)}`)
                      .join(',')}
                    project={project}
                    token={async () => (localMode ? '' : (await token()) || '')}
                    initialCases={data.testCases as unknown as QaCase[]}
                    canManage={data.permissions.qaManage}
                    onRefresh={() => refresh(project)}
                    onLocalAction={localMode ? (body, method) => send(body, method) : undefined}
                  />
                </div>

                {/* Interactive Test Run Execution Matrix + Bug Escalation */}
                {data.testRuns.length > 0 && data.testCases.length > 0 && (() => {
                  const activeRunKey = form.runId || String(data.testRuns[0]?.run_key || data.testRuns[0]?.id || '');
                  const runResultsByCaseId = new Map(
                    data.testResults
                      .filter((r) => r.run_key === activeRunKey || r.run_id === activeRunKey)
                      .map((r) => [r.test_case_item_id, r])
                  );
                  return (
                    <div className="lg:col-span-2">
                      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              {lang === 'id' ? 'Matriks Eksekusi Test Run (1-Klik Pass/Fail & Eskalasi Bug)' : 'Interactive Test Run Execution Matrix'}
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {lang === 'id'
                                ? 'Pilih Test Run aktif, tandai hasil setiap skenario langsung per baris, atau buat Bug ke papan Kanban jika gagal.'
                                : 'Pick an active run, mark each scenario Pass/Fail inline, or escalate failures directly to a board bug.'}
                            </p>
                          </div>
                          <select
                            value={activeRunKey}
                            onChange={(e) => updateForm('runId', e.target.value)}
                            className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {data.testRuns.map((run) => (
                              <option key={String(run.id)} value={String(run.run_key || run.id)}>
                                {String(run.run_key || run.id)} · {String(run.plan_title)} ({String(run.build_version || t.noVersion)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="mt-4 overflow-x-auto">
                          <table className="w-full min-w-[760px] text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <th className="py-2 pr-3 font-semibold">Case</th>
                                <th className="py-2 pr-3 font-semibold">Scenario</th>
                                <th className="py-2 pr-3 font-semibold">Status in {activeRunKey}</th>
                                <th className="py-2 pr-3 font-semibold">Actual Result / Log</th>
                                <th className="py-2 text-right font-semibold">Quick Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {data.testCases.map((tc) => {
                                const caseId = String(tc.id || '');
                                const caseKey = String(tc.case_key || tc.item_key || caseId);
                                const existing = runResultsByCaseId.get(caseId);
                                const noteVal = rowActualNotes[caseId] ?? existing?.actual_result ?? '';
                                return (
                                  <tr key={caseId}>
                                    <td className="py-2.5 pr-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                      {caseKey}
                                    </td>
                                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                                      <p>{String(tc.title)}</p>
                                      {tc.requirement_ref ? (
                                        <p className="font-mono text-[10px] text-slate-400">Ref: {String(tc.requirement_ref)}</p>
                                      ) : null}
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold uppercase">
                                      <span
                                        className={
                                          existing?.result === 'passed'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : existing?.result === 'failed'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : existing?.result === 'blocked'
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-slate-400'
                                        }
                                      >
                                        {existing?.result || 'pending'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 pr-3">
                                      <input
                                        value={noteVal}
                                        onChange={(e) =>
                                          setRowActualNotes((prev) => ({ ...prev, [caseId]: e.target.value }))
                                        }
                                        placeholder={lang === 'id' ? 'Catatan aktual…' : 'Actual result…'}
                                        className="w-full min-w-[160px] rounded-md border border-slate-200 bg-[#F8F9FB] px-2 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                      />
                                    </td>
                                    <td className="py-2.5 text-right">
                                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                        {data.permissions.qaExecute && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={saving}
                                              onClick={() => void quickExecuteTestCase(activeRunKey, caseKey, 'passed', noteVal)}
                                              className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                            >
                                              Pass
                                            </button>
                                            <button
                                              type="button"
                                              disabled={saving}
                                              onClick={() => void quickExecuteTestCase(activeRunKey, caseKey, 'failed', noteVal)}
                                              className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                                            >
                                              Fail
                                            </button>
                                            <button
                                              type="button"
                                              disabled={saving}
                                              onClick={() => void quickExecuteTestCase(activeRunKey, caseKey, 'blocked', noteVal)}
                                              className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                                            >
                                              Block
                                            </button>
                                          </>
                                        )}
                                        {existing?.result === 'failed' && data.boardCards.length > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => openEscalateBugModal(tc, noteVal)}
                                            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
                                          >
                                            <Bug className="h-3 w-3" />
                                            <span>{lang === 'id' ? 'Buat Bug' : 'Create Bug'}</span>
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    </div>
                  );
                })()}

                {card(
                  t.runHistory,
                  data.testRuns.length ? (
                    <ul className="mt-3 space-y-2.5">
                      {data.testRuns.map((run) => {
                        const total = Number(run.total || 0);
                        const passed = Number(run.passed || 0);
                        const failed = Number(run.failed || 0);
                        const blocked = Number(run.blocked || 0);
                        const pctPass = total > 0 ? Math.round((passed / total) * 100) : 0;
                        const pctFail = total > 0 ? Math.round((failed / total) * 100) : 0;
                        const pctBlock = total > 0 ? Math.round((blocked / total) * 100) : 0;
                        return (
                          <li
                            key={String(run.id)}
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                                  {String(run.run_key || run.id)}
                                </span>{' '}
                                · {String(run.plan_title)} ·{' '}
                                {String(run.build_version || t.noVersion)}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  updateForm('runId', String(run.run_key || run.id))
                                }
                                className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                {t.selectRunAction}
                              </button>
                            </div>
                            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                              {String(run.status)} · {passed} {t.passedLabel} · {failed}{' '}
                              {t.failedLabel} · {blocked} {t.blockedLabel} · {total} {t.totalLabel}
                            </p>
                            {total > 0 && (
                              <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                {pctPass > 0 && (
                                  <span
                                    className="bg-emerald-500"
                                    style={{ width: `${pctPass}%` }}
                                  />
                                )}
                                {pctFail > 0 && (
                                  <span
                                    className="bg-rose-500"
                                    style={{ width: `${pctFail}%` }}
                                  />
                                )}
                                {pctBlock > 0 && (
                                  <span
                                    className="bg-amber-400"
                                    style={{ width: `${pctBlock}%` }}
                                  />
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noRuns}</p>
                  )
                )}

                {card(
                  t.savedPlans,
                  data.testPlans.length ? (
                    <ul className="mt-3 space-y-2">
                      {data.testPlans.map((plan) => (
                        <li
                          key={String(plan.id)}
                          className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {String(plan.title)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {String(plan.status)}
                            {plan.description ? ` · ${String(plan.description)}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noPlans}</p>
                  )
                )}

                {(data.permissions.qaExecute || data.permissions.qaManage) && (
                  <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                    {data.permissions.qaExecute && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('startRun', data.testRuns.length === 0)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('startRun', data.testRuns.length === 0)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.startRun}</span>
                      </button>
                    )}
                    {data.permissions.qaManage && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('createPlan', data.testPlans.length === 0)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('createPlan', data.testPlans.length === 0)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.createPlan}</span>
                      </button>
                    )}
                    {data.permissions.qaExecute && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('recordResult', false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('recordResult', false)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.recordResult}</span>
                      </button>
                    )}
                  </div>
                )}

                {data.permissions.qaExecute &&
                  isFormPanelOpen('startRun', data.testRuns.length === 0) &&
                  card(
                    t.startRun,
                    <form onSubmit={startTestRun} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.planLabel}
                        <select
                          required
                          value={form.testPlanId || String(data.testPlans[0]?.id || '')}
                          onChange={(event) => updateForm('testPlanId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {data.testPlans.map((plan) => (
                            <option key={String(plan.id)} value={String(plan.id)}>
                              {String(plan.title)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {field(t.buildVersion, form.buildVersion, (v) =>
                        updateForm('buildVersion', v)
                      )}
                      {submitButton(t.startRunBtn)}
                    </form>
                  )}

                {data.permissions.qaExecute &&
                  isFormPanelOpen('recordResult', false) &&
                  card(
                    t.recordResult,
                    <form onSubmit={saveTestResult} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.selectRun}
                        <select
                          required
                          value={form.runId}
                          onChange={(event) => updateForm('runId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">{t.selectRunPlaceholder}</option>
                          {data.testRuns.map((run) => (
                            <option
                              key={String(run.id)}
                              value={String(run.run_key || run.id)}
                            >
                              {String(run.run_key || run.id)} · {String(run.plan_title)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.selectCase}
                        <select
                          required
                          value={form.testCaseKey}
                          onChange={(event) => updateForm('testCaseKey', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">{t.selectCasePlaceholder}</option>
                          {data.testCases.map((testCase) => (
                            <option
                              key={String(testCase.id)}
                              value={String(testCase.case_key || testCase.item_key)}
                            >
                              {String(testCase.case_key || testCase.item_key)} ·{' '}
                              {String(testCase.title)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.outcome}
                        <select
                          value={form.testOutcome}
                          onChange={(event) => updateForm('testOutcome', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="passed">{t.outcomePassed}</option>
                          <option value="failed">{t.outcomeFailed}</option>
                          <option value="blocked">{t.outcomeBlocked}</option>
                          <option value="skipped">{t.outcomeSkipped}</option>
                        </select>
                      </label>
                      {area(t.actualResult, form.actualResult, (v) => updateForm('actualResult', v), 2)}
                      {submitButton(t.saveResultBtn)}
                    </form>
                  )}

                {data.permissions.qaManage &&
                  isFormPanelOpen('createPlan', data.testPlans.length === 0) &&
                  card(
                    t.createPlan,
                    <form onSubmit={createTestPlan} className="mt-4 space-y-3">
                      {field(
                        t.planTitle,
                        form.testPlanTitle,
                        (v) => updateForm('testPlanTitle', v),
                        { required: true }
                      )}
                      {area(t.planNotes, form.testPlanDescription, (v) =>
                        updateForm('testPlanDescription', v)
                      )}
                      {submitButton(t.createPlanBtn)}
                    </form>
                  )}
                  </>
                )}
              </>
            )}

            {panel === 'release' && (
              <>
                {/* DevOps DORA Metrics & Release Quality Gate */}
                <div className="lg:col-span-2 grid gap-4 md:grid-cols-2">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Metrik DORA (DevOps & Delivery)' : 'DORA Engineering Metrics'}
                    </h2>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-slate-100 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">{lang === 'id' ? 'Frekuensi Rilis' : 'Deployment Frequency'}</span>
                        <p className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                          {kpis.releasedCount} {lang === 'id' ? 'rilis' : 'releases'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">{lang === 'id' ? 'Insiden Aktif' : 'Open Incidents'}</span>
                        <p className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                          {data.incidents.filter((i) => i.status !== 'resolved').length}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">{lang === 'id' ? 'Tingkat Lulus QA' : 'QA Pass Rate'}</span>
                        <p className="mt-1 font-display text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {kpis.passRate}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400">{lang === 'id' ? 'Rata-rata MTTR Insiden' : 'Avg Incident MTTR'}</span>
                        <p className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                          {(() => {
                            const resolved = data.incidents.filter((i) => i.incident_started_at && i.incident_resolved_at);
                            if (!resolved.length) return '—';
                            const avgHrs =
                              resolved.reduce(
                                (sum, i) =>
                                  sum +
                                  Math.max(
                                    0.1,
                                    (Date.parse(String(i.incident_resolved_at)) - Date.parse(String(i.incident_started_at))) /
                                      3_600_000
                                  ),
                                0
                              ) / resolved.length;
                            return `${avgHrs.toFixed(1)}h`;
                          })()}
                        </p>
                      </div>
                    </div>
                  </section>

                  <section
                    className={`rounded-xl border p-5 ${
                      data.openCriticalBugs > 0 || (data.testRuns[0] && Number(data.testRuns[0].failed || 0) > 0)
                        ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
                        : 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                    }`}
                  >
                    <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {data.openCriticalBugs > 0 || (data.testRuns[0] && Number(data.testRuns[0].failed || 0) > 0) ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {lang === 'id' ? 'Quality Gate Kesiapan Rilis' : 'Release Readiness Quality Gate'}
                    </h2>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <li>
                        • {lang === 'id' ? 'Bug kritis/tinggi terbuka:' : 'Open critical/high bugs:'}{' '}
                        <b className="font-mono">{data.openCriticalBugs}</b>
                      </li>
                      <li>
                        • {lang === 'id' ? 'Test Run terakhir gagal:' : 'Latest test run failures:'}{' '}
                        <b className="font-mono">{data.testRuns[0] ? Number(data.testRuns[0].failed || 0) : 0}</b>
                      </li>
                      <li>
                        • {lang === 'id' ? 'Insiden belum selesai:' : 'Unresolved incidents:'}{' '}
                        <b className="font-mono">{data.incidents.filter((i) => i.status !== 'resolved').length}</b>
                      </li>
                    </ul>
                  </section>
                </div>

                {card(
                  t.releasesList,
                  data.releases.length ? (
                    <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                      {data.releases.map((release) => (
                        <li
                          key={String(release.id)}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-0"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              <span className="font-mono text-indigo-600 dark:text-indigo-400">
                                v{String(release.version)}
                              </span>{' '}
                              {String(release.title || '')}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {String(release.status)} · {Number(release.item_count || 0)}{' '}
                              {t.itemsSuffix}
                            </p>
                          </div>
                          {data.permissions.releaseManage && release.status !== 'released' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void transition('release', release, 'released')}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              {t.markReleased}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noReleases}</p>
                  )
                )}

                {data.permissions.releaseManage && (
                  <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFormPanel('planRelease', data.releases.length === 0)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isFormPanelOpen('planRelease', data.releases.length === 0)
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t.planRelease}</span>
                    </button>
                    {data.releases.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('addReleaseItem', false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('addReleaseItem', false)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.addReleaseItem}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleFormPanel('addEnv', data.environments.length === 0)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isFormPanelOpen('addEnv', data.environments.length === 0)
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t.addEnvBtn}</span>
                    </button>
                  </div>
                )}

                {data.permissions.releaseManage &&
                  isFormPanelOpen('planRelease', data.releases.length === 0) &&
                  card(
                    t.planRelease,
                    <form onSubmit={createRelease} className="mt-4 space-y-3">
                      {field(
                        t.releaseVersion,
                        form.releaseVersion,
                        (v) => updateForm('releaseVersion', v),
                        { required: true, placeholder: '1.2.3' }
                      )}
                      {field(t.releaseTitle, form.releaseTitle, (v) =>
                        updateForm('releaseTitle', v)
                      )}
                      {area(t.releaseNotes, form.releaseNotes, (v) =>
                        updateForm('releaseNotes', v)
                      )}
                      {submitButton(t.createReleaseBtn)}
                    </form>
                  )}

                {data.permissions.releaseManage &&
                  data.releases.length > 0 &&
                  isFormPanelOpen('addReleaseItem', false) &&
                  card(
                    t.addReleaseItem,
                    <form onSubmit={addReleaseItem} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.releaseSelect}
                        <select
                          required
                          value={form.releaseId || String(data.releases[0]?.id || '')}
                          onChange={(event) => updateForm('releaseId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {data.releases.map((release) => (
                            <option key={String(release.id)} value={String(release.id)}>
                              v{String(release.version)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {data.projectItems.length > 0 ? (
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.itemKey}
                          <select
                            required
                            value={form.releaseItemKey}
                            onChange={(event) => updateForm('releaseItemKey', event.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">-- {lang === 'id' ? 'Pilih item' : 'Select item'} --</option>
                            {data.projectItems.map((item) => (
                              <option key={item.id} value={item.item_key}>
                                {item.item_key} · {item.title} ({item.status})
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        field(
                          t.itemKey,
                          form.releaseItemKey,
                          (v) => updateForm('releaseItemKey', v),
                          { required: true, placeholder: 'FB-123' }
                        )
                      )}
                      {submitButton(t.addBtn)}
                    </form>
                  )}

                {(data.environments.length > 0 || (data.permissions.releaseManage && isFormPanelOpen('addEnv', data.environments.length === 0))) &&
                  card(
                    t.envCard,
                    <>
                      {data.permissions.releaseManage && isFormPanelOpen('addEnv', data.environments.length === 0) && (
                        <form onSubmit={createEnvironment} className="mt-4 space-y-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                          {field(
                            t.envName,
                            form.environmentName,
                            (v) => updateForm('environmentName', v),
                            { required: true }
                          )}
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.envKind}
                            <select
                              value={form.environmentKind}
                              onChange={(event) =>
                                updateForm('environmentKind', event.target.value)
                              }
                              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            >
                              <option value="development">Development</option>
                              <option value="staging">Staging</option>
                              <option value="production">Production</option>
                              <option value="custom">Custom</option>
                            </select>
                          </label>
                          {field(t.envUrl, form.environmentUrl, (v) =>
                            updateForm('environmentUrl', v)
                          )}
                          {field(t.pipelineUrl, form.pipelineUrl, (v) =>
                            updateForm('pipelineUrl', v)
                          )}
                          {submitButton(t.addEnvBtn)}
                        </form>
                      )}
                      <ul className="mt-3 space-y-2">
                        {data.environments.map((env) => (
                          <li
                            key={String(env.id)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <span>
                              <b className="text-slate-900 dark:text-white">{String(env.name)}</b> ·{' '}
                              <span className="font-mono text-slate-500 dark:text-slate-400">{String(env.kind)}</span>
                            </span>
                            {env.url ? (
                              <a
                                className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                href={String(env.url)}
                                target="_blank"
                                rel="noreferrer noopener"
                              >
                                <span>{t.openLink}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                {!localMode && (
                  <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-[#111827]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Terminal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <div>
                          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {lang === 'id' ? 'DevOps CLI, CI/CD Webhook & MCP Quickstart' : 'DevOps CLI, CI/CD Webhook & MCP Quickstart'}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'id'
                              ? 'Jalankan pembaruan environment, rilis, insiden, dan QA langsung dari terminal Linux/Docker atau pipeline CI/CD.'
                              : 'Push deployments, environments, incidents, and QA checks straight from Linux terminals or CI pipelines.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDevopsQuickstart((v) => !v)}
                        className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {showDevopsQuickstart
                          ? lang === 'id' ? 'Sembunyikan Snippet' : 'Hide Snippets'
                          : lang === 'id' ? 'Tampilkan Snippet CLI & CI' : 'Show CLI & CI Snippets'}
                      </button>
                    </div>

                    {showDevopsQuickstart && (() => {
                      const origin = hydrated ? window.location.origin : 'https://flowboard.app';
                      const cliCmd = `export FLOWBOARD_URL="${origin}"\nexport FLOWBOARD_TOKEN="fb_pat_..."\nflowboard env set ${project || 'PROJECT'} production --version 1.2.3 --status healthy\nflowboard release create ${project || 'PROJECT'} 1.2.3 "Production Deploy"`;
                      const webhookCmd = `curl -X POST "${origin}/api/ops/webhook" \\\n  -H "Content-Type: application/json" \\\n  -H "X-FlowBoard-Ops-Secret: $FLOWBOARD_OPS_WEBHOOK_SECRET" \\\n  -d '{"project":"${project || 'PROJECT'}","event":"deploy","environment":"production","kind":"production","version":"1.2.3","status":"succeeded","pipelineUrl":"https://github.com/org/repo/actions/runs/1"}'`;
                      const mcpJson = JSON.stringify({
                        mcpServers: {
                          flowboard: {
                            command: 'node',
                            args: ['mcp/server.mjs'],
                            env: { FLOWBOARD_URL: origin, FLOWBOARD_TOKEN: 'fb_pat_...' },
                          },
                        },
                      }, null, 2);
                      const snippets = [
                        { key: 'cli', title: '1. CLI Headless (Linux / Docker / CI)', code: cliCmd },
                        { key: 'webhook', title: '2. CI/CD Deploy & Incident Webhook (/api/ops/webhook)', code: webhookCmd },
                        { key: 'mcp', title: '3. AI Agent MCP Config (Cursor / Claude / VS Code)', code: mcpJson },
                      ];
                      return (
                        <div className="mt-4 grid gap-3 lg:grid-cols-3">
                          {snippets.map((snip) => (
                            <div key={snip.key} className="flex flex-col rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-900">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">{snip.title}</span>
                                <button
                                  type="button"
                                  onClick={() => void copySnippet(snip.key, snip.code)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  {copiedSnippetKey === snip.key ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                  <span>{copiedSnippetKey === snip.key ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                              <pre className="mt-2 flex-1 overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-100">
                                {snip.code}
                              </pre>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </section>
                )}

                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 lg:col-span-2 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  {data.releaseNotice}
                </p>
              </>
            )}

            {panel === 'security' && (
              <>
                {(data.permissions.securityManage || data.permissions.incidentManage) && (
                  <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                    {data.permissions.securityManage && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('createFinding', data.findings.length === 0)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('createFinding', data.findings.length === 0)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.createFinding}</span>
                      </button>
                    )}
                    {data.permissions.incidentManage && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('createIncident', data.incidents.length === 0)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('createIncident', data.incidents.length === 0)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.createIncident}</span>
                      </button>
                    )}
                    {data.permissions.incidentManage && data.incidents.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleFormPanel('updateIncident', false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isFormPanelOpen('updateIncident', false)
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>{t.updateIncident}</span>
                      </button>
                    )}
                  </div>
                )}

                {card(
                  t.findingsList,
                  data.findings.length ? (
                    <ul className="mt-3 space-y-2.5">
                      {data.findings.map((finding) => (
                        <li
                          key={String(finding.item_key)}
                          className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/30"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-rose-700 dark:text-rose-400">
                              {String(finding.item_key)}
                            </span>{' '}
                            · {String(finding.title)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            CVSS{' '}
                            {finding.cvss_score == null
                              ? t.cvssNotScored
                              : String(finding.cvss_score)}{' '}
                            · {String(finding.owasp_category || t.owaspUnset)} · CWE{' '}
                            {String(finding.cwe_id || '—')} ·{' '}
                            {finding.accepted_risk ? t.acceptedRiskLabel : t.remediationOpen}
                          </p>
                          {finding.remediation_due_at ? (
                            <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                              SLA:{' '}
                              {new Date(String(finding.remediation_due_at)).toLocaleDateString(
                                locale
                              )}
                            </p>
                          ) : null}
                          {data.permissions.securityManage && (
                            <button
                              type="button"
                              onClick={() => {
                                updateForm('findingKey', String(finding.item_key));
                                updateForm('cvssScore', String(finding.cvss_score ?? ''));
                                updateForm(
                                  'owaspCategory',
                                  String(finding.owasp_category || '')
                                );
                                updateForm('cweId', String(finding.cwe_id || ''));
                                setAcceptedRisk(Boolean(finding.accepted_risk));
                              }}
                              className="mt-2 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {t.manageMitigation}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noFindings}</p>
                  )
                )}

                {data.permissions.securityManage &&
                  isFormPanelOpen('createFinding', data.findings.length === 0) &&
                  card(
                    t.createFinding,
                    <form onSubmit={createFinding} className="mt-4 space-y-3">
                      {field(
                        t.findingTitle,
                        form.findingTitle,
                        (v) => updateForm('findingTitle', v),
                        { required: true }
                      )}
                      {area(t.findingDesc, form.findingDescription, (v) =>
                        updateForm('findingDescription', v)
                      )}
                      {submitButton(t.createFindingBtn)}
                    </form>
                  )}

                {data.permissions.securityManage &&
                  form.findingKey &&
                  card(
                    `${t.mitigationCard} ${form.findingKey}`,
                    <form onSubmit={updateFinding} className="mt-4 space-y-3">
                      {field('CVSS (0–10)', form.cvssScore, (v) => updateForm('cvssScore', v), {
                        type: 'number',
                      })}
                      {field(t.owaspCat, form.owaspCategory, (v) =>
                        updateForm('owaspCategory', v)
                      )}
                      {field('CWE ID', form.cweId, (v) => updateForm('cweId', v))}
                      {field(t.dueDate, form.remediationDueAt, (v) =>
                        updateForm('remediationDueAt', v), { type: 'date' }
                      )}
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={acceptedRisk}
                          onChange={(event) => setAcceptedRisk(event.target.checked)}
                        />
                        <span>{t.acceptRiskCheck}</span>
                      </label>
                      {acceptedRisk &&
                        area(t.acceptRiskReason, form.acceptedRiskReason, (v) =>
                          updateForm('acceptedRiskReason', v)
                        )}
                      {area(t.remediationEvidence, form.remediationEvidence, (v) =>
                        updateForm('remediationEvidence', v)
                      )}
                      {submitButton(t.saveMitigationBtn)}
                    </form>
                  )}

                {data.incidents.length > 0 &&
                  card(
                    t.incidentTimeline,
                    <ul className="mt-3 space-y-3">
                      {data.incidents.map((incident) => (
                        <li
                          key={String(incident.item_key)}
                          className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-amber-800 dark:text-amber-300">
                              {String(incident.item_key)}
                            </span>{' '}
                            · {String(incident.title)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {String(incident.incident_severity)} · {String(incident.status)} ·{' '}
                            {t.startedAt}{' '}
                            {incident.incident_started_at
                              ? new Date(String(incident.incident_started_at)).toLocaleString(
                                  locale
                                )
                              : '—'}
                          </p>
                          {Array.isArray(incident.incident_timeline) && (
                            <ol className="mt-2 space-y-1 border-t border-amber-200/60 pt-2 dark:border-amber-900/50">
                              {(
                                incident.incident_timeline as Array<{
                                  at?: string;
                                  message?: string;
                                }>
                              ).map((entry, index) => (
                                <li key={index} className="text-[11px] text-slate-700 dark:text-slate-300">
                                  <span className="font-mono text-slate-500 dark:text-slate-400">
                                    {entry.at ? new Date(entry.at).toLocaleString(locale) : ''}
                                  </span>{' '}
                                  {entry.message}
                                </li>
                              ))}
                            </ol>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                {data.permissions.incidentManage &&
                  isFormPanelOpen('createIncident', data.incidents.length === 0) &&
                  card(
                    t.createIncident,
                    <form onSubmit={createIncident} className="mt-4 space-y-3">
                      {field(
                        t.incidentTitle,
                        form.incidentTitle,
                        (v) => updateForm('incidentTitle', v),
                        { required: true }
                      )}
                      {area(t.incidentDesc, form.incidentDescription, (v) =>
                        updateForm('incidentDescription', v)
                      )}
                      {submitButton(t.createIncidentBtn)}
                    </form>
                  )}

                {data.permissions.incidentManage &&
                  isFormPanelOpen('updateIncident', false) &&
                  card(
                    t.updateIncident,
                    <form onSubmit={updateIncident} className="mt-4 space-y-3">
                      {data.incidents.length > 0 ? (
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {t.incidentKey}
                          <select
                            required
                            value={form.incidentKey || String(data.incidents[0]?.item_key || '')}
                            onChange={(event) => updateForm('incidentKey', event.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {data.incidents.map((inc) => (
                              <option key={String(inc.item_key)} value={String(inc.item_key)}>
                                {String(inc.item_key)} · {String(inc.title)} ({String(inc.status)})
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        field(t.incidentKey, form.incidentKey, (v) =>
                          updateForm('incidentKey', v), { required: true, placeholder: 'FB-123' }
                        )
                      )}
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.severity}
                        <select
                          value={form.incidentSeverity}
                          onChange={(event) =>
                            updateForm('incidentSeverity', event.target.value)
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="low">{t.sevLow}</option>
                          <option value="medium">{t.sevMedium}</option>
                          <option value="high">{t.sevHigh}</option>
                          <option value="critical">{t.sevCritical}</option>
                        </select>
                      </label>
                      {area(t.timelineNote, form.incidentUpdate, (v) =>
                        updateForm('incidentUpdate', v), 2
                      )}
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={resolveIncident}
                          onChange={(event) => setResolveIncident(event.target.checked)}
                        />
                        <span>{t.resolveIncidentCheck}</span>
                      </label>
                      {submitButton(t.updateIncidentBtn)}
                    </form>
                  )}
              </>
            )}

            {panel === 'signoff' && (
              <>
                {card(
                  lang === 'id' ? 'Berikan Keputusan Sign-Off (UAT / Dokumen / Rilis)' : 'Submit Stakeholder Sign-Off Decision',
                  <form
                    onSubmit={handleSignoffSubmit}
                    className="mt-4 space-y-3"
                  >
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Jenis Persetujuan' : 'Approval Target Type'}
                      <select
                        value={signoffForm.targetType}
                        onChange={(e) =>
                          setSignoffForm((p) => ({
                            ...p,
                            targetType: e.target.value as 'uat' | 'document' | 'release',
                          }))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="uat">UAT (User Acceptance Test)</option>
                        <option value="document">{lang === 'id' ? 'Dokumen Spesifikasi (BRD/SRS)' : 'Specification Document'}</option>
                        <option value="release">{lang === 'id' ? 'Kesiapan Rilis Produksi' : 'Production Release Readiness'}</option>
                      </select>
                    </label>
                    {field(
                      lang === 'id' ? 'Judul Milestone / Versi / Dokumen' : 'Milestone / Version / Document Label',
                      signoffForm.targetLabel,
                      (v) => setSignoffForm((p) => ({ ...p, targetLabel: v })),
                      { required: true }
                    )}
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Keputusan' : 'Decision'}
                      <select
                        value={signoffForm.decision}
                        onChange={(e) =>
                          setSignoffForm((p) => ({
                            ...p,
                            decision: e.target.value as 'approved' | 'changes_requested',
                          }))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="approved">{lang === 'id' ? 'Disetujui (Approved)' : 'Approved'}</option>
                        <option value="changes_requested">{lang === 'id' ? 'Minta Revisi (Changes Requested)' : 'Changes Requested'}</option>
                      </select>
                    </label>
                    {area(
                      lang === 'id' ? 'Catatan Persetujuan / Umpan Balik' : 'Review Notes / Feedback',
                      signoffForm.comment,
                      (v) => setSignoffForm((p) => ({ ...p, comment: v })),
                      3
                    )}
                    {submitButton(lang === 'id' ? 'Kirim Keputusan Sign-Off' : 'Submit Sign-Off')}
                  </form>
                )}

                {card(
                  lang === 'id' ? 'Riwayat Persetujuan Client & Stakeholder' : 'Client & Stakeholder Sign-Off Ledger',
                  signoffs.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Belum ada catatan sign-off pada proyek ini.' : 'No sign-offs recorded yet.'}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {signoffs.map((s) => (
                        <li
                          key={String(s.id)}
                          className={`rounded-xl border p-3.5 text-xs ${
                            s.decision === 'approved'
                              ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                              : 'border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/30'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              [{String(s.target_type).toUpperCase()}] {String(s.target_label)}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                s.decision === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                              }`}
                            >
                              {String(s.decision).replace('_', ' ')}
                            </span>
                          </div>
                          {s.comment ? <p className="mt-1.5 text-slate-700 dark:text-slate-300">{String(s.comment)}</p> : null}
                          <p className="mt-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {String(s.signed_by_email)} · {new Date(String(s.created_at)).toLocaleString(locale)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Bug Escalation Modal */}
      {bugModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                <Bug className="h-4 w-4 text-rose-600" />
                <span>{lang === 'id' ? 'Eskalasi Bug dari Test Case Gagal' : 'Escalate Bug from Failed Test Case'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setBugModal((p) => ({ ...p, open: false }))}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitBugEscalation} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'id' ? 'Kaitkan ke Kartu Kanban' : 'Target Board Card'}
                <select
                  required
                  value={bugModal.cardId}
                  onChange={(e) => setBugModal((p) => ({ ...p, cardId: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {data.boardCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.columnName})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-300">
                  {lang === 'id' ? 'Judul Bug' : 'Bug Title'}
                  <input
                    required
                    value={bugModal.title}
                    onChange={(e) => setBugModal((p) => ({ ...p, title: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Severity
                  <select
                    value={bugModal.severity}
                    onChange={(e) => setBugModal((p) => ({ ...p, severity: e.target.value as 'low' | 'medium' | 'high' | 'critical' }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'id' ? 'Langkah Reproduksi' : 'Reproduction Steps'}
                <textarea
                  rows={3}
                  value={bugModal.reproductionSteps}
                  onChange={(e) => setBugModal((p) => ({ ...p, reproductionSteps: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Expected Result
                  <textarea
                    rows={2}
                    value={bugModal.expectedResult}
                    onChange={(e) => setBugModal((p) => ({ ...p, expectedResult: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Actual Result
                  <textarea
                    rows={2}
                    value={bugModal.actualResult}
                    onChange={(e) => setBugModal((p) => ({ ...p, actualResult: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBugModal((p) => ({ ...p, open: false }))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {lang === 'id' ? 'Batal' : 'Cancel'}
                </button>
                {submitButton(lang === 'id' ? 'Simpan & Eskalasi Bug' : 'Create Bug')}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Executive Sprint & Release Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Laporan Eksekutif Sprint, QA & Rilis' : 'Executive Sprint, QA & Release Report'}
              </h3>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-4 max-h-96 overflow-auto rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
              {buildMarkdownReport()}
            </pre>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={downloadReportMd}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .md</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Cetak / Simpan PDF' : 'Print / Save PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
