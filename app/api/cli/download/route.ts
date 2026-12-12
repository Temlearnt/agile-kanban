import { NextResponse } from 'next/server';
import {
  buildUnixShellInstaller,
  buildWindowsBatInstaller,
  buildWindowsPs1Installer,
  readCliBundle,
  resolveCliRequestSiteUrl,
} from '../../../../lib/cli-installer.mjs';

type TargetKind = 'windows' | 'ps1' | 'ubuntu';

function detectTarget(rawOs: string | null, userAgent: string | null): TargetKind {
  const os = (rawOs || '').trim().toLowerCase();
  if (os === 'ps1' || os === 'powershell') return 'ps1';
  if (os === 'windows' || os === 'win' || os === 'bat' || os === 'cmd') return 'windows';
  if (os === 'ubuntu' || os === 'linux' || os === 'mac' || os === 'macos' || os === 'unix' || os === 'sh') {
    return 'ubuntu';
  }
  const ua = (userAgent || '').toLowerCase();
  if (ua.includes('windows')) return 'windows';
  return 'ubuntu';
}

export async function GET(request: Request) {
  try {
    const reqUrl = new URL(request.url);
    const target = detectTarget(reqUrl.searchParams.get('os'), request.headers.get('user-agent'));
    const inline = reqUrl.searchParams.get('inline') === '1';
    const siteUrl = resolveCliRequestSiteUrl(
      request.url,
      (name: string) => request.headers.get(name)
    );
    const bundle = await readCliBundle(process.cwd());

    let content = '';
    let filename = 'install-flowboard-cli.sh';

    if (target === 'windows') {
      content = buildWindowsBatInstaller({ ...bundle, siteUrl });
      filename = 'install-flowboard-cli.bat';
    } else if (target === 'ps1') {
      content = buildWindowsPs1Installer({ ...bundle, siteUrl });
      filename = 'install-flowboard-cli.ps1';
    } else {
      content = buildUnixShellInstaller({ ...bundle, siteUrl });
      filename = 'install-flowboard-cli.sh';
    }

    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (!inline) {
      headers['Content-Disposition'] = `attachment; filename="${filename}"`;
    }

    return new NextResponse(content, { status: 200, headers });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Gagal membuat paket installer FlowBoard CLI.',
      },
      { status: 500 }
    );
  }
}
