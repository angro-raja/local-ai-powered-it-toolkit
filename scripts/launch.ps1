param([string]$Action = "")

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$serveJs = Join-Path $repo "serve.js"

if (-not (Test-Path $serveJs)) {
  Write-Host "[ERROR] serve.js not found in $repo" -ForegroundColor Red
  exit 1
}

if ($Action -eq "status") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    Select-Object ProcessId, CommandLine |
    Format-Table -AutoSize
  exit 0
}

if ($Action -eq "stop") {
  Get-CimInstance Win32_Process |
    Where-Object { $_.CommandLine -like "*serve.js*" } |
    Invoke-CimMethod -MethodName Terminate |
    Out-Null
  Write-Host "[OK] ITKit stopped." -ForegroundColor Green
  exit 0
}

function Show-Bar([int]$Step, [int]$Total, [string]$Label) {
  $w = 16
  $f = [int][Math]::Floor(($Step / [double]$Total) * $w)
  $p = [int][Math]::Round(($Step / [double]$Total) * 100)
  Write-Host ("[{0}] {1,3}% {2}" -f (("#" * $f) + ("-" * ($w - $f))), $p, $Label) -ForegroundColor Red
}

Show-Bar 1 3 "Checking Ollama..."
$paths = @(
  "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe",
  "$env:ProgramFiles\Ollama\ollama.exe",
  "${env:ProgramFiles(x86)}\Ollama\ollama.exe"
)
$exe = (Get-Command ollama -ErrorAction SilentlyContinue).Source
if (-not $exe) {
  $exe = $paths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if ($exe) {
  $dir = Split-Path $exe
  if (($env:PATH -split ";") -notcontains $dir) {
    $env:PATH = "$dir;$env:PATH"
  }
}

Show-Bar 2 3 "Checking model qwen3.5:9b..."
$hasModel = $false
if ($exe) {
  try {
    $tags = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 -ErrorAction Stop
    if (($tags.models.name -join " ") -match "qwen3\.5:9b") { $hasModel = $true }
  } catch {}
  if (-not $hasModel) {
    $list = (& $exe list 2>$null | Out-String)
    if ($list -match "qwen3\.5:9b") { $hasModel = $true }
  }
  if (-not $hasModel) {
    $ans = Read-Host "Model qwen3.5:9b not found. Pull now? [y/N]"
    if ($ans -match "^(y|yes|j|jah)$") { & $exe pull qwen3.5:9b }
  }
}

Show-Bar 3 3 "Starting ITKit..."
$up = Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue
if (-not $up) {
  Start-Process node -ArgumentList ('"' + $serveJs + '"') -WorkingDirectory $repo -WindowStyle Hidden
  Start-Sleep -Milliseconds 600
}

Write-Host 'ITKit is running at http://127.0.0.1:8765' -ForegroundColor Green
Start-Process "http://127.0.0.1:8765"
