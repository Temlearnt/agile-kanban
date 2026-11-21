#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findBacklogSecrets } from '../lib/security.mjs';

const appDir = path.join(homedir(), '.flowboard');
const authPath = path.join(appDir, 'auth.json');
const siteUrl = (process.env.FLOWBOARD_SITE_URL || 'https://agilekanban.vercel.app').replace(/\/+$/, '');
const cliVersion = '0.1.1';
const githubRepo = 'Temlearnt/agile-kanban';
const projectPath = path.join(process.cwd(), '.kanban', 'project.json');
const backlogPath = path.join(process.cwd(), '.kanban', 'backlog.json');
const contextDir = path.join(process.cwd(), '.flowboard');
const contextConfigPath = path.join(contextDir, 'config.json');
const supportedRoles = ['developer', 'qa', 'devops', 'designer', 'analyst', 'security', 'pm_po'];
let [command, ...args] = process.argv.slice(2);

function prompt(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

const isInteractive = stdin.isTTY && stdout.isTTY;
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
  const index = args.indexOf(option);
  return index >= 0 && typeof args[index + 1] === 'string' ? args[index + 1] : fallback;
}

const jsonOutput = process.argv.includes('--json');
const flagsWithValue = new Set(['--role', '--budget', '--type', '--priority', '--column', '--description', '--visibility', '--kind', '--file', '--title']);

