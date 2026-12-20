$ErrorActionPreference = "Stop"
$repo = "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
$bin  = Join-Path $repo "bin"

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$parts = @()
if ($userPath) { $parts = $userPath.Split(";") | Where-Object { $_ -and $_.Trim() -ne "" } }
if ($parts -notcontains $bin) {
  $newPath = ($parts + $bin) -join ";"
  [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
  Write-Host "[OK] Added to User PATH: $bin" -ForegroundColor Green
} else {
  Write-Host "[OK] Already in User PATH: $bin" -ForegroundColor Yellow
}
Write-Host "Restart CMD/PowerShell and run: itkit" -ForegroundColor Cyan
