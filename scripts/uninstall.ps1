$ErrorActionPreference = 'SilentlyContinue'

Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*itkit*' -or $_.CommandLine -like '*serve.js*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

if (Get-Command npm) {
  & npm uninstall -g local-ai-powered-it-toolkit 2>$null | Out-Null
  $npmPrefix = (& npm config get prefix 2>$null).Trim()
  if ($npmPrefix) {
    Remove-Item -Force (Join-Path $npmPrefix 'itkit.cmd')
  }
}

Remove-Item -Recurse -Force `
  "$env:LOCALAPPDATA\itkit", `
  "$env:LOCALAPPDATA\itkit-v3", `
  "$env:LOCALAPPDATA\itkit-app", `
  "$env:LOCALAPPDATA\itkit-bin"

Write-Host '[OK] ITKit uninstalled cleanly.' -ForegroundColor Green
