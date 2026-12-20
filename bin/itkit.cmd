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

powershell -NoProfile -Command "$ErrorActionPreference='Stop'; function Bar([int]$s,[int]$t,[string]$m){ $w=16; $f=[int][Math]::Floor(($s/[double]$t)*$w); $p=[int][Math]::Round(($s/[double]$t)*100); Write-Host ('['+('#'*$f)+('-'*($w-$f))+'] '+$p+'% '+$m) -ForegroundColor Red }; Bar 1 3 'Checking Ollama...'; $paths=@(\"$env:LOCALAPPDATA\Programs\Ollama\ollama.exe\",\"$env:ProgramFiles\Ollama\ollama.exe\",\"${env:ProgramFiles(x86)}\Ollama\ollama.exe\"); $exe=(Get-Command ollama -ErrorAction SilentlyContinue).Source; if(-not $exe){ $exe=$paths | Where-Object{$_ -and (Test-Path $_)} | Select-Object -First 1 }; if(-not $exe){ if(Get-Command winget -ErrorAction SilentlyContinue){ $a=Read-Host 'Ollama missing. Install via winget? [y/N]'; if($a -match '^(y|yes|j|jah)$'){ winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements; $exe=$paths | Where-Object{$_ -and (Test-Path $_)} | Select-Object -First 1 } } }; if($exe){ $dir=Split-Path $exe; if(($env:PATH -split ';') -notcontains $dir){ $env:PATH=\"$dir;$env:PATH\" } }; Bar 2 3 'Checking model qwen3.5:9b...'; $hasModel=$false; if($exe){ try{ $tags=Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2 -ErrorAction Stop; if(($tags.models.name -join ' ') -match 'qwen3\.5:9b'){ $hasModel=$true } }catch{}; if(-not $hasModel){ $list=(& $exe list 2>$null | Out-String); if($list -match 'qwen3\.5:9b'){ $hasModel=$true } } }; if($exe -and (-not $hasModel)){ $m=Read-Host 'Pull qwen3.5:9b? [y/N]'; if($m -match '^(y|yes|j|jah)$'){ & $exe pull qwen3.5:9b } }; Bar 3 3 'Starting ITKit...'; $up=Test-NetConnection -ComputerName 127.0.0.1 -Port 8765 -InformationLevel Quiet -WarningAction SilentlyContinue; if(-not $up){ Start-Process node -ArgumentList '\"%REPO_DIR%\serve.js\"' -WorkingDirectory '%REPO_DIR%' -WindowStyle Hidden; Start-Sleep -Milliseconds 600 }; Write-Host 'Installation finished successfully - type \"itkit\" in a new command terminal to launch' -ForegroundColor Green; Start-Process 'http://127.0.0.1:8765'"
exit /b 0
