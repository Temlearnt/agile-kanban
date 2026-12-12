import os from 'node:os';
import { json } from '../../../lib/api-auth';
import { isLocalFileModeAllowed } from '../../../lib/local-file-db';

export async function GET(request: Request) {
  const localFileMode = isLocalFileModeAllowed();
  if (!localFileMode) {
    return json({
      localFileMode: false,
      lanUrls: [],
    });
  }

  const reqUrl = new URL(request.url);
  const port = reqUrl.port || (reqUrl.protocol === 'https:' ? '443' : '3000');
  const interfaces = os.networkInterfaces();
  const lanAddresses: Array<{ interfaceName: string; address: string; url: string }> = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const info of addrs) {
      if (info.family === 'IPv4' && !info.internal) {
        lanAddresses.push({
          interfaceName: name,
          address: info.address,
          url: `http://${info.address}:${port}`,
        });
      }
    }
  }

  return json({
    hostname: os.hostname(),
    port,
    localUrl: `http://localhost:${port}`,
    lanUrls: lanAddresses,
    localFileMode: true,
  });
}
