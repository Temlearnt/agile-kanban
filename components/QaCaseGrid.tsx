'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { parseFlowBoardCsv } from '../lib/csv-import.mjs';
import { useLanguage } from '../lib/i18n';

export type QaStep = { action: string; expected: string };

export type QaCase = {
  id: string;
  case_key: string;
  item_key: string;
  scenario: string;
  requirement_ref: string;
  preconditions: string;
  test_data: string;
  test_environment: string;
  expected_result: string;
  priority: string;
  test_type: string;
  test_tags: string[];
  test_status: string;
  test_revision: number;
  steps: QaStep[];
};

const exportCols = [
  ['requirement_ref', 'Requirement'],
  ['case_key', 'Test ID'],
  ['scenario', 'Skenario'],
  ['preconditions', 'Precondition'],
  ['test_data', 'Test Data'],
  ['test_environment', 'Environment'],
  ['steps', 'Langkah'],
  ['expected_result', 'Expected Result'],
  ['priority', 'Prioritas'],
  ['test_type', 'Tipe'],
  ['test_tags', 'Tag'],
  ['test_status', 'Status'],
] as const;

const COPY = {
  id: {
    title: 'Daftar Test Case QA',
    subtitle: 'Kelola skenario uji, langkah terstruktur, atau impor massal dari Excel/CSV.',
    statTotal: 'Total kasus',
    statReady: 'Siap diuji',
    statDraft: 'Draft',
    statObsolete: 'Usang',
    toggleImport: 'Impor / Tempel Spreadsheet',
    hideImport: 'Tutup Panel Impor',
    exportCsv: 'Ekspor CSV',
    exportXlsx: 'Ekspor XLSX',
    addRow: 'Tambah Test Case',
    searchPlaceholder: 'Cari Test ID, requirement, skenario, atau tag…',
    allStatuses: 'Semua status',
    statusReady: 'Siap diuji',
    statusDraft: 'Draft',
    statusObsolete: 'Usang',
    allTypes: 'Semua tipe',
    pasteLabel: 'Tempel langsung dari Excel atau Google Sheets (dipisahkan Tab)',
    pastePlaceholder:
      'Requirement\tTest ID\tSkenario\tPrecondition\tTest Data\tEnvironment\tLangkah\tExpected Result\tPrioritas\tTipe\tTag\tStatus',
    previewPaste: 'Pratinjau tempelan',
    importCsv: 'Impor CSV',
    importXlsx: 'Impor XLSX',
    dupLabel: 'Jika Test ID sudah ada',
    dupUpdate: 'Perbarui yang ada',
    dupSkip: 'Lewati duplikat',
    dupNew: 'Buat salinan baru',
    saveBulk: (n: number) => `Simpan ${n} baris valid`,
    previewCount: (n: number) => `Pratinjau: ${n} baris valid siap disimpan (baris kosong dilewati).`,
    colId: 'Test ID',
    colReq: 'Requirement',
    colScenario: 'Skenario Pengujian',
    colSteps: 'Langkah',
    colPrio: 'Prioritas',
    colType: 'Tipe',
    colStatus: 'Status',
    colActions: 'Aksi',
    stepsCount: (n: number) => `${n} langkah`,
    editDetails: 'Detail & Langkah',
    save: 'Simpan',
    saving: 'Menyimpan…',
    savedSuffix: 'tersimpan.',
    createdSuffix: 'berhasil dibuat.',
    bulkDone: (n: number) => `${n} test case berhasil dibuat atau diperbarui.`,
    errSave: 'Gagal menyimpan perubahan test case.',
    errCreate: 'Gagal membuat test case baru.',
    errImport: 'Impor test case gagal.',
    errFileSize: 'Ukuran berkas maksimal 2 MB.',
    errXlsxType: 'Pilih berkas .xlsx tanpa makro.',
    errInvalidFormat: 'Format berkas XLSX tidak valid.',
    errMacro: 'Berkas Excel dengan makro (VBA) tidak didukung demi keamanan.',
    errXlsxRead: 'Berkas XLSX tidak dapat dibaca.',
    prev: 'Sebelumnya',
    next: 'Berikutnya',
    pageInfo: (shown: number, curr: number, total: number) =>
      `${shown} test case · halaman ${curr}/${total}`,
    emptyRows: 'Belum ada test case yang cocok dengan filter.',
    modalTitle: 'Editor Detail & Langkah Uji',
    modalHint: 'Dirancang agar QA, PM, dan developer melihat prasyarat, langkah uji, dan hasil yang diharapkan secara jelas.',
    fieldScenario: 'Skenario Pengujian',
    fieldReq: 'Referensi Requirement / User Story',
    fieldEnv: 'Environment Uji',
    fieldPrio: 'Prioritas',
    fieldType: 'Tipe Pengujian',
    fieldStatus: 'Status Kasus Uji',
    fieldPre: 'Prasyarat (Preconditions)',
    fieldData: 'Data Uji (Test Data)',
    fieldExpected: 'Hasil yang Diharapkan (Expected Result)',
    fieldTags: 'Tag (pisahkan dengan koma)',
    stepsHeading: 'Langkah Pengujian Terstruktur',
    addStep: 'Tambah langkah',
    stepAction: 'Aksi / Langkah yang dilakukan',
    stepExpected: 'Respons / Hasil per langkah',
    noStepsYet: 'Belum ada langkah. Klik "Tambah langkah" untuk menyusun alur uji.',
    cancel: 'Tutup',
    saveModal: 'Simpan Perubahan',
    prioLow: 'Rendah',
    prioMedium: 'Sedang',
    prioHigh: 'Tinggi',
    prioUrgent: 'Mendesak',
  },
  en: {
    title: 'QA Test Case Suite',
    subtitle: 'Manage scenarios, structured steps, or bulk-import from Excel and CSV.',
    statTotal: 'Total cases',
    statReady: 'Ready to run',
    statDraft: 'Draft',
    statObsolete: 'Obsolete',
    toggleImport: 'Import / Paste Spreadsheet',
    hideImport: 'Close Import Panel',
    exportCsv: 'Export CSV',
    exportXlsx: 'Export XLSX',
    addRow: 'New Test Case',
    searchPlaceholder: 'Search Test ID, requirement, scenario, or tags…',
    allStatuses: 'All statuses',
    statusReady: 'Ready',
    statusDraft: 'Draft',
    statusObsolete: 'Obsolete',
    allTypes: 'All types',
    pasteLabel: 'Paste directly from Excel or Google Sheets (Tab-separated)',
    pastePlaceholder:
      'Requirement\tTest ID\tScenario\tPrecondition\tTest Data\tEnvironment\tSteps\tExpected Result\tPriority\tType\tTags\tStatus',
    previewPaste: 'Preview pasted rows',
    importCsv: 'Import CSV',
    importXlsx: 'Import XLSX',
    dupLabel: 'If source Test ID exists',
    dupUpdate: 'Update existing',
    dupSkip: 'Skip duplicate',
    dupNew: 'Create new copy',
    saveBulk: (n: number) => `Save ${n} valid rows`,
    previewCount: (n: number) => `Preview: ${n} valid rows ready to save (blank rows skipped).`,
    colId: 'Test ID',
    colReq: 'Requirement',
    colScenario: 'Test Scenario',
    colSteps: 'Steps',
    colPrio: 'Priority',
    colType: 'Type',
    colStatus: 'Status',
    colActions: 'Actions',
    stepsCount: (n: number) => `${n} steps`,
    editDetails: 'Details & Steps',
    save: 'Save',
    saving: 'Saving…',
    savedSuffix: 'saved.',
    createdSuffix: 'created.',
    bulkDone: (n: number) => `${n} test cases created or updated.`,
    errSave: 'Failed to save test case.',
    errCreate: 'Failed to create test case.',
    errImport: 'Test case import failed.',
    errFileSize: 'Maximum file size is 2 MB.',
    errXlsxType: 'Choose a macro-free .xlsx file.',
    errInvalidFormat: 'Invalid XLSX file format.',
    errMacro: 'Macro-enabled Excel workbooks are not allowed.',
    errXlsxRead: 'Could not read XLSX file.',
    prev: 'Previous',
    next: 'Next',
    pageInfo: (shown: number, curr: number, total: number) =>
      `${shown} cases · page ${curr}/${total}`,
    emptyRows: 'No test cases match your filters.',
    modalTitle: 'Test Case Details & Steps Editor',
    modalHint: 'Structured view so QA, PM, and developers share exact preconditions, steps, and expected outcomes.',
    fieldScenario: 'Test Scenario',
    fieldReq: 'Requirement / Story Ref',
    fieldEnv: 'Test Environment',
    fieldPrio: 'Priority',
    fieldType: 'Test Type',
    fieldStatus: 'Case Status',
    fieldPre: 'Preconditions',
    fieldData: 'Test Data',
    fieldExpected: 'Expected Result',
    fieldTags: 'Tags (comma-separated)',
    stepsHeading: 'Structured Test Steps',
    addStep: 'Add step',
    stepAction: 'Action to perform',
    stepExpected: 'Expected step response',
    noStepsYet: 'No steps defined yet. Click "Add step" to structure this test.',
    cancel: 'Close',
    saveModal: 'Save Changes',
    prioLow: 'Low',
    prioMedium: 'Medium',
    prioHigh: 'High',
    prioUrgent: 'Urgent',
  },
} as const;

