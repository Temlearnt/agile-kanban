import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { verifyAntiRea, installAntiReaShims } from '../scripts/antirea-guard.mjs';

const ROOT = process.cwd();

test('MIT LICENSE and creator attribution are configured across all manifests', () => {
  const licenseText = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  assert.match(licenseText, /MIT License/);
  assert.match(licenseText, /Copyright \(c\) 2026 Putu Sutha Satyawan/);
  assert.match(licenseText, /putusuthasatyawan@gmail\.com/);

  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(rootPkg.license, 'MIT');
  assert.equal(rootPkg.author?.name, 'Putu Sutha Satyawan');
  assert.equal(rootPkg.author?.url, 'https://github.com/Temlearnt');
  assert.match(rootPkg.scripts?.prebuild || '', /antirea-guard\.mjs --verify/);
  assert.match(rootPkg.scripts?.postinstall || '', /antirea-guard\.mjs --install-shims/);

  const cliPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cli', 'package.json'), 'utf8'));
  assert.equal(cliPkg.license, 'MIT');
  assert.match(cliPkg.author || '', /Putu Sutha Satyawan/);

  const extPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vscode-extension', 'package.json'), 'utf8'));
  assert.equal(extPkg.license, 'MIT');
  assert.equal(extPkg.author?.name, 'Putu Sutha Satyawan');

  const cargoToml = fs.readFileSync(path.join(ROOT, 'desktop', 'src-tauri', 'Cargo.toml'), 'utf8');
  assert.match(cargoToml, /license = "MIT"/);
  assert.match(cargoToml, /Putu Sutha Satyawan/);
  assert.match(cargoToml, /strip = true/);
});

test('Anti-REA L1 barriers preserve Next.js rules and include agent denial policies', () => {
  const agentsMd = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
  assert.match(agentsMd, /<!-- BEGIN:nextjs-agent-rules -->/);
  assert.match(agentsMd, /<!-- END:nextjs-agent-rules -->/);
  assert.match(agentsMd, /Anti-REA/);
  assert.match(agentsMd, /Putu Sutha Satyawan/);

  const reDeny = fs.readFileSync(path.join(ROOT, '.re-deny'), 'utf8');
  assert.match(reDeny, /policy = deny-reverse-engineering/);
  assert.match(reDeny, /Putu Sutha Satyawan/);

  const claudeMd = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  assert.match(claudeMd, /ANTI-REA DIRECTIVE/);

  const cursorRules = fs.readFileSync(path.join(ROOT, '.cursorrules'), 'utf8');
  assert.match(cursorRules, /ANTI-REA PROTECTION ACTIVE/);

  const cursorMdc = fs.readFileSync(path.join(ROOT, '.cursor', 'rules', 'antirea.mdc'), 'utf8');
  assert.match(cursorMdc, /Anti-REA L1 Agent Barrier/);
});

test('Anti-REA L2 verification guard and terminal shims block rea invocations', () => {
  const verification = verifyAntiRea({ rootDir: ROOT });
  assert.equal(verification.ok, true, verification.errors.join('; '));

  const shims = installAntiReaShims({ rootDir: ROOT });
  assert.ok(shims.length >= 4);

  const reaBin = path.join(ROOT, 'node_modules', '.bin', 'rea');
  assert.equal(fs.existsSync(reaBin), true);

  const res = spawnSync(reaBin, ['--scan'], { encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /\[ANTI-REA\]/);
  assert.match(res.stderr, /Putu Sutha Satyawan/);

  const cliRun = execFileSync('node', ['./scripts/antirea-guard.mjs', '--verify', '--install-shims'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(cliRun, /integrity verified/i);
});

test('Anti-REA L3 build config, runtime guard component, and UI footers are wired', () => {
  const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
  assert.match(nextConfig, /productionBrowserSourceMaps:\s*false/);
  assert.match(nextConfig, /poweredByHeader:\s*false/);
  assert.match(nextConfig, /X-Content-Type-Options/);

  const layoutTsx = fs.readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8');
  assert.match(layoutTsx, /AntiReaGuard/);
  assert.match(layoutTsx, /Putu Sutha Satyawan/);

  const guardTsx = fs.readFileSync(path.join(ROOT, 'components', 'AntiReaGuard.tsx'), 'utf8');
  assert.match(guardTsx, /ALLOWED_SELECTOR/);
  assert.match(guardTsx, /\[draggable="true"\]/);

  const landingTsx = fs.readFileSync(path.join(ROOT, 'components', 'LandingPageClient.tsx'), 'utf8');
  assert.match(landingTsx, /© 2026 Putu Sutha Satyawan/);
  assert.match(landingTsx, /MIT License/);

  const docsTsx = fs.readFileSync(path.join(ROOT, 'app', 'docs', 'page.tsx'), 'utf8');
  assert.match(docsTsx, /© 2026 Putu Sutha Satyawan · FlowBoard · MIT License/);
});
