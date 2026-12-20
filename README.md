# Local AI-Powered IT Toolkit (ITKit v2.4)

A local, privacy-first IT sysadmin and troubleshooting toolkit running on http://127.0.0.1:8765 with local Ollama inference and no cloud dependency.

## Description
ITKit bundles local browser-based utilities with an integrated local AI assistant designed to run on qwen3.5:9b. If your local Ollama instance has additional models installed, the UI can populate and switch between them directly from the model selector dropdown.

## Status (v2.4.0)
- **Primary target model:** qwen3.5:9b (recommended default for triage, summaries, and IT assistance).
- **Multi-model support:** Designed to work with qwen3.5:9b, while allowing you to use any other locally installed Ollama model if dynamic model discovery (/api/tags) is active.
- **Disabled failed features:** Network Packet Analyser / packet tracer and related capture/SSE routes are disabled for stability (/api/capture/* returns 410).
- **Paths with spaces:** Always wrap serve.js paths in quotes when invoking 
ode via Start-Process.

## Install
### 1. Prerequisites
- Windows 10/11 (PowerShell 5.1+)
- Node.js LTS (v18+)
- Git

### 2. Clone and run
    git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
    cd "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
    node -c serve.js
    node serve.js

Open in your browser: http://127.0.0.1:8765/

## Install Ollama + qwen3.5:9b (PowerShell)
Install Ollama (via winget):
    winget install Ollama.Ollama

Pull the primary recommended model:
    ollama pull qwen3.5:9b

Verify installed models:
    ollama list

### Using other models
ITKit is built and tuned for qwen3.5:9b, but you can install and select any other local Ollama model from the UI dropdown when dynamic model discovery is enabled (for example qwen2.5-coder:14b, qwen2.5-coder:7b, or dolphin-llama3:8b). After running ollama pull <model>, refresh the page with Ctrl+Shift+R.

## Clean Uninstall (including cache & logs)
Run the following in PowerShell to stop the server, remove local logs/cache, and delete the repository folder:
    Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*serve.js*" } | ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null }
    Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit" -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force "$env:USERPROFILE\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit" -ErrorAction SilentlyContinue

Optional — remove downloaded Ollama models and Ollama cache:
    ollama rm qwen3.5:9b
    # Repeat ollama rm <model> for any other models you want to delete.
    # To wipe all local Ollama model weights/cache:
    Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
