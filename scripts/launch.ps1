param([string]$Action = "")

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$serveJs = Join-Path $repo "serve.js"
$url = "http://127.0.0.1:8765"
$logDir = Join-Path $env:LOCALAPPDATA "itkit"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$outLog = Join-Path $logDir "serve.out.log"
$errLog = Join-Path $logDir "serve.err.log"

function Test-Port8765 {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect("127.0.0.1", 8765, $null, $null)
    if (-not $iar.AsyncWaitHandle.WaitOne(250)) { return $false }
    $client.EndConnect($iar)
    return $true
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

if (-not (Test-Path $serveJs)) {
  Write-Host "[ERROR] serve.js not found in $repo" -ForegroundColor Red
  exit 1
}

if ($Action -eq "status") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    Select-Object ProcessId, CommandLine |
    Format-Table -AutoSize
  Write-Host ("Port 8765 open: " + (Test-Port8765))
  exit 0
}

if ($Action -eq "stop") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    ForEach-Object { try { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null } catch {} }
  Write-Host "[OK] ITKit stopped." -ForegroundColor Green
  exit 0
}

& node -c $serveJs
if ($LASTEXITCODE -ne 0) {
  Write-Host "[ERROR] Syntax check failed in serve.js" -ForegroundColor Red
  exit 1
}

$isUp = Test-Port8765
if (-not $isUp) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = (Get-Command node).Source
  $psi.Arguments = '"' + $serveJs + '"'
  $psi.WorkingDirectory = $repo
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true

  # Start via cmd /c with quoted path so stdio redirects safely to files
  $argString = '/c ""' + $psi.FileName + '" "' + $serveJs + '" 1>>"' + $outLog + '" 2>>"' + $errLog + '""'
  Start-Process -FilePath "cmd.exe" -ArgumentList $argString -WorkingDirectory $repo -WindowStyle Hidden

  for ($i = 0; $i -lt 32; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-Port8765) { $isUp = $true; break }
  }
}

if (-not $isUp) {
  Write-Host "[ERROR] Server failed to listen on $url. Recent stderr:" -ForegroundColor Red
  if (Test-Path $errLog) { Get-Content $errLog -Tail 30 }
  exit 1
}

Write-Host "ITKit v3.0 running at $url" -ForegroundColor Green
Start-Process $url
