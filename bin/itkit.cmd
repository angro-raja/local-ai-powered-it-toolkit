@echo off
setlocal
for %%I in ("%~dp0..") do set "REPO_DIR=%%~fI"
if not exist "%REPO_DIR%\serve.js" (
  echo [ERROR] serve.js not found in %REPO_DIR%
  exit /b 1
)

if "%~1"=="status" (
  powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*serve.js*' } | Select-Object ProcessId,CommandLine | Format-Table -AutoSize"
  exit /b 0
)

if "%~1"=="stop" (
  powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*serve.js*' } | Invoke-CimMethod -MethodName Terminate | Out-Null"
  echo [OK] ITKit stopped.
  exit /b 0
)

set "MARKER=%LOCALAPPDATA%\itkit\model-checked.flag"
if not exist "%MARKER%" (
  where ollama >nul 2>&1
  if %ERRORLEVEL% NEQ 0 (
    where winget >nul 2>&1
    if %ERRORLEVEL% EQU 0 (
      choice /C YN /M "Ollama not found. Install Ollama now via winget?"
      if errorlevel 2 (
        echo Skipped Ollama install. Install from https://ollama.com and run: ollama pull qwen3.5:9b
      ) else (
        winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements
        set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Ollama"
      )
    ) else (
      echo [INFO] Ollama and winget not found. Install Ollama from https://ollama.com, then run: ollama pull qwen3.5:9b
    )
  )

  where ollama >nul 2>&1
  if %ERRORLEVEL% EQU 0 (
    ollama list 2>nul | findstr /i "qwen3.5:9b" >nul 2>&1
    if %ERRORLEVEL% NEQ 0 (
      choice /C YN /M "Model qwen3.5:9b not found. Install/pull it now?"
      if errorlevel 2 (
        echo Skipped model pull. You can run later: ollama pull qwen3.5:9b
      ) else (
        ollama pull qwen3.5:9b
      )
    )
  )

  if not exist "%LOCALAPPDATA%\itkit" mkdir "%LOCALAPPDATA%\itkit" >nul 2>&1
  echo checked > "%MARKER%"
)

powershell -NoProfile -Command "$up = Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue; if (-not $up) { Start-Process node -ArgumentList '\"%REPO_DIR%\serve.js\"' -WorkingDirectory '%REPO_DIR%' -WindowStyle Hidden; Start-Sleep -Milliseconds 600 }; Write-Host 'Installation finished successfully - type \"itkit\" in a new command terminal to launch' -ForegroundColor Green; Write-Host 'Opening http://127.0.0.1:8765 ...' -ForegroundColor Cyan; Start-Process 'http://127.0.0.1:8765'"
exit /b 0
