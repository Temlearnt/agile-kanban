'use client';

import {
  ensureLanSessionToken,
  getLanBearerToken,
  lanAuthHeaders,
} from './lan-session';
import {
  DEFAULT_LOCAL_COLUMNS,
  DEFAULT_PROJECT_LABELS,
  DEFAULT_PROJECT_THEME,
  getBrowserLocalProject,
  getBrowserLocalProjects,
  isLocalModeEnabled,
  upsertBrowserLocalProject,
  type LocalProjectRecord,
} from './local-store';
import type { BoardSnapshot } from './types';

export type LocalExtraData = {
  workflows: Array<Record<string, unknown>>;
  automations: Array<Record<string, unknown>>;
  filters: Array<Record<string, unknown>>;
  tokens: Array<Record<string, unknown>>;
  designLinks: Array<Record<string, unknown>>;
  annotations: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  docVersions: Record<string, Array<Record<string, unknown>>>;
  docComments: Array<Record<string, unknown>>;
  diagrams: Array<Record<string, unknown>>;
  sprints: Array<Record<string, unknown>>;
  releases: Array<Record<string, unknown>>;
  environments: Array<Record<string, unknown>>;
  testPlans: Array<Record<string, unknown>>;
  testCases: Array<Record<string, unknown>>;
  testRuns: Array<Record<string, unknown>>;
  testResults: Array<Record<string, unknown>>;
  findings: Array<Record<string, unknown>>;
  incidents: Array<Record<string, unknown>>;
  signoffs: Array<Record<string, unknown>>;
  bugReports: Array<Record<string, unknown>>;
};

export function isWorkspaceLocalMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (isLocalModeEnabled()) return true;
  try {
    return new URLSearchParams(window.location.search).get('local') === '1';
  } catch {
    return false;
  }
}

export function extractLocalExtra(data: BoardSnapshot | Record<string, unknown> | undefined): LocalExtraData {
  const src = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const arr = (k: string) => (Array.isArray(src[k]) ? (src[k] as Array<Record<string, unknown>>) : []);
  const rec = (k: string) =>
    src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])
      ? (src[k] as Record<string, Array<Record<string, unknown>>>)
      : {};

  return {
    workflows: arr('localWorkflows'),
    automations: arr('localAutomations'),
    filters: arr('localFilters'),
    tokens: arr('localTokens'),
    designLinks: arr('localDesignLinks'),
    annotations: arr('localAnnotations'),
    documents: arr('localDocuments'),
    docVersions: rec('localDocVersions'),
    docComments: arr('localDocComments'),
    diagrams: arr('localDiagrams'),
    sprints: arr('localSprints'),
    releases: arr('localReleases'),
    environments: arr('localEnvironments'),
    testPlans: arr('localTestPlans'),
    testCases: arr('localTestCases'),
    testRuns: arr('localTestRuns'),
    testResults: arr('localTestResults'),
    findings: arr('localFindings'),
    incidents: arr('localIncidents'),
    signoffs: arr('localSignoffs'),
    bugReports: arr('localBugReports'),
  };
}

export function applyLocalExtra(snapshot: BoardSnapshot, extra: LocalExtraData): BoardSnapshot {
  return {
    ...snapshot,
    localWorkflows: extra.workflows,
    localAutomations: extra.automations,
    localFilters: extra.filters,
    localTokens: extra.tokens,
    localDesignLinks: extra.designLinks,
    localAnnotations: extra.annotations,
    localDocuments: extra.documents,
    localDocVersions: extra.docVersions,
    localDocComments: extra.docComments,
    localDiagrams: extra.diagrams,
    localSprints: extra.sprints,
    localReleases: extra.releases,
    localEnvironments: extra.environments,
    localTestPlans: extra.testPlans,
    localTestCases: extra.testCases,
    localTestRuns: extra.testRuns,
    localTestResults: extra.testResults,
    localFindings: extra.findings,
    localIncidents: extra.incidents,
    localSignoffs: extra.signoffs,
    localBugReports: extra.bugReports,
  };
}

