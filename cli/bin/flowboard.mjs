#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildCliHandoffPrompt,
  cardAssigneeName,
  cardEpicName,
  cardLabelNames,
  evaluateCliCardVerify,
  normalizeCliRole,
  ROLE_PLAYBOOKS,
  SUPPORTED_ROLES,
  syncKanbanGuides,
  validateBacklogSnapshot,
} from '../lib/kanban-guide.mjs';

const execFileAsync = promisify(execFile);

const appDir = path.join(homedir(), '.flowboard');
const authPath = path.join(appDir, 'auth.json');
const configPath = path.join(appDir, 'config.json');
const defaultSiteUrl = (process.env.FLOWBOARD_SITE_URL || 'https://agilekanban.vercel.app').replace(/\/+$/, '');
const cliVersion = '0.3.0';
const githubRepo = 'Temlearnt/agile-kanban';
const kanbanDir = path.join(process.cwd(), '.kanban');
const projectPath = path.join(kanbanDir, 'project.json');
const backlogPath = path.join(kanbanDir, 'backlog.json');
const contextDir = path.join(process.cwd(), '.flowboard');
const contextConfigPath = path.join(contextDir, 'config.json');
const supportedRoles = SUPPORTED_ROLES;
let [command, ...args] = process.argv.slice(2);
let resolvedSiteUrl = defaultSiteUrl;

function prompt(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

const isInteractive = stdin.isTTY && stdout.isTTY && !process.env.NO_COLOR;
const ansi = (code, value) => isInteractive ? `\u001b[${code}m${value}\u001b[0m` : value;
const color = {
  title: (value) => ansi('1;36', value),
  muted: (value) => ansi('90', value),
  success: (value) => ansi('32', value),
  warning: (value) => ansi('33', value),
};

function showHeader(title, subtitle = '') {
  console.log(`\n${color.title(`FlowBoard · ${title}`)}`);
  if (subtitle) console.log(color.muted(subtitle));
  console.log(color.muted('─'.repeat(48)));
}

function showChoices(choices) {
  for (const [key, label] of choices) console.log(`  ${color.title(key)}  ${label}`);
}

async function choose(question, validChoices) {
  while (true) {
    const answer = await prompt(question);
    if (validChoices.includes(answer)) return answer;
    console.log(color.warning(`Pilihan tidak tersedia. Masukkan ${validChoices.join(', ')}.`));
  }
}

async function pause() {
  if (isInteractive) await prompt(color.muted('Tekan Enter untuk kembali... '));
}

function promptSecret(question) {
  if (!stdin.isTTY) return prompt(question);
  return new Promise((resolve) => {
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    let value = '';
    const onData = (buffer) => {
      for (const char of buffer.toString('utf8')) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          resolve(value);
        } else if (char === '\u0003') {
          process.exit(130);
        } else if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
        } else {
          value += char;
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function readJson(file, fallback = null) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new Error(`Tidak bisa membaca ${file}: ${error.message}`);
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
}

async function writeIfMissing(file, value) {
  try { await readFile(file); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await writeFile(file, value, { encoding: 'utf8', flag: 'wx' });
  }
}

function optionValue(option, fallback = '') {
  const names = Array.isArray(option) ? option : [option];
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (names.includes(token)) {
      return typeof args[i + 1] === 'string' && !args[i + 1].startsWith('-')
        ? args[i + 1]
        : typeof args[i + 1] === 'string'
          ? args[i + 1]
          : fallback;
    }
    for (const name of names) {
      if (token.startsWith(`${name}=`)) return token.slice(name.length + 1);
    }
  }
  return fallback;
}

function hasFlag(...names) {
  return args.some((token) => names.includes(token));
}

const outputFlag = optionValue(['-o', '--output'], '').toLowerCase();
const jsonOutput =
  process.argv.includes('--json') ||
  process.argv.includes('-j') ||
  outputFlag === 'json';

const flagsWithValue = new Set([
  '--role', '-r',
  '--budget', '-b',
  '--type', '-t',
  '--priority', '-p',
  '--column',
  '--description', '-d',
  '--visibility',
  '--kind',
  '--file',
  '--title',
  '--token',
  '--site',
  '--status', '-s',
  '--severity',
  '--env', '-e',
  '--commit', '-c',
  '--url', '-u',
  '--pipeline',
  '--notes',
  '--limit', '-n',
  '--project',
  '--module', '-m',
  '--epic',
  '--assignee', '-a',
  '--output', '-o',
  '--out',
  '--content',
]);

/** Positional arguments only, skipping flags and their values. */
function positionalArguments() {
  const values = [];
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === '-') {
      values.push(value);
      continue;
    }
    if (flagsWithValue.has(value)) {
      index += 1;
      continue;
    }
    if (value.startsWith('--') && value.includes('=')) continue;
    if (value.startsWith('-') && value.length === 2 && flagsWithValue.has(value) && index + 1 < args.length) {
      index += 1;
      continue;
    }
    if (value.startsWith('-')) continue;
    values.push(value);
  }
  return values;
}

/** Print JSON when --json is set, otherwise the human readable text. */
function emit(human, data) {
  if (jsonOutput) console.log(JSON.stringify(data, null, 2));
  else console.log(human);
}

function decodeJwtEmail(token) {
  try {
    const payload = JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.email === 'string' ? payload.email : '';
  } catch { return ''; }
}

