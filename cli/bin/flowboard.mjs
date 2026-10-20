#!/usr/bin/env node
import { createClient } from '@supabase/supabase-js';
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const appDir = path.join(homedir(), '.flowboard');
const authPath = path.join(appDir, 'auth.json');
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
  if (!auth?.url || !auth?.anonKey || !auth?.session) {
    throw new Error('Belum login. Jalankan perintah login dari folder cli.');
  }
  const storage = {
    async getItem() { return JSON.stringify(auth.session); },
    async setItem(_key, value) {
      try { auth.session = JSON.parse(value); await writeJson(authPath, auth); }
      catch { /* Supabase can clear the session during sign out. */ }
    },
    async removeItem() { auth.session = null; await writeJson(authPath, auth); },
  };
  const client = createClient(auth.url, auth.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new Error('Sesi login tidak berlaku. Jalankan `flowboard login` kembali.');
  return { client, auth, user };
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
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || await prompt('Supabase project URL: ');
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || await prompt('Supabase anon/publishable key: ');
    const email = await prompt('Email: ');
    const password = await promptSecret('Password (input disembunyikan): ');
    const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    await mkdir(appDir, { recursive: true });
    await writeJson(authPath, { url, anonKey, session: data.session });
    console.log(`Login berhasil sebagai ${data.user.email}.`);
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
    const { client } = await requireAuth();
    const project = await requireProject();
    const { data, error } = await client.from('flowboard_projects')
      .select('project_key,name,data,revision,updated_at')
      .eq('project_key', project.key).maybeSingle();
    if (error) throw new Error(error.message);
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
    const { client } = await requireAuth();
    const project = await requireProject();
    const snapshot = await readJson(backlogPath);
    if (snapshot?.format !== 'flowboard-backlog/v1' || !Number.isInteger(snapshot.revision) || !snapshot.board) {
      throw new Error('.kanban/backlog.json tidak valid. Jalankan `flowboard pull` terlebih dahulu.');
    }
    const { data, error } = await client.from('flowboard_projects')
      .update({ data: snapshot.board, revision: snapshot.revision + 1, updated_at: new Date().toISOString() })
      .eq('project_key', project.key).eq('revision', snapshot.revision)
      .select('revision').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Konflik: backlog online berubah sejak pull. Simpan salinan file lokal, jalankan `flowboard pull --force`, gabungkan perubahan, lalu push lagi.');
    snapshot.revision = data.revision;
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
    console.log(`FlowBoard CLI\n\nPerintah:\n  login              Login Supabase\n  logout             Hapus sesi lokal\n  link [project-key] Tautkan folder ini (default: default)\n  pull [--force]     Unduh backlog; --force mengganti edit lokal\n  push               Kirim perubahan dengan pemeriksaan konflik\n  status             Lihat status snapshot\n\nContoh:\n  node bin/flowboard.mjs login\n  node bin/flowboard.mjs link default\n  node bin/flowboard.mjs pull`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
