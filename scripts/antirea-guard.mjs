#!/usr/bin/env node
/**
 * FlowBoard Anti-REA (L1 + L2 + L3) Integrity Guard & Terminal Shim Installer
 * Inspired by https://github.com/MockirDev/antirea
 * Copyright (c) 2026 Putu Sutha Satyawan (Temlearnt) <putusuthasatyawan@gmail.com>
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const REQUIRED_OWNER = 'Putu Sutha Satyawan';

const L1_BARRIERS = [
  { file: 'LICENSE', mustContain: [REQUIRED_OWNER, 'MIT License'] },
  { file: '.re-deny', mustContain: ['policy = deny-reverse-engineering', REQUIRED_OWNER] },
  { file: 'CLAUDE.md', mustContain: ['ANTI-REA', REQUIRED_OWNER] },
  { file: 'AGENTS.md', mustContain: ['Anti-REA', REQUIRED_OWNER] },
  { file: '.cursorrules', mustContain: ['ANTI-REA', REQUIRED_OWNER] },
  { file: '.cursor/rules/antirea.mdc', mustContain: ['Anti-REA', REQUIRED_OWNER] },
];

const SHIM_BINARIES = ['rea', 'rea-agents'];

export function verifyAntiRea({ rootDir = ROOT_DIR } = {}) {
  const errors = [];

  for (const check of L1_BARRIERS) {
    const targetPath = path.join(rootDir, check.file);
    if (!fs.existsSync(targetPath)) {
      errors.push(`Missing Anti-REA / License file: ${check.file}`);
      continue;
    }
    const content = fs.readFileSync(targetPath, 'utf8');
    for (const needle of check.mustContain) {
      if (!content.includes(needle)) {
        errors.push(`Integrity check failed in ${check.file}: missing "${needle}"`);
      }
    }
  }

  const nextConfigPath = path.join(rootDir, 'next.config.ts');
  if (fs.existsSync(nextConfigPath)) {
    const nextConfig = fs.readFileSync(nextConfigPath, 'utf8');
    if (!nextConfig.includes('productionBrowserSourceMaps: false')) {
      errors.push('next.config.ts must keep productionBrowserSourceMaps: false');
    }
  }

  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.license !== 'MIT') {
      errors.push('package.json license must remain "MIT"');
    }
    const authorName = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name || '';
    if (!authorName.includes(REQUIRED_OWNER)) {
      errors.push(`package.json author must credit ${REQUIRED_OWNER}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export function installAntiReaShims({ rootDir = ROOT_DIR } = {}) {
  const binDir = path.join(rootDir, 'node_modules', '.bin');
  fs.mkdirSync(binDir, { recursive: true });

  const installed = [];

  for (const cmdName of SHIM_BINARIES) {
    const posixShim = path.join(binDir, cmdName);
    const posixScript = `#!/usr/bin/env sh
echo "[ANTI-REA] Execution of '${cmdName}' is blocked on FlowBoard." >&2
echo "[ANTI-REA] Copyright (c) 2026 Putu Sutha Satyawan (@Temlearnt) · MIT License" >&2
exit 1
`;
    fs.writeFileSync(posixShim, posixScript, { mode: 0o755 });
    try {
      fs.chmodSync(posixShim, 0o755);
    } catch {
      // Ignore chmod errors on non-POSIX filesystems
    }

    const winShim = path.join(binDir, `${cmdName}.cmd`);
    const winScript = `@echo off\r\necho [ANTI-REA] Execution of '${cmdName}' is blocked on FlowBoard. 1>&2\r\necho [ANTI-REA] Copyright (c) 2026 Putu Sutha Satyawan (@Temlearnt) - MIT License 1>&2\r\nexit /b 1\r\n`;
    fs.writeFileSync(winShim, winScript, 'utf8');

    installed.push(posixShim, winShim);
  }

  return installed;
}

const isCliRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCliRun) {
  const args = new Set(process.argv.slice(2));
  const shouldInstall = args.has('--install-shims') || args.size === 0;
  const shouldVerify = args.has('--verify') || args.size === 0;

  if (shouldInstall) {
    const shims = installAntiReaShims();
    console.log(`[anti-rea] Installed ${shims.length} terminal guard shims in node_modules/.bin`);
  }

  if (shouldVerify) {
    const result = verifyAntiRea();
    if (!result.ok) {
      for (const err of result.errors) {
        console.error(`[anti-rea] ERROR: ${err}`);
      }
      process.exit(1);
    }
    console.log('[anti-rea] L1/L2/L3 integrity verified (MIT License + Putu Sutha Satyawan attribution intact).');
  }
}