async function readStdinText() {
  if (stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function readContentFile(allowStdin = false) {
  const file = optionValue(['--file', '-f'], '');
  if (file === '-') return readStdinText();
  if (file) return readFile(path.resolve(process.cwd(), file), 'utf8');
  if (allowStdin && !stdin.isTTY) return readStdinText();
  return '';
}

async function projectContent(auth, projectKey) {
  return apiRequest(auth, `/api/project-content?project=${encodeURIComponent(projectKey)}`);
}

async function getActiveRole() {
  const flagRole = optionValue(['--role', '-r'], '');
  if (flagRole) {
    const normalized = normalizeCliRole(flagRole, null);
    if (!normalized) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
    return normalized;
  }
  const localCfg = await readJson(contextConfigPath, null);
  if (localCfg?.role) return normalizeCliRole(localCfg.role, 'developer') || 'developer';
  const globalCfg = await readJson(configPath, {});
  return normalizeCliRole(globalCfg?.defaultRole, 'developer') || 'developer';
}

async function refreshKanbanMarkdownGuides({ snapshot = null, projectMeta = null } = {}) {
  try {
    const snap = snapshot ?? (await readJson(backlogPath, null));
    const proj = projectMeta ?? (await readJson(projectPath, null));
    const role = await getActiveRole().catch(() => 'developer');
    return await syncKanbanGuides({
      kanbanDir,
      snapshot: snap,
      projectMeta: proj,
      activeRole: role,
    });
  } catch {
    return null;
  }
}


function estimateTokens(value) { return Math.ceil(value.length / 4); }

function fitTokens(value, budget) {
  const maxLength = Math.max(0, Math.floor(budget * 4));
  if (value.length <= maxLength) return value;
  if (maxLength < 24) return value.slice(0, maxLength);
  return `${value.slice(0, maxLength - 22).trimEnd()}\n\n[…dipotong sesuai anggaran]`;
}

async function initializeContext() {
  const rawRole = optionValue(['--role', '-r'], 'developer');
  const role = normalizeCliRole(rawRole, null);
  if (!role) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
  const project = await requireProject();
  const roleDir = path.join(contextDir, 'roles', role);
  const roleBook = ROLE_PLAYBOOKS[role] || ROLE_PLAYBOOKS.developer;
  await Promise.all([mkdir(path.join(contextDir, 'decisions'), { recursive: true }), mkdir(path.join(contextDir, 'tasks'), { recursive: true }), mkdir(path.join(contextDir, 'docs'), { recursive: true }), mkdir(roleDir, { recursive: true })]);
  await writeIfMissing(path.join(contextDir, 'INDEX.md'), `# FlowBoard Context\n\n- Proyek: ${project.name || project.key} (${project.key})\n- Peran aktif: ${role} (${roleBook.label})\n- Brief: [project.md](project.md)\n- Glossary: [glossary.md](glossary.md)\n- Konteks peran: [roles/${role}/context.md](roles/${role}/context.md)\n- Panduan .kanban: ../.kanban/README.md & ../.kanban/AI_CONTEXT.md\n- Task dibuat sesuai permintaan di tasks/.\n- Isi folder ini hanya data konteks dan backlog; source code tidak dikirim ke FlowBoard.\n`);
  await writeIfMissing(path.join(contextDir, 'project.md'), `# Brief Proyek\n\nNama: ${project.name || project.key}\nKey: ${project.key}\n\nLengkapi tujuan, stack, struktur, dan aturan tim proyek di sini. Informasi ini tetap lokal kecuali Anda memilih untuk mengirimnya sendiri.\n`);
  await writeIfMissing(path.join(contextDir, 'glossary.md'), '# Glossary\n\nTambahkan istilah domain proyek di sini.\n');
  await writeIfMissing(path.join(roleDir, 'context.md'), `# Konteks ${roleBook.label} (\`${role}\`)\n\n${roleBook.summary}\n\n## Perintah Harian\n\n\`\`\`bash\n${roleBook.dailyFlow.join('\n')}\n\`\`\`\n`);
  await writeJson(contextConfigPath, { project: project.key, role, initializedAt: new Date().toISOString() });
  await writeIfMissing(path.join(process.cwd(), 'AGENTS.md'), 'Baca .kanban/AI_CONTEXT.md dan .flowboard/INDEX.md untuk konteks proyek, aturan edit backlog.json, serta daftar perintah CLI yang aman. Muat hanya file task yang sedang dikerjakan. Jangan memasukkan secret atau source code ke paket konteks FlowBoard.\n');
  await writeIfMissing(path.join(process.cwd(), 'CLAUDE.md'), 'Baca .kanban/AI_CONTEXT.md dan .flowboard/INDEX.md untuk konteks proyek dan aturan edit backlog.json. Muat hanya file task yang sedang dikerjakan.\n');
  await refreshKanbanMarkdownGuides({ projectMeta: project });
  console.log(`Context pack lokal disiapkan di .flowboard/ & panduan .kanban/ untuk peran ${role}.`);
}

async function generateContext() {
  if (args.includes('--stats')) {
    const files = ['project.md', 'glossary.md'];
    let chars = 0;
    for (const file of files) { const content = await readFile(path.join(contextDir, file), 'utf8').catch(() => ''); chars += content.length; }
    const tasks = await readdir(path.join(contextDir, 'tasks')).catch(() => []);
    console.log(`L0/L3 lokal: ~${estimateTokens(String(chars))} token; ${tasks.length} task tersimpan.`);
    return;
  }
  const itemKey = args.find((value) => !value.startsWith('--'));
  if (!itemKey) throw new Error('Gunakan context FB-123 [--budget 4000] [--role qa], atau context --stats.');
  const project = await requireProject();
  const auth = await requireAuth();
  const config = await readJson(contextConfigPath, {});
  const rawRole = optionValue(['--role', '-r'], config.role || (await getActiveRole()));
  const role = normalizeCliRole(rawRole, null);
  if (!role) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
  const budget = Number(optionValue(['--budget', '-b'], '4000'));
  if (!Number.isInteger(budget) || budget < 100 || budget > 8000) throw new Error('Anggaran token harus bilangan bulat antara 100 dan 8000.');
  const response = await apiRequest(auth, `/api/context?project=${encodeURIComponent(project.key)}&item=${encodeURIComponent(itemKey)}&role=${encodeURIComponent(role)}`);
  const brief = await readFile(path.join(contextDir, 'project.md'), 'utf8').catch(() => `# ${response.project.name} (${project.key})\n\nBrief lokal belum dibuat. Jalankan flowboard init --role ${role}.\n`);
  const roleContext = await readFile(path.join(contextDir, 'roles', role, 'context.md'), 'utf8').catch(() => `# Konteks ${role}\n`);
  const l0 = fitTokens(`## L0 Project Brief\n${brief}`, Math.min(800, Math.floor(budget * 0.2)));
  const l1 = fitTokens(`## L1 Role Context\n${roleContext}`, Math.min(2000, Math.floor(budget * 0.2)));
  const task = response.item;
  const taskLines = [
    `## L2 Task Context: ${task.key} · ${task.title}`,
    `- Tipe: ${task.type}; status: ${task.status}; prioritas: ${task.priority}; visibility: ${task.visibility}; revision: ${task.revision}`,
    task.parent ? `- Parent: ${task.parent.key} · ${task.parent.title}` : '',
    task.description ? `\n### Deskripsi\n${task.description}` : '',
    task.acceptanceCriteria?.length ? `\n### Acceptance Criteria\n${Array.isArray(task.acceptanceCriteria) ? task.acceptanceCriteria.map((entry) => `- ${entry}`).join('\n') : task.acceptanceCriteria}` : '',
    task.checklist?.length ? `\n### Checklist\n${task.checklist.map((entry) => `- [${entry.completed ? 'x' : ' '}] ${entry.text}`).join('\n')}` : '',
    task.links?.length ? `\n### Relasi\n${task.links.map((link) => `- ${link.type}: ${link.key} · ${link.title}`).join('\n')}` : '',
    response.comments?.length ? `\n### Komentar terbaru\n${response.comments.map((comment) => `- ${comment.author}: ${comment.text}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
  const l2 = fitTokens(taskLines, Math.min(4000, Math.max(0, budget - estimateTokens(l0) - estimateTokens(l1))));
  const output = fitTokens(`${l0}\n\n${l1}\n\n${l2}`, budget);
  const outputPath = path.join(contextDir, 'tasks', `${String(task.key).toUpperCase()}.md`);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${output}\n`, 'utf8');
  await writeJson(path.join(contextDir, '.state.json'), { project: project.key, item: task.key, itemRevision: task.revision, generatedAt: new Date().toISOString(), estimatedTokens: estimateTokens(output) });
  console.log(`Context ${task.key} (${estimateTokens(output)} / ${budget} token perkiraan) ditulis ke ${path.relative(process.cwd(), outputPath)}.`);
}

async function resolveSiteUrl() {
  const flagSite = optionValue('--site', '');
  if (flagSite) return flagSite.replace(/\/+$/, '');
  if (process.env.FLOWBOARD_SITE_URL) return process.env.FLOWBOARD_SITE_URL.replace(/\/+$/, '');
  const cfg = await readJson(configPath, {});
  return String(cfg?.siteUrl || defaultSiteUrl).replace(/\/+$/, '');
}

async function requireAuth() {
  resolvedSiteUrl = await resolveSiteUrl();
  const envToken = (process.env.FLOWBOARD_TOKEN || '').trim();
  if (envToken) {
    return { siteUrl: resolvedSiteUrl, patToken: envToken, session: { access_token: envToken } };
  }
  const auth = await readJson(authPath);
  if (auth?.patToken) {
    return { siteUrl: auth.siteUrl || resolvedSiteUrl, patToken: auth.patToken, session: { access_token: auth.patToken } };
  }
  if (!auth?.session?.access_token || !auth?.session?.refresh_token) {
    throw new Error('Belum login. Set env FLOWBOARD_TOKEN=fb_pat_..., jalankan `flowboard login --token <PAT>`, atau `flowboard login`.');
  }
  auth.siteUrl = optionValue('--site', '') || process.env.FLOWBOARD_SITE_URL || auth.siteUrl || resolvedSiteUrl;
  return auth;
}

async function renewSession(auth) {
  if (auth.patToken || !auth.session?.refresh_token) {
    throw new Error('Token PAT atau sesi ditolak server. Periksa FLOWBOARD_TOKEN atau login ulang.');
  }
  const response = await fetch(`${auth.siteUrl}/api/cli/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: auth.session.refresh_token }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.session) {
    auth.session = null;
    await writeJson(authPath, auth);
    throw new Error(result.error || 'Sesi habis. Jalankan perintah login kembali.');
  }
  auth.session = result.session;
  await writeJson(authPath, auth);
}

async function apiRequest(auth, route, options = {}) {
  const send = () => fetch(`${auth.siteUrl}${route}`, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${auth.session.access_token}`, 'X-FlowBoard-Client': 'cli' },
  });
  let response = await send();
  if (response.status === 401 && !auth.patToken && auth.session?.refresh_token) {
    await renewSession(auth);
    response = await send();
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Permintaan ke FlowBoard gagal (${response.status}).`);
  return result;
}

async function requireProject() {
  const flagProj = optionValue('--project', '') || process.env.FLOWBOARD_PROJECT || '';
  if (flagProj) return { key: flagProj, name: flagProj };
  const project = await readJson(projectPath);
  if (!project?.key) throw new Error('Proyek belum ditautkan. Jalankan `flowboard link <project-key>` atau sertakan --project <key>.');
  return project;
}

async function printStatus(auth = null, project = null) {
  project ||= await requireProject();
  const snapshot = await readJson(backlogPath);
  let remote = null;
  if (auth) {
    ({ project: remote } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`));
  }
  if (jsonOutput) {
    console.log(JSON.stringify({
      project: project.key,
      localRevision: Number.isInteger(snapshot?.revision) ? snapshot.revision : null,
      serverRevision: remote?.revision ?? null,
      release: remote ? {
        version: `v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0}`,
        revision: remote.release_revision ?? 0,
      } : null,
    }, null, 2));
    return;
  }
  console.log(`Project: ${project.key}`);
  console.log(`Revision lokal: ${Number.isInteger(snapshot?.revision) ? snapshot.revision : 'belum ada snapshot'}`);
  if (remote) {
    console.log(`Revision server: ${remote.revision ?? 'belum dibuat'}`);
    console.log(`Rilis: v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0} (revisi ${remote.release_revision ?? 0})`);
    if (snapshot?.revision !== remote.revision) console.log('Status: server berubah; pull dulu untuk melihat revision terbaru.');
    else console.log('Status: revision lokal dan server sama.');
  }
}

async function watchStatus() {
  const auth = await requireAuth();
  const project = await requireProject();
  const intervalSec = Math.max(1, Math.min(60, Number(optionValue(['-n', '--interval'], '3')) || 3));
  let stopped = false;
  const stop = () => { stopped = true; };
  process.once('SIGINT', stop);
  console.log(`Memantau revision '${project.key}' setiap ${intervalSec} detik. Tekan Ctrl+C untuk berhenti.`);
  try {
    while (!stopped) {
      const { project: remote } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
      const snapshot = await readJson(backlogPath);
      const now = new Date().toLocaleTimeString();
      const release = remote ? ` | Rilis: v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0} #${remote.release_revision ?? 0}` : '';
      console.log(`[${now}] Server: ${remote?.revision ?? 'belum dibuat'} | Lokal: ${snapshot?.revision ?? 'belum ada snapshot'}${release}`);
      await new Promise((resolve) => setTimeout(resolve, intervalSec * 1000));
    }
  } finally {
    process.removeListener('SIGINT', stop);
  }
}

async function listProjects(auth) {
  const { projects } = await apiRequest(auth, '/api/projects');
  return projects || [];
}

async function chooseProject(auth) {
  const projects = await listProjects(auth);
  if (!projects.length) {
    console.log(color.warning('Belum ada project yang bisa diakses. Buat project di FlowBoard, lalu coba lagi.'));
    return null;
  }
  showHeader('Pilih project', 'Pilih project yang ingin ditautkan ke folder ini.');
  projects.forEach((project, index) => {
    console.log(`  ${color.title(String(index + 1))}  ${project.name}`);
    console.log(`     ${color.muted(`${project.project_key} · revision ${project.revision} · ${project.role}`)}`);
  });
  console.log(`  ${color.title('0')}  Kembali`);
  const answer = await choose('Nomor pilihan: ', ['0', ...projects.map((_, index) => String(index + 1))]);
  if (answer === '0') return null;
  const selected = projects[Number(answer) - 1];
  const projectMeta = { key: selected.project_key, name: selected.name };
  await writeJson(projectPath, projectMeta);
  await refreshKanbanMarkdownGuides({ projectMeta });
  console.log(color.success(`Project '${selected.name}' ditautkan ke folder ini (.kanban/project.json & .kanban/README.md).`));
  return selected;
}

