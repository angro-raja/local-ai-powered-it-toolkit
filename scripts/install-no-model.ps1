$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$bin  = Join-Path $repo "bin"

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$parts = @()
if ($userPath) {
  $parts = $userPath.Split(";") | Where-Object {
    $p = $_.Trim()
    $p -and ($p -notmatch "voco-it-toolbox") -and ($p -notmatch "System32\\local-ai-powered-it-toolkit")
  }
}
if ($parts -notcontains $bin) {
  [Environment]::SetEnvironmentVariable("Path", ((@($bin) + $parts) -join ";"), "User")
  Write-Host "[OK] Added to User PATH: $bin" -ForegroundColor Green
} else {
  [Environment]::SetEnvironmentVariable("Path", ((@($bin) + ($parts | Where-Object { $_ -ne $bin })) -join ";"), "User")
  Write-Host "[OK] Prioritized in User PATH: $bin" -ForegroundColor Yellow
}
Write-Host "Open a NEW CMD/PowerShell window and run: itkit" -ForegroundColor Cyan
