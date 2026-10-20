#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const appDir = path.join(homedir(), '.flowboard');
const authPath = path.join(appDir, 'auth.json');
const siteUrl = (process.env.FLOWBOARD_SITE_URL || 'https://agilekanban.vercel.app').replace(/\/+$/, '');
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

try {
  if (command === 'login') {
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
    console.log(`FlowBoard CLI\n\nPerintah:\n  login              Login akun FlowBoard\n  logout             Hapus sesi lokal\n  link [project-key] Tautkan folder ini (default: default)\n  pull [--force]     Unduh backlog; --force mengganti edit lokal\n  push               Kirim perubahan dengan pemeriksaan konflik\n  status             Lihat status snapshot\n\nContoh:\n  node bin/flowboard.mjs login\n  node bin/flowboard.mjs link default\n  node bin/flowboard.mjs pull`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
