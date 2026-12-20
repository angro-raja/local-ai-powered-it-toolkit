$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$bin  = Join-Path $repo "bin"

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$parts = @()
if ($userPath) { $parts = $userPath.Split(";") | Where-Object { $_ -and $_.Trim() -ne "" } }
if ($parts -notcontains $bin) {
  [Environment]::SetEnvironmentVariable("Path", (($parts + $bin) -join ";"), "User")
  Write-Host "[OK] Added to User PATH: $bin" -ForegroundColor Green
} else {
  Write-Host "[OK] Already in User PATH: $bin" -ForegroundColor Yellow
}

if (Get-Command ollama -ErrorAction SilentlyContinue) {
  Write-Host "[...] Pulling qwen3.5:9b via Ollama..." -ForegroundColor Cyan
  ollama pull qwen3.5:9b
  Write-Host "[OK] Model qwen3.5:9b ready." -ForegroundColor Green
} else {
  Write-Warning "Ollama CLI not found. Install Ollama first, then run: ollama pull qwen3.5:9b"
}

Write-Host "Restart CMD/PowerShell and run: itkit" -ForegroundColor Cyan
