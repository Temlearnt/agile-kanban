import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildUnixShellInstaller,
  buildWindowsBatInstaller,
  buildWindowsPs1Installer,
  readCliBundle,
  resolveCliRequestSiteUrl,
  sanitizeCliSiteUrl,
} from '../lib/cli-installer.mjs';

const root = process.cwd();

test('sanitizeCliSiteUrl and resolveCliRequestSiteUrl accept safe origins and block injection payloads', () => {
  assert.equal(sanitizeCliSiteUrl('https://flowboard.example.com/board'), 'https://flowboard.example.com');
  assert.equal(sanitizeCliSiteUrl('http://192.168.1.25:3000/'), 'http://192.168.1.25:3000');
  assert.equal(sanitizeCliSiteUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeCliSiteUrl('https://evil.com";rm -rf /'), '');
  assert.equal(sanitizeCliSiteUrl('https://evil.com/$(whoami)'), '');

  const derived = resolveCliRequestSiteUrl('http://localhost:3000/api/cli/download?os=ubuntu', (name) => {
    const map = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'demo.flowboard.dev' };
    return map[name] || null;
  });
  assert.equal(derived, 'https://demo.flowboard.dev');
});

test('Windows .bat and .ps1 CLI installers emit valid scripts with folder, PATH, and config setup', async () => {
  const bundle = await readCliBundle(root);
  assert.equal(typeof bundle.files['bin/flowboard.mjs'], 'string');
  assert.equal(typeof bundle.files['lib/kanban-guide.mjs'], 'string');

  const bat = buildWindowsBatInstaller({ ...bundle, siteUrl: 'https://demo.flowboard.dev' });
  assert.match(bat, /\r\n/);
  assert.match(bat, /:: __FLOWBOARD_PAYLOAD_B64__:/);
  assert.match(bat, /FlowBoard CLI v0\.3\.0/);
  assert.match(bat, /SetEnvironmentVariable/);
  assert.match(bat, /flowboard\.cmd/);

  // Extract inline Node unpacker JS from node -e "..." and validate syntax with vm.Script
  const nodeLine = bat
    .split('\r\n')
    .find((line) => line.startsWith('node -e "') && line.endsWith('" "%~f0"'));
  assert.ok(nodeLine, 'node -e line must exist in .bat installer');
  const inlineJs = nodeLine.slice('node -e "'.length, -'" "%~f0"'.length);
  assert.doesNotThrow(() => new vm.Script(inlineJs), 'Windows .bat inline Node unpacker JS must compile cleanly');

  const ps1 = buildWindowsPs1Installer({ ...bundle, siteUrl: 'https://demo.flowboard.dev' });
  assert.match(ps1, /FromBase64String/);
  assert.match(ps1, /SetEnvironmentVariable\("Path"/);
  assert.match(ps1, /flowboard\.cmd/);
});

test('Unix .sh CLI installer creates ~/.local/share/flowboard, ~/.local/bin/flowboard, PATH, and runs flowboard --version', async () => {
  const bundle = await readCliBundle(root);
  const sh = buildUnixShellInstaller({ ...bundle, siteUrl: 'https://demo.flowboard.dev' });

  const tempHome = mkdtempSync(path.join(tmpdir(), 'fb-cli-install-home-'));
  const installerPath = path.join(tempHome, 'install-flowboard-cli.sh');
  try {
    writeFileSync(installerPath, sh, { encoding: 'utf8', mode: 0o755 });

    const out = execFileSync('bash', [installerPath], {
      cwd: tempHome,
      env: {
        ...process.env,
        HOME: tempHome,
        XDG_DATA_HOME: path.join(tempHome, '.local', 'share'),
        NO_COLOR: '1',
      },
      encoding: 'utf8',
    });

    assert.match(out, /flowboard\/0\.3\.0/);

    const installedMjs = path.join(tempHome, '.local', 'share', 'flowboard', 'cli', 'bin', 'flowboard.mjs');
    const installedBin = path.join(tempHome, '.local', 'bin', 'flowboard');
    const configFile = path.join(tempHome, '.flowboard', 'config.json');
    const bashrcFile = path.join(tempHome, '.bashrc');

    assert.equal(existsSync(installedMjs), true);
    assert.equal(existsSync(installedBin), true);
    assert.equal(existsSync(configFile), true);
    assert.equal(existsSync(bashrcFile), true);

    const cfg = JSON.parse(readFileSync(configFile, 'utf8'));
    assert.equal(cfg.siteUrl, 'https://demo.flowboard.dev');

    const bashrc = readFileSync(bashrcFile, 'utf8');
    assert.match(bashrc, /\.local\/bin/);

    const versionRun = execFileSync(installedBin, ['--version'], {
      env: { ...process.env, HOME: tempHome, NO_COLOR: '1' },
      encoding: 'utf8',
    }).trim();
    assert.equal(versionRun, 'flowboard/0.3.0');
  } finally {
    rmSync(tempHome, { recursive: true, force: true });
  }
});

test('UI components expose direct /api/cli/download links for Windows and Ubuntu/Mac', () => {
  const modalSrc = readFileSync(path.join(root, 'components', 'DownloadLocalModal.tsx'), 'utf8');
  const dashboardSrc = readFileSync(path.join(root, 'app', 'dashboard', 'page.tsx'), 'utf8');
  const docsPageSrc = readFileSync(path.join(root, 'app', 'docs', 'page.tsx'), 'utf8');

  for (const src of [modalSrc, dashboardSrc, docsPageSrc]) {
    assert.match(src, /\/api\/cli\/download\?os=windows/);
    assert.match(src, /\/api\/cli\/download\?os=ubuntu/);
  }
});
