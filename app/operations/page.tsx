'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  ShieldAlert,
} from 'lucide-react';
import { LanguageToggle } from '../../components/LanguageToggle';
import { FlowBoardIcon } from '../../components/Logo';
import { QaCase, QaCaseGrid } from '../../components/QaCaseGrid';
import { useLanguage } from '../../lib/i18n';
import { isNeonConfigured, neon } from '../../lib/neon';

type Row = Record<string, unknown> & {
  id?: string;
  item_key?: string;
  title?: string;
  status?: string;
};

type OperationsData = {
  sprints: Row[];
  releases: Row[];
  environments: Row[];
  testPlans: Row[];
  testCases: Row[];
  testRuns: Row[];
  findings: Row[];
  incidents: Row[];
  traceability: Row[];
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

type Panel = 'planning' | 'qa' | 'release' | 'security';

const emptyData: OperationsData = {
  sprints: [],
  releases: [],
  environments: [],
  testPlans: [],
  testCases: [],
  testRuns: [],
  findings: [],
  incidents: [],
  traceability: [],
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
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [project, setProject] = useState('');
  const [data, setData] = useState<OperationsData>(emptyData);
  const [panel, setPanel] = useState<Panel>('planning');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acceptedRisk, setAcceptedRisk] = useState(false);
  const [resolveIncident, setResolveIncident] = useState(false);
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
      if (!isNeonConfigured) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      try {
        const response = await fetch(
          `/api/operations?project=${encodeURIComponent(key)}`,
          { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' }
        );
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || t.errLoad);
        setData({ ...emptyData, ...body });
        setError('');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.errLoad);
      } finally {
        setLoading(false);
      }
    },
    [token, t.errLoad, t.errNeon]
  );

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get('project') || '';
    const timer = window.setTimeout(() => {
      setProject(key);
      if (!key) {
        setError(t.errMissingProject);
        setLoading(false);
      } else void refresh(key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, t.errMissingProject]);

  const updateForm = (key: keyof typeof form, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const send = async (body: Record<string, unknown>, method = 'POST') => {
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

  const kpis = useMemo(() => {
    const activeSprints = data.sprints.filter((s) => s.status === 'active').length;
    const releasedCount = data.releases.filter((r) => r.status === 'released').length;
    const totalRunItems = data.testRuns.reduce((sum, run) => sum + Number(run.total || 0), 0);
    const totalRunPassed = data.testRuns.reduce((sum, run) => sum + Number(run.passed || 0), 0);
    const passRate = totalRunItems > 0 ? Math.round((totalRunPassed / totalRunItems) * 100) : 0;
    return { activeSprints, releasedCount, passRate };
  }, [data]);

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    props: { required?: boolean; type?: string; placeholder?: string; maxLength?: number } = {}
  ) => (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <input
        required={props.required}
        type={props.type || 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={props.placeholder}
        maxLength={props.maxLength || 500}
        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      />
    </label>
  );

  const area = (label: string, value: string, onChange: (value: string) => void, rows = 3) => (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      />
    </label>
  );

  const card = (title: string, children: React.ReactNode) => (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="font-display text-sm font-semibold text-slate-900">{title}</h2>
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
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs sm:px-8">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <FlowBoardIcon size={28} />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900">
            flowboard
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <LanguageToggle lang={lang} onChange={setLang} />
          <Link
            href={`/board?project=${encodeURIComponent(project)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.backBoard}</span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              {t.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh(project)}
            disabled={loading || !project}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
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
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPanel(id)}
              aria-current={panel === id ? 'page' : undefined}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                panel === id
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-slate-900'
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
                  { label: t.kpiRuns, value: data.testRuns.length, Icon: Activity },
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
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8F9FB] text-slate-700">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold leading-none tabular-nums text-slate-900">
                    {value}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500">{label}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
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
                {card(
                  t.sprintsList,
                  data.sprints.length ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {data.sprints.map((sprint) => {
                        const progress = sprintProgress(sprint);
                        return (
                          <li key={String(sprint.id)} className="py-3.5 first:pt-1 last:pb-0">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900">
                                  {String(sprint.name)}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                                  {String(sprint.start_date || t.noSchedule)} –{' '}
                                  {String(sprint.end_date || t.noSchedule)} · {progress.count}{' '}
                                  {t.itemsSuffix} · {String(sprint.status)}
                                </p>
                                {sprint.goal ? (
                                  <p className="mt-1.5 text-xs text-slate-600">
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
                                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 whitespace-nowrap hover:bg-indigo-100"
                                  >
                                    {sprint.status === 'active' ? t.btnComplete : t.btnStart}
                                  </button>
                                )}
                            </div>
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-[11px] text-slate-500">
                                <span>
                                  {t.progressLabel} ({progress.completed}/{progress.count}{' '}
                                  {t.completedSuffix}
                                  {progress.estimated ? ` · ${progress.estimated} ${t.pointsSuffix}` : ''})
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-indigo-600">
                                  {progress.percent}%
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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
                    <p className="mt-3 text-xs text-slate-500">{t.noSprints}</p>
                  )
                )}

                {card(
                  t.traceTitle,
                  data.traceability.length ? (
                    <ul className="mt-3 space-y-2.5">
                      {data.traceability.map((link, index) => (
                        <li
                          key={`${String(link.source_key)}-${String(link.target_key)}-${index}`}
                          className="grid items-center gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 sm:grid-cols-[1fr_auto_1fr]"
                        >
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <p className="font-mono text-[11px] font-semibold text-indigo-600">
                              {String(link.source_key)}
                            </p>
                            <p className="truncate text-xs font-medium text-slate-900">
                              {String(link.source_title)}
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-1 px-1 text-[11px] font-semibold text-slate-500">
                            <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                            <span>{String(link.link_type).replaceAll('_', ' ')}</span>
                          </div>
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                            <p className="font-mono text-[11px] font-semibold text-emerald-600">
                              {String(link.target_key)}
                            </p>
                            <p className="truncate text-xs font-medium text-slate-900">
                              {String(link.target_title)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">{t.noTrace}</p>
                  )
                )}

                {data.permissions.sprintManage &&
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
                  card(
                    t.addSprintItem,
                    <form onSubmit={addSprintItem} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.sprintSelect}
                        <select
                          required
                          value={form.sprintId || String(data.sprints[0]?.id || '')}
                          onChange={(event) => updateForm('sprintId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
                        >
                          {data.sprints.map((sprint) => (
                            <option key={String(sprint.id)} value={String(sprint.id)}>
                              {String(sprint.name)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {field(t.itemKey, form.sprintItemKey, (v) => updateForm('sprintItemKey', v), {
                        required: true,
                        placeholder: 'FB-123',
                      })}
                      {submitButton(t.addBtn)}
                    </form>
                  )}
              </>
            )}

            {panel === 'qa' && (
              <>
                <div className="lg:col-span-2">
                  <QaCaseGrid
                    key={data.testCases
                      .map((c) => `${String(c.id)}:${String(c.test_revision || 1)}`)
                      .join(',')}
                    project={project}
                    token={async () => (await token()) || ''}
                    initialCases={data.testCases as unknown as QaCase[]}
                    canManage={data.permissions.qaManage}
                    onRefresh={() => refresh(project)}
                  />
                </div>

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
                            className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">
                                <span className="font-mono text-indigo-600">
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
                                className="text-[11px] font-semibold text-indigo-600 hover:underline"
                              >
                                {t.selectRunAction}
                              </button>
                            </div>
                            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-600">
                              {String(run.status)} · {passed} {t.passedLabel} · {failed}{' '}
                              {t.failedLabel} · {blocked} {t.blockedLabel} · {total} {t.totalLabel}
                            </p>
                            {total > 0 && (
                              <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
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
                    <p className="mt-3 text-xs text-slate-500">{t.noRuns}</p>
                  )
                )}

                {card(
                  t.savedPlans,
                  data.testPlans.length ? (
                    <ul className="mt-3 space-y-2">
                      {data.testPlans.map((plan) => (
                        <li
                          key={String(plan.id)}
                          className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            {String(plan.title)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {String(plan.status)}
                            {plan.description ? ` · ${String(plan.description)}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">{t.noPlans}</p>
                  )
                )}

                {data.permissions.qaExecute &&
                  card(
                    t.startRun,
                    <form onSubmit={startTestRun} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.planLabel}
                        <select
                          required
                          value={form.testPlanId || String(data.testPlans[0]?.id || '')}
                          onChange={(event) => updateForm('testPlanId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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
                  card(
                    t.recordResult,
                    <form onSubmit={saveTestResult} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.selectRun}
                        <select
                          required
                          value={form.runId}
                          onChange={(event) => updateForm('runId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.selectCase}
                        <select
                          required
                          value={form.testCaseKey}
                          onChange={(event) => updateForm('testCaseKey', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.outcome}
                        <select
                          value={form.testOutcome}
                          onChange={(event) => updateForm('testOutcome', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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

            {panel === 'release' && (
              <>
                {card(
                  t.releasesList,
                  data.releases.length ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {data.releases.map((release) => (
                        <li
                          key={String(release.id)}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-0"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              <span className="font-mono text-indigo-600">
                                v{String(release.version)}
                              </span>{' '}
                              {String(release.title || '')}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                              {String(release.status)} · {Number(release.item_count || 0)}{' '}
                              {t.itemsSuffix}
                            </p>
                          </div>
                          {data.permissions.releaseManage && release.status !== 'released' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void transition('release', release, 'released')}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              {t.markReleased}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">{t.noReleases}</p>
                  )
                )}

                {data.permissions.releaseManage &&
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
                  card(
                    t.addReleaseItem,
                    <form onSubmit={addReleaseItem} className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.releaseSelect}
                        <select
                          required
                          value={form.releaseId || String(data.releases[0]?.id || '')}
                          onChange={(event) => updateForm('releaseId', event.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
                        >
                          {data.releases.map((release) => (
                            <option key={String(release.id)} value={String(release.id)}>
                              v{String(release.version)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {field(
                        t.itemKey,
                        form.releaseItemKey,
                        (v) => updateForm('releaseItemKey', v),
                        { required: true, placeholder: 'FB-123' }
                      )}
                      {submitButton(t.addBtn)}
                    </form>
                  )}

                {data.permissions.releaseManage &&
                  card(
                    t.envCard,
                    <>
                      <form onSubmit={createEnvironment} className="mt-4 space-y-3">
                        {field(
                          t.envName,
                          form.environmentName,
                          (v) => updateForm('environmentName', v),
                          { required: true }
                        )}
                        <label className="block text-xs font-semibold text-slate-700">
                          {t.envKind}
                          <select
                            value={form.environmentKind}
                            onChange={(event) =>
                              updateForm('environmentKind', event.target.value)
                            }
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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
                      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                        {data.environments.map((env) => (
                          <li
                            key={String(env.id)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2.5 text-xs"
                          >
                            <span>
                              <b className="text-slate-900">{String(env.name)}</b> ·{' '}
                              <span className="font-mono text-slate-500">{String(env.kind)}</span>
                            </span>
                            {env.url ? (
                              <a
                                className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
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

                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 lg:col-span-2">
                  {data.releaseNotice}
                </p>
              </>
            )}

            {panel === 'security' && (
              <>
                {card(
                  t.findingsList,
                  data.findings.length ? (
                    <ul className="mt-3 space-y-2.5">
                      {data.findings.map((finding) => (
                        <li
                          key={String(finding.item_key)}
                          className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            <span className="font-mono text-rose-700">
                              {String(finding.item_key)}
                            </span>{' '}
                            · {String(finding.title)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-600">
                            CVSS{' '}
                            {finding.cvss_score == null
                              ? t.cvssNotScored
                              : String(finding.cvss_score)}{' '}
                            · {String(finding.owasp_category || t.owaspUnset)} · CWE{' '}
                            {String(finding.cwe_id || '—')} ·{' '}
                            {finding.accepted_risk ? t.acceptedRiskLabel : t.remediationOpen}
                          </p>
                          {finding.remediation_due_at ? (
                            <p className="mt-1 text-[11px] font-medium text-rose-700">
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
                              className="mt-2 text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              {t.manageMitigation}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">{t.noFindings}</p>
                  )
                )}

                {data.permissions.securityManage &&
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
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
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
                          className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            <span className="font-mono text-amber-800">
                              {String(incident.item_key)}
                            </span>{' '}
                            · {String(incident.title)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-600">
                            {String(incident.incident_severity)} · {String(incident.status)} ·{' '}
                            {t.startedAt}{' '}
                            {incident.incident_started_at
                              ? new Date(String(incident.incident_started_at)).toLocaleString(
                                  locale
                                )
                              : '—'}
                          </p>
                          {Array.isArray(incident.incident_timeline) && (
                            <ol className="mt-2 space-y-1 border-t border-amber-200/60 pt-2">
                              {(
                                incident.incident_timeline as Array<{
                                  at?: string;
                                  message?: string;
                                }>
                              ).map((entry, index) => (
                                <li key={index} className="text-[11px] text-slate-700">
                                  <span className="font-mono text-slate-500">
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
                  card(
                    t.updateIncident,
                    <form onSubmit={updateIncident} className="mt-4 space-y-3">
                      {field(t.incidentKey, form.incidentKey, (v) =>
                        updateForm('incidentKey', v), { required: true, placeholder: 'FB-123' }
                      )}
                      <label className="block text-xs font-semibold text-slate-700">
                        {t.severity}
                        <select
                          value={form.incidentSeverity}
                          onChange={(event) =>
                            updateForm('incidentSeverity', event.target.value)
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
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
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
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
          </div>
        )}
      </section>
    </main>
  );
}
