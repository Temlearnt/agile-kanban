import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const CLI_PACKAGE_FILES = [
  'package.json',
  'README.md',
  'bin/flowboard.mjs',
  'lib/kanban-guide.mjs',
  'lib/security.mjs',
];

export function sanitizeCliSiteUrl(rawValue) {
  if (typeof rawValue !== 'string') return '';
  const trimmed = rawValue.trim();
  if (!trimmed || /[\s"'`$\\<>&|;%`\r\n]/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname) return '';
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function resolveCliRequestSiteUrl(requestUrl, headerGetter) {
  try {
    const reqParsed = new URL(requestUrl);
    const explicitSite = sanitizeCliSiteUrl(reqParsed.searchParams.get('site') || '');
    if (explicitSite) return explicitSite;

    const protoHeader = (headerGetter?.('x-forwarded-proto') || reqParsed.protocol.replace(':', '') || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const hostHeader = (headerGetter?.('x-forwarded-host') || headerGetter?.('host') || reqParsed.host || '')
      .split(',')[0]
      .trim();

    if (hostHeader && /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(hostHeader)) {
      const scheme = protoHeader === 'http' ? 'http' : 'https';
      return sanitizeCliSiteUrl(`${scheme}://${hostHeader}`);
    }
    return sanitizeCliSiteUrl(reqParsed.origin);
  } catch {
    return '';
  }
}

export async function readCliBundle(rootDir = process.cwd()) {
  const cliRoot = path.resolve(rootDir, 'cli');
  const files = {};
  for (const rel of CLI_PACKAGE_FILES) {
    const fullPath = path.resolve(cliRoot, rel);
    if (!fullPath.startsWith(cliRoot + path.sep)) {
      throw new Error(`Invalid CLI bundle path: ${rel}`);
    }
    files[rel] = await readFile(fullPath, 'utf8');
  }
  let version = '0.3.0';
  try {
    const pkg = JSON.parse(files['package.json']);
    if (typeof pkg.version === 'string' && pkg.version.trim()) {
      version = pkg.version.trim();
    }
  } catch {
    // Fallback to default version
  }
  return { version, files };
}

function encodePayloadBase64({ version, siteUrl, files }) {
  return Buffer.from(
    JSON.stringify({
      version,
      siteUrl: sanitizeCliSiteUrl(siteUrl),
      files,
    }),
    'utf8'
  ).toString('base64');
}

export function buildWindowsBatInstaller({ version = '0.3.0', siteUrl = '', files }) {
  const cleanSiteUrl = sanitizeCliSiteUrl(siteUrl);
  const payloadB64 = encodePayloadBase64({ version, siteUrl: cleanSiteUrl, files });

  // Zero nested double quotes, zero %VAR% pairs, and zero eval() in the inline Node runner.
  const nodeUnpackCode = [
    "const fs=require('node:fs'),p=require('node:path'),os=require('node:os'),cp=require('node:child_process');",
    "const raw=fs.readFileSync(process.argv[1],'utf8');",
    "const m=':: __FLOWBOARD_PAYLOAD_B64__:';",
    'const idx=raw.indexOf(m);',
    'if(idx<0)process.exit(2);',
    "const data=JSON.parse(Buffer.from(raw.slice(idx+m.length).trim(),'base64').toString('utf8'));",
    "const base=p.join(process.env.LOCALAPPDATA||p.join(os.homedir(),'AppData','Local'),'FlowBoard');",
    "const cli=p.join(base,'cli');",
    "const bin=p.join(base,'bin');",
    'fs.mkdirSync(cli,{recursive:true});',
    'fs.mkdirSync(bin,{recursive:true});',
    'for(const k of Object.keys(data.files)){',
    'const d=p.join(cli,k);',
    'fs.mkdirSync(p.dirname(d),{recursive:true});',
    "fs.writeFileSync(d,data.files[k],'utf8');",
    '}',
    "const mjs=p.join(cli,'bin','flowboard.mjs');",
    "fs.writeFileSync(p.join(bin,'flowboard.cmd'),['@echo off','node '+JSON.stringify(mjs)+' '+'%'+'*',''].join('\\r\\n'),'utf8');",
    "fs.writeFileSync(p.join(bin,'flowboard'),['#!/usr/bin/env sh','exec node '+JSON.stringify(mjs.replace(/\\\\/g,'/'))+' '+String.fromCharCode(34)+'$@'+String.fromCharCode(34),''].join('\\n'),'utf8');",
    "const fb=p.join(os.homedir(),'.flowboard');",
    "const cf=p.join(fb,'config.json');",
    'fs.mkdirSync(fb,{recursive:true});',
    'let cfg={};',
    "try{cfg=JSON.parse(fs.readFileSync(cf,'utf8'));}catch{}",
    'if(data.siteUrl&&!cfg.siteUrl)cfg.siteUrl=data.siteUrl;',
    "fs.writeFileSync(cf,JSON.stringify(cfg,null,2)+'\\n','utf8');",
    'const dl=String.fromCharCode(36);',
    'const ps=[',
    "dl+'b='+JSON.stringify(bin),",
    "dl+'c=[Environment]::GetEnvironmentVariable('+JSON.stringify('Path')+','+JSON.stringify('User')+')',",
    "dl+'a=@();if('+dl+'c){'+dl+'a=('+dl+'c -split '+JSON.stringify(';')+')|Where-Object{'+dl+'_ -and '+dl+'_.Trim() -ne '+JSON.stringify('')+'}}',",
    "'if(-not ('+dl+'a -contains '+dl+'b)){[Environment]::SetEnvironmentVariable('+JSON.stringify('Path')+',(('+dl+'a+@('+dl+'b)) -join '+JSON.stringify(';')+'),'+JSON.stringify('User')+');Write-Output '+JSON.stringify('ADDED')+'}else{Write-Output '+JSON.stringify('EXISTS')+'}'",
    "].join(';');",
    "const r=cp.execFileSync('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-Command',ps],{encoding:'utf8'}).trim();",
    "console.log('[OK] Folder CLI :',cli);",
    "console.log('[OK] Folder BIN :',bin);",
    "console.log('[OK] Konfigurasi:',cf);",
    "console.log(r==='ADDED'?'[OK] PATH User Windows ditambahkan otomatis.':'[OK] PATH User Windows sudah terdaftar.');",
  ].join('');

  const lines = [
    '@echo off',
    'setlocal EnableExtensions',
    `title FlowBoard CLI v${version} Installer (Folder & PATH)`,
    'echo.',
    'echo ========================================================',
    `echo   FlowBoard CLI v${version} - Auto Folder & PATH Installer`,
    'echo ========================================================',
    'echo.',
    'where node >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [!] Node.js belum ditemukan di PC ini.',
    '  echo     Silakan pasang Node.js LTS ^(v20+^) dari https://nodejs.org/',
    '  echo     lalu jalankan ulang file ini.',
    '  echo.',
    '  pause',
    '  exit /b 1',
    ')',
    `node -e "${nodeUnpackCode}" "%~f0"`,
    'if %errorlevel% neq 0 (',
    '  echo.',
    '  echo [GAGAL] Instalasi CLI tidak selesai. Pastikan Node.js v20+ terpasang.',
    '  pause',
    '  exit /b 1',
    ')',
    'set "PATH=%LOCALAPPDATA%\\FlowBoard\\bin;%PATH%"',
    'echo.',
    'echo Versi terpasang:',
    'call "%LOCALAPPDATA%\\FlowBoard\\bin\\flowboard.cmd" --version',
    'echo.',
    'echo Selesai! Buka terminal baru ^(CMD, PowerShell, VS Code, atau Git Bash^)',
    'echo lalu mulai dengan perintah:',
    'echo   flowboard login',
    'echo   flowboard link ^<project-key^>',
    'echo   flowboard pull',
    'echo.',
    'pause',
    'exit /b 0',
    `:: __FLOWBOARD_PAYLOAD_B64__:${payloadB64}`,
    '',
  ];

  return lines.join('\r\n');
}

export function buildWindowsPs1Installer({ version = '0.3.0', siteUrl = '', files }) {
  const cleanSiteUrl = sanitizeCliSiteUrl(siteUrl);
  const payloadB64 = encodePayloadBase64({ version, siteUrl: cleanSiteUrl, files });

  return [
    '$ErrorActionPreference = "Stop"',
    `Write-Host "Menginstal FlowBoard CLI v${version} (Folder & PATH)..." -ForegroundColor Cyan`,
    'if (-not (Get-Command node -ErrorAction SilentlyContinue)) {',
    '  throw "Node.js (v20+) belum terpasang. Pasang terlebih dahulu dari https://nodejs.org/"',
    '}',
    `$PayloadB64 = '${payloadB64}'`,
    '$JsonText = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($PayloadB64))',
    '$Data = $JsonText | ConvertFrom-Json',
    '$LocalApp = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { Join-Path $HOME "AppData\\Local" }',
    '$BaseDir = Join-Path $LocalApp "FlowBoard"',
    '$CliDir = Join-Path $BaseDir "cli"',
    '$BinDir = Join-Path $BaseDir "bin"',
    'New-Item -ItemType Directory -Force -Path $CliDir, $BinDir | Out-Null',
    'foreach ($prop in $Data.files.PSObject.Properties) {',
    '  $Dest = Join-Path $CliDir ($prop.Name -replace "/", "\\")',
    '  $Parent = Split-Path -Parent $Dest',
    '  if (-not (Test-Path $Parent)) { New-Item -ItemType Directory -Force -Path $Parent | Out-Null }',
    '  [System.IO.File]::WriteAllText($Dest, [string]$prop.Value, (New-Object System.Text.UTF8Encoding($false)))',
    '}',
    '$Mjs = Join-Path $CliDir "bin\\flowboard.mjs"',
    '$CmdText = "@echo off`r`nnode `"$Mjs`" %*`r`n"',
    '[System.IO.File]::WriteAllText((Join-Path $BinDir "flowboard.cmd"), $CmdText, (New-Object System.Text.UTF8Encoding($false)))',
    '$MjsPosix = $Mjs -replace "\\\\", "/"',
    '$ShText = "#!/usr/bin/env sh`nexec node `"$MjsPosix`" `"`$@`"`n"',
    '[System.IO.File]::WriteAllText((Join-Path $BinDir "flowboard"), $ShText, (New-Object System.Text.UTF8Encoding($false)))',
    '$FbDir = Join-Path $HOME ".flowboard"',
    '$CfgPath = Join-Path $FbDir "config.json"',
    'New-Item -ItemType Directory -Force -Path $FbDir | Out-Null',
    '$Cfg = @{}',
    'if (Test-Path $CfgPath) { try { $CfgObj = Get-Content $CfgPath -Raw | ConvertFrom-Json; foreach ($p in $CfgObj.PSObject.Properties) { $Cfg[$p.Name] = $p.Value } } catch {} }',
    'if ($Data.siteUrl -and (-not $Cfg.ContainsKey("siteUrl") -or -not $Cfg["siteUrl"])) { $Cfg["siteUrl"] = $Data.siteUrl }',
    '[System.IO.File]::WriteAllText($CfgPath, (($Cfg | ConvertTo-Json -Depth 4) + "`n"), (New-Object System.Text.UTF8Encoding($false)))',
    '$CurPath = [Environment]::GetEnvironmentVariable("Path", "User")',
    '$Parts = @()',
    'if ($CurPath) { $Parts = $CurPath -split ";" | Where-Object { $_ -and $_.Trim() -ne "" } }',
    'if (-not ($Parts -contains $BinDir)) {',
    '  [Environment]::SetEnvironmentVariable("Path", (($Parts + @($BinDir)) -join ";"), "User")',
    '  Write-Host "[OK] PATH User Windows ditambahkan otomatis: $BinDir" -ForegroundColor Green',
    '} else {',
    '  Write-Host "[OK] PATH User Windows sudah terdaftar: $BinDir" -ForegroundColor Green',
    '}',
    'if (-not (($env:Path -split ";") -contains $BinDir)) { $env:Path = "$BinDir;$env:Path" }',
    'Write-Host "[OK] Folder CLI dibuat: $CliDir" -ForegroundColor Green',
    '& (Join-Path $BinDir "flowboard.cmd") --version',
    'Write-Host "Siap digunakan! Jalankan: flowboard login" -ForegroundColor Cyan',
    '',
  ].join('\r\n');
}

export function buildUnixShellInstaller({ version = '0.3.0', siteUrl = '', files }) {
  const cleanSiteUrl = sanitizeCliSiteUrl(siteUrl);
  const payloadB64 = encodePayloadBase64({ version, siteUrl: cleanSiteUrl, files });

  return `#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "========================================================"
echo "  FlowBoard CLI v${version} - Auto Folder & PATH Installer"
echo "========================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js (v20+) belum ditemukan di sistem ini."
  if command -v apt-get >/dev/null 2>&1; then
    echo "    Di Ubuntu Linux jalankan: sudo apt update && sudo apt install -y nodejs npm"
  else
    echo "    Silakan pasang Node.js v20+ dari https://nodejs.org/"
  fi
  exit 1
fi

FLOWBOARD_CLI_HOME="\${XDG_DATA_HOME:-$HOME/.local/share}/flowboard/cli"
FLOWBOARD_BIN_DIR="$HOME/.local/bin"

node --input-type=commonjs - "$FLOWBOARD_CLI_HOME" "$FLOWBOARD_BIN_DIR" <<'__FLOWBOARD_UNPACK_EOF__'
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const cliDir = process.argv[2];
const binDir = process.argv[3];
const payloadB64 = '${payloadB64}';
const data = JSON.parse(Buffer.from(payloadB64, 'base64').toString('utf8'));

fs.mkdirSync(cliDir, { recursive: true });
fs.mkdirSync(binDir, { recursive: true });

for (const [rel, content] of Object.entries(data.files)) {
  const dest = path.join(cliDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content, 'utf8');
}

const mjsPath = path.join(cliDir, 'bin', 'flowboard.mjs');
fs.chmodSync(mjsPath, 0o755);

const wrapperPath = path.join(binDir, 'flowboard');
const wrapperContent = [
  '#!/usr/bin/env bash',
  'exec node ' + JSON.stringify(mjsPath) + ' "$@"',
  '',
].join('\\n');
fs.writeFileSync(wrapperPath, wrapperContent, 'utf8');
fs.chmodSync(wrapperPath, 0o755);

const fbDir = path.join(os.homedir(), '.flowboard');
const cfgPath = path.join(fbDir, 'config.json');
fs.mkdirSync(fbDir, { recursive: true });
let cfg = {};
try {
  cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
} catch {
  cfg = {};
}
if (data.siteUrl && !cfg.siteUrl) {
  cfg.siteUrl = data.siteUrl;
}
fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\\n', { encoding: 'utf8', mode: 0o600 });

console.log('[OK] Folder CLI dibuat :', cliDir);
console.log('[OK] Perintah dibuat   :', wrapperPath);
console.log('[OK] Konfigurasi CLI   :', cfgPath);
__FLOWBOARD_UNPACK_EOF__

PATH_LINE='export PATH="$HOME/.local/bin:$PATH"'
for rc_file in "$HOME/.bashrc" "$HOME/.zshrc" "$HOME/.profile"; do
  if [ -f "$rc_file" ] || [ "$rc_file" = "$HOME/.bashrc" ]; then
    touch "$rc_file"
    if ! grep -Fq '.local/bin' "$rc_file"; then
      printf '\\n# FlowBoard CLI PATH\\n%s\\n' "$PATH_LINE" >> "$rc_file"
      echo "[OK] PATH ditambahkan ke $rc_file"
    fi
  fi
done

COMP_DIR="$(dirname "$FLOWBOARD_CLI_HOME")"
COMP_FILE="$COMP_DIR/completion.bash"
"$FLOWBOARD_BIN_DIR/flowboard" completion bash > "$COMP_FILE" 2>/dev/null || true
if [ -s "$COMP_FILE" ] && [ -f "$HOME/.bashrc" ]; then
  if ! grep -Fq 'flowboard/completion.bash' "$HOME/.bashrc"; then
    printf '[ -f "%s" ] && source "%s"\\n' "$COMP_FILE" "$COMP_FILE" >> "$HOME/.bashrc"
    echo "[OK] Autocomplete Bash ditambahkan ke $HOME/.bashrc"
  fi
fi

export PATH="$FLOWBOARD_BIN_DIR:$PATH"
echo ""
echo "Versi terpasang:"
"$FLOWBOARD_BIN_DIR/flowboard" --version
echo ""
echo "Jalankan 'source ~/.bashrc' (atau buka terminal baru), lalu mulai:"
echo "  flowboard login"
echo "  flowboard link <project-key>"
echo "  flowboard pull"
echo ""
`;
}
