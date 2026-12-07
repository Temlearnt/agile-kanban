#!/usr/bin/env node
/**
 * FlowBoard Local & WiFi LAN Launcher
 * Jalankan FlowBoard secara lokal di laptop/PC dan bagikan via WiFi (0.0.0.0:3000).
 */
import os from 'node:os';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const port = process.env.PORT || '3000';
const rootDir = process.cwd();
const hasBuild = existsSync(path.join(rootDir, '.next', 'BUILD_ID'));

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const [iface, addrs] of Object.entries(nets)) {
    for (const info of addrs || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push({ iface, address: info.address });
      }
    }
  }
  return ips;
}

console.log('\n======================================================');
console.log(' FlowBoard Local & WiFi LAN Workspace Server');
console.log('======================================================');
console.log(` Local URL : http://localhost:${port}`);
const lanIps = getLanIps();
if (lanIps.length > 0) {
  for (const ip of lanIps) {
    console.log(` WiFi LAN  : http://${ip.address}:${port} (${ip.iface})`);
  }
} else {
  console.log(' WiFi LAN  : Tidak ada antarmuka IPv4 eksternal terdeteksi');
}
console.log(' Mode      : Penyimpanan Lokal (.flowboard-local/workspace.json)');
console.log('======================================================\n');

const nextArgs = hasBuild
  ? ['start', '-H', '0.0.0.0', '-p', port]
  : ['dev', '-H', '0.0.0.0', '-p', port];

const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', ...nextArgs], {
  stdio: 'inherit',
  env: {
    ...process.env,
    FLOWBOARD_LOCAL_LAN: '1',
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