async function projectMenu(auth) {
  while (true) {
    const localProject = await readJson(projectPath);
    if (!localProject?.key) return;
    const { project } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(localProject.key)}`);
    if (!project) {
      console.log(`Project '${localProject.key}' tidak ditemukan atau tidak dapat diakses.`);
      return;
    }
    const activeRole = await getActiveRole().catch(() => 'developer');
    const localRevision = (await readJson(backlogPath))?.revision ?? 'belum ada';
    showHeader(project.name, `${project.project_key} · server r${project.revision} · lokal r${localRevision} · peran ${activeRole}`);
    showChoices([
      ['1', 'Tarik backlog dari server (pull + refresh .kanban/*.md)'],
      ['2', 'Validasi & kirim backlog lokal ke server (push)'],
      ['3', 'Lihat diff & validasi .kanban/backlog.json'],
      ['4', 'Pantau perubahan revision (watch)'],
      ['5', 'Panduan CLI sesuai peran (' + activeRole + ')'],
      ['6', 'Ganti project yang ditautkan'],
      ['0', 'Kembali'],
    ]);
    const choice = await choose('Pilihan: ', ['0', '1', '2', '3', '4', '5', '6']);
    if (choice === '0') return;
    if (choice === '6') {
      const next = await chooseProject(auth);
      if (!next) continue;
      continue;
    }
    const selectedCommand = {
      '1': 'pull',
      '2': 'push',
      '3': 'diff',
      '4': 'watch',
      '5': 'man',
    }[choice];
    command = selectedCommand;
    args = selectedCommand === 'man' ? [activeRole] : [];
    process.exitCode = 0;
    await executeSelectedCommand();
    if (selectedCommand !== 'watch') await pause();
  }
}

async function showMenu() {
  const auth = await requireAuth();
  while (true) {
    const linked = await readJson(projectPath);
    showHeader('Menu utama', linked?.name
      ? `Folder ini terhubung ke ${linked.name} (${linked.key}).`
      : `Folder aktif: ${process.cwd()}`);
    showChoices([
      ['1', 'Lihat project yang tersedia'],
      ['2', 'Tautkan project ke folder ini'],
      ...(linked?.key ? [['3', 'Kelola project yang tertaut']] : []),
      ['L', 'Logout'],
      ['0', 'Keluar dari CLI'],
    ]);
    const available = linked?.key ? ['0', '1', '2', '3', 'L', 'l'] : ['0', '1', '2', 'L', 'l'];
    const choice = (await choose('Pilihan: ', available)).toUpperCase();
    if (choice === '0') return;
    if (choice === '1') {
      const projects = await listProjects(auth);
      if (!projects.length) {
        console.log(color.warning('Belum ada project yang bisa diakses. Buat project di FlowBoard, lalu coba lagi.'));
      } else {
        showHeader('Project tersedia');
        projects.forEach((project) => console.log(`  ${color.title(project.name)}\n  ${color.muted(`${project.project_key} · revision ${project.revision} · ${project.role}`)}`));
      }
      await pause();
    } else if (choice === '2') {
      const selected = await chooseProject(auth);
      if (selected) await projectMenu(auth);
    } else if (choice === '3' && linked?.key) {
      await projectMenu(auth);
    } else if (choice === 'L') {
      command = 'logout';
      await executeSelectedCommand();
      return;
    }
  }
}

function fail(message) {
  console.error(`${ansi('31;1', 'FlowBoard · error')}: ${message}`);
  process.exitCode = 1;
}

async function updateExecutable() {
  if (process.platform !== 'win32' || !process.execPath.toLowerCase().endsWith('flowboard.exe')) {
    throw new Error('Perintah `update` otomatis khusus flowboard.exe (Windows). Di Ubuntu Linux, jalankan `git pull && sudo npm link --prefix cli` atau unduh `flowboard-ubuntu-x64` terbaru dari GitHub Releases.');
  }
  const releaseResponse = await fetch(`https://api.github.com/repos/${githubRepo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FlowBoard-CLI' },
  });
  const release = await releaseResponse.json().catch(() => ({}));
  if (!releaseResponse.ok) throw new Error(release.message || 'Tidak bisa memeriksa versi terbaru di GitHub.');
  const asset = release.assets?.find((item) => item.name === 'flowboard.exe');
  if (!asset?.browser_download_url) throw new Error('File flowboard.exe tidak ditemukan pada GitHub Release terbaru.');
  if (release.tag_name === `cli-v${cliVersion}`) {
    console.log(`FlowBoard CLI sudah versi terbaru (${cliVersion}).`);
    return;
  }

  console.log(`Mengunduh FlowBoard CLI ${release.tag_name}...`);
  const download = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'FlowBoard-CLI' } });
  if (!download.ok) throw new Error(`Gagal mengunduh flowboard.exe (${download.status}).`);
  const temporaryExe = path.join(tmpdir(), `flowboard-${process.pid}-update.exe`);
  await writeFile(temporaryExe, Buffer.from(await download.arrayBuffer()));

  const quote = (value) => `'${value.replaceAll("'", "''")}'`;
  const destinationExe = process.execPath;
  const script = `$ErrorActionPreference = 'Stop'\nwhile (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 500 }\nMove-Item -LiteralPath ${quote(temporaryExe)} -Destination ${quote(destinationExe)} -Force`;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const updater = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  updater.unref();
  console.log(`Versi ${release.tag_name} sudah diunduh. CLI akan menutup untuk mengganti file; buka kembali flowboard.exe setelah beberapa detik.`);
}

async function handleTaskCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0] || 'ls';
  const positional = positionalArguments();
  if (action === 'list' || action === 'ls') {
    const data = await apiRequest(auth, `/api/items?project=${encodeURIComponent(project.key)}`);
    const statusFilter = optionValue(['--status', '-s'], '').toLowerCase();
    const prioFilter = optionValue(['--priority', '-p'], '').toLowerCase();
    const items = (data.items || [])
      .filter((it) => !statusFilter || String(it.status).toLowerCase() === statusFilter)
      .filter((it) => !prioFilter || String(it.priority).toLowerCase() === prioFilter);
    if (jsonOutput) { emit('', { items }); return; }
    if (hasFlag('-q', '--quiet')) {
      for (const it of items) console.log(it.key);
      return;
    }
    if (!items.length) { console.log('Tidak ada item yang sesuai filter.'); return; }
    for (const it of items) {
      console.log(`${color.title(String(it.key).padEnd(9))} [${String(it.status).padEnd(12)}] (${String(it.priority).padEnd(6)}) ${it.title}`);
    }
    return;
  }
  if (action === 'show' || action === 'cat') {
    const itemKey = positional[1];
    if (!itemKey) throw new Error('Gunakan task show <FB-123>.');
    const data = await apiRequest(auth, `/api/context?project=${encodeURIComponent(project.key)}&item=${encodeURIComponent(itemKey)}`);
    if (jsonOutput) { emit('', data); return; }
    const it = data.item;
    console.log(`${color.title(it.key)} · ${it.title}`);
    console.log(`Status: ${it.status} | Prioritas: ${it.priority} | Tipe: ${it.type}`);
    if (it.description) console.log(`\n${it.description}`);
    if (data.comments?.length) {
      console.log(`\nKomentar (${data.comments.length}):`);
      for (const c of data.comments.slice(0, 8)) console.log(`  - ${c.author}: ${c.text}`);
    }
    return;
  }
  if (action === 'new' || action === 'create') {
    const title = positional.slice(1).join(' ').trim() || optionValue('--title', '').trim();
    if (!title) throw new Error('Gunakan task new "<judul>" [--type task] [--priority medium] [--column backlog].');
    const result = await apiRequest(auth, '/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        title,
        type: optionValue(['--type', '-t'], 'task'),
        priority: optionValue(['--priority', '-p'], 'medium'),
        columnId: optionValue(['--column', '-s'], 'backlog'),
        description: optionValue(['--description', '-d'], ''),
        visibility: optionValue('--visibility', 'internal'),
      }),
    });
    emit(`Task ${result.item.item_key} dibuat di kolom ${result.item.status}.`, result);
    return;
  }
  if (action === 'move' || action === 'mv') {
    const itemKey = positional[1];
    const columnId = positional[2] || optionValue(['--column', '-s'], '');
    if (!itemKey || !columnId) throw new Error('Gunakan task move <FB-123> <kolom>.');
    const result = await apiRequest(auth, '/api/items', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: project.key, itemKey, columnId }),
    });
    emit(`Task ${itemKey} dipindahkan ke ${columnId}.`, result);
    return;
  }
  if (action === 'comment') {
    const itemKey = positional[1];
    let text = positional.slice(2).join(' ').trim();
    if ((!text || text === '-') && !stdin.isTTY) text = (await readStdinText()).trim();
    if (!itemKey || !text) throw new Error('Gunakan task comment <FB-123> "<komentar>".');
    const result = await apiRequest(auth, '/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: project.key, itemKey, text }),
    });
    emit('Komentar ditambahkan.', result);
    return;
  }
  throw new Error('Aksi task tidak dikenal. Gunakan: task ls | task show | task new | task mv | task comment.');
}

