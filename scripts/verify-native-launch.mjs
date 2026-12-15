import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [extractedDirectory] = process.argv.slice(2);
if (!extractedDirectory) {
  throw new Error('用法：node scripts/verify-native-launch.mjs <解压目录>');
}

const directory = path.resolve(extractedDirectory);
const htmlPath = realpathSync(path.join(directory, 'shihuaGW.html'));
const launcherPath = path.join(directory, process.platform === 'win32' ? 'start.bat' : 'start-macos.command');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 30000, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' 失败（' + result.status + '）：' + (result.stderr || result.stdout));
  }
  return result.stdout.trim();
}

async function waitFor(check, description) {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await delay(500);
  }
  throw new Error('等待原生浏览器打开 ' + description + ' 超时' + (lastError ? '：' + lastError.message : ''));
}

if (process.platform === 'win32') {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'shihua-release-edge-'));
  const env = {
    ...process.env,
    SHIHUA_RELEASE_LAUNCHER: launcherPath,
    SHIHUA_RELEASE_PROFILE: profile,
  };
  try {
    // Back up keys before configuring the test browser. A fresh runner may
    // have no UserChoice, so use a temporary per-user HTML association.
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', String.raw`
$ErrorActionPreference = 'Stop'
$choice = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoice' -ErrorAction SilentlyContinue
$progId = $choice.ProgId
$keyPaths = @()
if (!$progId) {
  $progId = 'ShihuaRelease.HTML'
  $keyPaths += 'Software\Classes\.html'
}
$commandPath = "Software\Classes\$progId\shell\open\command"
$keyPaths += $commandPath
$backups = @()
foreach ($keyPath in $keyPaths) {
  $backup = Join-Path $env:SHIHUA_RELEASE_PROFILE ("association-" + $backups.Count + ".reg")
  $existed = Test-Path -LiteralPath "HKCU:\$keyPath"
  if ($existed) {
    & reg.exe export "HKCU\$keyPath" $backup /y | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Cannot back up HTML association' }
  }
  $backups += @{ keyPath = $keyPath; existed = $existed; backup = $backup }
}
ConvertTo-Json -InputObject @($backups) | Set-Content -LiteralPath (Join-Path $env:SHIHUA_RELEASE_PROFILE 'associations.json') -Encoding UTF8
$browser = Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft\Edge\Application\msedge.exe'
if (!(Test-Path $browser)) { $browser = Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe' }
if (!(Test-Path $browser)) { throw 'Microsoft Edge is required for native launch verification' }
if (!$choice.ProgId) {
  New-Item -Path 'HKCU:\Software\Classes\.html' -Force | Out-Null
  Set-Item -LiteralPath 'HKCU:\Software\Classes\.html' -Value $progId
}
$commandKey = "HKCU:\$commandPath"
New-Item -Path $commandKey -Force | Out-Null
$openCommand = [char]34 + $browser + [char]34 + ' --no-first-run --no-default-browser-check --remote-debugging-port=9222 --user-data-dir=' + [char]34 + $env:SHIHUA_RELEASE_PROFILE + [char]34 + ' ' + [char]34 + '%1' + [char]34
Set-Item -LiteralPath $commandKey -Value $openCommand
New-ItemProperty -LiteralPath $commandKey -Name 'DelegateExecute' -Value '' -PropertyType String -Force | Out-Null
& $env:SHIHUA_RELEASE_LAUNCHER
if ($LASTEXITCODE -ne 0) { throw 'The BAT launcher failed' }
`], { env });

    const openedTarget = await waitFor(async () => {
      const response = await fetch('http://127.0.0.1:9222/json/list', { signal: AbortSignal.timeout(2000) });
      if (!response.ok) return null;
      const targets = await response.json();
      return targets.find(target => target.type === 'page' && target.url.startsWith('file:') &&
        realpathSync(fileURLToPath(target.url)).toLowerCase() === htmlPath.toLowerCase()) || null;
    }, htmlPath);
    console.log('Windows 原生 BAT 已通过系统 HTML 关联在 Edge 中打开目标文件：' + openedTarget.url);
  } finally {
    try {
      run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', String.raw`
$ErrorActionPreference = 'Stop'
Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:SHIHUA_RELEASE_PROFILE) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$state = Join-Path $env:SHIHUA_RELEASE_PROFILE 'associations.json'
if (Test-Path -LiteralPath $state) {
  foreach ($entry in (Get-Content -LiteralPath $state -Raw | ConvertFrom-Json)) {
    $key = 'HKCU:\' + $entry.keyPath
    if (Test-Path -LiteralPath $key) { Remove-Item -LiteralPath $key -Recurse -Force }
    if ($entry.existed) {
      & reg.exe import $entry.backup | Out-Null
      if ($LASTEXITCODE -ne 0) { throw 'Cannot restore HTML association' }
    }
  }
}
`], { env });
    } catch (error) {
      throw new Error('恢复测试浏览器环境失败，注册表备份保留于 ' + profile, { cause: error });
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
} else if (process.platform === 'darwin' && process.env.GITHUB_ACTIONS === 'true') {
  // Hosted runners cannot approve Safari's AppleScript automation dialog.
  // A dedicated Chrome profile exposes the opened file without that permission.
  const originalBrowserId = run('/usr/bin/swift', ['-e', [
    'import Foundation',
    'import CoreServices',
    'if let value = LSCopyDefaultRoleHandlerForContentType("public.html" as CFString, .all) { print(value.takeRetainedValue()) }',
  ].join('\n')]);
  if (!originalBrowserId) throw new Error('无法备份系统 HTML 关联');
  const profile = await mkdtemp(path.join(os.tmpdir(), 'shihua-release-chrome-'));
  const browser = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ], { detached: true, stdio: 'ignore' });
  try {
    await new Promise((resolve, reject) => {
      browser.once('spawn', resolve);
      browser.once('error', reject);
    });
    const port = await waitFor(async () => {
      const activePort = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
      return Number(activePort.split('\n')[0]) || null;
    }, '独立 Chrome 调试端口');
    run('/usr/bin/swift', ['-e', [
      'import Foundation',
      'import CoreServices',
      'let status = LSSetDefaultRoleHandlerForContentType("public.html" as CFString, .all, "com.google.Chrome" as CFString)',
      'if status != 0 { fatalError("Cannot configure test HTML association") }',
    ].join('\n')]);
    run(launcherPath, []);
    const openedTarget = await waitFor(async () => {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2000) });
      if (!response.ok) return null;
      const targets = await response.json();
      return targets.find(target => target.type === 'page' && target.url.startsWith('file:') &&
        realpathSync(fileURLToPath(target.url)) === htmlPath) || null;
    }, htmlPath);
    console.log('macOS 原生启动脚本已通过系统 HTML 关联在独立 Chrome 中打开目标文件：' + openedTarget.url);
  } finally {
    try {
      run('/usr/bin/swift', ['-e', [
        'import Foundation',
        'import CoreServices',
        'let status = LSSetDefaultRoleHandlerForContentType("public.html" as CFString, .all, ' + JSON.stringify(originalBrowserId) + ' as CFString)',
        'if status != 0 { fatalError("Cannot restore HTML association") }',
      ].join('\n')]);
    } finally {
      if (browser.pid) {
        try {
          process.kill(-browser.pid, 'SIGKILL');
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
} else if (process.platform === 'darwin') {
  const browserId = run('/usr/bin/swift', ['-e', [
    'import Foundation',
    'import CoreServices',
    'if let value = LSCopyDefaultRoleHandlerForContentType("public.html" as CFString, .all) { print(value.takeRetainedValue()) }',
  ].join('\n')]);
  const isSafari = browserId === 'com.apple.Safari';
  const chromiumBrowsers = ['com.google.Chrome', 'com.microsoft.edgemac', 'com.brave.Browser', 'com.google.Chrome.canary'];
  if (!isSafari && !chromiumBrowsers.includes(browserId)) {
    throw new Error('原生启动检查需要 Safari 或可通过 AppleScript 读取 URL 的 Chromium 浏览器，当前 HTML 关联为 ' + browserId);
  }
  const script = [
    'tell application id "' + browserId + '"',
    isSafari ? '  if (count of documents) is 0 then return ""' : '  if (count of windows) is 0 then return ""',
    isSafari ? '  return URL of front document' : '  return URL of active tab of front window',
    'end tell',
  ].join('\n');
  run(launcherPath, []);
  const openedUrl = await waitFor(() => {
    const candidate = run('/usr/bin/osascript', ['-e', script], { timeout: 7000 });
    return candidate.startsWith('file:') && realpathSync(fileURLToPath(candidate)) === htmlPath ? candidate : null;
  }, htmlPath);
  console.log('macOS 原生启动脚本已在 ' + browserId + ' 中打开目标文件：' + openedUrl);
} else {
  console.log('Linux 没有桌面启动脚本，跳过原生启动检查。');
}
