# ITKit v3.0 — One-Line Windows Installer (PowerShell)
# Usage: irm https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/install.ps1 | iex

$ErrorActionPreference = "Stop"
$repoZip = "https://github.com/angro-raja/local-ai-powered-it-toolkit/archive/refs/heads/main.zip"
$installRoot = Join-Path $env:LOCALAPPDATA "itkit-v3"
$zipFile = Join-Path $env:TEMP "itkit-v3.zip"
$extractDir = Join-Path $env:TEMP "itkit-v3-extract"

Write-Host ""
Write-Host "  ITKit v3.0 Installer" -ForegroundColor Cyan
Write-Host "  --------------------" -ForegroundColor DarkGray

# 1. Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[ERROR] Node.js 18+ not found. Install it from https://nodejs.org or run: winget install OpenJS.NodeJS.LTS" -ForegroundColor Red
  exit 1
}

# 2. Stop any running ITKit serve.js cleanly (leaves other Node apps alone)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*itkit*" -or $_.CommandLine -like "*serve.js*" } |
  ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }

# 3. Clean old global npm package if present
if (Get-Command npm -ErrorAction SilentlyContinue) {
  & npm uninstall -g local-ai-powered-it-toolkit 2>$null | Out-Null
}

# 4. Download & extract latest main.zip (no Git required, bypasses npm 12 EALLOWGIT/EALLOWREMOTE)
Write-Host "[1/3] Downloading ITKit v3.0 from GitHub..." -ForegroundColor Yellow
Remove-Item -Force $zipFile -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $extractDir -ErrorAction SilentlyContinue
Invoke-WebRequest -Uri $repoZip -OutFile $zipFile -UseBasicParsing

Write-Host "[2/3] Extracting files to $installRoot ..." -ForegroundColor Yellow
Expand-Archive -Path $zipFile -DestinationPath $extractDir -Force
$srcFolder = Get-ChildItem -Path $extractDir -Directory | Select-Object -First 1
if (-not $srcFolder) { throw "Archive extraction failed." }

Remove-Item -Recurse -Force $installRoot -ErrorAction SilentlyContinue
Move-Item -Path $srcFolder.FullName -Destination $installRoot
Remove-Item -Force $zipFile -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $extractDir -ErrorAction SilentlyContinue

# 5. Create global itkit.cmd shim in npm prefix (already on PATH) for instant use
Write-Host "[3/3] Creating 'itkit' command..." -ForegroundColor Yellow
$npmPrefix = ""
if (Get-Command npm -ErrorAction SilentlyContinue) {
  $npmPrefix = (& npm config get prefix 2>$null).Trim()
}
if (-not $npmPrefix -or -not (Test-Path $npmPrefix)) {
  $npmPrefix = Join-Path $env:APPDATA "npm"
  New-Item -ItemType Directory -Force -Path $npmPrefix | Out-Null
}

$shimPath = Join-Path $npmPrefix "itkit.cmd"
$shimContent = "@echo off`r`nnode `"$installRoot\serve.js`" %*`r`n"
Set-Content -Path $shimPath -Value $shimContent -Encoding ASCII

# Ensure npm prefix is in user PATH
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$npmPrefix*") {
  [Environment]::SetEnvironmentVariable("Path", "$userPath;$npmPrefix", "User")
  $env:Path = "$env:Path;$npmPrefix"
}

Write-Host ""
Write-Host "[OK] ITKit v3.0 installed successfully!" -ForegroundColor Green
Write-Host "     Run 'itkit' in any cmd or PowerShell window to launch." -ForegroundColor White
Write-Host ""