async function handleOpsAndQaCommands(cmd) {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0] || (cmd === 'qa' ? 'run' : 'ls');
  const positional = positionalArguments();

  if (cmd === 'release') {
    if (action === 'list' || action === 'ls') {
      const data = await apiRequest(auth, `/api/operations?project=${encodeURIComponent(project.key)}`);
      const releases = data.releases || [];
      if (jsonOutput) { emit('', { releases }); return; }
      if (!releases.length) { console.log('Belum ada rilis tercatat.'); return; }
      for (const r of releases) console.log(`${color.title(`v${r.version}`)} [${r.status}] ${r.title || '-'}`);
      return;
    }
    if (action === 'create' || action === 'tag') {
      const version = positional[1];
      if (!version) throw new Error('Gunakan release create <1.2.3> [--title "..."] [--notes "..."].');
      const result = await apiRequest(auth, '/api/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: project.key,
          kind: 'release',
          version,
          title: optionValue('--title', `Release ${version}`),
          notes: optionValue('--notes', ''),
        }),
      });
      emit(`Rilis v${version} tercatat (${result.release?.id || 'ok'}).`, result);
      return;
    }
    throw new Error('Gunakan: release ls | release create <versi>.');
  }

  if (cmd === 'env') {
    if (action === 'list' || action === 'ls' || action === 'status') {
      const data = await apiRequest(auth, `/api/operations?project=${encodeURIComponent(project.key)}`);
      const envs = data.environments || [];
      if (jsonOutput) { emit('', { environments: envs }); return; }
      if (!envs.length) { console.log('Belum ada environment.'); return; }
      for (const e of envs) console.log(`${color.title(e.name)} (${e.kind}) · ${e.notes || e.url || '-'}`);
      return;
    }
    if (action === 'set' || action === 'deploy') {
      const envName = positional[1];
      const version = positional[2];
      if (!envName || !version) throw new Error('Gunakan env set <production|staging> <versi> [--status succeeded|failed] [-c <sha>].');
      const result = await apiRequest(auth, '/api/ops/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: project.key,
          event: 'deploy',
          environment: envName,
          version,
          status: optionValue(['--status', '-s'], 'succeeded'),
          commitSha: optionValue(['--commit', '-c'], ''),
          url: optionValue(['--url', '-u'], ''),
          pipelineUrl: optionValue('--pipeline', ''),
          notes: optionValue('--notes', ''),
        }),
      });
      emit(`Environment ${envName} diperbarui ke v${version}.`, result);
      return;
    }
    throw new Error('Gunakan: env ls | env set <nama> <versi>.');
  }

  if (cmd === 'deploy') {
    const envName = positional[0] || optionValue(['--env', '-e'], '');
    const version = positional[1];
    if (!envName || !version) {
      throw new Error('Gunakan deploy <production|staging> <versi> [--status succeeded|failed] [-c <sha>].');
    }
    const result = await apiRequest(auth, '/api/ops/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        event: 'deploy',
        environment: envName,
        version,
        status: optionValue(['--status', '-s'], 'succeeded'),
        commitSha: optionValue(['--commit', '-c'], ''),
        url: optionValue(['--url', '-u'], ''),
        pipelineUrl: optionValue('--pipeline', ''),
        notes: optionValue('--notes', ''),
      }),
    });
    emit(`Deploy ${envName} v${version} (${optionValue(['--status', '-s'], 'succeeded')}) tercatat.`, result);
    return;
  }

  if (cmd === 'incident') {
    if (action === 'list' || action === 'ls') {
      const data = await apiRequest(auth, `/api/operations?project=${encodeURIComponent(project.key)}`);
      const incidents = data.incidents || [];
      if (jsonOutput) { emit('', { incidents }); return; }
      if (!incidents.length) { console.log('Tidak ada insiden tercatat.'); return; }
      for (const inc of incidents) {
        const keyLabel = inc.item_key || inc.id || '-';
        const sev = inc.incident_severity || inc.severity || 'high';
        const st = inc.status || (inc.resolved_at ? 'resolved' : 'open');
        console.log(`${color.title(String(keyLabel).padEnd(9))} [${String(st).padEnd(8)}] (${sev}) ${inc.title || '-'}`);
      }
      return;
    }
    if (action === 'create' || action === 'open') {
      const title = positional.slice(1).join(' ').trim();
      if (!title) throw new Error('Gunakan incident open "<judul>" [--severity high|critical] [-e production].');
      const result = await apiRequest(auth, '/api/ops/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: project.key,
          event: 'incident',
          title,
          severity: optionValue('--severity', 'high'),
          environment: optionValue(['--env', '-e'], 'production'),
          description: optionValue(['--description', '-d'], ''),
        }),
      });
      emit(`Insiden ${result.incident?.item_key || ''} dibuka (${result.incident?.incident_severity}).`, result);
      return;
    }
    if (action === 'note' || action === 'resolve' || action === 'close') {
      const itemKey = positional[1];
      const message = positional.slice(2).join(' ').trim();
      const resolve = action === 'resolve' || action === 'close' || hasFlag('--resolve', '--close');
      if (!itemKey || (!message && !resolve)) throw new Error('Gunakan incident note <FB-123> "<pesan>" [--resolve] | incident close <FB-123>.');
      const result = await apiRequest(auth, '/api/operations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: project.key,
          kind: 'incident',
          itemKey,
          severity: optionValue('--severity', 'high'),
          timelineEntry: message || 'Insiden ditandai selesai via CLI.',
          resolve,
        }),
      });
      emit(`Insiden ${itemKey} diperbarui${resolve ? ' (RESOLVED)' : ''}.`, result);
      return;
    }
    throw new Error('Gunakan: incident ls | incident open "<judul>" | incident note <KEY> "<pesan>" | incident close <KEY>.');
  }

  if (cmd === 'qa' && (action === 'list' || action === 'ls')) {
    const data = await apiRequest(auth, `/api/qa-api-tests?project=${encodeURIComponent(project.key)}`);
    const collections = data.collections || [];
    if (jsonOutput) { emit('', { collections }); return; }
    if (!collections.length) { console.log('Tidak ada koleksi QA API tersimpan.'); return; }
    for (const ep of collections) {
      console.log(`${color.title(String(ep.method || 'GET').padEnd(6))} ${ep.name} · ${ep.url}`);
    }
    return;
  }

  if (cmd === 'qa' && action === 'run') {
    const data = await apiRequest(auth, `/api/qa-api-tests?project=${encodeURIComponent(project.key)}`);
    const collections = data.collections || [];
    if (!collections.length) { emit('Tidak ada koleksi QA API tersimpan.', { total: 0, passed: 0, failed: 0 }); return; }
    const defaultEnv = (data.environments || []).find((e) => e.is_default) || data.environments?.[0];
    const envVars = { ...(defaultEnv?.variables || {}) };
    let passed = 0;
    let failed = 0;
    const runs = [];
    for (const ep of collections) {
      const res = await apiRequest(auth, '/api/qa-api-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: project.key,
          kind: 'run',
          collectionId: ep.id,
          requestName: ep.name,
          method: ep.method,
          url: ep.url,
          headers: ep.headers || {},
          queryParams: ep.query_params || {},
          body: ep.body || '',
          assertions: ep.assertions || [],
          envVariables: envVars,
          extractVarName: ep.extract_var_name || '',
          extractJsonPath: ep.extract_json_path || '',
        }),
      });
      if (res.extracted?.varName) envVars[res.extracted.varName] = res.extracted.value;
      const ok = Boolean(res.run?.passed);
      if (ok) passed += 1;
      else failed += 1;
      runs.push({ name: ep.name, method: ep.method, status: res.run?.status_code, latencyMs: res.run?.latency_ms, passed: ok });
      if (!jsonOutput) {
        console.log(`${ok ? color.success('PASS') : ansi('31;1', 'FAIL')}  ${ep.method.padEnd(6)} ${ep.name} (${res.run?.status_code ?? 'ERR'} · ${res.run?.latency_ms ?? 0}ms)`);
      }
    }
    if (jsonOutput) emit('', { total: collections.length, passed, failed, runs });
    else console.log(`\nRingkasan QA API: ${passed}/${collections.length} lulus.`);
    if (failed > 0) process.exitCode = 1;
    return;
  }

  throw new Error('Perintah operasi tidak dikenal.');
}

async function handleDocCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0] || 'search';
  const positional = positionalArguments();
  if (action === 'new' || action === 'create') {
    const title = positional.slice(1).join(' ').trim();
    const content = (await readContentFile(true)) || optionValue('--content', '');
    const result = await apiRequest(auth, '/api/project-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        kind: 'document',
        title: title || 'Dokumen baru',
        type: optionValue(['--type', '-t'], 'user_story'),
        visibility: optionValue('--visibility', 'internal'),
        ...(content ? { content } : {}),
      }),
    });
    emit(`Dokumen ${result.document.id} dibuat (v${result.document.current_version}).`, result);
    return;
  }
  if (action === 'push') {
    const id = positional[1];
    const inlineOrDash = positional.slice(2).join(' ');
    const content = (await readContentFile(inlineOrDash === '-' || !inlineOrDash)) || (inlineOrDash === '-' ? '' : inlineOrDash);
    if (!id || !content.trim()) throw new Error('Gunakan doc push <id> --file <path> (atau pipe via stdin / `-`).');
    const data = await projectContent(auth, project.key);
    const document = (data.documents || []).find((entry) => entry.id === id);
    if (!document) throw new Error('Dokumen tidak ditemukan pada proyek ini.');
    const result = await apiRequest(auth, '/api/project-content', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: project.key, kind: 'document', id, status: document.status, content, expectedVersion: Number(document.current_version) }),
    });
    emit(`Dokumen ${id} diperbarui ke versi baru.`, result);
    return;
  }
  if (action === 'search' || action === 'ls' || action === 'list') {
    const query = positional.slice(1).join(' ').trim().toLowerCase();
    const data = await projectContent(auth, project.key);
    const documents = (data.documents || []).filter((entry) => !query
      || String(entry.title).toLowerCase().includes(query)
      || String(entry.content || '').toLowerCase().includes(query));
    if (jsonOutput) { emit('', { documents }); return; }
    if (!documents.length) console.log('Tidak ada dokumen yang cocok.');
    for (const entry of documents) console.log(`${entry.id} · ${entry.type} · v${entry.current_version} · ${entry.status} · ${entry.title}`);
    return;
  }
  throw new Error('Aksi doc tidak dikenal. Gunakan: doc ls | doc new | doc push | doc search.');
}

async function handleDiagramCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0];
  const positional = positionalArguments();
  if (action === 'new' || action === 'create') {
    const title = positional.slice(1).join(' ').trim();
    const source = (await readContentFile(true)) || optionValue('--content', '');
    if (!source.trim()) throw new Error('Sumber diagram wajib diisi dengan --file <path>, --content "<teks>", atau stdin.');
    const result = await apiRequest(auth, '/api/project-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        kind: 'diagram',
        title: title || 'Diagram baru',
        diagramKind: optionValue('--kind', 'mermaid'),
        visibility: optionValue('--visibility', 'internal'),
        source,
      }),
    });
    emit(`Diagram ${result.diagram.id} dibuat (v${result.diagram.version}).`, result);
    return;
  }
  if (action === 'push') {
    const id = positional[1];
    const inlineOrDash = positional.slice(2).join(' ');
    const source = (await readContentFile(inlineOrDash === '-' || !inlineOrDash)) || (inlineOrDash === '-' ? '' : inlineOrDash);
    if (!id || !source.trim()) throw new Error('Gunakan diagram push <id> --file <path> (atau pipe via stdin / `-`).');
    const data = await projectContent(auth, project.key);
    const diagram = (data.diagrams || []).find((entry) => entry.id === id);
    if (!diagram) throw new Error('Diagram tidak ditemukan pada proyek ini.');
    const result = await apiRequest(auth, '/api/project-content', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: project.key, kind: 'diagram', id, source, expectedVersion: Number(diagram.version) }),
    });
    emit(`Diagram ${id} diperbarui ke versi baru.`, result);
    return;
  }
  throw new Error('Aksi diagram tidak dikenal. Gunakan: diagram new | diagram push.');
}

