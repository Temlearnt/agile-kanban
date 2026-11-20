#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { tmpdir } from 'node:os';
import path from 'node:path';

const appDir = path.join(homedir(), '.flowboard');
const authPath = path.join(appDir, 'auth.json');
const siteUrl = (process.env.FLOWBOARD_SITE_URL || 'https://agilekanban.vercel.app').replace(/\/+$/, '');
const cliVersion = '0.1.1';
const githubRepo = 'Temlearnt/agile-kanban';
const projectPath = path.join(process.cwd(), '.kanban', 'project.json');
const backlogPath = path.join(process.cwd(), '.kanban', 'backlog.json');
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
    headers: { ...(options.headers || {}), Authorization: `Bearer ${auth.session.access_token}` },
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
  console.log(`Project: ${project.key}`);
  console.log(`Revision lokal: ${Number.isInteger(snapshot?.revision) ? snapshot.revision : 'belum ada snapshot'}`);
  if (auth) {
    const { project: remote } = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`);
    console.log(`Revision server: ${remote?.revision ?? 'belum dibuat'}`);
    if (remote) console.log(`Rilis: v${remote.release_major ?? 1}.${remote.release_minor ?? 0}.${remote.release_patch ?? 0} (revisi ${remote.release_revision ?? 0})`);
    if (remote && snapshot?.revision !== remote.revision) console.log('Status: server berubah; pull dulu untuk melihat revision terbaru.');
    else if (remote) console.log('Status: revision lokal dan server sama.');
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

async function executeSelectedCommand() {
try {
  if (command === 'update') {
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
  } else if (command === 'watch') {
    await watchStatus();
  } else {
    console.log(`FlowBoard CLI\n\nPerintah:\n  (tanpa argumen)    Buka menu interaktif (perlu login)\n  login              Login akun FlowBoard\n  logout             Hapus sesi lokal\n  link [project-key] Tautkan folder ini (default: default)\n  pull [--force]     Unduh backlog; --force mengganti edit lokal\n  push               Kirim perubahan dengan pemeriksaan konflik\n  status             Lihat revision lokal dan server\n  watch              Pantau revision server setiap 3 detik\n  update             Perbarui CLI ke versi terbaru\n\nContoh:\n  flowboard login\n  flowboard\n  flowboard link default\n  flowboard pull\n  flowboard update`);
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
