$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$bin  = Join-Path $repo "bin"

function Show-StepBar {
  param(
    [int]$Step,
    [int]$Total,
    [string]$Label
  )
  $width = 24
  $filled = [int][Math]::Floor(($Step / [double]$Total) * $width)
  $bar = ("#" * $filled) + ("-" * ($width - $filled))
  $pct = [int][Math]::Round(($Step / [double]$Total) * 100)
  Write-Host ("[{0}] {1,3}%  {2}" -f $bar, $pct, $Label) -ForegroundColor Cyan
}

Show-StepBar -Step 1 -Total 3 -Label "Validating ITKit package files..."
if (-not (Test-Path (Join-Path $repo "serve.js"))) {
  throw "Missing serve.js in $repo"
}
Start-Sleep -Milliseconds 250

Show-StepBar -Step 2 -Total 3 -Label "Updating User PATH and cleaning stale entries..."
$npmPrefix = ""
if (Get-Command npm -ErrorAction SilentlyContinue) {
  $npmPrefix = (npm prefix -g 2>$null).Trim()
}

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$parts = @()
if ($userPath) {
  $parts = $userPath.Split(";") | Where-Object {
    $p = $_.Trim()
    $p -and
    ($p -notmatch "voco-it-toolbox") -and
    ($p -notmatch "System32\\local-ai-powered-it-toolkit")
  }
}

$targets = @($bin)
if ($npmPrefix -and (Test-Path $npmPrefix)) {
  $targets += $npmPrefix
}

foreach ($t in $targets) {
  $norm = $t.TrimEnd("\")
  $parts = @($t) + ($parts | Where-Object { $_.TrimEnd("\") -ne $norm })
}
[Environment]::SetEnvironmentVariable("Path", ($parts -join ";"), "User")
Start-Sleep -Milliseconds 250

Show-StepBar -Step 3 -Total 3 -Label "Finalizing CLI launcher..."
Start-Sleep -Milliseconds 200

Write-Host 'Installation finished successfully - type "itkit" in a new command terminal to launch' -ForegroundColor Green
