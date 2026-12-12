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

test('isLoopbackRequest distinguishes localhost Host vs LAN WiFi IP hosts and blocks spoofed proxy headers', () => {
  const localReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000' },
  });
  const lanReq = new Request('http://192.168.1.14:3000/api/local/session', {
    headers: { host: '192.168.1.14:3000' },
  });
  const proxiedLanReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000', 'x-forwarded-for': '192.168.1.44' },
  });
  const multiHopSpoofReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000', 'x-forwarded-for': '127.0.0.1, 192.168.1.44' },
  });
  const forwardedHostSpoofReq = new Request('http://localhost:3000/api/local/session', {
    headers: { host: 'localhost:3000', 'x-forwarded-host': 'evil.example.com' },
  });

  assert.equal(isLoopbackRequest(localReq), true);
  assert.equal(isLoopbackRequest(lanReq), false);
  assert.equal(isLoopbackRequest(proxiedLanReq), false);
  assert.equal(isLoopbackRequest(multiHopSpoofReq), false);
  assert.equal(isLoopbackRequest(forwardedHostSpoofReq), false);

  const gitignore = readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gitignore, /\.aistudio\//);
  assert.match(gitignore, /\.flowboard\//);
  assert.match(gitignore, /\.kanban\//);
  assert.match(gitignore, /\.env\*/);

  const netInfo = readFileSync(path.join(root, 'app', 'api', 'network-info', 'route.ts'), 'utf8');
  assert.match(netInfo, /if\s*\(!localFileMode\)/);

  const wsRoute = readFileSync(path.join(root, 'app', 'api', 'local', 'workspace', 'route.ts'), 'utf8');
  assert.match(wsRoute, /joinPinHash[\s\S]*needsPin:\s*true/);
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

  assert.match(topbar, /shrink-0 items-center gap-2/);
  assert.match(topbar, /max-w-full/);
  assert.match(topbar, /href="\/docs"/);
  assert.match(topbar, /!\s*localMode/);
  assert.equal(boardPage.includes("t.localModeBadge"), false);
  assert.match(workspaceApi, /caller\.role === 'viewer'/);
  assert.match(workspaceApi, /caller\.role === 'developer'/);
  assert.match(workspaceApi, /caller\.role !== 'admin'/);
});

test('Landing, Login, and LoadingScreen use hydration-safe useHydratedReducedMotion and gate layoutId/scroll styles cleanly', () => {
  const hookPath = path.join(root, 'hooks', 'useHydratedReducedMotion.ts');
  assert.equal(existsSync(hookPath), true);
  const hookSrc = readFileSync(hookPath, 'utf8');
  assert.match(hookSrc, /export function useHydrated/);
  assert.match(hookSrc, /useSyncExternalStore/);

  const rootLayoutSrc = readFileSync(path.join(root, 'app', 'layout.tsx'), 'utf8');
  assert.match(rootLayoutSrc, /<head>[\s\S]*flowboard-theme-init[\s\S]*<\/head>/);
  assert.equal(rootLayoutSrc.includes('strategy="beforeInteractive"'), false);

  const landingSrc = readFileSync(path.join(root, 'components', 'LandingPageClient.tsx'), 'utf8');
  assert.match(landingSrc, /useHydrated/);
  assert.match(landingSrc, /layoutId=\{motionActive \?/);
  assert.match(landingSrc, /AnimatePresence mode="wait" initial=\{false\}/);

  const loadingSrc = readFileSync(path.join(root, 'components', 'LoadingScreen.tsx'), 'utf8');
  assert.match(loadingSrc, /useHydrated/);
  assert.match(loadingSrc, /layoutId=\{/);

  const pwaSrc = readFileSync(path.join(root, 'components', 'PWARegister.tsx'), 'utf8');
  assert.match(pwaSrc, /NODE_ENV !== 'production'/);
  assert.match(pwaSrc, /getRegistrations/);

  const swSrc = readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
  assert.match(swSrc, /url\.pathname\.startsWith\('\/_next\/'\)/);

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
    assert.equal(
      src.includes('reducedMotion="user"'),
      false,
      `${rel} must pass hydrated reducedMotion ('always' | 'never') instead of 'user' to avoid SSR hydration mismatches`
    );
    assert.match(src, /useHydratedReducedMotion/);
  }
});

test('Secondary modules support local-first storage & gate cloud-only integrations cleanly', () => {
  const moduleStore = readFileSync(path.join(root, 'lib', 'local-module-store.ts'), 'utf8');
  assert.match(moduleStore, /export function isWorkspaceLocalMode/);
  assert.match(moduleStore, /export async function loadLocalModuleProject/);
  assert.match(moduleStore, /export async function mutateLocalModuleProject/);

  for (const rel of [
    path.join('app', 'project-tools', 'page.tsx'),
    path.join('app', 'project-content', 'page.tsx'),
    path.join('app', 'operations', 'page.tsx'),
    path.join('app', 'project-members', 'page.tsx'),
    path.join('app', 'import', 'page.tsx'),
  ]) {
    const src = readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /isWorkspaceLocalMode/, `${rel} must inspect isWorkspaceLocalMode()`);
  }
});