const esc = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

function tabular(input: string) {
  return input
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split('\t'));
}

function toRow(row: string[], headers: string[]) {
  const values = Object.fromEntries(
    headers.map((header, index) => [header.toLowerCase().trim(), row[index] || ''])
  );
  const pick = (...keys: string[]) => keys.map((key) => values[key]).find(Boolean) || '';
  const rawStatus = pick('status', 'test status', 'test_status').toLowerCase();
  return {
    testId: pick('test id', 'test_id', 'source id', 'source_id'),
    requirementRef: pick('requirement', 'requirement id', 'requirement_ref'),
    scenario: pick('scenario', 'title', 'skenario'),
    preconditions: pick('precondition', 'preconditions'),
    testData: pick('test data', 'test_data'),
    environment: pick('environment'),
    steps: pick('steps', 'langkah'),
    expectedResult: pick('expected result', 'expected_result'),
    priority: pick('priority', 'prioritas') || 'medium',
    testType: pick('type', 'test type', 'tipe') || 'functional',
    tags: pick('tag', 'tags')
      .split(/[;,]/)
      .map((v) => v.trim())
      .filter(Boolean),
    testStatus:
      rawStatus === 'draft'
        ? 'draft'
        : rawStatus === 'obsolete' || rawStatus === 'usang'
        ? 'obsolete'
        : 'ready',
  };
}

