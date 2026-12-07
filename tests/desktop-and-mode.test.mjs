import {
  assertContainedStoragePath,
  hashLanPin,
  isLoopbackRequest,
  maskPostgresUrl,
  signHmacClaims,
  validateNeonAuthUrl,
  validatePostgresUrl,
  verifyHmacClaims,
  verifyLanPin,
} from '../lib/lan-security.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('Rust Tauri v2 desktop project includes Cargo manifest, config, capabilities, icons, and atomic local store', () => {
  const cargoPath = path.join(root, 'desktop', 'src-tauri', 'Cargo.toml');
  const confPath = path.join(root, 'desktop', 'src-tauri', 'tauri.conf.json');
  const capPath = path.join(root, 'desktop', 'src-tauri', 'capabilities', 'default.json');
  const libPath = path.join(root, 'desktop', 'src-tauri', 'src', 'lib.rs');
  const htmlPath = path.join(root, 'desktop', 'frontend', 'index.html');
  const icoPath = path.join(root, 'desktop', 'src-tauri', 'icons', 'icon.ico');
  const pngPath = path.join(root, 'desktop', 'src-tauri', 'icons', 'icon.png');

  for (const file of [cargoPath, confPath, capPath, libPath, htmlPath, icoPath, pngPath]) {
    assert.equal(existsSync(file), true, `Expected desktop artifact to exist: ${file}`);
  }

  const cargo = readFileSync(cargoPath, 'utf8');
  assert.match(cargo, /tauri\s*=\s*\{\s*version\s*=\s*"2"/);
  assert.match(cargo, /opt-level\s*=\s*"s"/);
  assert.match(cargo, /lto\s*=\s*true/);

  const conf = JSON.parse(readFileSync(confPath, 'utf8'));
  assert.equal(conf.productName, 'FlowBoard');
  assert.equal(conf.identifier, 'id.flowboard.desktop');
  assert.equal(conf.bundle?.active, true);

  const rustSrc = readFileSync(libPath, 'utf8');
  assert.equal(rustSrc.includes('unsafe '), false, 'Rust backend must remain free of unsafe blocks');
  assert.match(rustSrc, /desktop_get_config/);
  assert.match(rustSrc, /desktop_set_config/);
  assert.match(rustSrc, /desktop_read_workspace/);
  assert.match(rustSrc, /desktop_write_workspace/);
  assert.match(rustSrc, /desktop_check_server_health/);
  assert.match(rustSrc, /atomic_write_bytes/);
  assert.match(rustSrc, /sanitize_key/);
  assert.match(rustSrc, /validate_http_url/);
});

test('local-store exposes Online/Offline connection mode settings and cloud-to-local snapshot sync', () => {
  const storePath = path.join(root, 'lib', 'local-store.ts');
  const bridgePath = path.join(root, 'lib', 'desktop-bridge.ts');
  assert.equal(existsSync(storePath), true);
  assert.equal(existsSync(bridgePath), true);

  const storeSrc = readFileSync(storePath, 'utf8');
  assert.match(storeSrc, /export function getConnectionMode/);
  assert.match(storeSrc, /export function setConnectionMode/);
  assert.match(storeSrc, /export function getConnectionSettings/);
  assert.match(storeSrc, /export function saveConnectionSettings/);
  assert.match(storeSrc, /export function syncCachedCloudProjectsToLocal/);
  assert.match(storeSrc, /export async function hydrateLocalStoreFromDesktop/);
});

test('LAN PIN hashing uses salted scrypt and verifies matching/mismatching PINs cleanly', () => {
  const hash1 = hashLanPin('482910');
  const hash2 = hashLanPin('482910');
  assert.notEqual(hash1, hash2, 'Salted scrypt hashes must be unique per call');
  assert.equal(verifyLanPin('482910', hash1), true);
  assert.equal(verifyLanPin('000000', hash1), false);
  assert.equal(verifyLanPin('482910', 'malformed-hash'), false);
  assert.equal(verifyLanPin('', ''), true);
});

