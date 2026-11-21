'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderOpen,
  History,
  Loader2,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { evaluateApiAssertions } from '../lib/api-test-utils.mjs';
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

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  POST: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  PATCH: 'bg-sky-50 text-sky-700 border-sky-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
};

const COPY = {
  id: {
    title: 'QA API Testing Studio',
    subtitle:
      'Uji endpoint REST API, validasi status HTTP, latensi, dan struktur payload JSON dengan aturan assertion otomatis.',
    collections: 'Koleksi Endpoint',
    newRequest: 'Request Baru',
    presetsLabel: 'Contoh cepat:',
    presetPublicGet: 'GET Public JSON',
    presetPublicPost: 'POST Echo Test',
    presetLocalApi: 'Cek /api/board (Lokal)',
    noSaved: 'Belum ada endpoint tersimpan. Simpan request agar tim QA dapat mengulang uji kapan saja.',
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
    tabBody: 'Body JSON',
    tabAssertions: 'Assertions Otomatis',
    expectedStatus: 'Status HTTP Diharapkan',
    maxLatency: 'Batas Latensi Maks (ms)',
    bodyContains: 'Body Mengandung Teks',
    jsonPath: 'Path Field JSON (mis. userId)',
    jsonExpected: 'Nilai Field Diharapkan (opsional)',
    ssrfHint:
      'Server Runner memblokir IP private/localhost/metadata demi keamanan SSRF. Gunakan mode Browser Same-Origin untuk menguji /api/* aplikasi ini.',
    responseTitle: 'Hasil Respons & Assertions',
    passedBadge: 'LULUS ASSERTION',
    failedBadge: 'GAGAL ASSERTION',
    tabRespBody: 'Respons Body',
    tabRespHeaders: 'Respons Headers',
    noResponse: 'Klik "Kirim & Uji" untuk melihat respons HTTP, latensi, dan hasil assertion.',
    historyTitle: 'Riwayat Eksekusi API Test',
    noHistory: 'Belum ada riwayat eksekusi API.',
    migrationWarn: 'Simpan koleksi dan riwayat API membutuhkan migration 011_enterprise_features.sql.',
    errJsonHeaders: 'Format Headers harus berupa objek JSON valid.',
    errJsonParams: 'Format Query Params harus berupa objek JSON valid.',
    savedNotice: 'Endpoint berhasil disimpan ke koleksi QA.',
  },
  en: {
    title: 'QA API Testing Studio',
    subtitle:
      'Test REST API endpoints, verify HTTP status codes, latency SLA, and JSON payloads with automated assertions.',
    collections: 'Saved Endpoints',
    newRequest: 'New Request',
    presetsLabel: 'Quick starters:',
    presetPublicGet: 'GET Public JSON',
    presetPublicPost: 'POST Echo Test',
    presetLocalApi: 'Probe /api/board (Local)',
    noSaved: 'No saved endpoints yet. Save a request so QA can rerun regression checks anytime.',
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
    tabBody: 'Body JSON',
    tabAssertions: 'Automated Assertions',
    expectedStatus: 'Expected HTTP Status',
    maxLatency: 'Max Latency (ms)',
    bodyContains: 'Body Contains Substring',
    jsonPath: 'JSON Field Path (e.g. userId)',
    jsonExpected: 'Expected Field Value (optional)',
    ssrfHint:
      'Server Runner blocks private/loopback/metadata IPs for SSRF safety. Use Browser Same-Origin mode to probe local /api/* routes.',
    responseTitle: 'Response & Assertion Results',
    passedBadge: 'ASSERTIONS PASSED',
    failedBadge: 'ASSERTIONS FAILED',
    tabRespBody: 'Response Body',
    tabRespHeaders: 'Response Headers',
    noResponse: 'Click "Send & Assert" to inspect HTTP status, latency, and assertion results.',
    historyTitle: 'API Test Execution History',
    noHistory: 'No API test runs executed yet.',
    migrationWarn: 'Persisting API collections and run history requires migration 011_enterprise_features.sql.',
    errJsonHeaders: 'Headers must be a valid JSON object.',
    errJsonParams: 'Query Params must be a valid JSON object.',
    savedNotice: 'Endpoint saved to QA collection.',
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
  const [canManage, setCanManage] = useState(true);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
  const [bodyText, setBodyText] = useState('{\n  "title": "QA Smoke Check",\n  "completed": true\n}');
  const [reqTab, setReqTab] = useState<'assertions' | 'headers' | 'params' | 'body'>('assertions');
  const [respTab, setRespTab] = useState<'body' | 'headers'>('body');

  const [expectedStatus, setExpectedStatus] = useState('200');
  const [maxLatencyMs, setMaxLatencyMs] = useState('2500');
  const [bodyContains, setBodyContains] = useState('');
  const [jsonPath, setJsonPath] = useState('id');
  const [jsonExpected, setJsonExpected] = useState('1');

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
      setCanManage(Boolean(data.permissions?.qaManage ?? true));
      if (Array.isArray(data.runs) && data.runs.length > 0 && !latestRun) {
        setLatestRun(data.runs[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [project, token, latestRun]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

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

  const handleRunTest = async () => {
    setError('');
    setNotice('');
    setRunning(true);
    try {
      const headers = parseJsonObj(headersJson, t.errJsonHeaders);
      const queryParams = parseJsonObj(paramsJson, t.errJsonParams);
      const assertions = buildAssertions();

      if (execMode === 'browser') {
        if (!url.startsWith('/api/')) {
          throw new Error('Mode Browser Same-Origin hanya menerima path lokal diawali /api/...');
        }
        const target = new URL(url, window.location.origin);
        for (const [k, v] of Object.entries(queryParams)) {
          if (v) target.searchParams.set(k, v);
        }
        const jwt = await token();
        const reqHeaders = new Headers(headers);
        if (!reqHeaders.has('Authorization')) reqHeaders.set('Authorization', `Bearer ${jwt}`);
        if (method !== 'GET' && method !== 'DELETE' && bodyText.trim() && !reqHeaders.has('Content-Type')) {
          reqHeaders.set('Content-Type', 'application/json');
        }
        const started = performance.now();
        const res = await fetch(target.toString(), {
          method,
          headers: reqHeaders,
          body: method !== 'GET' && method !== 'DELETE' ? bodyText : undefined,
        });
        const latencyMs = Math.round(performance.now() - started);
        const text = await res.text();
        const evaluated = evaluateApiAssertions({
          status: res.status,
          latencyMs,
          bodyText: text,
          assertions,
        });
        const respHeaders: Record<string, string> = {};
        res.headers.forEach((v, k) => {
          respHeaders[k] = v;
        });
        const localRun: ApiRun = {
          id: `local-${Date.now()}`,
          collection_id: activeId || null,
          request_name: name,
          method,
          url,
          status_code: res.status,
          latency_ms: latencyMs,
          passed: evaluated.passed,
          assertion_results: evaluated.results,
          response_headers: respHeaders,
          response_preview: text.slice(0, 12_000),
          error_message: '',
          executed_at: new Date().toISOString(),
        };
        setLatestRun(localRun);

        if (!migrationMissing) {
          await fetch('/api/qa-api-tests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
            body: JSON.stringify({
              project,
              kind: 'record_browser_run',
              collectionId: activeId || undefined,
              requestName: name,
              method,
              url,
              statusCode: res.status,
              latencyMs,
              responsePreview: text.slice(0, 12_000),
              assertions,
            }),
          }).catch(() => undefined);
          await loadData();
        }
      } else {
        const res = await fetch('/api/qa-api-tests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
          body: JSON.stringify({
            project,
            kind: 'run',
            collectionId: activeId || undefined,
            requestName: name,
            method,
            url,
            headers,
            queryParams,
            body: bodyText,
            assertions,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Eksekusi API gagal.');
        setLatestRun(data.run);
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan API test.');
    } finally {
      setRunning(false);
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
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">{t.title}</h2>
            <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-medium text-slate-500">{t.presetsLabel}</span>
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
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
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
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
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
              className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
            >
              {t.presetLocalApi}
            </button>
          </div>
        </div>

        {migrationMissing && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {t.migrationWarn}
          </p>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[260px_1fr]">
          {/* Left Saved Collection Sidebar */}
          <aside className="flex flex-col rounded-xl border border-slate-200 bg-[#F8F9FB] p-3">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <FolderOpen className="h-3.5 w-3.5 text-indigo-600" />
                {t.collections}
              </span>
              <button
                type="button"
                onClick={resetNew}
                className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-indigo-600 border border-slate-200 hover:border-indigo-300"
              >
                <Plus className="h-3 w-3" /> {t.newRequest}
              </button>
            </div>

            {loading ? (
              <div className="py-8 text-center">
                <Loader2 className="mx-auto h-4 w-4 animate-spin text-indigo-600" />
              </div>
            ) : collections.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-white p-4 text-center text-[11px] text-slate-500">
                {t.noSaved}
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-[420px] overflow-y-auto">
                {collections.map((ep) => (
                  <li
                    key={ep.id}
                    className={`group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                      activeId === ep.id
                        ? 'border-indigo-300 bg-white shadow-2xs'
                        : 'border-transparent bg-white/70 hover:bg-white hover:border-slate-200'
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
                        <span className="truncate text-xs font-semibold text-slate-800">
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
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600"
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
              <label className="block text-[11px] font-semibold text-slate-600">
                {t.endpointName}
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500"
                />
              </label>
              <label className="block text-[11px] font-semibold text-slate-600">
                {t.folderLabel}
                <input
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                />
              </label>
              <label className="block text-[11px] font-semibold text-slate-600">
                {t.linkedKey}
                <input
                  value={linkedItemKey}
                  onChange={(e) => setLinkedItemKey(e.target.value)}
                  placeholder="FB-12 / TC-001"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500"
                />
              </label>
            </div>

            {/* Execution Mode & URL Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-[#F8F9FB] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setExecMode('server')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    execMode === 'server' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t.modeServer}
                </button>
                <button
                  type="button"
                  onClick={() => setExecMode('browser')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    execMode === 'browser' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t.modeBrowser}
                </button>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> SSRF Protected
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-800 sm:w-28"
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
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500"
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
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{t.saveBtn}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500">{t.ssrfHint}</p>

            {/* Request Tabs */}
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3">
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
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
                      reqTab === key ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                {reqTab === 'assertions' && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      {t.expectedStatus}
                      <input
                        value={expectedStatus}
                        onChange={(e) => setExpectedStatus(e.target.value)}
                        placeholder="200"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      {t.maxLatency}
                      <input
                        value={maxLatencyMs}
                        onChange={(e) => setMaxLatencyMs(e.target.value)}
                        placeholder="1500"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      {t.bodyContains}
                      <input
                        value={bodyContains}
                        onChange={(e) => setBodyContains(e.target.value)}
                        placeholder="ok"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600 sm:col-span-2">
                      {t.jsonPath}
                      <input
                        value={jsonPath}
                        onChange={(e) => setJsonPath(e.target.value)}
                        placeholder="data.status"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      {t.jsonExpected}
                      <input
                        value={jsonExpected}
                        onChange={(e) => setJsonExpected(e.target.value)}
                        placeholder="true"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}

                {reqTab === 'headers' && (
                  <textarea
                    rows={4}
                    value={headersJson}
                    onChange={(e) => setHeadersJson(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500"
                  />
                )}
                {reqTab === 'params' && (
                  <textarea
                    rows={4}
                    value={paramsJson}
                    onChange={(e) => setParamsJson(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500"
                  />
                )}
                {reqTab === 'body' && (
                  <textarea
                    rows={5}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs outline-none focus:border-indigo-500"
                  />
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                {notice}
              </p>
            )}

            {/* Response & Assertion Output */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <span className="text-xs font-semibold text-slate-800">{t.responseTitle}</span>
                {latestRun && (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                        latestRun.passed
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {latestRun.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {latestRun.passed ? t.passedBadge : t.failedBadge}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                      HTTP {latestRun.status_code ?? 'ERR'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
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
                    <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 font-mono text-xs text-rose-700">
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
                              ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                              : 'border-rose-200 bg-rose-50/50 text-rose-800'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {ar.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                            )}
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
                        respTab === 'body' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'
                      }`}
                    >
                      {t.tabRespBody}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRespTab('headers')}
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        respTab === 'headers' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'
                      }`}
                    >
                      {t.tabRespHeaders}
                    </button>
                  </div>

                  {respTab === 'body' ? (
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                      {formattedResponse || '(empty body)'}
                    </pre>
                  ) : (
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 font-mono text-[11px] text-slate-700">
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
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
          <History className="h-4 w-4 text-indigo-600" />
          {t.historyTitle}
        </h3>
        {runs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">{t.noHistory}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Scenario</th>
                  <th className="py-2 pr-3 font-semibold">Endpoint</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Latency</th>
                  <th className="py-2 pr-3 font-semibold">Assertions</th>
                  <th className="py-2 font-semibold">Executed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.slice(0, 12).map((run) => (
                  <tr
                    key={run.id}
                    onClick={() => setLatestRun(run)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{run.request_name}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">
                      <span className="font-bold text-slate-700">{run.method}</span>{' '}
                      <span className="inline-block max-w-[260px] truncate align-bottom">{run.url}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{run.status_code ?? 'ERR'}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{run.latency_ms ?? 0} ms</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          run.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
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
    </div>
  );
}
