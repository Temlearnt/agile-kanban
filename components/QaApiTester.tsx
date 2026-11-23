'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FolderOpen,
  History,
  KeyRound,
  Layers,
  Loader2,
  Play,
  PlayCircle,
  Plus,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  evaluateApiAssertions,
  extractJsonPathValue,
  interpolateEnvVars,
  parseCurlCommand,
  parsePostmanOrOpenApi,
} from '../lib/api-test-utils.mjs';
import type { Lang } from '../lib/i18n';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type ApiEndpoint = {
  id: string;
  name: string;
  folder: string;
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  query_params: Record<string, string>;
  body: string;
  assertions: {
    expectedStatus?: string;
    maxLatencyMs?: string;
    bodyContains?: string;
    jsonPath?: string;
    jsonExpected?: string;
  };
  linked_item_key: string;
  extract_var_name?: string;
  extract_json_path?: string;
};

type ApiEnvironment = {
  id: string;
  name: string;
  variables: Record<string, string>;
  is_default: boolean;
};

type ApiRun = {
  id: string;
  collection_id: string | null;
  request_name: string;
  method: string;
  url: string;
  status_code: number | null;
  latency_ms: number | null;
  passed: boolean;
  assertion_results: Array<{ rule: string; label: string; actual: string; passed: boolean }>;
  response_headers: Record<string, string>;
  response_preview: string;
  error_message: string;
  executed_at: string;
};

type SuiteStepResult = {
  id: string;
  name: string;
  method: string;
  statusCode: number | null;
  latencyMs: number;
  passed: boolean;
  extracted?: { varName: string; value: string } | null;
};

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
  POST: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  PATCH: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900',
};

const COPY = {
  id: {
    title: 'QA API Testing Studio',
    subtitle:
      'Uji endpoint REST API dengan Environment Variables ({{VAR}}), Chained Suite Runner, impor cURL/Postman/OpenAPI, dan assertion otomatis.',
    collections: 'Koleksi Endpoint',
    newRequest: 'Request Baru',
    importBtn: 'Impor cURL / JSON',
    envLabel: 'Environment:',
    noEnv: 'Tanpa Environment',
    manageEnvBtn: 'Kelola Env',
    runSuiteBtn: 'Jalankan Suite Folder',
    runAllBtn: 'Jalankan Semua Endpoint',
    runningSuite: 'Menjalankan Suite...',
    presetsLabel: 'Contoh cepat:',
    presetPublicGet: 'GET Public JSON',
    presetPublicPost: 'POST Echo Test',
    presetLocalApi: 'Cek /api/board (Lokal)',
    noSaved: 'Belum ada endpoint tersimpan. Simpan request atau impor dari cURL/Postman/OpenAPI.',
    modeServer: 'Server Runner (Public HTTPS + SSRF Guard)',
    modeBrowser: 'Browser Same-Origin (Khusus /api/* lokal)',
    endpointName: 'Nama Skenario Uji',
    folderLabel: 'Folder / Modul',
    linkedKey: 'Link Task / TC (opsional)',
    sendBtn: 'Kirim & Uji',
    runningBtn: 'Menguji...',
    saveBtn: 'Simpan ke Koleksi',
    tabHeaders: 'Headers (JSON)',
    tabParams: 'Query Params (JSON)',
    tabBody: 'Body',
    tabAssertions: 'Assertions & Chaining',
    expectedStatus: 'Status HTTP Diharapkan',
    maxLatency: 'Batas Latensi Maks (ms)',
    bodyContains: 'Body Mengandung Teks',
    jsonPath: 'Path Field JSON (mis. userId)',
    jsonExpected: 'Nilai Field Diharapkan (opsional)',
    extractVarLabel: 'Ekstrak ke Variabel Env (Chaining)',
    extractPathLabel: 'Dari JSON Path Respons',
    ssrfHint:
      'Variabel {{NAMA}} otomatis disisipkan sebelum eksekusi. Server Runner memblokir IP private/localhost demi keamanan SSRF; gunakan Browser Same-Origin untuk /api/* aplikasi ini.',
    responseTitle: 'Hasil Respons & Assertions',
    passedBadge: 'LULUS ASSERTION',
    failedBadge: 'GAGAL ASSERTION',
    tabRespBody: 'Respons Body',
    tabRespHeaders: 'Respons Headers',
    noResponse: 'Klik "Kirim & Uji" untuk melihat respons HTTP, latensi, dan hasil assertion.',
    historyTitle: 'Riwayat Eksekusi API Test',
    noHistory: 'Belum ada riwayat eksekusi API.',
    migrationWarn: 'Simpan koleksi dan riwayat API membutuhkan migration 011 & 012.',
    errJsonHeaders: 'Format Headers harus berupa objek JSON valid.',
    errJsonParams: 'Format Query Params harus berupa objek JSON valid.',
    savedNotice: 'Endpoint berhasil disimpan ke koleksi QA.',
    envModalTitle: 'Kelola Environment Variabel ({{VAR}})',
    envNamePh: 'Nama environment (mis. Staging / Production)',
    envVarsLabel: 'Variabel JSON (mis. {"BASE_URL": "https://api.example.com"})',
    envSaveBtn: 'Simpan Environment',
    envDefaultLabel: 'Jadikan environment default',
    importModalTitle: 'Impor Request API (cURL / Postman v2.1 / OpenAPI 3.x)',
    importTabCurl: 'Tempel Perintah cURL',
    importTabJson: 'Postman / OpenAPI JSON',
    importCurlPh: 'curl -X POST https://jsonplaceholder.typicode.com/posts -H "Content-Type: application/json" -d \'{"title":"demo"}\'',
    importJsonPh: 'Tempel JSON Postman Collection v2.1 atau OpenAPI 3.x di sini...',
    importLoadCurl: 'Muat ke Editor',
    importBulkBtn: 'Impor Semua ke Koleksi',
    suiteResultTitle: 'Ringkasan Eksekusi Suite',
  },
  en: {
    title: 'QA API Testing Studio',
    subtitle:
      'Test REST APIs with Environment Variables ({{VAR}}), Chained Folder Suite Runner, cURL/Postman/OpenAPI import, and automated assertions.',
    collections: 'Saved Endpoints',
    newRequest: 'New Request',
    importBtn: 'Import cURL / JSON',
    envLabel: 'Environment:',
    noEnv: 'No Environment',
    manageEnvBtn: 'Manage Env',
    runSuiteBtn: 'Run Folder Suite',
    runAllBtn: 'Run All Endpoints',
    runningSuite: 'Running Suite...',
    presetsLabel: 'Quick starters:',
    presetPublicGet: 'GET Public JSON',
    presetPublicPost: 'POST Echo Test',
    presetLocalApi: 'Probe /api/board (Local)',
    noSaved: 'No saved endpoints yet. Save a request or import from cURL/Postman/OpenAPI.',
    modeServer: 'Server Runner (Public HTTPS + SSRF Guard)',
    modeBrowser: 'Browser Same-Origin (Local /api/* only)',
    endpointName: 'Test Scenario Name',
    folderLabel: 'Folder / Module',
    linkedKey: 'Link Task / TC (optional)',
    sendBtn: 'Send & Assert',
    runningBtn: 'Testing...',
    saveBtn: 'Save to Collection',
    tabHeaders: 'Headers (JSON)',
    tabParams: 'Query Params (JSON)',
    tabBody: 'Body',
    tabAssertions: 'Assertions & Chaining',
    expectedStatus: 'Expected HTTP Status',
    maxLatency: 'Max Latency (ms)',
    bodyContains: 'Body Contains Substring',
    jsonPath: 'JSON Field Path (e.g. userId)',
    jsonExpected: 'Expected Field Value (optional)',
    extractVarLabel: 'Extract to Env Variable (Chaining)',
    extractPathLabel: 'From Response JSON Path',
    ssrfHint:
      '{{VAR}} tokens resolve automatically before execution. Server Runner blocks private/loopback IPs for SSRF safety; use Browser Same-Origin for local /api/* routes.',
    responseTitle: 'Response & Assertion Results',
    passedBadge: 'ASSERTIONS PASSED',
    failedBadge: 'ASSERTIONS FAILED',
    tabRespBody: 'Response Body',
    tabRespHeaders: 'Response Headers',
    noResponse: 'Click "Send & Assert" to inspect HTTP status, latency, and assertion results.',
    historyTitle: 'API Test Execution History',
    noHistory: 'No API test runs executed yet.',
    migrationWarn: 'Persisting API collections and environments requires migrations 011 & 012.',
    errJsonHeaders: 'Headers must be a valid JSON object.',
    errJsonParams: 'Query Params must be a valid JSON object.',
    savedNotice: 'Endpoint saved to QA collection.',
    envModalTitle: 'Manage Environment Variables ({{VAR}})',
    envNamePh: 'Environment name (e.g. Staging / Production)',
    envVarsLabel: 'Variables JSON (e.g. {"BASE_URL": "https://api.example.com"})',
    envSaveBtn: 'Save Environment',
    envDefaultLabel: 'Set as default environment',
    importModalTitle: 'Import API Requests (cURL / Postman v2.1 / OpenAPI 3.x)',
    importTabCurl: 'Paste cURL Command',
    importTabJson: 'Postman / OpenAPI JSON',
    importCurlPh: 'curl -X POST https://jsonplaceholder.typicode.com/posts -H "Content-Type: application/json" -d \'{"title":"demo"}\'',
    importJsonPh: 'Paste Postman Collection v2.1 or OpenAPI 3.x JSON here...',
    importLoadCurl: 'Load into Editor',
    importBulkBtn: 'Bulk Import to Collection',
    suiteResultTitle: 'Suite Execution Summary',
  },
} as const;

