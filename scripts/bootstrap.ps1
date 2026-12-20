$ErrorActionPreference = "Stop"
$repoUrl = "https://github.com/angro-raja/local-ai-powered-it-toolkit.git"
$dest    = "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"

if (-not (Test-Path (Join-Path $dest ".git"))) {
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  git clone $repoUrl $dest
} else {
  git -C $dest pull --ff-only
}

& (Join-Path $dest "scripts\install.ps1")

if (Get-Command ollama -ErrorAction SilentlyContinue) {
  ollama pull qwen3.5:9b
} else {
  Write-Warning "Ollama CLI not found in PATH. Install Ollama first, then run: ollama pull qwen3.5:9b"
}
