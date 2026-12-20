@echo off
setlocal
set "REPO_DIR=C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
if not exist "%REPO_DIR%\serve.js" (
  echo [ERROR] serve.js not found in %REPO_DIR%
  exit /b 1
)
if "%~1"=="status" (
  powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*local-ai-powered-it-toolkit*serve.js*' } | Select-Object ProcessId,CommandLine | Format-Table -AutoSize"
  exit /b 0
)
if "%~1"=="stop" (
  powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*local-ai-powered-it-toolkit*serve.js*' } | Invoke-CimMethod -MethodName Terminate | Out-Null"
  echo [OK] ITKit stopped.
  exit /b 0
)
powershell -NoProfile -Command "$up = Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue; if (-not $up) { Start-Process node -ArgumentList '\"%REPO_DIR%\serve.js\"' -WorkingDirectory '%REPO_DIR%' -WindowStyle Hidden; Start-Sleep -Milliseconds 600 }; Start-Process 'http://127.0.0.1:8765'"
exit /b 0