test('LAN session HMAC tokens verify authentic claims and reject tampered signatures', () => {
  const secret = 'test-lan-secret-with-sufficient-entropy-0123456789';
  const token = signHmacClaims(
    { peerId: 'lan-abc123', displayName: 'Laptop B', role: 'developer', iat: 1700000000 },
    secret
  );
  const claims = verifyHmacClaims(token, secret);
  assert.deepEqual(claims, {
    peerId: 'lan-abc123',
    displayName: 'Laptop B',
    role: 'developer',
    iat: 1700000000,
  });

  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  assert.equal(verifyHmacClaims(tampered, secret), null);
  assert.equal(verifyHmacClaims(token, 'different-secret'), null);
});

test('isLoopbackRequest distinguishes localhost Host vs LAN WiFi IP hosts', () => {
  const localReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000' },
  });
  const lanReq = new Request('http://192.168.1.14:3000/api/local/session', {
    headers: { host: '192.168.1.14:3000' },
  });
  const proxiedLanReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000', 'x-forwarded-for': '192.168.1.44' },
  });

  assert.equal(isLoopbackRequest(localReq), true);
  assert.equal(isLoopbackRequest(lanReq), false);
  assert.equal(isLoopbackRequest(proxiedLanReq), false);
});

test('Postgres and Neon URL validators accept valid connection strings, reject bad protocols, and mask secrets', () => {
  const pgUrl = 'postgresql://flowuser:SuperSecret123@localhost:5432/flowboard';
  const neonUrl = 'postgresql://neondb_owner:npg_xyz@ep-cool-hill.us-east-2.aws.neon.tech/neondb?sslmode=require';
  assert.equal(validatePostgresUrl(pgUrl), pgUrl);
  assert.equal(validatePostgresUrl(neonUrl), neonUrl);
  assert.throws(() => validatePostgresUrl('http://localhost:5432/db'));
  assert.throws(() => validatePostgresUrl('not a url'));

  assert.equal(
    validateNeonAuthUrl('https://ep-cool-hill.neonauth.us-east-2.aws.neon.tech/neondb/auth/'),
    'https://ep-cool-hill.neonauth.us-east-2.aws.neon.tech/neondb/auth'
  );
  assert.throws(() => validateNeonAuthUrl('http://insecure-neon.example.com'));

  const masked = maskPostgresUrl(neonUrl);
  assert.equal(masked.includes('npg_xyz'), false, 'Masked URL must never expose password');
  assert.match(masked, /^postgresql:\/\/neondb_owner:\*\*\*\*@ep-cool-hill\.us-east-2\.aws\.neon\.tech\/neondb$/);
});

test('assertContainedStoragePath blocks path traversal outside .flowboard-local', () => {
  const base = path.join(root, '.flowboard-local');
  const ok = assertContainedStoragePath(path.join(base, 'db-config.json'), base);
  assert.equal(ok, path.resolve(base, 'db-config.json'));
  assert.throws(() => assertContainedStoragePath(path.join(base, '..', 'package.json'), base));
});

test('TopBar layout keeps left brand shrink-0 and keeps Local/WiFi controls deduplicated', () => {
  const topbar = readFileSync(path.join(root, 'components', 'WorkspaceTopBar.tsx'), 'utf8');
  const boardPage = readFileSync(path.join(root, 'app', 'board', 'page.tsx'), 'utf8');
  const workspaceApi = readFileSync(path.join(root, 'app', 'api', 'local', 'workspace', 'route.ts'), 'utf8');

  assert.match(topbar, /className="flex shrink-0 items-center gap-2"/);
  assert.equal(boardPage.includes("t.localModeBadge"), false);
  assert.match(workspaceApi, /caller\.role === 'viewer'/);
  assert.match(workspaceApi, /caller\.role === 'developer'/);
  assert.match(workspaceApi, /caller\.role !== 'admin'/);
});

test('Landing, Login, and LoadingScreen use hydration-safe useHydratedReducedMotion instead of raw useReducedMotion', () => {
  const hookPath = path.join(root, 'hooks', 'useHydratedReducedMotion.ts');
  assert.equal(existsSync(hookPath), true);

  for (const rel of [
    path.join('components', 'LandingPageClient.tsx'),
    path.join('components', 'LoadingScreen.tsx'),
    path.join('app', 'login', 'page.tsx'),
  ]) {
    const src = readFileSync(path.join(root, rel), 'utf8');
    assert.equal(
      src.includes('useReducedMotion'),
      false,
      `${rel} must use useHydratedReducedMotion instead of raw motion/react useReducedMotion to avoid SSR hydration mismatches`
    );
    assert.match(src, /useHydratedReducedMotion/);
  }
});

