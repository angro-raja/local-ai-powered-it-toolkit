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

Write-Host "[OK] Installed without pulling Ollama model." -ForegroundColor Green
Write-Host "Restart CMD/PowerShell and run: itkit" -ForegroundColor Cyan
