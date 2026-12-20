$ErrorActionPreference = "Stop"
$repo = "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
$bin  = Join-Path $repo "bin"

Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -like "*local-ai-powered-it-toolkit*serve.js*" } |
  Invoke-CimMethod -MethodName Terminate -ErrorAction SilentlyContinue | Out-Null

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath) {
  $filtered = $userPath.Split(";") | Where-Object { $_ -and $_.Trim() -ne "" -and $_.TrimEnd("\") -ne $bin.TrimEnd("\") }
  [Environment]::SetEnvironmentVariable("Path", ($filtered -join ";"), "User")
}
Write-Host "[OK] ITKit stopped and removed from User PATH." -ForegroundColor Green
