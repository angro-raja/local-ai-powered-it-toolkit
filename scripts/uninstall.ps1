# ITKit v3.0 — Clean Uninstaller (PowerShell)
# Usage: irm https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/uninstall.ps1 | iex

Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*itkit*" -or $_.CommandLine -like "*serve.js*" } |
  ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }

if (Get-Command npm -ErrorAction SilentlyContinue) {
  & npm uninstall -g local-ai-powered-it-toolkit 2>$null | Out-Null
  $npmPrefix = (& npm config get prefix 2>$null).Trim()
  if ($npmPrefix) {
    Remove-Item -Force (Join-Path $npmPrefix "itkit.cmd") -ErrorAction SilentlyContinue
  }
}

Remove-Item -Recurse -Force `
  "$env:LOCALAPPDATA\itkit", `
  "$env:LOCALAPPDATA\itkit-v3", `
  "$env:LOCALAPPDATA\itkit-app", `
  "$env:LOCALAPPDATA\itkit-bin" `
  -ErrorAction SilentlyContinue

Write-Host "[OK] ITKit uninstalled cleanly." -ForegroundColor Green
