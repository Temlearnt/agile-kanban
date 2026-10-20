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
const cliVersion = '0.1.0';
const githubRepo = 'Temlearnt/agile-kanban';
const projectPath = path.join(process.cwd(), '.kanban', 'project.json');
const backlogPath = path.join(process.cwd(), '.kanban', 'backlog.json');
const [command, ...args] = process.argv.slice(2);

function prompt(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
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

function fail(message) {
  console.error(`FlowBoard: ${message}`);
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
    console.log(`Login berhasil sebagai ${result.user?.email || email}.`);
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
    const result = await apiRequest(auth, `/api/board?project=${encodeURIComponent(project.key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: snapshot.board, expectedRevision: snapshot.revision }),
    });
    snapshot.revision = result.revision;
    snapshot.pushedAt = new Date().toISOString();
    snapshot.baseBoard = snapshot.board;
    await writeJson(backlogPath, snapshot);
    console.log(`Backlog berhasil di-push (revision ${data.revision}).`);
  } else if (command === 'status') {
    const project = await requireProject();
    const snapshot = await readJson(backlogPath);
    console.log(`Project: ${project.key}`);
    console.log(`Snapshot: ${snapshot ? `.kanban/backlog.json (revision ${snapshot.revision})` : 'belum ada; jalankan pull'}`);
  } else {
    console.log(`FlowBoard CLI\n\nPerintah:\n  login              Login akun FlowBoard\n  logout             Hapus sesi lokal\n  link [project-key] Tautkan folder ini (default: default)\n  pull [--force]     Unduh backlog; --force mengganti edit lokal\n  push               Kirim perubahan dengan pemeriksaan konflik\n  status             Lihat status snapshot\n  update             Perbarui CLI ke versi terbaru\n\nContoh:\n  flowboard login\n  flowboard link default\n  flowboard pull\n  flowboard update`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