function normalizeCases(input: QaCase[]): QaCase[] {
  return (Array.isArray(input) ? input : []).map((row) => ({
    ...row,
    requirement_ref: row.requirement_ref || '',
    scenario: row.scenario || '',
    preconditions: row.preconditions || '',
    test_data: row.test_data || '',
    test_environment: row.test_environment || '',
    expected_result: row.expected_result || '',
    priority: row.priority || 'medium',
    test_type: row.test_type || 'functional',
    test_tags: Array.isArray(row.test_tags) ? row.test_tags : [],
    test_status: row.test_status || 'ready',
    test_revision: Number(row.test_revision) || 1,
    steps: Array.isArray(row.steps)
      ? row.steps.map((step) => ({
          action: typeof step?.action === 'string' ? step.action : '',
          expected: typeof step?.expected === 'string' ? step.expected : '',
        }))
      : [],
  }));
}

export function QaCaseGrid({
  project,
  token,
  initialCases,
  canManage,
  onRefresh,
  onLocalAction,
}: {
  project: string;
  token: () => Promise<string>;
  initialCases: QaCase[];
  canManage: boolean;
  onRefresh?: () => Promise<void> | void;
  onLocalAction?: (body: Record<string, unknown>, method: string) => Promise<Record<string, unknown>>;
}) {
  const { lang } = useLanguage();
  const t = COPY[lang];

  const [cases, setCases] = useState<QaCase[]>(() => normalizeCases(initialCases));
  const [paste, setPaste] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof toRow>[]>([]);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [duplicatePolicy, setDuplicatePolicy] = useState('update');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [editingCase, setEditingCase] = useState<QaCase | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');

  const counts = useMemo(() => {
    let ready = 0;
    let draft = 0;
    let obsolete = 0;
    for (const c of cases) {
      if (c.test_status === 'draft') draft++;
      else if (c.test_status === 'obsolete') obsolete++;
      else ready++;
    }
    return { total: cases.length, ready, draft, obsolete };
  }, [cases]);

  const visible = useMemo(
    () =>
      cases.filter((row) => {
        if (statusFilter !== 'all' && row.test_status !== statusFilter) return false;
        if (typeFilter !== 'all' && row.test_type !== typeFilter) return false;
        if (!search.trim()) return true;
        const haystack = `${row.case_key} ${row.scenario} ${row.requirement_ref} ${row.test_tags.join(' ')}`.toLowerCase();
        return haystack.includes(search.toLowerCase());
      }),
    [cases, search, statusFilter, typeFilter]
  );

  const api = async (body: Record<string, unknown>, method = 'POST') => {
    if (onLocalAction) {
      return await onLocalAction(body, method);
    }
    const response = await fetch('/api/operations', {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await token()}`,
      },
      body: JSON.stringify({ project, ...body }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || t.errSave);
    return result;
  };

  const save = async (row: QaCase) => {
    setBusy(true);
    setIsError(false);
    setMessage(t.saving);
    try {
      const result = await api(
        {
          kind: 'test_case',
          id: row.id,
          revision: row.test_revision,
          scenario: row.scenario,
          description: '',
          requirementRef: row.requirement_ref,
          preconditions: row.preconditions,
          testData: row.test_data,
          environment: row.test_environment,
          steps: row.steps,
          expectedResult: row.expected_result,
          priority: row.priority,
          testType: row.test_type,
          tags: row.test_tags,
          testStatus: row.test_status,
        },
        'PATCH'
      );
      setCases((old) =>
        old.map((item) =>
          item.id === row.id
            ? {
                ...item,
                ...result.testCase,
                test_revision: result.testCase.test_revision,
                steps: Array.isArray(result.testCase.steps) ? result.testCase.steps : row.steps,
              }
            : item
        )
      );
      setMessage(`${row.case_key} ${t.savedSuffix}`);
      return true;
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : t.errSave);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async (row: QaCase) => {
    setBusy(true);
    setIsError(false);
    setMessage(t.saving);
    try {
      const result = await api({
        kind: 'test_case',
        title: row.scenario || 'Untitled test case',
        scenario: row.scenario,
        requirementRef: row.requirement_ref,
        preconditions: row.preconditions,
        testData: row.test_data,
        environment: row.test_environment,
        steps: row.steps,
        expectedResult: row.expected_result,
        priority: row.priority,
        testType: row.test_type,
        tags: row.test_tags,
      });
      setCases((old) =>
        old.map((item) =>
          item.id === row.id
            ? {
                ...row,
                ...result.testCase,
                id: result.testCase.id,
                case_key: result.testCase.case_key,
                test_revision: 1,
              }
            : item
        )
      );
      setMessage(`${result.testCase.case_key} ${t.createdSuffix}`);
      return true;
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : t.errCreate);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const updateInline = (id: string, key: keyof QaCase, value: string) => {
    setCases((old) =>
      old.map((item) =>
        item.id === id
          ? {
              ...item,
              [key]: value,
            }
          : item
      )
    );
  };

  const add = () => {
    const draft: QaCase = {
      id: `new-${Date.now()}`,
      case_key: lang === 'id' ? 'Baru' : 'New',
      item_key: '',
      scenario: '',
      requirement_ref: '',
      preconditions: '',
      test_data: '',
      test_environment: '',
      expected_result: '',
      priority: 'medium',
      test_type: 'functional',
      test_tags: [],
      test_status: 'draft',
      test_revision: 1,
      steps: [{ action: '', expected: '' }],
    };
    setCases((old) => [draft, ...old]);
    setPage(0);
    setEditingCase(draft);
    setTagsDraft('');
  };

  const openEditor = (row: QaCase) => {
    setEditingCase({
      ...row,
      steps: row.steps.length ? row.steps.map((s) => ({ ...s })) : [],
    });
    setTagsDraft(row.test_tags.join(', '));
  };

  const saveModalChanges = async () => {
    if (!editingCase) return;
    const prepared: QaCase = {
      ...editingCase,
      test_tags: tagsDraft
        .split(/[;,]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      steps: editingCase.steps.filter((s) => s.action.trim() || s.expected.trim()),
    };
    setCases((old) => old.map((item) => (item.id === prepared.id ? prepared : item)));
    const ok = prepared.id.startsWith('new-') ? await saveNew(prepared) : await save(prepared);
    if (ok) setEditingCase(null);
  };

  const doPreview = () => {
    const rows = tabular(paste);
    const headers = rows.shift() || [];
    setPreview(
      rows
        .slice(0, 100)
        .map((row) => toRow(row, headers))
        .filter((row) => row.scenario)
    );
  };

  const readCsv = async (file: File) => {
    setIsError(false);
    if (file.size > 2_000_000) {
      setIsError(true);
      setMessage(t.errFileSize);
      return;
    }
    const rows = parseFlowBoardCsv(await file.text(), 100);
    setPreview(
      rows
        .map((row) =>
          toRow(
            [
              row.requirement || row['requirement id'] || row.requirement_ref || '',
              row['test id'] || '',
              row.scenario || row.title || row.skenario || '',
              row.precondition || row.preconditions || '',
              row['test data'] || row.test_data || '',
              row.environment || '',
              row.steps || row.langkah || '',
              row['expected result'] || row.expected_result || '',
              row.priority || row.prioritas || '',
              row.type || row['test type'] || row.tipe || '',
              row.tag || row.tags || '',
              row.status || row.test_status || '',
            ],
            [
              'requirement',
              'test id',
              'scenario',
              'precondition',
              'test data',
              'environment',
              'steps',
              'expected result',
              'priority',
              'type',
              'tag',
              'status',
            ]
          )
        )
        .filter((row) => row.scenario)
    );
  };

  const readXlsx = async (file: File) => {
    setIsError(false);
    if (file.size > 2_000_000) {
      setIsError(true);
      setMessage(t.errFileSize);
      return;
    }
    if (
      !file.name.toLowerCase().endsWith('.xlsx') ||
      ![
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/octet-stream',
        '',
      ].includes(file.type)
    ) {
      setIsError(true);
      setMessage(t.errXlsxType);
      return;
    }
    const bytes = await file.arrayBuffer();
    const signature = new Uint8Array(bytes.slice(0, 4));
    if (signature[0] !== 0x50 || signature[1] !== 0x4b) {
      setIsError(true);
      setMessage(t.errInvalidFormat);
      return;
    }
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(bytes, {
      type: 'array',
      sheetRows: 101,
      cellFormula: false,
      cellHTML: false,
      bookVBA: true,
    });
    if (workbook.vbaraw) {
      setIsError(true);
      setMessage(t.errMacro);
      return;
    }
    const sheet = XLSX.utils.sheet_to_json<string[]>(
      workbook.Sheets[workbook.SheetNames[0]],
      { header: 1, defval: '', raw: false }
    );
    const [headers, ...body] = sheet;
    setPreview(
      body
        .slice(0, 100)
        .map((row) => toRow(row.map(String), (headers || []).map(String)))
        .filter((row) => row.scenario)
    );
  };

  const importRows = async () => {
    setBusy(true);
    setIsError(false);
    try {
      const result = await api({
        kind: 'test_cases_bulk',
        cases: preview,
        duplicatePolicy,
      });
      setMessage(t.bulkDone(result.created.length));
      setPreview([]);
      setPaste('');
      setShowImportPanel(false);
      if (onRefresh) await onRefresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : t.errImport);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const content = [
      exportCols.map(([, label]) => esc(label)).join(','),
      ...cases.map((row) =>
        exportCols
          .map(([key]) =>
            esc(
              key === 'case_key'
                ? row.case_key
                : key === 'test_tags'
                ? row.test_tags.join('; ')
                : key === 'steps'
                ? row.steps.map((s, idx) => `${idx + 1}. ${s.action}${s.expected ? ` -> ${s.expected}` : ''}`).join('\n')
                : (row as unknown as Record<string, unknown>)[key]
            )
          )
          .join(',')
      ),
    ].join('\r\n');
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    link.href = url;
    link.download = `flowboard-test-cases-${project || 'suite'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportXlsx = async () => {
    const XLSX = await import('xlsx');
    const rows = [
      ['FlowBoard · Test cases', project, 'Date', new Date().toISOString().slice(0, 10)],
      exportCols.map(([, label]) => label),
      ...cases.map((row) =>
        exportCols.map(([key]) =>
          key === 'case_key'
            ? row.case_key
            : key === 'test_tags'
            ? row.test_tags.join('; ')
            : key === 'steps'
            ? row.steps.map((s, idx) => `${idx + 1}. ${s.action}`).join('\n')
            : (row as unknown as Record<string, unknown>)[key] || ''
        )
      ),
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Test cases');
    XLSX.writeFile(book, `flowboard-test-cases-${project || 'suite'}.xlsx`);
  };

  const totalPages = Math.max(1, Math.ceil(visible.length / 25));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = visible.slice(safePage * 25, (safePage + 1) * 25);

  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      aria-label={t.title}
    >
      {/* Header & Main Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">{t.title}</h2>
          <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => setShowImportPanel((open) => !open)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{showImportPanel ? t.hideImport : t.toggleImport}</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => void exportXlsx()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportXlsx}</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={add}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addRow}</span>
            </button>
          )}
        </div>
      </div>

      {/* QA Summary Strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: t.statTotal, value: counts.total, tone: 'text-slate-900' },
          { label: t.statReady, value: counts.ready, tone: 'text-emerald-700' },
          { label: t.statDraft, value: counts.draft, tone: 'text-amber-700' },
          { label: t.statObsolete, value: counts.obsolete, tone: 'text-slate-500' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5"
          >
            <p className={`font-display text-lg font-semibold tabular-nums ${stat.tone}`}>
              {stat.value}
            </p>
            <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Collapsible Bulk Import / Spreadsheet Paste Drawer */}
      {canManage && showImportPanel && (
        <div className="mt-4 rounded-xl border border-indigo-200/80 bg-[#F8F9FB] p-4">
          <label className="block text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <ClipboardPaste className="h-3.5 w-3.5 text-indigo-600" />
              {t.pasteLabel}
            </span>
            <textarea
              aria-label={t.pasteLabel}
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              rows={3}
              placeholder={t.pastePlaceholder}
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={doPreview}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>{t.previewPaste}</span>
            </button>
            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300">
              <Upload className="h-3.5 w-3.5" />
              <span>{t.importCsv}</span>
              <input
                aria-label={t.importCsv}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readCsv(file);
                  event.currentTarget.value = '';
                }}
              />
            </label>
            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300">
              <Upload className="h-3.5 w-3.5" />
              <span>{t.importXlsx}</span>
              <input
                aria-label={t.importXlsx}
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    void readXlsx(file).catch(() => {
                      setIsError(true);
                      setMessage(t.errXlsxRead);
                    });
                  event.currentTarget.value = '';
                }}
              />
            </label>
            <label className="ml-auto flex items-center gap-2 text-xs text-slate-600">
              <span>{t.dupLabel}</span>
              <select
                aria-label={t.dupLabel}
                value={duplicatePolicy}
                onChange={(event) => setDuplicatePolicy(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="update">{t.dupUpdate}</option>
                <option value="skip">{t.dupSkip}</option>
                <option value="duplicate">{t.dupNew}</option>
              </select>
            </label>
          </div>

          {preview.length > 0 && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {t.previewCount(preview.length)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void importRows()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t.saveBulk(preview.length)}</span>
                </button>
              </div>
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-slate-600">
                {preview.slice(0, 10).map((row, index) => (
                  <p key={index} className="truncate">
                    <span className="font-mono text-slate-400">{index + 1}.</span> {row.scenario}
                    {row.requirementRef ? ` · ${row.requirementRef}` : ''}
                    {row.expectedResult ? ` · ${row.expectedResult}` : ''}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {message && (
        <p
          role="status"
          className={`mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            isError
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{message}</span>
        </p>
      )}

      {/* Search + Status + Type Filter Toolbar */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            aria-label={t.searchPlaceholder}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <select
          aria-label={t.allStatuses}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(0);
          }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
        >
          <option value="all">{t.allStatuses}</option>
          <option value="ready">{t.statusReady}</option>
          <option value="draft">{t.statusDraft}</option>
          <option value="obsolete">{t.statusObsolete}</option>
        </select>
        <select
          aria-label={t.allTypes}
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value);
            setPage(0);
          }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
        >
          <option value="all">{t.allTypes}</option>
          <option value="functional">Functional</option>
          <option value="regression">Regression</option>
          <option value="smoke">Smoke</option>
          <option value="negative">Negative</option>
          <option value="api">API</option>
          <option value="ui">UI</option>
        </select>
        <span className="ml-auto font-mono text-xs tabular-nums text-slate-500">
          {t.pageInfo(visible.length, safePage + 1, totalPages)}
        </span>
      </div>

      {/* Compact Role-Comfortable Table */}
      <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-[#F8F9FB] text-slate-500">
            <tr>
              <th className="w-24 px-3 py-2.5 font-semibold">{t.colId}</th>
              <th className="w-32 px-3 py-2.5 font-semibold">{t.colReq}</th>
              <th className="px-3 py-2.5 font-semibold">{t.colScenario}</th>
              <th className="w-24 px-3 py-2.5 font-semibold">{t.colSteps}</th>
              <th className="w-28 px-3 py-2.5 font-semibold">{t.colPrio}</th>
              <th className="w-28 px-3 py-2.5 font-semibold">{t.colType}</th>
              <th className="w-28 px-3 py-2.5 font-semibold">{t.colStatus}</th>
              <th className="w-40 px-3 py-2.5 text-right font-semibold">{t.colActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => (
              <tr key={row.id} className="align-middle hover:bg-slate-50/80">
                <td className="px-3 py-2.5 font-mono text-xs font-semibold tabular-nums text-slate-800">
                  {row.case_key}
                </td>
                <td className="px-2 py-2">
                  <input
                    aria-label={`${t.colReq} ${row.case_key}`}
                    disabled={!canManage}
                    value={row.requirement_ref}
                    placeholder="REQ-01"
                    onChange={(event) => updateInline(row.id, 'requirement_ref', event.target.value)}
                    className="w-full rounded-md border border-transparent bg-transparent px-2 py-1.5 font-mono text-xs text-slate-700 outline-none focus:border-indigo-400 focus:bg-white"
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    aria-label={`${t.colScenario} ${row.case_key}`}
                    disabled={!canManage}
                    value={row.scenario}
                    placeholder={t.fieldScenario}
                    onChange={(event) => updateInline(row.id, 'scenario', event.target.value)}
                    className="w-full rounded-md border border-transparent bg-transparent px-2 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-400 focus:bg-white"
                  />
                </td>
                <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-500">
                  {t.stepsCount(row.steps.length)}
                </td>
                <td className="px-2 py-2">
                  <select
                    aria-label={`${t.colPrio} ${row.case_key}`}
                    disabled={!canManage}
                    value={row.priority}
                    onChange={(event) => updateInline(row.id, 'priority', event.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                  >
                    <option value="low">{t.prioLow}</option>
                    <option value="medium">{t.prioMedium}</option>
                    <option value="high">{t.prioHigh}</option>
                    <option value="urgent">{t.prioUrgent}</option>
                  </select>
                </td>
                <td className="px-2 py-2">
                  <select
                    aria-label={`${t.colType} ${row.case_key}`}
                    disabled={!canManage}
                    value={row.test_type}
                    onChange={(event) => updateInline(row.id, 'test_type', event.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                  >
                    <option value="functional">Functional</option>
                    <option value="regression">Regression</option>
                    <option value="smoke">Smoke</option>
                    <option value="negative">Negative</option>
                    <option value="api">API</option>
                    <option value="ui">UI</option>
                  </select>
                </td>
                <td className="px-2 py-2">
                  <select
                    aria-label={`${t.colStatus} ${row.case_key}`}
                    disabled={!canManage}
                    value={row.test_status}
                    onChange={(event) => updateInline(row.id, 'test_status', event.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                  >
                    <option value="ready">{t.statusReady}</option>
                    <option value="draft">{t.statusDraft}</option>
                    <option value="obsolete">{t.statusObsolete}</option>
                  </select>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditor(row)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{t.editDetails}</span>
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          row.id.startsWith('new-') ? void saveNew(row) : void save(row)
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 whitespace-nowrap hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Save className="h-3 w-3" />
                        <span>{t.save}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">
                  {t.emptyRows}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          disabled={safePage === 0}
          onClick={() => setPage((n) => Math.max(0, n - 1))}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-40"
        >
          {t.prev}
        </button>
        <button
          type="button"
          disabled={(safePage + 1) * 25 >= visible.length}
          onClick={() => setPage((n) => n + 1)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-40"
        >
          {t.next}
        </button>
      </div>

      {/* Structured Detail & Steps Modal */}
      {editingCase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditingCase(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="qa-case-editor-title"
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-indigo-600">
                  {editingCase.case_key}
                </p>
                <h3
                  id="qa-case-editor-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  {t.modalTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.modalHint}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCase(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={t.cancel}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
                  {t.fieldScenario}
                  <input
                    disabled={!canManage}
                    value={editingCase.scenario}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, scenario: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldReq}
                  <input
                    disabled={!canManage}
                    value={editingCase.requirement_ref}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, requirement_ref: event.target.value } : prev
                      )
                    }
                    placeholder="REQ-AUTH-01"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs font-normal outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldEnv}
                  <input
                    disabled={!canManage}
                    value={editingCase.test_environment}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, test_environment: event.target.value } : prev
                      )
                    }
                    placeholder="Staging / Chrome"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldPrio}
                  <select
                    disabled={!canManage}
                    value={editingCase.priority}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, priority: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                  >
                    <option value="low">{t.prioLow}</option>
                    <option value="medium">{t.prioMedium}</option>
                    <option value="high">{t.prioHigh}</option>
                    <option value="urgent">{t.prioUrgent}</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldType}
                  <select
                    disabled={!canManage}
                    value={editingCase.test_type}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, test_type: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                  >
                    <option value="functional">Functional</option>
                    <option value="regression">Regression</option>
                    <option value="smoke">Smoke</option>
                    <option value="negative">Negative</option>
                    <option value="api">API</option>
                    <option value="ui">UI</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldStatus}
                  <select
                    disabled={!canManage}
                    value={editingCase.test_status}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, test_status: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                  >
                    <option value="ready">{t.statusReady}</option>
                    <option value="draft">{t.statusDraft}</option>
                    <option value="obsolete">{t.statusObsolete}</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldPre}
                  <textarea
                    disabled={!canManage}
                    rows={2}
                    value={editingCase.preconditions}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, preconditions: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {t.fieldData}
                  <textarea
                    disabled={!canManage}
                    rows={2}
                    value={editingCase.test_data}
                    onChange={(event) =>
                      setEditingCase((prev) =>
                        prev ? { ...prev, test_data: event.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                  />
                </label>
              </div>

              {/* Structured Numbered Steps */}
              <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">{t.stepsHeading}</p>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCase((prev) =>
                          prev
                            ? {
                                ...prev,
                                steps: [...prev.steps, { action: '', expected: '' }],
                              }
                            : prev
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t.addStep}</span>
                    </button>
                  )}
                </div>

                {editingCase.steps.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">{t.noStepsYet}</p>
                ) : (
                  <ol className="mt-3 space-y-2.5">
                    {editingCase.steps.map((step, index) => (
                      <li
                        key={index}
                        className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[24px_1fr_1fr_auto]"
                      >
                        <span className="pt-1.5 font-mono text-xs font-semibold tabular-nums text-slate-400">
                          {index + 1}.
                        </span>
                        <input
                          disabled={!canManage}
                          value={step.action}
                          placeholder={t.stepAction}
                          onChange={(event) =>
                            setEditingCase((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.steps];
                              next[index] = { ...next[index], action: event.target.value };
                              return { ...prev, steps: next };
                            })
                          }
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                        />
                        <input
                          disabled={!canManage}
                          value={step.expected}
                          placeholder={t.stepExpected}
                          onChange={(event) =>
                            setEditingCase((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.steps];
                              next[index] = { ...next[index], expected: event.target.value };
                              return { ...prev, steps: next };
                            })
                          }
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                        />
                        {canManage && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCase((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      steps: prev.steps.filter((_, i) => i !== index),
                                    }
                                  : prev
                              )
                            }
                            aria-label="Hapus langkah"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                {t.fieldExpected}
                <textarea
                  disabled={!canManage}
                  rows={2}
                  value={editingCase.expected_result}
                  onChange={(event) =>
                    setEditingCase((prev) =>
                      prev ? { ...prev, expected_result: event.target.value } : prev
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {t.fieldTags}
                <input
                  disabled={!canManage}
                  value={tagsDraft}
                  onChange={(event) => setTagsDraft(event.target.value)}
                  placeholder="auth, regression, sprint-4"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-[#F8F9FB] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setEditingCase(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              {canManage && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveModalChanges()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t.saveModal}</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
