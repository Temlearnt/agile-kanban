#!/usr/bin/env node
/**
 * FlowBoard Official Stdio MCP Server (Model Context Protocol)
 * Connects Cursor, Claude Code, Gemini CLI, Windsurf, or VS Code Copilot directly to FlowBoard /api/mcp.
 *
 * Env:
 *   FLOWBOARD_SITE_URL  (default: https://agilekanban.vercel.app or ~/.flowboard/config.json)
 *   FLOWBOARD_TOKEN     (Personal Access Token fb_pat_...; falls back to ~/.flowboard/auth.json)
 *   FLOWBOARD_PROJECT   (default project_key; falls back to .kanban/project.json in cwd)
 */
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

async function readJsonSafe(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

async function resolveRuntime() {
  const appDir = path.join(homedir(), '.flowboard');
  const [config, auth, localProj] = await Promise.all([
    readJsonSafe(path.join(appDir, 'config.json')),
    readJsonSafe(path.join(appDir, 'auth.json')),
    readJsonSafe(path.join(process.cwd(), '.kanban', 'project.json')),
  ]);

  const siteUrl = String(
    process.env.FLOWBOARD_SITE_URL || config?.siteUrl || auth?.siteUrl || 'https://agilekanban.vercel.app'
  ).replace(/\/+$/, '');
  const token = String(
    process.env.FLOWBOARD_TOKEN || auth?.patToken || auth?.session?.access_token || ''
  ).trim();
  const defaultProject = String(process.env.FLOWBOARD_PROJECT || localProj?.key || '').trim();

  return { siteUrl, token, defaultProject };
}

function sendLine(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    sendLine({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } });
    return;
  }

  // Notifications without an id do not expect a JSON-RPC response
  if (msg.id === undefined || msg.id === null) {
    if (msg.method === 'notifications/initialized') return;
  }

  const runtime = await resolveRuntime();
  if (!runtime.token) {
    sendLine({
      jsonrpc: '2.0',
      id: msg.id ?? null,
      error: {
        code: -32001,
        message: 'FLOWBOARD_TOKEN belum diset dan ~/.flowboard/auth.json kosong. Buat PAT di Dashboard atau jalankan flowboard login.',
      },
    });
    return;
  }

  // Auto-inject default project if omitted in tool arguments
  if (
    msg.method === 'tools/call' &&
    msg.params &&
    typeof msg.params === 'object' &&
    runtime.defaultProject
  ) {
    msg.params.arguments = {
      project: runtime.defaultProject,
      ...(msg.params.arguments || {}),
    };
  }

  try {
    const res = await fetch(`${runtime.siteUrl}/api/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${runtime.token}`,
        'X-FlowBoard-Client': 'mcp-stdio',
      },
      body: JSON.stringify(msg),
    });
    const data = await res.json();
    sendLine({ jsonrpc: '2.0', id: msg.id ?? null, ...(data.error ? { error: data.error } : { result: data.result }) });
  } catch (error) {
    sendLine({
      jsonrpc: '2.0',
      id: msg.id ?? null,
      error: {
        code: -32000,
        message: error instanceof Error ? error.message : 'Gagal menghubungi server MCP FlowBoard.',
      },
    });
  }
});
