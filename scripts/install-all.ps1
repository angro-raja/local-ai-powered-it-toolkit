$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
& (Join-Path $repo "scripts\install-no-model.ps1")

if (Get-Command ollama -ErrorAction SilentlyContinue) {
  Write-Host "[...] Pulling qwen3.5:9b via Ollama..." -ForegroundColor Cyan
  ollama pull qwen3.5:9b
  Write-Host "[OK] Model qwen3.5:9b ready." -ForegroundColor Green
} else {
  Write-Warning "Ollama CLI not found. Install Ollama first, then run: ollama pull qwen3.5:9b"
}