function buildFallbackRecord(projectKey: string): LocalProjectRecord {
  const existing = getBrowserLocalProject(projectKey);
  if (existing && existing.project_key === projectKey) return existing;
  const list = getBrowserLocalProjects();
  const targetKey = projectKey || list[0]?.project_key || 'local-workspace';
  const found = list.find((item) => item.project_key === targetKey);
  if (found) return found;
  const now = new Date().toISOString();
  const created: LocalProjectRecord = {
    project_key: targetKey,
    name: targetKey,
    role: 'admin',
    data: {
      schemaVersion: 2,
      columns: DEFAULT_LOCAL_COLUMNS,
      cards: [],
      history: [],
      comments: [],
      labels: DEFAULT_PROJECT_LABELS,
      modules: [],
      theme: DEFAULT_PROJECT_THEME,
    },
    revision: 1,
    release_major: 1,
    release_minor: 0,
    release_patch: 0,
    release_revision: 1,
    updated_at: now,
  };
  upsertBrowserLocalProject(created);
  return created;
}

export async function loadLocalModuleProject(projectKey: string): Promise<{
  project: LocalProjectRecord;
  extra: LocalExtraData;
  myRole: 'admin' | 'developer' | 'viewer';
  lanOnline: boolean;
}> {
  let localProj = buildFallbackRecord(projectKey);
  let myRole: 'admin' | 'developer' | 'viewer' = 'admin';
  let lanOnline = false;

  try {
    if (!getLanBearerToken()) {
      await ensureLanSessionToken();
    }
    const targetKey = localProj.project_key;
    const res = await fetch(`/api/local/workspace?project=${encodeURIComponent(targetKey)}`, {
      headers: lanAuthHeaders(),
      cache: 'no-store',
    });
    if (res.ok) {
      const body = await res.json();
      lanOnline = true;
      if (body.myRole === 'viewer' || body.myRole === 'developer' || body.myRole === 'admin') {
        myRole = body.myRole;
      }
      if (body.project?.project_key) {
        const serverProj = body.project as LocalProjectRecord;
        if (Number(serverProj.revision || 0) >= Number(localProj.revision || 0)) {
          localProj = serverProj;
          upsertBrowserLocalProject(serverProj);
        }
      }
    }
  } catch {
    // Pure browser offline fallback
  }

  return {
    project: localProj,
    extra: extractLocalExtra(localProj.data),
    myRole,
    lanOnline,
  };
}

export async function mutateLocalModuleProject(
  projectKey: string,
  mutator: (current: LocalProjectRecord, extra: LocalExtraData) => {
    project?: LocalProjectRecord;
    extra?: LocalExtraData;
  }
): Promise<{
  project: LocalProjectRecord;
  extra: LocalExtraData;
}> {
  const loaded = await loadLocalModuleProject(projectKey);
  const res = mutator(loaded.project, loaded.extra);
  const nextExtra = res.extra ?? loaded.extra;
  const baseProj = res.project ?? loaded.project;
  const nextData = applyLocalExtra(baseProj.data, nextExtra);
  const nextRevision = Number(baseProj.revision || 1) + 1;
  const updated: LocalProjectRecord = {
    ...baseProj,
    data: nextData,
    revision: nextRevision,
    updated_at: new Date().toISOString(),
  };

  upsertBrowserLocalProject(updated);

  try {
    if (!getLanBearerToken()) {
      await ensureLanSessionToken();
    }
    const putRes = await fetch(
      `/api/local/workspace?project=${encodeURIComponent(updated.project_key)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...lanAuthHeaders(),
        },
        body: JSON.stringify({
          name: updated.name,
          data: updated.data,
          expectedRevision: loaded.project.revision,
        }),
      }
    );
    if (putRes.status === 403) {
      const body = await putRes.json().catch(() => ({}));
      throw new Error(body.error || 'Akses edit ditolak untuk role Anda di WiFi LAN.');
    }
    if (putRes.status === 409) {
      const conflictBody = await putRes.json().catch(() => ({}));
      if (conflictBody.project?.project_key) {
        upsertBrowserLocalProject(conflictBody.project);
      }
      throw new Error(
        conflictBody.error ||
          'Konflik revisi lokal terdeteksi dari rekan WiFi LAN. Data terbaru telah dimuat ulang.'
      );
    }
    if (putRes.ok) {
      const putJson = await putRes.json().catch(() => null);
      if (putJson?.project?.project_key) {
        upsertBrowserLocalProject(putJson.project);
        return {
          project: putJson.project as LocalProjectRecord,
          extra: extractLocalExtra(putJson.project.data),
        };
      }
    }
  } catch (err) {
    if (err instanceof Error && /(ditolak|konflik|denied|conflict|viewer)/i.test(err.message)) {
      throw err;
    }
    // Browser-only offline mode: localStorage already updated
  }

  return { project: updated, extra: nextExtra };
}