export function QaApiTester({
  project,
  token,
  lang,
}: {
  project: string;
  token: () => Promise<string>;
  lang: Lang;
}) {
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [collections, setCollections] = useState<ApiEndpoint[]>([]);
  const [runs, setRuns] = useState<ApiRun[]>([]);
  const [environments, setEnvironments] = useState<ApiEnvironment[]>([]);
  const [selectedEnvId, setSelectedEnvId] = useState('');
  const [runtimeVars, setRuntimeVars] = useState<Record<string, string>>({});
  const [canManage, setCanManage] = useState(true);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [suiteRunning, setSuiteRunning] = useState(false);
  const [suiteResults, setSuiteResults] = useState<SuiteStepResult[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Environment Modal
  const [showEnvModal, setShowEnvModal] = useState(false);
  const [envDraftId, setEnvDraftId] = useState('');
  const [envDraftName, setEnvDraftName] = useState('Staging');
  const [envDraftVarsJson, setEnvDraftVarsJson] = useState('{\n  "BASE_URL": "https://jsonplaceholder.typicode.com"\n}');
  const [envDraftDefault, setEnvDraftDefault] = useState(false);

  // Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTab, setImportTab] = useState<'curl' | 'json'>('curl');
  const [importInput, setImportInput] = useState('');

  // Active request draft
  const [activeId, setActiveId] = useState('');
  const [execMode, setExecMode] = useState<'server' | 'browser'>('server');
  const [name, setName] = useState('Get Todo Item #1');
  const [folder, setFolder] = useState('Smoke API');
  const [linkedItemKey, setLinkedItemKey] = useState('');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [url, setUrl] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [headersJson, setHeadersJson] = useState('{\n  "Accept": "application/json"\n}');
  const [paramsJson, setParamsJson] = useState('{}');
  const [bodyFormat, setBodyFormat] = useState<'json' | 'graphql' | 'form'>('json');
  const [bodyText, setBodyText] = useState('{\n  "title": "QA Smoke Check",\n  "completed": true\n}');
  const [reqTab, setReqTab] = useState<'assertions' | 'headers' | 'params' | 'body'>('assertions');
  const [kvEditMode, setKvEditMode] = useState<'kv' | 'json'>('kv');
  const [showAuthWizard, setShowAuthWizard] = useState(false);
  const [authType, setAuthType] = useState<'bearer' | 'basic' | 'apikey'>('bearer');
  const [authPrimary, setAuthPrimary] = useState('{{AUTH_TOKEN}}');
  const [authSecondary, setAuthSecondary] = useState('');
  const [curlCopied, setCurlCopied] = useState(false);
  const [respTab, setRespTab] = useState<'body' | 'headers'>('body');

  // History Filters
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [historyMethodFilter, setHistoryMethodFilter] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState('');

  const [expectedStatus, setExpectedStatus] = useState('200');
  const [maxLatencyMs, setMaxLatencyMs] = useState('2500');
  const [bodyContains, setBodyContains] = useState('');
  const [jsonPath, setJsonPath] = useState('id');
  const [jsonExpected, setJsonExpected] = useState('1');
  const [extractVarName, setExtractVarName] = useState('');
  const [extractJsonPath, setExtractJsonPath] = useState('');

  const [latestRun, setLatestRun] = useState<ApiRun | null>(null);

  const loadData = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/qa-api-tests?project=${encodeURIComponent(project)}`, {
        headers: { Authorization: `Bearer ${await token()}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.status === 503 && data.code === 'MIGRATION_011_REQUIRED') {
        setMigrationMissing(true);
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to load QA API studio');
      setMigrationMissing(false);
      setCollections(Array.isArray(data.collections) ? data.collections : []);
      setRuns(Array.isArray(data.runs) ? data.runs : []);
      const envs: ApiEnvironment[] = Array.isArray(data.environments) ? data.environments : [];
      setEnvironments(envs);
      setSelectedEnvId((prev) => {
        if (prev && envs.some((e) => e.id === prev)) return prev;
        return envs.find((e) => e.is_default)?.id || envs[0]?.id || '';
      });
      setCanManage(Boolean(data.permissions?.qaManage ?? true));
      if (Array.isArray(data.runs) && data.runs.length > 0) {
        setLatestRun((prev) => prev || data.runs[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [project, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const activeEnvVars = useMemo(() => {
    const env = environments.find((e) => e.id === selectedEnvId);
    return { ...(env?.variables || {}), ...runtimeVars };
  }, [environments, selectedEnvId, runtimeVars]);

  const folders = useMemo(() => {
    const set = new Set(collections.map((c) => c.folder || 'General'));
    return Array.from(set);
  }, [collections]);

  const selectEndpoint = (ep: ApiEndpoint) => {
    setActiveId(ep.id);
    setName(ep.name);
    setFolder(ep.folder || 'General');
    setLinkedItemKey(ep.linked_item_key || '');
    setMethod(ep.method);
    setUrl(ep.url);
    setExecMode(ep.url.startsWith('/api/') ? 'browser' : 'server');
    setHeadersJson(JSON.stringify(ep.headers || {}, null, 2));
    setParamsJson(JSON.stringify(ep.query_params || {}, null, 2));
    setBodyText(ep.body || '');
    setExpectedStatus(String(ep.assertions?.expectedStatus || '200'));
    setMaxLatencyMs(String(ep.assertions?.maxLatencyMs || '2500'));
    setBodyContains(String(ep.assertions?.bodyContains || ''));
    setJsonPath(String(ep.assertions?.jsonPath || ''));
    setJsonExpected(String(ep.assertions?.jsonExpected || ''));
    setExtractVarName(String(ep.extract_var_name || ''));
    setExtractJsonPath(String(ep.extract_json_path || ''));
    setError('');
    setNotice('');
  };

  const resetNew = () => {
    setActiveId('');
    setName('New API Check');
    setFolder('General');
    setLinkedItemKey('');
    setMethod('GET');
    setUrl('https://jsonplaceholder.typicode.com/posts/1');
    setExecMode('server');
    setHeadersJson('{\n  "Accept": "application/json"\n}');
    setParamsJson('{}');
    setBodyText('{}');
    setExpectedStatus('200');
    setMaxLatencyMs('2000');
    setBodyContains('');
    setJsonPath('');
    setJsonExpected('');
    setExtractVarName('');
    setExtractJsonPath('');
  };

  const parseJsonObj = (raw: string, errMsg: string): Record<string, string> => {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(errMsg);
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) out[k] = String(v);
    return out;
  };

  const applyAuthHeader = () => {
    try {
      const current = parseJsonObj(headersJson, t.errJsonHeaders);
      if (authType === 'bearer') {
        current['Authorization'] = `Bearer ${authPrimary.trim()}`;
      } else if (authType === 'basic') {
        const raw = `${authPrimary}:${authSecondary}`;
        const bytes = new TextEncoder().encode(raw);
        let binary = '';
        bytes.forEach((b) => {
          binary += String.fromCharCode(b);
        });
        current['Authorization'] = `Basic ${btoa(binary)}`;
      } else {
        const headerName = authSecondary.trim() || 'X-API-Key';
        current[headerName] = authPrimary.trim();
      }
      setHeadersJson(JSON.stringify(current, null, 2));
      setShowAuthWizard(false);
      setError('');
      setNotice(lang === 'id' ? 'Header autentikasi diterapkan.' : 'Auth header applied.');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errJsonHeaders);
    }
  };

  const buildAssertions = () => ({
    expectedStatus: expectedStatus.trim(),
    maxLatencyMs: maxLatencyMs.trim(),
    bodyContains: bodyContains.trim(),
    jsonPath: jsonPath.trim(),
    jsonExpected: jsonExpected.trim(),
  });

  const handleSaveEndpoint = async () => {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const headers = parseJsonObj(headersJson, t.errJsonHeaders);
      const queryParams = parseJsonObj(paramsJson, t.errJsonParams);
      const res = await fetch('/api/qa-api-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({
          project,
          kind: 'save_endpoint',
          id: activeId || undefined,
          name,
          folder,
          method,
          url,
          headers,
          queryParams,
          body: bodyText,
          assertions: buildAssertions(),
          linkedItemKey,
          extractVarName,
          extractJsonPath,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan endpoint.');
      setActiveId(data.endpoint.id);
      setNotice(t.savedNotice);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const executeSingleRequest = async (opts: {
    epId?: string;
    reqName: string;
    reqMethod: HttpMethod;
    reqUrl: string;
    reqHeaders: Record<string, string>;
    reqParams: Record<string, string>;
    reqBody: string;
    reqBodyFormat?: 'json' | 'graphql' | 'form';
    assertions: ApiEndpoint['assertions'];
    mode: 'server' | 'browser';
    envMap: Record<string, string>;
    extVar?: string;
    extPath?: string;
  }): Promise<{ run: ApiRun; extracted: { varName: string; value: string } | null }> => {
    const resolvedUrl = String(interpolateEnvVars(opts.reqUrl, opts.envMap));
    const resolvedHeaders = interpolateEnvVars(opts.reqHeaders, opts.envMap) as Record<string, string>;
    const resolvedParams = interpolateEnvVars(opts.reqParams, opts.envMap) as Record<string, string>;
    const resolvedBody = String(interpolateEnvVars(opts.reqBody, opts.envMap));
    const jwt = await token();

    if (opts.mode === 'browser' || resolvedUrl.startsWith('/api/')) {
      if (!resolvedUrl.startsWith('/api/')) {
        throw new Error('Mode Browser Same-Origin hanya menerima path lokal diawali /api/...');
      }
      const target = new URL(resolvedUrl, window.location.origin);
      for (const [k, v] of Object.entries(resolvedParams)) {
        if (v) target.searchParams.set(k, v);
      }
      const reqHeaders = new Headers(resolvedHeaders);
      if (!reqHeaders.has('Authorization')) reqHeaders.set('Authorization', `Bearer ${jwt}`);
      if (opts.reqMethod !== 'GET' && opts.reqMethod !== 'DELETE' && resolvedBody.trim() && !reqHeaders.has('Content-Type')) {
        reqHeaders.set(
          'Content-Type',
          opts.reqBodyFormat === 'form' ? 'application/x-www-form-urlencoded' : 'application/json'
        );
      }
      const started = performance.now();
      const res = await fetch(target.toString(), {
        method: opts.reqMethod,
        headers: reqHeaders,
        body: opts.reqMethod !== 'GET' && opts.reqMethod !== 'DELETE' ? resolvedBody : undefined,
      });
      const latencyMs = Math.round(performance.now() - started);
      const text = await res.text();
      const evaluated = evaluateApiAssertions({
        status: res.status,
        latencyMs,
        bodyText: text,
        assertions: opts.assertions,
      });
      const respHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        respHeaders[k] = v;
      });
      let extracted: { varName: string; value: string } | null = null;
      if (opts.extVar && opts.extPath) {
        const resEx = extractJsonPathValue(text, opts.extPath);
        if (resEx.found && resEx.value !== undefined && resEx.value !== null) {
          extracted = {
            varName: opts.extVar,
            value: typeof resEx.value === 'object' ? JSON.stringify(resEx.value) : String(resEx.value),
          };
        }
      }
      const localRun: ApiRun = {
        id: `local-${Date.now()}`,
        collection_id: opts.epId || null,
        request_name: opts.reqName,
        method: opts.reqMethod,
        url: resolvedUrl,
        status_code: res.status,
        latency_ms: latencyMs,
        passed: evaluated.passed,
        assertion_results: evaluated.results,
        response_headers: respHeaders,
        response_preview: text.slice(0, 12_000),
        error_message: '',
        executed_at: new Date().toISOString(),
      };
      if (!migrationMissing) {
        await fetch('/api/qa-api-tests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
          body: JSON.stringify({
            project,
            kind: 'record_browser_run',
            collectionId: opts.epId || undefined,
            requestName: opts.reqName,
            method: opts.reqMethod,
            url: resolvedUrl,
            statusCode: res.status,
            latencyMs,
            responsePreview: text.slice(0, 12_000),
            assertions: opts.assertions,
          }),
        }).catch(() => undefined);
      }
      return { run: localRun, extracted };
    }

    const res = await fetch('/api/qa-api-tests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({
        project,
        kind: 'run',
        collectionId: opts.epId || undefined,
        requestName: opts.reqName,
        method: opts.reqMethod,
        url: opts.reqUrl,
        headers: opts.reqHeaders,
        queryParams: opts.reqParams,
        body: opts.reqBody,
        bodyFormat: opts.reqBodyFormat || 'json',
        assertions: opts.assertions,
        envVariables: opts.envMap,
        extractVarName: opts.extVar || '',
        extractJsonPath: opts.extPath || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Eksekusi API gagal.');
    return { run: data.run, extracted: data.extracted || null };
  };

  const handleRunTest = async () => {
    setError('');
    setNotice('');
    setRunning(true);
    try {
      const headers = parseJsonObj(headersJson, t.errJsonHeaders);
      const queryParams = parseJsonObj(paramsJson, t.errJsonParams);
      const { run, extracted } = await executeSingleRequest({
        epId: activeId || undefined,
        reqName: name,
        reqMethod: method,
        reqUrl: url,
        reqHeaders: headers,
        reqParams: queryParams,
        reqBody: bodyText,
        reqBodyFormat: bodyFormat,
        assertions: buildAssertions(),
        mode: execMode,
        envMap: activeEnvVars,
        extVar: extractVarName.trim(),
        extPath: extractJsonPath.trim(),
      });
      setLatestRun(run);
      if (extracted) {
        setRuntimeVars((prev) => ({ ...prev, [extracted.varName]: extracted.value }));
        setNotice(`Extracted {{${extracted.varName}}} = ${extracted.value.slice(0, 48)}`);
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan API test.');
    } finally {
      setRunning(false);
    }
  };

  const runQueue = async (queue: ApiEndpoint[]) => {
    if (!queue.length) return;
    setError('');
    setNotice('');
    setSuiteRunning(true);
    setSuiteResults([]);
    const workingVars: Record<string, string> = { ...activeEnvVars };
    const results: SuiteStepResult[] = [];

    try {
      for (const ep of queue) {
        try {
          const { run, extracted } = await executeSingleRequest({
            epId: ep.id,
            reqName: ep.name,
            reqMethod: ep.method,
            reqUrl: ep.url,
            reqHeaders: ep.headers || {},
            reqParams: ep.query_params || {},
            reqBody: ep.body || '',
            assertions: ep.assertions || {},
            mode: ep.url.startsWith('/api/') ? 'browser' : 'server',
            envMap: workingVars,
            extVar: ep.extract_var_name || '',
            extPath: ep.extract_json_path || '',
          });
          if (extracted) {
            workingVars[extracted.varName] = extracted.value;
          }
          results.push({
            id: ep.id,
            name: ep.name,
            method: ep.method,
            statusCode: run.status_code,
            latencyMs: run.latency_ms ?? 0,
            passed: run.passed,
            extracted,
          });
          setLatestRun(run);
        } catch {
          results.push({
            id: ep.id,
            name: ep.name,
            method: ep.method,
            statusCode: null,
            latencyMs: 0,
            passed: false,
          });
        }
        setSuiteResults([...results]);
      }
      setRuntimeVars(workingVars);
      await loadData();
    } finally {
      setSuiteRunning(false);
    }
  };

  const handleRunFolderSuite = async (targetFolder: string) => {
    const queue = collections.filter((ep) => (ep.folder || 'General') === targetFolder);
    await runQueue(queue);
  };

  const handleRunAllEndpoints = async () => {
    await runQueue(collections);
  };

  const handleSaveEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const vars = parseJsonObj(envDraftVarsJson, 'Variables harus berupa JSON object valid.');
      const res = await fetch('/api/qa-api-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({
          project,
          kind: 'save_environment',
          id: envDraftId || undefined,
          name: envDraftName,
          variables: vars,
          isDefault: envDraftDefault,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan environment.');
      setSelectedEnvId(data.environment.id);
      setShowEnvModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan environment.');
    }
  };

  const handleImportSubmit = async () => {
    setError('');
    setNotice('');
    try {
      if (importTab === 'curl') {
        const parsed = parseCurlCommand(importInput);
        setActiveId('');
        setName(`cURL ${parsed.method}`);
        setMethod(parsed.method as HttpMethod);
        setUrl(parsed.url);
        setExecMode(parsed.url.startsWith('/api/') ? 'browser' : 'server');
        setHeadersJson(JSON.stringify(parsed.headers || {}, null, 2));
        setBodyText(parsed.body || '');
        setShowImportModal(false);
        setNotice(lang === 'id' ? 'Perintah cURL dimuat ke editor.' : 'cURL loaded into editor.');
      } else {
        const endpoints = parsePostmanOrOpenApi(importInput);
        const res = await fetch('/api/qa-api-tests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
          body: JSON.stringify({ project, kind: 'bulk_import', endpoints }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal mengimpor koleksi JSON.');
        setShowImportModal(false);
        setImportInput('');
        setNotice(
          lang === 'id'
            ? `${data.imported} endpoint berhasil diimpor ke koleksi QA.`
            : `${data.imported} endpoints imported into QA collection.`
        );
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Format impor tidak valid.');
    }
  };

  const handleDeleteEndpoint = async (id: string) => {
    try {
      const res = await fetch(
        `/api/qa-api-tests?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${await token()}` } }
      );
      if (res.ok) {
        if (activeId === id) resetNew();
        await loadData();
      }
    } catch {
      // ignore
    }
  };

  const formattedResponse = useMemo(() => {
    if (!latestRun?.response_preview) return '';
    try {
      return JSON.stringify(JSON.parse(latestRun.response_preview), null, 2);
    } catch {
      return latestRun.response_preview;
    }
  }, [latestRun]);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] sm:p-6">
        {/* Header + Environment & Importer Controls */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.title}
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-500 dark:text-slate-400">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>{t.envLabel}</span>
              <select
                value={selectedEnvId}
                onChange={(e) => {
                  setSelectedEnvId(e.target.value);
                  setRuntimeVars({});
                }}
                className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">{t.noEnv}</option>
                {environments.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({Object.keys(env.variables || {}).length} vars)
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                const cur = environments.find((e) => e.id === selectedEnvId);
                setEnvDraftId(cur?.id || '');
                setEnvDraftName(cur?.name || 'Staging');
                setEnvDraftVarsJson(JSON.stringify(cur?.variables || { BASE_URL: 'https://jsonplaceholder.typicode.com' }, null, 2));
                setEnvDraftDefault(Boolean(cur?.is_default));
                setShowEnvModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Settings2 className="h-3.5 w-3.5" /> {t.manageEnvBtn}
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400"
            >
              <Upload className="h-3.5 w-3.5" /> {t.importBtn}
            </button>
          </div>
        </div>

        {/* Presets + Suite Runner */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-medium text-slate-500 dark:text-slate-400">{t.presetsLabel}</span>
            <button
              type="button"
              onClick={() => {
                setActiveId('');
                setExecMode('server');
                setMethod('GET');
                setName('JSONPlaceholder GET Todo');
                setUrl('https://jsonplaceholder.typicode.com/todos/1');
                setExpectedStatus('200');
                setJsonPath('id');
                setJsonExpected('1');
                setBodyContains('delectus');
              }}
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t.presetPublicGet}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveId('');
                setExecMode('server');
                setMethod('POST');
                setName('JSONPlaceholder Create Post');
                setUrl('https://jsonplaceholder.typicode.com/posts');
                setBodyText('{\n  "title": "QA Regression",\n  "body": "API contract ok",\n  "userId": 1\n}');
                setExpectedStatus('201');
                setJsonPath('title');
                setJsonExpected('QA Regression');
                setBodyContains('');
              }}
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t.presetPublicPost}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveId('');
                setExecMode('browser');
                setMethod('GET');
                setName('Local Project Board API');
                setUrl(`/api/board?project=${encodeURIComponent(project)}`);
                setExpectedStatus('200');
                setJsonPath('project.project_key');
                setJsonExpected(project);
                setBodyContains('');
              }}
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t.presetLocalApi}
            </button>
          </div>

          {folders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={suiteRunning}
                onClick={() => void handleRunFolderSuite(folder || folders[0])}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap hover:bg-emerald-700 disabled:opacity-50"
              >
                {suiteRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
                <span>
                  {suiteRunning ? t.runningSuite : `${t.runSuiteBtn}: ${folder || folders[0]}`}
                </span>
              </button>
              <button
                type="button"
                disabled={suiteRunning}
                onClick={() => void handleRunAllEndpoints()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                <span>{t.runAllBtn} ({collections.length})</span>
              </button>
            </div>
          )}
        </div>

        {Object.keys(activeEnvVars).length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-indigo-200/70 bg-indigo-50/40 px-3 py-2 text-[11px] dark:border-indigo-900/50 dark:bg-indigo-950/20">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">Active Vars:</span>
            {Object.entries(activeEnvVars).slice(0, 6).map(([k, v]) => (
              <span key={k} className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {`{{${k}}}`} = {v.length > 24 ? `${v.slice(0, 24)}…` : v}
              </span>
            ))}
          </div>
        )}

        {suiteResults && suiteResults.length > 0 && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                {t.suiteResultTitle}
              </span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {suiteResults.filter((s) => s.passed).length}/{suiteResults.length} PASS
              </span>
            </div>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {suiteResults.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    <b className="font-mono">{step.method}</b> {step.name}
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                      step.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {step.statusCode ?? 'ERR'} · {step.latencyMs}ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {migrationMissing && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
            {t.migrationWarn}
          </p>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[260px_1fr]">
          {/* Left Saved Collection Sidebar */}
          <aside className="flex flex-col rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <FolderOpen className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {t.collections}
              </span>
              <button
                type="button"
                onClick={resetNew}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400"
              >
                <Plus className="h-3 w-3" /> {t.newRequest}
              </button>
            </div>

            {loading ? (
              <div className="py-8 text-center">
                <Loader2 className="mx-auto h-4 w-4 animate-spin text-indigo-600" />
              </div>
            ) : collections.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-white p-4 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                {t.noSaved}
              </p>
            ) : (
              <ul className="max-h-[440px] space-y-1.5 overflow-y-auto">
                {collections.map((ep) => (
                  <li
                    key={ep.id}
                    className={`group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                      activeId === ep.id
                        ? 'border-indigo-300 bg-white shadow-2xs dark:border-indigo-600 dark:bg-slate-800'
                        : 'border-transparent bg-white/70 hover:border-slate-200 hover:bg-white dark:bg-slate-800/50 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectEndpoint(ep)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            METHOD_COLORS[ep.method] || METHOD_COLORS.GET
                          }`}
                        >
                          {ep.method}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {ep.name}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                        {ep.folder} {ep.linked_item_key ? `· ${ep.linked_item_key}` : ''}
                      </p>
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteEndpoint(ep.id)}
                        className="p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-600"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </aside>

          {/* Right Request & Response Studio */}
          <div className="min-w-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {t.endpointName}
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {t.folderLabel}
                <input
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {t.linkedKey}
                <input
                  value={linkedItemKey}
                  onChange={(e) => setLinkedItemKey(e.target.value)}
                  placeholder="FB-12 / TC-001"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            {/* Execution Mode & URL Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-[#F8F9FB] p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setExecMode('server')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    execMode === 'server'
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-900 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.modeServer}
                </button>
                <button
                  type="button"
                  onClick={() => setExecMode('browser')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    execMode === 'browser'
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-900 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.modeBrowser}
                </button>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> SSRF Protected
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-28"
              >
                {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={execMode === 'browser' ? '/api/board?project=...' : 'https://api.example.com/v1/health'}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={running || !url.trim()}
                onClick={() => void handleRunTest()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-indigo-700 disabled:opacity-50"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                <span>{running ? t.runningBtn : t.sendBtn}</span>
              </button>
              <button
                type="button"
                disabled={saving || migrationMissing || !name.trim() || !url.trim()}
                onClick={() => void handleSaveEndpoint()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{t.saveBtn}</span>
              </button>
              <button
                type="button"
                disabled={!url.trim()}
                onClick={() => {
                  try {
                    const hdrs = parseJsonObj(headersJson, t.errJsonHeaders);
                    const qParams = parseJsonObj(paramsJson, t.errJsonParams);
                    const resolvedUrl = String(interpolateEnvVars(url, activeEnvVars));
                    const fullUrl = Object.keys(qParams).length
                      ? `${resolvedUrl}${resolvedUrl.includes('?') ? '&' : '?'}${new URLSearchParams(
                          interpolateEnvVars(qParams, activeEnvVars) as Record<string, string>
                        ).toString()}`
                      : resolvedUrl;
                    const parts = [`curl -X ${method} '${fullUrl.replace(/'/g, "'\\''")}'`];
                    for (const [k, v] of Object.entries(interpolateEnvVars(hdrs, activeEnvVars) as Record<string, string>)) {
                      parts.push(`  -H '${k}: ${String(v).replace(/'/g, "'\\''")}'`);
                    }
                    if (method !== 'GET' && method !== 'DELETE' && bodyText.trim()) {
                      const resolvedBody = String(interpolateEnvVars(bodyText, activeEnvVars));
                      parts.push(`  -d '${resolvedBody.replace(/'/g, "'\\''")}'`);
                    }
                    void navigator.clipboard.writeText(parts.join(' \\\n'));
                    setCurlCopied(true);
                    window.setTimeout(() => setCurlCopied(false), 1800);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Invalid JSON');
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {curlCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{curlCopied ? 'cURL Copied' : 'Copy cURL'}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.ssrfHint}</p>

            {/* Request Tabs */}
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
                {(
                  [
                    ['assertions', t.tabAssertions],
                    ['headers', t.tabHeaders],
                    ['params', t.tabParams],
                    ['body', t.tabBody],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReqTab(key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      reqTab === key
                        ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-800 dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                {reqTab === 'assertions' && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {t.expectedStatus}
                      <input
                        value={expectedStatus}
                        onChange={(e) => setExpectedStatus(e.target.value)}
                        placeholder="200"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {t.maxLatency}
                      <input
                        value={maxLatencyMs}
                        onChange={(e) => setMaxLatencyMs(e.target.value)}
                        placeholder="1500"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {t.bodyContains}
                      <input
                        value={bodyContains}
                        onChange={(e) => setBodyContains(e.target.value)}
                        placeholder="ok"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                      {t.jsonPath}
                      <input
                        value={jsonPath}
                        onChange={(e) => setJsonPath(e.target.value)}
                        placeholder="data.status"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {t.jsonExpected}
                      <input
                        value={jsonExpected}
                        onChange={(e) => setJsonExpected(e.target.value)}
                        placeholder="true"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {t.extractVarLabel}
                      <input
                        value={extractVarName}
                        onChange={(e) => setExtractVarName(e.target.value)}
                        placeholder="AUTH_TOKEN"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                      {t.extractPathLabel}
                      <input
                        value={extractJsonPath}
                        onChange={(e) => setExtractJsonPath(e.target.value)}
                        placeholder="data.token"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                )}

                {(reqTab === 'headers' || reqTab === 'params') && (() => {
                  const rawJson = reqTab === 'headers' ? headersJson : paramsJson;
                  const setRawJson = reqTab === 'headers' ? setHeadersJson : setParamsJson;
                  let entries: Array<[string, string]> = [];
                  let validObj = true;
                  try {
                    const parsed = JSON.parse(rawJson.trim() || '{}');
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                      entries = Object.entries(parsed).map(([k, v]) => [k, String(v ?? '')]);
                    } else {
                      validObj = false;
                    }
                  } catch {
                    validObj = false;
                  }
                  const commitEntries = (nextEntries: Array<[string, string]>) => {
                    const obj: Record<string, string> = {};
                    for (const [k, v] of nextEntries) {
                      if (k) obj[k] = v;
                    }
                    setRawJson(JSON.stringify(obj, null, 2));
                  };
                  return (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {reqTab === 'headers'
                            ? lang === 'id' ? 'Daftar Header HTTP' : 'HTTP Request Headers'
                            : lang === 'id' ? 'Parameter Query URL' : 'URL Query Parameters'}
                        </span>
                        <div className="flex items-center gap-2">
                          {reqTab === 'headers' && (
                            <button
                              type="button"
                              onClick={() => setShowAuthWizard((v) => !v)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                showAuthWizard
                                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                              }`}
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>Auth Helper</span>
                            </button>
                          )}
                          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={() => setKvEditMode('kv')}
                              className={`rounded px-2 py-0.5 font-semibold ${
                                kvEditMode === 'kv' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Key-Value
                            </button>
                            <button
                              type="button"
                              onClick={() => setKvEditMode('json')}
                              className={`rounded px-2 py-0.5 font-semibold ${
                                kvEditMode === 'json' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              JSON
                            </button>
                          </div>
                        </div>
                      </div>
                      {reqTab === 'headers' && showAuthWizard && (
                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/20">
                          <div className="grid gap-2 sm:grid-cols-[130px_1fr_1fr_auto] sm:items-end">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {lang === 'id' ? 'Skema Auth' : 'Auth Scheme'}
                              <select
                                value={authType}
                                onChange={(e) => {
                                  const nextType = e.target.value as 'bearer' | 'basic' | 'apikey';
                                  setAuthType(nextType);
                                  if (nextType === 'bearer') {
                                    setAuthPrimary('{{AUTH_TOKEN}}');
                                    setAuthSecondary('');
                                  } else if (nextType === 'basic') {
                                    setAuthPrimary('');
                                    setAuthSecondary('');
                                  } else {
                                    setAuthPrimary('{{API_KEY}}');
                                    setAuthSecondary('X-API-Key');
                                  }
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              >
                                <option value="bearer">Bearer Token</option>
                                <option value="basic">Basic Auth</option>
                                <option value="apikey">API Key</option>
                              </select>
                            </label>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {authType === 'basic' ? 'Username' : authType === 'apikey' ? 'API Key Value' : 'Token'}
                              <input
                                value={authPrimary}
                                onChange={(e) => setAuthPrimary(e.target.value)}
                                placeholder={authType === 'basic' ? 'user' : '{{AUTH_TOKEN}}'}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                            </label>
                            {authType !== 'bearer' ? (
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                {authType === 'basic' ? 'Password' : 'Header Name'}
                                <input
                                  type={authType === 'basic' ? 'password' : 'text'}
                                  value={authSecondary}
                                  onChange={(e) => setAuthSecondary(e.target.value)}
                                  placeholder={authType === 'basic' ? '••••••••' : 'X-API-Key'}
                                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                              </label>
                            ) : (
                              <div className="hidden sm:block" />
                            )}
                            <button
                              type="button"
                              onClick={applyAuthHeader}
                              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                            >
                              {lang === 'id' ? 'Sisipkan Header' : 'Apply Header'}
                            </button>
                          </div>
                        </div>
                      )}
                      {kvEditMode === 'kv' && validObj ? (
                        <div className="space-y-1.5">
                          {entries.map(([k, v], idx) => (
                            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                              <input
                                value={k}
                                placeholder="Key"
                                onChange={(e) => {
                                  const next = [...entries];
                                  next[idx] = [e.target.value, v];
                                  commitEntries(next);
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <input
                                value={v}
                                placeholder="Value"
                                onChange={(e) => {
                                  const next = [...entries];
                                  next[idx] = [k, e.target.value];
                                  commitEntries(next);
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => commitEntries(entries.filter((_, i) => i !== idx))}
                                className="rounded-lg border border-slate-200 bg-white px-2 text-slate-400 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900"
                                aria-label="Remove row"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...entries, [`key_${entries.length + 1}`, ''] as [string, string]];
                              commitEntries(next);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Tambah Baris' : 'Add Row'}</span>
                          </button>
                        </div>
                      ) : (
                        <textarea
                          rows={4}
                          value={rawJson}
                          onChange={(e) => setRawJson(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      )}
                    </div>
                  );
                })()}
                {reqTab === 'body' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                        {(
                          [
                            ['json', 'JSON'],
                            ['graphql', 'GraphQL'],
                            ['form', 'Form URL-Encoded'],
                          ] as const
                        ).map(([fmt, label]) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => {
                              setBodyFormat(fmt);
                              if (fmt === 'graphql' && !bodyText.includes('"query"')) {
                                setBodyText('{\n  "query": "query { viewer { id } }",\n  "variables": {}\n}');
                              } else if (fmt === 'form' && bodyText.trim().startsWith('{')) {
                                setBodyText('grant_type=client_credentials&scope=read');
                              }
                            }}
                            className={`rounded px-2.5 py-1 font-semibold ${
                              bodyFormat === fmt
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        Content-Type: {bodyFormat === 'form' ? 'application/x-www-form-urlencoded' : 'application/json'}
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                {notice}
              </p>
            )}

            {/* Response & Assertion Output */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{t.responseTitle}</span>
                {latestRun && (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                        latestRun.passed
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      {latestRun.passed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {latestRun.passed ? t.passedBadge : t.failedBadge}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      HTTP {latestRun.status_code ?? 'ERR'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Clock className="h-3 w-3" /> {latestRun.latency_ms ?? 0} ms
                    </span>
                  </div>
                )}
              </div>

              {!latestRun ? (
                <p className="py-8 text-center text-xs text-slate-400">{t.noResponse}</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {latestRun.error_message && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 font-mono text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                      {latestRun.error_message}
                    </p>
                  )}

                  {Array.isArray(latestRun.assertion_results) && latestRun.assertion_results.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {latestRun.assertion_results.map((ar, idx) => (
                        <div
                          key={idx}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                            ar.passed
                              ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-rose-200 bg-rose-50/50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {ar.passed ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                            {ar.label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums">{ar.actual}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setRespTab('body')}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        respTab === 'body'
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {t.tabRespBody}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRespTab('headers')}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        respTab === 'headers'
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {t.tabRespHeaders}
                    </button>
                  </div>

                  {respTab === 'body' ? (
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100 dark:border-slate-800">
                      {formattedResponse || '(empty body)'}
                    </pre>
                  ) : (
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                      {JSON.stringify(latestRun.response_headers || {}, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Execution History Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            {t.historyTitle}
          </h3>
          {runs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder={lang === 'id' ? 'Cari URL / skenario…' : 'Search URL / scenario…'}
                  className="rounded-lg border border-slate-200 bg-[#F8F9FB] py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={historyMethodFilter}
                onChange={(e) => setHistoryMethodFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{lang === 'id' ? 'Semua Method' : 'All Methods'}</option>
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value as 'all' | 'pass' | 'fail')}
                className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{lang === 'id' ? 'Semua Hasil' : 'All Results'}</option>
                <option value="pass">PASS</option>
                <option value="fail">FAIL</option>
              </select>
            </div>
          )}
        </div>
        {runs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.noHistory}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Scenario</th>
                  <th className="py-2 pr-3 font-semibold">Endpoint</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Latency</th>
                  <th className="py-2 pr-3 font-semibold">Assertions</th>
                  <th className="py-2 font-semibold">Executed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {runs
                  .filter((run) => {
                    if (historyStatusFilter === 'pass' && !run.passed) return false;
                    if (historyStatusFilter === 'fail' && run.passed) return false;
                    if (historyMethodFilter !== 'all' && run.method !== historyMethodFilter) return false;
                    if (historySearch.trim()) {
                      const q = historySearch.toLowerCase();
                      if (!`${run.request_name} ${run.url}`.toLowerCase().includes(q)) return false;
                    }
                    return true;
                  })
                  .slice(0, 20)
                  .map((run) => (
                    <tr
                      key={run.id}
                      onClick={() => setLatestRun(run)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{run.request_name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{run.method}</span>{' '}
                        <span className="inline-block max-w-[260px] truncate align-bottom">{run.url}</span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{run.status_code ?? 'ERR'}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{run.latency_ms ?? 0} ms</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            run.passed
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                          }`}
                        >
                          {run.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-[11px] tabular-nums text-slate-400">
                        {new Date(run.executed_at).toLocaleString(locale)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Environment Modal */}
      {showEnvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.envModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowEnvModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEnv(e)} className="mt-4 space-y-3">
              <input
                required
                value={envDraftName}
                onChange={(e) => setEnvDraftName(e.target.value)}
                placeholder={t.envNamePh}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {t.envVarsLabel}
                <textarea
                  rows={6}
                  value={envDraftVarsJson}
                  onChange={(e) => setEnvDraftVarsJson(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={envDraftDefault}
                  onChange={(e) => setEnvDraftDefault(e.target.checked)}
                />
                <span>{t.envDefaultLabel}</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEnvModal(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {t.envSaveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal (cURL / Postman / OpenAPI) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.importModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 inline-flex gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] p-1 text-xs dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setImportTab('curl')}
                className={`rounded-md px-3 py-1 font-semibold ${
                  importTab === 'curl' ? 'bg-white text-indigo-700 dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.importTabCurl}
              </button>
              <button
                type="button"
                onClick={() => setImportTab('json')}
                className={`rounded-md px-3 py-1 font-semibold ${
                  importTab === 'json' ? 'bg-white text-indigo-700 dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.importTabJson}
              </button>
            </div>
            <textarea
              rows={8}
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder={importTab === 'curl' ? t.importCurlPh : t.importJsonPh}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!importInput.trim()}
                onClick={() => void handleImportSubmit()}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {importTab === 'curl' ? t.importLoadCurl : t.importBulkBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
