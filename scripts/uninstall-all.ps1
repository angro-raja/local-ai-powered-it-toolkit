$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$bin  = Join-Path $repo "bin"

Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -like "*local-ai-powered-it-toolkit*serve.js*" } |
  Invoke-CimMethod -MethodName Terminate -ErrorAction SilentlyContinue | Out-Null

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath) {
  $filtered = $userPath.Split(";") | Where-Object { $_ -and $_.Trim() -ne "" -and $_.TrimEnd("\") -ne $bin.TrimEnd("\") }
  [Environment]::SetEnvironmentVariable("Path", ($filtered -join ";"), "User")
}

if (Get-Command ollama -ErrorAction SilentlyContinue) {
  Write-Host "[...] Removing qwen3.5:9b from Ollama..." -ForegroundColor Cyan
  ollama rm qwen3.5:9b 2>$null
  Write-Host "[OK] Model qwen3.5:9b removed (if present)." -ForegroundColor Green
} else {
  Write-Warning "Ollama CLI not found; skipped model removal."
}

Write-Host "[OK] ITKit stopped, removed from User PATH, and model removed." -ForegroundColor Green