async function showIdentity() {
  const auth = await requireAuth();
  const { projects } = await apiRequest(auth, '/api/projects');
  const email = decodeJwtEmail(auth.session.access_token) || 'tidak diketahui';
  const linked = await readJson(projectPath, null);
  const activeRole = await getActiveRole().catch(() => 'developer');
  const list = (projects || []).map((project) => ({ key: project.project_key, name: project.name, role: project.role }));
  emit(
    `Akun: ${email}\nPeran CLI: ${activeRole}\nProyek tertaut: ${linked?.key || 'belum ada'}\nAkses proyek: ${list.length}`,
    { email, cliRole: activeRole, project: linked?.key || null, projects: list }
  );
}

function computeLocalDiffSummary(snapshot) {
  if (!snapshot?.board || !snapshot?.baseBoard) return { ready: false, added: [], modified: [], deleted: [] };
  const baseMap = new Map((snapshot.baseBoard.cards || []).map((c) => [c.id, c]));
  const currMap = new Map((snapshot.board.cards || []).map((c) => [c.id, c]));
  const added = [];
  const modified = [];
  const deleted = [];
  for (const [id, c] of currMap) {
    const b = baseMap.get(id);
    if (!b) added.push(c);
    else if (JSON.stringify(b) !== JSON.stringify(c)) modified.push({ before: b, after: c });
  }
  for (const [id, b] of baseMap) {
    if (!currMap.has(id)) deleted.push(b);
  }
  return { ready: true, added, modified, deleted };
}

function filterLocalCards(snapshot, { status = '', priority = '', module = '', assignee = '', type = '' } = {}) {
  const cards = Array.isArray(snapshot?.board?.cards) ? snapshot.board.cards : [];
  const cols = Array.isArray(snapshot?.board?.columns) ? snapshot.board.columns : [];
  const colNameById = new Map(cols.map((c) => [String(c.id || '').toLowerCase(), String(c.name || '').toLowerCase()]));
  const sLow = status.trim().toLowerCase();
  const pLow = priority.trim().toLowerCase();
  const mLow = module.trim().toLowerCase();
  const aLow = assignee.trim().toLowerCase();
  const tLow = type.trim().toLowerCase();

  return cards.filter((card) => {
    if (!card || card.archived) return false;
    if (sLow) {
      const colId = String(card.columnId || '').toLowerCase();
      const colName = colNameById.get(colId) || '';
      if (colId !== sLow && !colId.includes(sLow) && !colName.includes(sLow)) return false;
    }
    if (pLow && String(card.priority || '').toLowerCase() !== pLow) return false;
    if (mLow && !cardEpicName(card).toLowerCase().includes(mLow)) return false;
    if (aLow && !cardAssigneeName(card).toLowerCase().includes(aLow)) return false;
    if (tLow && String(card.workType || 'task').toLowerCase() !== tLow) return false;
    return true;
  });
}

async function handleLsCommand() {
  const positional = positionalArguments();
  const target = (positional[0] || 'tasks').toLowerCase();
  const useRemote = hasFlag('--remote');
  const quiet = hasFlag('-q', '--quiet');
  const longFmt = hasFlag('-l', '--long');

  if (target === 'envs' || target === 'env' || target === 'environments') {
    args = ['ls', ...args.slice(1)];
    return handleOpsAndQaCommands('env');
  }
  if (target === 'releases' || target === 'release') {
    args = ['ls', ...args.slice(1)];
    return handleOpsAndQaCommands('release');
  }
  if (target === 'incidents' || target === 'incident') {
    args = ['ls', ...args.slice(1)];
    return handleOpsAndQaCommands('incident');
  }
  if (target === 'projects') {
    const auth = await requireAuth();
    const projects = await listProjects(auth);
    if (jsonOutput) { emit('', { projects }); return; }
    if (quiet) {
      for (const p of projects) console.log(p.project_key);
      return;
    }
    for (const p of projects) {
      console.log(`${color.title(String(p.project_key).padEnd(28))} r${String(p.revision).padEnd(4)} [${p.role}] ${p.name}`);
    }
    return;
  }

  const snapshot = !useRemote ? await readJson(backlogPath, null) : null;
  if (target === 'cols' || target === 'columns') {
    if (!snapshot?.board?.columns) throw new Error('Snapshot lokal belum ada. Jalankan `flowboard pull` terlebih dahulu.');
    const cards = Array.isArray(snapshot.board.cards) ? snapshot.board.cards : [];
    const cols = snapshot.board.columns.map((col) => ({
      id: col.id,
      name: col.name,
      wipLimit: col.wipLimit ?? null,
      count: cards.filter((c) => c?.columnId === col.id && !c?.archived).length,
    }));
    if (jsonOutput) { emit('', { columns: cols }); return; }
    if (quiet) {
      for (const c of cols) console.log(c.id);
      return;
    }
    for (const c of cols) {
      const wip = c.wipLimit === null ? '-' : `wip:${c.wipLimit}`;
      console.log(`${color.title(String(c.id).padEnd(14))} ${String(c.count).padStart(3)} kartu  (${wip.padEnd(7)}) ${c.name}`);
    }
    return;
  }

  if (target === 'modules' || target === 'epics') {
    if (!snapshot?.board) throw new Error('Snapshot lokal belum ada. Jalankan `flowboard pull` terlebih dahulu.');
    const cols = Array.isArray(snapshot.board.columns) ? snapshot.board.columns : [];
    const doneCols = new Set(cols.filter((c) => /done|selesai|complete/i.test(String(c.name || c.id))).map((c) => c.id));
    const map = new Map();
    for (const m of snapshot.board.modules || []) {
      const name = typeof m === 'string' ? m.trim() : String(m?.name || '').trim();
      if (name) map.set(name.toLowerCase(), { name, total: 0, done: 0 });
    }
    for (const c of snapshot.board.cards || []) {
      if (c?.archived) continue;
      const epic = cardEpicName(c);
      if (!epic) continue;
      const key = epic.toLowerCase();
      if (!map.has(key)) map.set(key, { name: epic, total: 0, done: 0 });
      const entry = map.get(key);
      entry.total += 1;
      if (doneCols.has(c.columnId)) entry.done += 1;
    }
    const modules = [...map.values()];
    if (jsonOutput) { emit('', { modules }); return; }
    if (!modules.length) { console.log('Belum ada modul terdaftar.'); return; }
    for (const m of modules) {
      const pct = m.total ? Math.round((m.done / m.total) * 100) : 0;
      console.log(`${color.title(m.name.padEnd(36))} ${String(m.done).padStart(2)}/${String(m.total).padEnd(3)} (${pct}%)`);
    }
    return;
  }

  let assigneeFilter = optionValue(['--assignee', '-a'], '');
  if (hasFlag('--me')) {
    const auth = await requireAuth().catch(() => null);
    const emailPrefix = auth?.session?.access_token ? decodeJwtEmail(auth.session.access_token).split('@')[0] : '';
    if (emailPrefix) assigneeFilter = emailPrefix;
  }

  if (snapshot?.board && !useRemote) {
    const cards = filterLocalCards(snapshot, {
      status: optionValue(['--status', '-s'], ''),
      priority: optionValue(['--priority', '-p'], ''),
      module: optionValue(['--module', '-m', '--epic'], ''),
      assignee: assigneeFilter,
      type: optionValue(['--type', '-t'], ''),
    });
    if (jsonOutput) { emit('', { source: 'local', cards }); return; }
    if (quiet) {
      for (const c of cards) console.log(c.id);
      return;
    }
    if (!cards.length) { console.log('Tidak ada kartu yang sesuai filter.'); return; }
    for (const c of cards) {
      if (longFmt) {
        const pic = cardAssigneeName(c).slice(0, 18).padEnd(18);
        const mod = cardEpicName(c).slice(0, 22).padEnd(22);
        const due = (c.dueDate || '-').slice(0, 10).padEnd(10);
        console.log(`${color.title(String(c.id).padEnd(10))} [${String(c.columnId).padEnd(11)}] (${String(c.priority || 'none').padEnd(6)}) ${pic} ${mod} ${due} ${c.title}`);
      } else {
        console.log(`${color.title(String(c.id).padEnd(10))} [${String(c.columnId).padEnd(11)}] (${String(c.priority || 'none').padEnd(6)}) ${c.title}`);
      }
    }
    return;
  }

  // Fallback to server task list if local snapshot absent or --remote passed
  args = ['ls', ...args];
  return handleTaskCommand();
}

async function handleCatCommand() {
  const positional = positionalArguments();
  const cardId = positional[0];
  if (!cardId) throw new Error('Gunakan cat <CARD-ID> [--local] [--remote] [--json].');
  const useRemote = hasFlag('--remote');
  const snapshot = !useRemote ? await readJson(backlogPath, null) : null;
  if (snapshot?.board?.cards && !useRemote) {
    const targetLow = cardId.trim().toLowerCase();
    const card = snapshot.board.cards.find((c) => String(c?.id || '').toLowerCase() === targetLow);
    if (card) {
      if (jsonOutput) { emit('', { source: 'local', card }); return; }
      const labels = cardLabelNames(card);
      const epic = cardEpicName(card);
      console.log(`${color.title(card.id)} · ${card.title}`);
      console.log(`Kolom: ${card.columnId} | Prioritas: ${card.priority || 'none'} | Tipe: ${card.workType || 'task'} | PIC: ${cardAssigneeName(card)}`);
      if (epic) console.log(`Modul: ${epic}`);
      if (labels.length) console.log(`Label: ${labels.join(', ')}`);
      if (card.startDate || card.dueDate) console.log(`Jadwal: ${card.startDate || '-'} -> ${card.dueDate || '-'}`);
      if (Array.isArray(card.blockedBy) && card.blockedBy.length) console.log(`Blocked by: ${card.blockedBy.join(', ')}`);
      if (card.description) console.log(`\n${card.description}`);
      if (Array.isArray(card.checklist) && card.checklist.length) {
        console.log(`\nChecklist (${card.checklist.filter((i) => i?.completed).length}/${card.checklist.length}):`);
        for (const item of card.checklist) console.log(`  [${item.completed ? 'x' : ' '}] ${item.text}`);
      }
      return;
    }
    if (hasFlag('--local')) throw new Error(`Kartu '${cardId}' tidak ditemukan di .kanban/backlog.json.`);
  }
  args = ['show', cardId, ...args.slice(1)];
  return handleTaskCommand();
}

