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
