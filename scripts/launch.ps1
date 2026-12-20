param([string]$Action = "")

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$serveJs = Join-Path $repo "serve.js"
$url = "http://127.0.0.1:8765"
$logDir = Join-Path $env:LOCALAPPDATA "itkit"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$outLog = Join-Path $logDir "serve.out.log"
$errLog = Join-Path $logDir "serve.err.log"

if (-not (Test-Path $serveJs)) {
  Write-Host "[ERROR] serve.js not found in $repo" -ForegroundColor Red
  exit 1
}

if ($Action -eq "status") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    Select-Object ProcessId, CommandLine |
    Format-Table -AutoSize
  Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -WarningAction SilentlyContinue |
    Select-Object ComputerName, RemotePort, TcpTestSucceeded |
    Format-Table -AutoSize
  exit 0
}

if ($Action -eq "stop") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    ForEach-Object { try { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null } catch {} }
  Write-Host "[OK] ITKit stopped." -ForegroundColor Green
  exit 0
}

# Validate syntax before spawning
& node -c $serveJs
if ($LASTEXITCODE -ne 0) {
  Write-Host "[ERROR] Syntax check failed in serve.js" -ForegroundColor Red
  exit 1
}

$isUp = (Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue)
if (-not $isUp) {
  Start-Process -FilePath "node" -ArgumentList @($serveJs) -WorkingDirectory $repo -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue) {
      $isUp = $true
      break
    }
  }
}

if (-not $isUp) {
  Write-Host "[ERROR] Server failed to listen on $url. Recent stderr:" -ForegroundColor Red
  if (Test-Path $errLog) { Get-Content $errLog -Tail 30 }
  exit 1
}

Write-Host "ITKit v2.0 running at $url" -ForegroundColor Green
Start-Process $url
