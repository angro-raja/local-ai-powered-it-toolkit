@echo off
setlocal
for %%I in ("%~dp0..") do set "REPO_DIR=%%~fI"
powershell -NoProfile -ExecutionPolicy Bypass -File "%REPO_DIR%\scripts\launch.ps1" %*
exit /b %ERRORLEVEL%