async function handleGrepCommand() {
  const positional = positionalArguments();
  const pattern = positional.join(' ').trim();
  if (!pattern) throw new Error('Gunakan grep "<kata-kunci>" [-s status] [-p priority] [-q] [-c].');
  const snapshot = await readJson(backlogPath, null);
  if (!snapshot?.board?.cards) throw new Error('Snapshot lokal belum ada. Jalankan `flowboard pull` terlebih dahulu.');
  const qLow = pattern.toLowerCase();
  const baseFiltered = filterLocalCards(snapshot, {
    status: optionValue(['--status', '-s'], ''),
    priority: optionValue(['--priority', '-p'], ''),
    module: optionValue(['--module', '-m', '--epic'], ''),
  });
  const matches = baseFiltered.filter((card) => {
    const checklistText = Array.isArray(card.checklist) ? card.checklist.map((i) => i?.text || '').join(' ') : '';
    const haystack = [
      card.id,
      card.title,
      card.description,
      cardEpicName(card),
      cardAssigneeName(card),
      cardLabelNames(card).join(' '),
      checklistText,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(qLow);
  });
  if (jsonOutput) { emit('', { query: pattern, count: matches.length, cards: matches }); return; }
  if (hasFlag('-c', '--count')) { console.log(String(matches.length)); return; }
  if (hasFlag('-q', '--quiet')) {
    for (const c of matches) console.log(c.id);
    return;
  }
  if (!matches.length) { console.log(`Tidak ada kartu yang cocok dengan "${pattern}".`); return; }
  for (const c of matches) {
    console.log(`${color.title(String(c.id).padEnd(10))} [${String(c.columnId).padEnd(11)}] (${cardAssigneeName(c)}) ${c.title}`);
  }
}

async function handleMvCommand() {
  const positional = positionalArguments();
  const cardId = positional[0];
  const targetColInput = positional[1] || optionValue(['--column', '-s'], '');
  if (!cardId || !targetColInput) {
    throw new Error('Gunakan mv <CARD-ID> <kolom> [--local | --remote].');
  }

  const useLocal = hasFlag('--local');
  if (useLocal) {
    const snapshot = await readJson(backlogPath, null);
    if (!snapshot?.board?.cards || !Array.isArray(snapshot.board.columns)) {
      throw new Error('.kanban/backlog.json belum ada atau tidak valid. Jalankan `flowboard pull` terlebih dahulu.');
    }
    const targetLow = targetColInput.trim().toLowerCase();
    const matchedCol = snapshot.board.columns.find(
      (col) => String(col.id || '').toLowerCase() === targetLow || String(col.name || '').toLowerCase() === targetLow
    );
    if (!matchedCol) {
      const validIds = snapshot.board.columns.map((c) => c.id).join(', ');
      throw new Error(`Kolom "${targetColInput}" tidak ditemukan. Pilihan valid: ${validIds}.`);
    }
    const idLow = cardId.trim().toLowerCase();
    const card = snapshot.board.cards.find((c) => String(c?.id || '').toLowerCase() === idLow);
    if (!card) throw new Error(`Kartu '${cardId}' tidak ditemukan di .kanban/backlog.json.`);
    const prevCol = card.columnId;
    card.columnId = matchedCol.id;
    card.updatedAt = new Date().toISOString();
    await writeJson(backlogPath, snapshot);
    await refreshKanbanMarkdownGuides({ snapshot });
    emit(
      `${card.id} dipindahkan secara lokal: ${prevCol} -> ${matchedCol.id}. Jalankan \`flowboard validate && flowboard push\` untuk mengirim.`,
      { mode: 'local', id: card.id, from: prevCol, to: matchedCol.id }
    );
    return;
  }

  args = ['move', cardId, targetColInput];
  return handleTaskCommand();
}

async function handleStatCommand() {
  const project = await requireProject();
  const activeRole = await getActiveRole().catch(() => 'developer');
  const snapshot = await readJson(backlogPath, null);
  const diff = computeLocalDiffSummary(snapshot);
  const validation = snapshot ? validateBacklogSnapshot(snapshot) : null;
  const readmeExists = await readFile(path.join(kanbanDir, 'README.md'), 'utf8').then(() => true).catch(() => false);
  const aiCtxExists = await readFile(path.join(kanbanDir, 'AI_CONTEXT.md'), 'utf8').then(() => true).catch(() => false);

  let remote = null;
  if (!hasFlag('--local')) {
    const auth = await requireAuth().catch(() => null);
    if (auth) {
      ({ project: remote } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`).catch(() => ({ project: null })));
    }
  }

  const payload = {
    project: project.key,
    name: snapshot?.project?.name || project.name || project.key,
    role: activeRole,
    localRevision: Number.isInteger(snapshot?.revision) ? snapshot.revision : null,
    serverRevision: remote?.revision ?? null,
    release: remote ? `v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0} #${remote.release_revision ?? 0}` : null,
    diff: diff.ready
      ? { added: diff.added.length, modified: diff.modified.length, deleted: diff.deleted.length }
      : null,
    kanbanGuides: { readme: readmeExists, aiContext: aiCtxExists },
    valid: validation ? validation.ok : null,
  };

  if (jsonOutput) { emit('', payload); return; }
  console.log(`${color.title(`Project: ${payload.name}`)} (${payload.project})`);
  console.log(`Peran aktif: ${payload.role}`);
  console.log(`Revision lokal: ${payload.localRevision ?? 'belum pull'}${remote ? ` | Server: r${remote.revision}` : ''}`);
  if (payload.release) console.log(`Rilis aktif: ${payload.release}`);
  if (diff.ready) {
    console.log(`Perubahan lokal (.kanban/backlog.json): +${diff.added.length} baru, ~${diff.modified.length} ubah, -${diff.deleted.length} hapus`);
  }
  console.log(`Panduan .kanban/: README.md (${readmeExists ? 'siap' : 'belum ada'}) · AI_CONTEXT.md (${aiCtxExists ? 'siap' : 'belum ada'})`);
  if (validation && !validation.ok) {
    console.log(ansi('31;1', `Validasi backlog gagal (${validation.errors.length} error) — jalankan \`flowboard validate\`.`));
  }
}

async function handlePsCommand() {
  const project = await requireProject();
  const useLocal = hasFlag('--local');
  const snapshot = await readJson(backlogPath, null);
  const localCards = snapshot?.board ? filterLocalCards(snapshot) : [];
  const activeCards = localCards.filter((c) => /progress|review|qa|doing|blocked/i.test(String(c.columnId || '')));

  let opsData = null;
  if (!useLocal) {
    const auth = await requireAuth().catch(() => null);
    if (auth) {
      opsData = await apiRequest(auth, `/api/operations?project=${encodeURIComponent(project.key)}`).catch(() => null);
    }
  }

  if (jsonOutput) {
    emit('', {
      project: project.key,
      activeCards,
      environments: opsData?.environments || [],
      incidents: opsData?.incidents || [],
    });
    return;
  }

  showHeader(`Proses & Aktivitas · ${project.key}`);
  if (activeCards.length) {
    console.log(color.title('Task Aktif (In Progress / Review):'));
    for (const c of activeCards.slice(0, 15)) {
      console.log(`  ${String(c.id).padEnd(10)} [${String(c.columnId).padEnd(11)}] (${cardAssigneeName(c)}) ${c.title}`);
    }
  } else {
    console.log(color.muted('Tidak ada task aktif pada snapshot lokal.'));
  }
  if (opsData?.environments?.length) {
    console.log(`\n${color.title('Environment:')}`);
    for (const e of opsData.environments) {
      console.log(`  ${String(e.name).padEnd(14)} (${e.kind}) · ${e.notes || e.url || '-'}`);
    }
  }
  if (opsData?.incidents?.length) {
    console.log(`\n${color.title('Insiden Terbaru:')}`);
    for (const inc of opsData.incidents.slice(0, 5)) {
      console.log(`  ${String(inc.item_key || inc.id || '-').padEnd(10)} (${inc.incident_severity || inc.severity || 'high'}) ${inc.title || '-'}`);
    }
  }
}

async function handleTailCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const limit = Math.min(100, Math.max(1, Number(optionValue(['-n', '--limit'], '20')) || 20));
  const follow = hasFlag('-f', '--follow');

  const fetchEvents = async () => {
    const data = await apiRequest(auth, `/api/audit-export?project=${encodeURIComponent(project.key)}&format=json`);
    return data.events || [];
  };

  const initial = await fetchEvents();
  const slice = initial.slice(0, limit).reverse();
  if (jsonOutput && !follow) { emit('', { events: slice }); return; }

  const seen = new Set();
  for (const ev of slice) {
    seen.add(`${ev.created_at}|${ev.action}|${ev.target_id}`);
    console.log(`${ev.created_at} · ${ev.action} · ${ev.target_type}:${ev.target_id}`);
  }
  if (!follow) return;

  let stopped = false;
  const stop = () => { stopped = true; };
  process.once('SIGINT', stop);
  console.error(color.muted(`Mengikuti audit log '${project.key}' (Ctrl+C untuk berhenti)...`));
  try {
    while (!stopped) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (stopped) break;
      const latest = await fetchEvents().catch(() => []);
      for (const ev of latest.slice(0, 30).reverse()) {
        const key = `${ev.created_at}|${ev.action}|${ev.target_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (jsonOutput) console.log(JSON.stringify(ev));
        else console.log(`${ev.created_at} · ${ev.action} · ${ev.target_type}:${ev.target_id}`);
      }
    }
  } finally {
    process.removeListener('SIGINT', stop);
  }
}

async function handleValidateCommand() {
  const snapshot = await readJson(backlogPath, null);
  if (!snapshot) throw new Error('.kanban/backlog.json tidak ditemukan. Jalankan `flowboard pull` terlebih dahulu.');
  const result = validateBacklogSnapshot(snapshot);
  if (jsonOutput) {
    emit('', result);
    if (!result.ok) process.exitCode = 1;
    return;
  }
  console.log(`Validasi .kanban/backlog.json (${result.stats.cards} kartu · ${result.stats.columns} kolom · ${result.stats.modules} modul):`);
  for (const w of result.warnings) console.log(color.warning(`  ! ${w}`));
  for (const e of result.errors) console.error(ansi('31;1', `  x ${e}`));
  if (result.ok) {
    console.log(color.success('OK — .kanban/backlog.json valid dan aman untuk di-push.'));
  } else {
    process.exitCode = 1;
  }
}

async function printRoleManual() {
  const positional = positionalArguments();
  const requested = positional[0] || optionValue(['--role', '-r'], '');
  const role = requested ? normalizeCliRole(requested, null) : await getActiveRole();
  if (!role || !ROLE_PLAYBOOKS[role]) {
    throw new Error(`Peran tidak dikenal. Pilih: ${supportedRoles.join(', ')}.`);
  }
  const book = ROLE_PLAYBOOKS[role];
  if (jsonOutput) {
    emit('', { role, ...book });
    return;
  }
  showHeader(`Manual Peran · ${book.label} (${role})`, book.summary);
  console.log(color.title('Perintah Harian:'));
  for (const line of book.dailyFlow) console.log(`  ${line}`);
  console.log(`\n${color.title('Tips Ubuntu / Bash / Piping / Script:')}`);
  for (const line of book.pipeExamples) console.log(`  ${line}`);
  console.log(`\n${color.muted('Folder .kanban/: baca .kanban/README.md dan .kanban/AI_CONTEXT.md untuk konteks proyek & aturan edit backlog.json.')}`);
}

async function readGitWorkspaceSummary() {
  try {
    const [statusRes, diffRes] = await Promise.all([
      execFileAsync('git', ['status', '--short'], { cwd: process.cwd(), timeout: 4000 }).catch(() => ({ stdout: '' })),
      execFileAsync('git', ['diff', '--stat'], { cwd: process.cwd(), timeout: 4000 }).catch(() => ({ stdout: '' })),
    ]);
    const gitStatusLines = String(statusRes.stdout || '')
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter(Boolean);
    return { gitStatusLines, gitDiffStat: String(diffRes.stdout || '').trim() };
  } catch {
    return { gitStatusLines: [], gitDiffStat: '' };
  }
}

async function handleHandoffCommand() {
  const positional = positionalArguments();
  const cardId = positional[0];
  if (!cardId) throw new Error('Gunakan handoff <CARD-ID> [--out <file.md>] [--remote] [--json].');
  const activeRole = await getActiveRole().catch(() => 'developer');
  const useRemote = hasFlag('--remote');
  let snapshot = !useRemote ? await readJson(backlogPath, null) : null;
  let card = null;

  if (snapshot?.board?.cards && !useRemote) {
    const targetLow = cardId.trim().toLowerCase();
    card = snapshot.board.cards.find((c) => String(c?.id || '').toLowerCase() === targetLow) || null;
  }

  if (!card) {
    const project = await requireProject();
    const auth = await requireAuth();
    const data = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    if (!data?.project?.data) throw new Error(`Kartu '${cardId}' tidak ditemukan di lokal maupun server.`);
    snapshot = {
      project: { key: data.project.project_key, name: data.project.name },
      board: data.project.data,
    };
    const targetLow = cardId.trim().toLowerCase();
    card = (data.project.data.cards || []).find((c) => String(c?.id || '').toLowerCase() === targetLow) || null;
  }

  if (!card) throw new Error(`Kartu '${cardId}' tidak ditemukan.`);

  const { branch, prompt: handoffPrompt } = buildCliHandoffPrompt(card, snapshot, {
    projectKey: snapshot?.project?.key || 'workspace',
    activeRole,
  });

  const outFile = optionValue('--out', '');
  if (outFile) {
    const resolvedOut = path.resolve(process.cwd(), outFile);
    await writeFile(resolvedOut, `${handoffPrompt}\n`, 'utf8');
    if (jsonOutput) {
      emit('', { cardId: card.id, branch, outFile: path.relative(process.cwd(), resolvedOut), prompt: handoffPrompt });
    } else {
      console.log(color.success(`Prompt AI Handoff untuk ${card.id} ditulis ke ${path.relative(process.cwd(), resolvedOut)} (branch: ${branch}).`));
    }
    return;
  }

  if (jsonOutput) {
    emit('', { cardId: card.id, branch, role: activeRole, prompt: handoffPrompt });
    return;
  }
  console.log(handoffPrompt);
}

async function handleVerifyCommand() {
  const positional = positionalArguments();
  const cardId = positional[0] || '';
  const strict = hasFlag('--strict');
  const snapshot = await readJson(backlogPath, null);
  const { gitStatusLines, gitDiffStat } = await readGitWorkspaceSummary();

  const report = evaluateCliCardVerify({
    cardId,
    snapshot,
    gitStatusLines,
    gitDiffStat,
    strict,
  });

  if (jsonOutput) {
    emit('', report);
    if (!report.ok) process.exitCode = 1;
    return;
  }

  showHeader(
    cardId ? `Pre-Push Verify · ${cardId.toUpperCase()}` : 'Pre-Push Verify · Workspace',
    report.card ? `${report.card.id} (${report.card.columnId}) · branch: ${report.card.branchSlug}` : 'Pemeriksaan backlog & git workspace'
  );
  console.log(
    `1. Schema & Zero-Secret : ${report.validation.ok ? color.success('OK') : ansi('31;1', `GAGAL (${report.validation.errors.length})`)} (${report.validation.stats.cards} kartu)`
  );
  if (report.card) {
    console.log(
      `2. Checklist DoD       : ${report.checklistTotal === 0 ? '0 item' : `${report.checklistDone}/${report.checklistTotal} selesai`}`
    );
    console.log(
      `3. Blockers (blockedBy): ${report.blockersPending.length === 0 ? color.success('Tidak ada blocker tertunda') : color.warning(`${report.blockersPending.length} blocker belum Done`)}`
    );
  }
  console.log(
    `4. Git Workspace       : ${report.gitStatusLines.length ? `${report.gitStatusLines.length} file berubah` : 'bersih / non-git'}`
  );
  if (report.gitDiffStat) {
    console.log(color.muted(report.gitDiffStat));
  }
  for (const w of report.warnings) console.log(color.warning(`  ! ${w}`));
  for (const e of report.errors) console.error(ansi('31;1', `  x ${e}`));

  if (report.ok) {
    console.log(color.success('\nVERIFIED — Siap untuk `flowboard push` atau membuka Pull Request.'));
  } else {
    process.exitCode = 1;
  }
}

function printGeneralHelp() {
  console.log(`FlowBoard CLI v${cliVersion} — CLI nyaman per peran & ramah Ubuntu Linux

Perintah Bergaya Linux / Ubuntu (Cepat untuk DevOps, Engineer, QA & AI):
  ls [tasks|cols|modules|envs|releases|incidents|projects]
                               Daftar item/modul/kolom (-s, -p, -m, -a, -l, -q, --me)
  cat <CARD-ID>                Tampilkan detail lengkap 1 kartu (--local / --remote / --json)
  handoff <CARD-ID>            Generate AI Coding Task Handoff prompt + branch (--out, --json)
  verify [CARD-ID]             Verifikasi schema, secret, checklist, blocker & git (--strict)
  grep "<kata>"                Cari kartu pada backlog lokal (-s, -p, -q, -c)
  mv <CARD-ID> <kolom>         Pindah kartu (--local untuk .kanban/backlog.json, default API)
  ps                           Lihat task aktif, environment deploy & insiden terbaru
  stat                         Ringkasan status proyek, peran, diff lokal & panduan .kanban/
  tail [-n 20] [-f]            Pantau audit log proyek (-f untuk live follow seperti tail -f)
  deploy <env> <versi>         Catat deploy environment (--status, -c <commit>, -u <url>)
  validate | check             Validasi schema, columnId, id unik & bebas secret sebelum push
  man [role]                   Buka cheat-sheet perintah khusus peran (${supportedRoles.join('|')})
  guide                        Buat/segarkan .kanban/README.md & .kanban/AI_CONTEXT.md offline

Sinkronisasi, Konteks & Operasional:
  (tanpa argumen)              Buka menu interaktif
  login [--token fb_pat_...]   Login interaktif atau simpan Personal Access Token
  link <key> | logout | whoami Tautkan proyek ke .kanban/ & lihat status akun
  role [peran]                 Lihat atau atur peran CLI aktif (dev|qa|devops|sec|pm|designer|analyst)
  init --role <peran>          Siapkan .flowboard/, .kanban/*.md & AGENTS.md/CLAUDE.md
  context <FB-123> [-b 4000]   Buat paket konteks item di .flowboard/tasks/
  pull | diff | push | watch   Sinkronisasi .kanban/backlog.json (-n <detik> pada watch)
  task ls|show|new|mv|comment  Kelola tugas langsung via server API
  env ls|set · release ls|tag  Kelola environment & rilis proyek
  incident ls|open|note|close  Buka, update, dan selesaikan insiden produksi
  qa ls | qa run               Daftar & jalankan QA API test suite (exit 1 jika gagal)
  doc | diagram                Kelola dokumen & diagram (mendukung stdin via -)
  completion bash|zsh          Hasilkan skrip autocomplete terminal

Flag Ubuntu / Bash umum: -s/--status, -p/--priority, -m/--module, -a/--assignee, -q/--quiet, -l, -f/--follow, -n, --json / -o json
Env CI/CD: FLOWBOARD_TOKEN, FLOWBOARD_SITE_URL, FLOWBOARD_PROJECT, NO_COLOR
Autocomplete Ubuntu: flowboard completion bash >> ~/.bashrc && source ~/.bashrc
`);
}

async function executeSelectedCommand() {
try {
  if (command === '--help' || command === '-h' || command === 'help') {
    if (args[0]) {
      args = [args[0]];
      await printRoleManual();
    } else {
      printGeneralHelp();
    }
  } else if (hasFlag('--help', '-h')) {
    if (command === 'man') {
      await printRoleManual();
    } else {
      printGeneralHelp();
    }
  } else if (command === '--version' || command === '-v' || command === 'version') {
    emit(`flowboard/${cliVersion}`, { name: 'flowboard-cli', version: cliVersion });
  } else if (command === 'init') {
    await initializeContext();
  } else if (command === 'context') {
    await generateContext();
  } else if (command === 'role') {
    const rawRole = args.find((value) => !value.startsWith('-'));
    const config = await readJson(contextConfigPath, null);
    const globalCfg = await readJson(configPath, {});
    if (!rawRole) {
      const current = await getActiveRole();
      emit(`Peran aktif: ${current} (${ROLE_PLAYBOOKS[current]?.label || current})`, { role: current });
    } else {
      const nextRole = normalizeCliRole(rawRole, null);
      if (!nextRole) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
      globalCfg.defaultRole = nextRole;
      await writeJson(configPath, globalCfg);
      if (config) {
        config.role = nextRole;
        await writeJson(contextConfigPath, config);
      }
      await refreshKanbanMarkdownGuides();
      emit(
        `Peran aktif diubah menjadi ${nextRole} (${ROLE_PLAYBOOKS[nextRole]?.label || nextRole}). Jalankan \`flowboard man ${nextRole}\` untuk cheat-sheet perintah.`,
        { role: nextRole, label: ROLE_PLAYBOOKS[nextRole]?.label || nextRole }
      );
    }
  } else if (command === 'man') {
    await printRoleManual();
  } else if (command === 'guide') {
    const res = await refreshKanbanMarkdownGuides();
    if (!res) throw new Error('Gagal membuat panduan di .kanban/.');
    emit(color.success('Panduan .kanban/README.md dan .kanban/AI_CONTEXT.md berhasil dibuat/diperbarui.'), res);
  } else if (command === 'validate' || command === 'check') {
    await handleValidateCommand();
  } else if (command === 'handoff') {
    await handleHandoffCommand();
  } else if (command === 'verify') {
    await handleVerifyCommand();
  } else if (command === 'ls') {
    await handleLsCommand();
  } else if (command === 'cat') {
    await handleCatCommand();
  } else if (command === 'grep') {
    await handleGrepCommand();
  } else if (command === 'mv') {
    await handleMvCommand();
  } else if (command === 'stat') {
    await handleStatCommand();
  } else if (command === 'ps') {
    await handlePsCommand();
  } else if (command === 'tail' || command === 'logs') {
    await handleTailCommand();
  } else if (command === 'doctor') {
    const project = await requireProject();
    const auth = await requireAuth();
    const result = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    if (!result.project) throw new Error(`Proyek ${project.key} tidak ditemukan atau akun tidak memiliki izin.`);
    const activeRole = await getActiveRole();
    const config = await readJson(contextConfigPath, null);
    console.log(`FlowBoard CLI ${cliVersion}: OK\nProject: ${project.key} · revision server ${result.project.revision}\nPeran aktif: ${activeRole}\nContext pack: ${config ? `siap (${config.role})` : 'belum dibuat'}\nAutentikasi dan izin proyek: OK`);
  } else if (command === 'update') {
    await updateExecutable();
  } else if (command === 'config') {
    const sub = args[0];
    const key = args[1];
    const val = args[2];
    const cfg = await readJson(configPath, {});
    if (sub === 'set' && key === 'site' && val) {
      cfg.siteUrl = val.replace(/\/+$/, '');
      await writeJson(configPath, cfg);
      console.log(`Site URL disimpan: ${cfg.siteUrl}`);
    } else if (sub === 'set' && key === 'role' && val) {
      const normalized = normalizeCliRole(val, null);
      if (!normalized) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
      cfg.defaultRole = normalized;
      await writeJson(configPath, cfg);
      console.log(`Default role disimpan: ${cfg.defaultRole}`);
    } else if (sub === 'get') {
      console.log(JSON.stringify(cfg, null, 2));
    } else {
      throw new Error('Gunakan: config get | config set site <url> | config set role <peran>');
    }
  } else if (command === 'login') {
    const tokenArg = optionValue('--token', '');
    const currentSite = await resolveSiteUrl();
    if (tokenArg) {
      if (!tokenArg.startsWith('fb_pat_')) throw new Error('Token PAT harus berawalan fb_pat_.');
      await mkdir(appDir, { recursive: true });
      await writeJson(authPath, { siteUrl: currentSite, patToken: tokenArg });
      console.log(color.success(`PAT disimpan ke ~/.flowboard/auth.json untuk ${currentSite}.`));
      return;
    }
    const email = await prompt('Email: ');
    const password = await promptSecret('Password (input disembunyikan): ');
    const response = await fetch(`${currentSite}/api/cli/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.session) throw new Error(result.error || `Login gagal (${response.status}).`);
    await mkdir(appDir, { recursive: true });
    await writeJson(authPath, { siteUrl: currentSite, session: result.session });
    console.log(color.success(`Login berhasil sebagai ${result.user?.email || email}.`));
    if (isInteractive) await showMenu();
  } else if (command === 'logout') {
    const auth = await readJson(authPath);
    if (auth) {
      auth.session = null;
      auth.patToken = null;
      await writeJson(authPath, auth);
    }
    console.log('Sesi dan PAT lokal dihapus.');
  } else if (command === 'link') {
    const key = args[0] || 'default';
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(key)) throw new Error('Project key hanya boleh berisi huruf, angka, _ dan -.');
    const projectMeta = { key };
    await writeJson(projectPath, projectMeta);
    await refreshKanbanMarkdownGuides({ projectMeta });
    console.log(`Folder ini ditautkan ke project '${key}'. Dibuat: .kanban/project.json, .kanban/README.md, .kanban/AI_CONTEXT.md`);
  } else if (command === 'diff') {
    const snapshot = await readJson(backlogPath);
    if (!snapshot?.board || !snapshot?.baseBoard) throw new Error('Belum ada snapshot lokal. Jalankan `flowboard pull` dahulu.');
    const diff = computeLocalDiffSummary(snapshot);
    let diffs = 0;
    for (const c of diff.added) { diffs += 1; console.log(color.success(`+ [BARU] ${c.id} · ${c.title} (${c.columnId})`)); }
    for (const { before: b, after: c } of diff.modified) {
      diffs += 1;
      console.log(color.warning(`~ [UBAH] ${c.id} · ${c.title}${b.columnId !== c.columnId ? ` : ${b.columnId} -> ${c.columnId}` : ''}`));
    }
    for (const b of diff.deleted) { diffs += 1; console.log(ansi('31;1', `- [HAPUS] ${b.id} · ${b.title}`)); }
    if (diffs === 0) console.log('Tidak ada perubahan lokal dibanding revision terakhir yang di-pull.');
  } else if (command === 'pull') {
    const auth = await requireAuth();
    const project = await requireProject();
    const { project: data } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    if (!data) throw new Error(`Project '${project.key}' belum ada di website. Buka board website dengan akun yang sama terlebih dahulu.`);
    const existing = await readJson(backlogPath);
    const force = hasFlag('--force', '-f');
    const hasLocalEdits = existing?.format === 'flowboard-backlog/v1'
      && existing.baseBoard
      && JSON.stringify(existing.board) !== JSON.stringify(existing.baseBoard);
    if (hasLocalEdits && !force) {
      throw new Error('Ada edit lokal yang belum di-push. Jalankan `flowboard diff` atau `pull --force` jika memang ingin menimpa.');
    }
    const projectMeta = { key: data.project_key, name: data.name };
    const snapshot = {
      format: 'flowboard-backlog/v1',
      project: projectMeta,
      revision: data.revision,
      pulledAt: new Date().toISOString(),
      baseBoard: data.data,
      board: data.data,
    };
    await writeJson(projectPath, projectMeta);
    await writeJson(backlogPath, snapshot);
    await refreshKanbanMarkdownGuides({ snapshot, projectMeta });
    console.log(`Backlog '${data.name}' diunduh ke .kanban/backlog.json (revision ${data.revision}). Panduan .kanban/README.md & AI_CONTEXT.md diperbarui.`);
  } else if (command === 'push') {
    const auth = await requireAuth();
    const project = await requireProject();
    const snapshot = await readJson(backlogPath);
    const validation = validateBacklogSnapshot(snapshot);
    if (!validation.ok) {
      throw new Error(validation.errors[0] || '.kanban/backlog.json tidak valid. Jalankan `flowboard validate` untuk detail.');
    }
    for (const warn of validation.warnings) console.log(color.warning(`! ${warn}`));
    let result;
    try {
      result = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: snapshot.board, expectedRevision: snapshot.revision }),
      });
    } catch (error) {
      if (error.message.includes('Konflik revision')) {
        throw new Error(`${error.message} File lokal tetap aman; jalankan 'flowboard stat', lalu 'flowboard pull' setelah perubahan lokal dicadangkan.`);
      }
      throw error;
    }
    snapshot.revision = result.revision;
    snapshot.pushedAt = new Date().toISOString();
    snapshot.baseBoard = snapshot.board;
    await writeJson(backlogPath, snapshot);
    await refreshKanbanMarkdownGuides({ snapshot });
    console.log(`Backlog berhasil di-push (revision ${result.revision}). Panduan .kanban/README.md & AI_CONTEXT.md diperbarui.`);
  } else if (command === 'status') {
    const auth = await requireAuth();
    await printStatus(auth);
  } else if (command === 'whoami') {
    await showIdentity();
  } else if (command === 'task') {
    await handleTaskCommand();
  } else if (command === 'release' || command === 'env' || command === 'deploy' || command === 'incident' || command === 'qa') {
    await handleOpsAndQaCommands(command);
  } else if (command === 'audit') {
    const auth = await requireAuth();
    const project = await requireProject();
    const limit = Math.min(100, Math.max(1, Number(optionValue(['--limit', '-n'], '20')) || 20));
    const data = await apiRequest(auth, `/api/audit-export?project=${encodeURIComponent(project.key)}&format=json`);
    const rows = (data.events || []).slice(0, limit);
    if (jsonOutput) { emit('', { events: rows }); return; }
    for (const ev of rows) console.log(`${ev.created_at} · ${ev.action} · ${ev.target_type}:${ev.target_id}`);
  } else if (command === 'completion') {
    const shell = (args[0] || 'bash').toLowerCase();
    const cmds = 'init context role man guide validate check handoff verify ls cat grep mv stat ps tail logs deploy doctor login logout link config whoami task release env incident qa audit diff pull push status watch doc diagram completion update';
    if (shell === 'zsh') {
      console.log(`#compdef flowboard\n_flowboard() { compadd ${cmds}; }\ncompdef _flowboard flowboard`);
    } else {
      console.log(`complete -W "${cmds}" flowboard`);
    }
  } else if (command === 'doc') {
    await handleDocCommand();
  } else if (command === 'diagram') {
    await handleDiagramCommand();
  } else if (command === 'watch') {
    await watchStatus();
  } else {
    printGeneralHelp();
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
}

try {
  if (!command || command === 'menu') {
    const auth = await readJson(authPath);
    if (auth?.session?.access_token) {
      await showMenu();
    } else {
      showHeader('Selamat datang', 'Login untuk mengelola backlog FlowBoard dari folder proyek ini.');
      showChoices([['1', 'Login ke FlowBoard'], ['0', 'Keluar dari CLI']]);
      if (await choose('Pilihan: ', ['0', '1']) === '1') {
        command = 'login';
        await executeSelectedCommand();
      }
    }
  } else {
    await executeSelectedCommand();
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