/** Positional arguments only, skipping flags and their values. */
function positionalArguments() {
  const values = [];
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (flagsWithValue.has(value)) { index += 1; continue; }
    if (value.startsWith('--')) continue;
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

async function readContentFile() {
  const file = optionValue('--file', '');
  if (file) return readFile(path.resolve(process.cwd(), file), 'utf8');
  return '';
}

async function projectContent(auth, projectKey) {
  return apiRequest(auth, `/api/project-content?project=${encodeURIComponent(projectKey)}`);
}


function estimateTokens(value) { return Math.ceil(value.length / 4); }

function fitTokens(value, budget) {
  const maxLength = Math.max(0, Math.floor(budget * 4));
  if (value.length <= maxLength) return value;
  if (maxLength < 24) return value.slice(0, maxLength);
  return `${value.slice(0, maxLength - 22).trimEnd()}\n\n[…dipotong sesuai anggaran]`;
}

async function initializeContext() {
  const role = optionValue('--role', 'developer');
  if (!supportedRoles.includes(role)) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
  const project = await requireProject();
  const roleDir = path.join(contextDir, 'roles', role);
  await Promise.all([mkdir(path.join(contextDir, 'decisions'), { recursive: true }), mkdir(path.join(contextDir, 'tasks'), { recursive: true }), mkdir(path.join(contextDir, 'docs'), { recursive: true }), mkdir(roleDir, { recursive: true })]);
  await writeIfMissing(path.join(contextDir, 'INDEX.md'), `# FlowBoard Context\n\n- Proyek: ${project.name || project.key} (${project.key})\n- Peran aktif: ${role}\n- Brief: [project.md](project.md)\n- Glossary: [glossary.md](glossary.md)\n- Konteks peran: [roles/${role}/context.md](roles/${role}/context.md)\n- Task dibuat sesuai permintaan di tasks/.\n- Isi folder ini hanya data konteks dan backlog; source code tidak dikirim ke FlowBoard.\n`);
  await writeIfMissing(path.join(contextDir, 'project.md'), `# Brief Proyek\n\nNama: ${project.name || project.key}\nKey: ${project.key}\n\nLengkapi tujuan, stack, struktur, dan aturan tim proyek di sini. Informasi ini tetap lokal kecuali Anda memilih untuk mengirimnya sendiri.\n`);
  await writeIfMissing(path.join(contextDir, 'glossary.md'), '# Glossary\n\nTambahkan istilah domain proyek di sini.\n');
  await writeIfMissing(path.join(roleDir, 'context.md'), `# Konteks ${role}\n\nTuliskan tanggung jawab, batas perubahan, dan standar kerja untuk peran ${role}.\n`);
  await writeJson(contextConfigPath, { project: project.key, role, initializedAt: new Date().toISOString() });
  await writeIfMissing(path.join(process.cwd(), 'AGENTS.md'), 'Baca .flowboard/INDEX.md untuk konteks proyek. Muat hanya file task yang sedang dikerjakan. Jangan memasukkan secret atau source code ke paket konteks FlowBoard.\n');
  await writeIfMissing(path.join(process.cwd(), 'CLAUDE.md'), 'Baca .flowboard/INDEX.md untuk konteks proyek. Muat hanya file task yang sedang dikerjakan.\n');
  console.log(`Context pack lokal disiapkan di .flowboard/ untuk peran ${role}.`);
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
  const role = optionValue('--role', config.role || 'developer');
  if (!supportedRoles.includes(role)) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
  const budget = Number(optionValue('--budget', '4000'));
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

async function requireAuth() {
  const auth = await readJson(authPath);
  if (!auth?.session?.access_token || !auth?.session?.refresh_token) {
    throw new Error('Belum login. Jalankan perintah login dari folder cli.');
  }
  auth.siteUrl = auth.siteUrl || siteUrl;
  return auth;
}

async function renewSession(auth) {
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
  if (response.status === 401) {
    await renewSession(auth);
    response = await send();
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Permintaan ke FlowBoard gagal (${response.status}).`);
  return result;
}

async function requireProject() {
  const project = await readJson(projectPath);
  if (!project?.key) throw new Error('Proyek belum ditautkan. Jalankan perintah link [project-key] dari folder proyek.');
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
  let stopped = false;
  const stop = () => { stopped = true; };
  process.once('SIGINT', stop);
  console.log(`Memantau revision '${project.key}' setiap 3 detik. Tekan Ctrl+C untuk berhenti.`);
  try {
    while (!stopped) {
      const { project: remote } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
      const snapshot = await readJson(backlogPath);
      const now = new Date().toLocaleTimeString();
      const release = remote ? ` | Rilis: v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0} #${remote.release_revision ?? 0}` : '';
      console.log(`[${now}] Server: ${remote?.revision ?? 'belum dibuat'} | Lokal: ${snapshot?.revision ?? 'belum ada snapshot'}${release}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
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
  await writeJson(projectPath, { key: selected.project_key, name: selected.name });
  console.log(color.success(`Project '${selected.name}' ditautkan ke folder ini.`));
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
    const localRevision = (await readJson(backlogPath))?.revision ?? 'belum ada';
    showHeader(project.name, `${project.project_key} · server r${project.revision} · lokal r${localRevision}`);
    showChoices([
      ['1', 'Tarik backlog dari server (pull)'],
      ['2', 'Kirim backlog lokal ke server (push)'],
      ['3', 'Pantau perubahan revision'],
      ['4', 'Ganti project yang ditautkan'],
      ['0', 'Kembali'],
    ]);
    const choice = await choose('Pilihan: ', ['0', '1', '2', '3', '4']);
    if (choice === '0') return;
    if (choice === '4') {
      const next = await chooseProject(auth);
      if (!next) continue;
      continue;
    }
    const selectedCommand = { '1': 'pull', '2': 'push', '3': 'watch' }[choice];
    command = selectedCommand;
    args = [];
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
    throw new Error('Perintah update hanya tersedia pada flowboard.exe. Unduh .exe terbaru dari GitHub Releases.');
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
  const action = args[0];
  const positional = positionalArguments();
  if (action === 'new') {
    const title = positional.slice(1).join(' ').trim();
    if (!title) throw new Error('Gunakan task new "<judul>" [--type task] [--priority medium] [--column backlog].');
    const result = await apiRequest(auth, '/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        title,
        type: optionValue('--type', 'task'),
        priority: optionValue('--priority', 'medium'),
        columnId: optionValue('--column', 'backlog'),
        description: optionValue('--description', ''),
        visibility: optionValue('--visibility', 'internal'),
      }),
    });
    emit(`Task ${result.item.item_key} dibuat di kolom ${result.item.status}.`, result);
    return;
  }
  if (action === 'move') {
    const itemKey = positional[1];
    const columnId = positional[2] || optionValue('--column', '');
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
    const text = positional.slice(2).join(' ').trim();
    if (!itemKey || !text) throw new Error('Gunakan task comment <FB-123> "<komentar>".');
    const result = await apiRequest(auth, '/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: project.key, itemKey, text }),
    });
    emit('Komentar ditambahkan.', result);
    return;
  }
  throw new Error('Aksi task tidak dikenal. Gunakan: task new | task move | task comment.');
}

async function handleDocCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0];
  const positional = positionalArguments();
  if (action === 'new') {
    const title = positional.slice(1).join(' ').trim();
    const content = (await readContentFile()) || optionValue('--content', '');
    const result = await apiRequest(auth, '/api/project-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: project.key,
        kind: 'document',
        title: title || 'Dokumen baru',
        type: optionValue('--type', 'user_story'),
        visibility: optionValue('--visibility', 'internal'),
        ...(content ? { content } : {}),
      }),
    });
    emit(`Dokumen ${result.document.id} dibuat (v${result.document.current_version}).`, result);
    return;
  }
  if (action === 'push') {
    const id = positional[1];
    const content = (await readContentFile()) || positional.slice(2).join(' ');
    if (!id || !content.trim()) throw new Error('Gunakan doc push <id> --file <path> (atau teks isi setelah ID).');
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
  if (action === 'search') {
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
  throw new Error('Aksi doc tidak dikenal. Gunakan: doc new | doc push | doc search.');
}

async function handleDiagramCommand() {
  const auth = await requireAuth();
  const project = await requireProject();
  const action = args[0];
  const positional = positionalArguments();
  if (action === 'new') {
    const title = positional.slice(1).join(' ').trim();
    const source = (await readContentFile()) || optionValue('--content', '');
    if (!source.trim()) throw new Error('Sumber diagram wajib diisi dengan --file <path> atau --content "<teks>".');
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
    const source = (await readContentFile()) || positional.slice(2).join(' ');
    if (!id || !source.trim()) throw new Error('Gunakan diagram push <id> --file <path> (atau teks sumber setelah ID).');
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
  const list = (projects || []).map((project) => ({ key: project.project_key, name: project.name, role: project.role }));
  emit(`Akun: ${email}\nProyek tertaut: ${linked?.key || 'belum ada'}\nAkses proyek: ${list.length}`, { email, project: linked?.key || null, projects: list });
}

async function executeSelectedCommand() {
try {
  if (command === 'init') {
    await initializeContext();
  } else if (command === 'context') {
    await generateContext();
  } else if (command === 'role') {
    const nextRole = args.find((value) => !value.startsWith('--'));
    const config = await readJson(contextConfigPath, null);
    if (!config) throw new Error('Context pack belum dibuat. Jalankan `flowboard init --role developer` terlebih dahulu.');
    if (!nextRole) console.log(`Peran aktif: ${config.role || 'developer'}`);
    else {
      if (!supportedRoles.includes(nextRole)) throw new Error(`Peran tidak valid. Pilih: ${supportedRoles.join(', ')}.`);
      config.role = nextRole;
      await writeJson(contextConfigPath, config);
      console.log(`Peran aktif diubah menjadi ${nextRole}.`);
    }
  } else if (command === 'doctor') {
    const project = await requireProject();
    const auth = await requireAuth();
    const result = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    if (!result.project) throw new Error(`Proyek ${project.key} tidak ditemukan atau akun tidak memiliki izin.`);
    const config = await readJson(contextConfigPath, null);
    console.log(`FlowBoard CLI ${cliVersion}: OK\nProject: ${project.key} · revision server ${result.project.revision}\nContext pack: ${config ? `siap (${config.role})` : 'belum dibuat'}\nAutentikasi dan izin proyek: OK`);
  } else if (command === 'update') {
    await updateExecutable();
  } else if (command === 'login') {
    const email = await prompt('Email: ');
    const password = await promptSecret('Password (input disembunyikan): ');
    const response = await fetch(`${siteUrl}/api/cli/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.session) throw new Error(result.error || `Login gagal (${response.status}).`);
    await mkdir(appDir, { recursive: true });
    await writeJson(authPath, { siteUrl, session: result.session });
    console.log(color.success(`Login berhasil sebagai ${result.user?.email || email}.`));
    await showMenu();
  } else if (command === 'logout') {
    const auth = await readJson(authPath);
    if (auth) {
      auth.session = null;
      await writeJson(authPath, auth);
    }
    console.log('Sesi lokal dihapus.');
  } else if (command === 'link') {
    const key = args[0] || 'default';
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(key)) throw new Error('Project key hanya boleh berisi huruf, angka, _ dan -.');
    await writeJson(projectPath, { key });
    console.log(`Folder ini ditautkan ke project '${key}'. File konfigurasi: .kanban/project.json`);
  } else if (command === 'pull') {
    const auth = await requireAuth();
    const project = await requireProject();
    const { project: data } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    if (!data) throw new Error(`Project '${project.key}' belum ada di website. Buka board website dengan akun yang sama terlebih dahulu.`);
    const existing = await readJson(backlogPath);
    const force = args.includes('--force');
    const hasLocalEdits = existing?.format === 'flowboard-backlog/v1'
      && existing.baseBoard
      && JSON.stringify(existing.board) !== JSON.stringify(existing.baseBoard);
    if (hasLocalEdits && !force) {
      throw new Error('Ada edit lokal yang belum di-push. Salin .kanban/backlog.json untuk backup, lalu jalankan pull --force jika memang ingin menggantinya.');
    }
    const snapshot = {
      format: 'flowboard-backlog/v1',
      project: { key: data.project_key, name: data.name },
      revision: data.revision,
      pulledAt: new Date().toISOString(),
      baseBoard: data.data,
      board: data.data,
    };
    await writeJson(backlogPath, snapshot);
    console.log(`Backlog '${data.name}' diunduh ke .kanban/backlog.json (revision ${data.revision}).`);
  } else if (command === 'push') {
    const auth = await requireAuth();
    const project = await requireProject();
    const snapshot = await readJson(backlogPath);
    if (snapshot?.format !== 'flowboard-backlog/v1' || !Number.isInteger(snapshot.revision) || !snapshot.board) {
      throw new Error('.kanban/backlog.json tidak valid. Jalankan `flowboard pull` terlebih dahulu.');
    }
    const secretFindings = findBacklogSecrets(snapshot.board);
    if (secretFindings.length) throw new Error(`Push dibatalkan karena data menyerupai secret ditemukan pada: ${secretFindings.slice(0, 5).join(', ')}. Hapus secret dari backlog sebelum mencoba lagi.`);
    let result;
    try {
      result = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: snapshot.board, expectedRevision: snapshot.revision }),
      });
    } catch (error) {
      if (error.message.includes('Konflik revision')) {
        throw new Error(`${error.message} File lokal tetap aman; jalankan 'flowboard status', lalu 'flowboard pull' setelah perubahan lokal dicadangkan.`);
      }
      throw error;
    }
    snapshot.revision = result.revision;
    snapshot.pushedAt = new Date().toISOString();
    snapshot.baseBoard = snapshot.board;
    await writeJson(backlogPath, snapshot);
    console.log(`Backlog berhasil di-push (revision ${result.revision}).`);
  } else if (command === 'status') {
    const auth = await requireAuth();
    await printStatus(auth);
  } else if (command === 'whoami') {
    await showIdentity();
  } else if (command === 'task') {
    await handleTaskCommand();
  } else if (command === 'doc') {
    await handleDocCommand();
  } else if (command === 'diagram') {
    await handleDiagramCommand();
  } else if (command === 'watch') {
    await watchStatus();
  } else {
    console.log(`FlowBoard CLI\n\nPerintah:\n  (tanpa argumen)              Buka menu interaktif (perlu login)\n  login | logout | link [key]  Autentikasi dan tautkan proyek\n  whoami                       Tampilkan akun dan akses proyek\n  init --role <peran>           Siapkan .flowboard/ dan instruksi editor\n  role [peran]                  Lihat atau ganti peran konteks aktif\n  context <FB-123> [opsi]       Buat paket konteks item yang difilter server\n  context --stats               Estimasi ukuran konteks lokal\n  pull [--force] | push         Sinkronkan backlog dengan revision check\n  status | watch | doctor       Status sinkronisasi, pantau, dan diagnosis\n  task new|move|comment         Kelola task lewat API item terstruktur\n  doc new|push|search           Kelola dokumen proyek\n  diagram new|push              Kelola diagram Mermaid/PlantUML\n  update                        Periksa update CLI\n\nOpsi context: --budget 4000 --role qa\nOpsi task: --type --priority --column --description --visibility\nOpsi dokumen: --type brd|srs|user_story|test_plan|adr|runbook --file\nOpsi diagram: --kind mermaid|plantuml --file\nTambahkan --json untuk keluaran terstruktur.\nPeran: ${supportedRoles.join(', ')}\n`);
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
