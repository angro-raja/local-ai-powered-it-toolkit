$ErrorActionPreference = "Stop"
$repo   = "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
$bin    = Join-Path $repo "bin"
$sysBad = "C:\Windows\System32\local-ai-powered-it-toolkit"

Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -like "*local-ai-powered-it-toolkit*serve.js*" } |
  Invoke-CimMethod -MethodName Terminate -ErrorAction SilentlyContinue | Out-Null

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath) {
  $filtered = $userPath.Split(";") | Where-Object {
    $p = $_.Trim()
    $p -and ($p.TrimEnd("\") -ne $bin.TrimEnd("\")) -and ($p -notmatch "voco-it-toolbox")
  }
  [Environment]::SetEnvironmentVariable("Path", ($filtered -join ";"), "User")
}

if (Test-Path $sysBad) {
  Write-Warning "Found stray copy at $sysBad (remove manually from an elevated PowerShell if needed)."
}

Write-Host "[OK] ITKit stopped and removed from User PATH ($repo). Ollama model kept." -ForegroundColor Green
