$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$exeUrl = 'https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/release/ITKIT.exe'
$installDir = Join-Path $env:LOCALAPPDATA 'ITKit'
$exePath = Join-Path $installDir 'ITKIT.exe'

Write-Host ''
Write-Host '  ITKit v3.0 Desktop Installer' -ForegroundColor Red
Write-Host '  ----------------------------' -ForegroundColor DarkGray

# Stop any running ITKIT.exe or old serve.js
Get-Process -Name 'ITKIT' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*itkit-v3*' -or $_.CommandLine -like '*local-ai-powered-it-toolkit*' } |
  ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }

New-Item -ItemType Directory -Force -Path $installDir | Out-Null

Write-Host '[1/3] Downloading ITKIT.exe from GitHub...' -ForegroundColor Yellow
if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
  & curl.exe -sSL --fail --max-time 60 -o $exePath $exeUrl
  if ($LASTEXITCODE -ne 0) { throw "Download failed (exit $LASTEXITCODE)" }
} else {
  Invoke-WebRequest -Uri $exeUrl -OutFile $exePath -UseBasicParsing -TimeoutSec 60
}

Write-Host '[2/3] Creating Desktop shortcut...' -ForegroundColor Yellow
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'ITKit.lnk'
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($shortcutPath)
$sc.TargetPath = $exePath
$sc.WorkingDirectory = $installDir
$sc.IconLocation = "$exePath,0"
$sc.Description = 'ITKit v3.0 — IT Operations Powerhouse'
$sc.Save()

Write-Host "[3/3] Registering 'itkit' CLI command..." -ForegroundColor Yellow
$binDir = Join-Path $env:LOCALAPPDATA 'itkit-bin'
New-Item -ItemType Directory -Force -Path $binDir | Out-Null
Set-Content -Path (Join-Path $binDir 'itkit.cmd') -Value "@echo off`r`nstart `"`" `"$exePath`" %*`r`n" -Encoding ASCII
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($userPath -notlike "*$binDir*") {
  [Environment]::SetEnvironmentVariable('Path', "$userPath;$binDir", 'User')
  $env:Path = "$env:Path;$binDir"
}

Write-Host ''
Write-Host '[OK] ITKit v3.0 Desktop installed!' -ForegroundColor Green
Write-Host "     Desktop shortcut created: $shortcutPath" -ForegroundColor White
Write-Host "     Or run 'itkit' in cmd/PowerShell." -ForegroundColor White
Write-Host ''