test('Laravel-style module documentation portal includes bilingual catalog and readable layout', () => {
  const catalogPath = path.join(root, 'lib', 'docs-catalog.ts');
  const docsPagePath = path.join(root, 'app', 'docs', 'page.tsx');
  assert.equal(existsSync(catalogPath), true);
  assert.equal(existsSync(docsPagePath), true);

  const catalogSrc = readFileSync(catalogPath, 'utf8');
  const docsPageSrc = readFileSync(docsPagePath, 'utf8');

  assert.match(catalogSrc, /getting-started/);
  assert.match(catalogSrc, /local-online-db/);
  assert.match(catalogSrc, /lan-roles/);
  assert.match(catalogSrc, /ops-qa/);
  assert.match(catalogSrc, /online-integrations/);
  assert.match(catalogSrc, /cli-vscode/);
  assert.match(docsPageSrc, /DOCS_CONTENT/);
  assert.match(docsPageSrc, /onThisPage/);
});

test('board-schema and UI components safely normalize and guard missing or shorthand card/module/label fields', () => {
  const schemaSrc = readFileSync(path.join(root, 'lib', 'board-schema.ts'), 'utf8');
  assert.match(schemaSrc, /export function normalizeKanbanCard/);
  assert.match(schemaSrc, /export function normalizeCardLabel/);
  assert.match(schemaSrc, /export function normalizeProjectModule/);
  assert.match(schemaSrc, /export function normalizeBoardSnapshot/);
  assert.match(schemaSrc, /checklist:\s*ChecklistItem\[\]\s*=\s*Array\.isArray\(value\.checklist\)/);
  assert.match(schemaSrc, /typeof value\.assignee === 'string'/);
  assert.match(schemaSrc, /typeof value\.module === 'string'/);
  assert.match(schemaSrc, /normalizeWorkType/);

  const boardSrc = readFileSync(path.join(root, 'app', 'board', 'page.tsx'), 'utf8');
  assert.match(boardSrc, /normalizeBoardSnapshot/);
  assert.match(boardSrc, /Array\.isArray\(card\.checklist\)/);
  assert.match(boardSrc, /typeof m === 'string' \? m : m\?\.name/);
  assert.equal(
    boardSrc.includes('map.set(m.name.toLowerCase()'),
    false,
    'modulesSummary must guard string or malformed projectModules entries before calling .toLowerCase()'
  );

  const modalSrc = readFileSync(path.join(root, 'components', 'CardDetailModal.tsx'), 'utf8');
  assert.match(modalSrc, /Array\.isArray\(card\.checklist\)/);
  assert.equal(
    modalSrc.includes('card.assignee.name'),
    false,
    'CardDetailModal must not dereference card.assignee.name without null-checking'
  );

  const toolsSrc = readFileSync(path.join(root, 'app', 'project-tools', 'page.tsx'), 'utf8');
  assert.match(toolsSrc, /normalizeBoardSnapshot/);
  assert.match(toolsSrc, /Array\.isArray\(card\.checklist\)/);

  const apiBoardSrc = readFileSync(path.join(root, 'app', 'api', 'board', 'route.ts'), 'utf8');
  assert.match(apiBoardSrc, /filterBoardSnapshot\(normalizeBoardSnapshot\(project\.data\)/);
});

test('connection mode stays sticky across pages until explicitly changed', () => {
  const storeSrc = readFileSync(path.join(root, 'lib', 'local-store.ts'), 'utf8');
  assert.match(storeSrc, /export function getExplicitConnectionMode/);
  assert.match(storeSrc, /export function shouldUseLocalWorkspace/);

  const loginSrc = readFileSync(path.join(root, 'app', 'login', 'page.tsx'), 'utf8');
  assert.match(loginSrc, /setConnectionMode\('online'\)/);

  const boardSrc = readFileSync(path.join(root, 'app', 'board', 'page.tsx'), 'utf8');
  assert.match(boardSrc, /shouldUseLocalWorkspace/);
  assert.equal(boardSrc.includes('setLocalModeEnabled(true)'), false);

  const dashboardSrc = readFileSync(path.join(root, 'app', 'dashboard', 'page.tsx'), 'utf8');
  assert.match(dashboardSrc, /shouldUseLocalWorkspace/);
  assert.equal(dashboardSrc.includes('setLocalModeEnabled(true)'), false);

  const landingSrc = readFileSync(path.join(root, 'components', 'LandingPageClient.tsx'), 'utf8');
  assert.match(landingSrc, /href="\/dashboard"/);
});
