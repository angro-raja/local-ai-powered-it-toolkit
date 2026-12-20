# Local AI-Powered IT Toolkit (ITKit v2.4)

100% local, privacy-first IT toolkit running on port 8765 with local Ollama models and zero cloud dependencies.

## Status (v2.4.0)
- **Disabled failed features:** Network Packet Analyser / packet tracer and related capture/SSE routes remain disabled for stability (/api/capture/* returns 410).
- **Local Ollama model discovery:** The UI detects and lists locally installed Ollama models in the selector dropdown (e.g. qwen3.5:9b, dolphin-llama3:8b, qwen2.5-coder:14b, qwen2.5-coder:7b) so you can switch models per task.
- **Quoted paths:** Always quote the repository path in Start-Process and 
ode commands because GitHub Projektid contains a space.

## Install Ollama Models (PowerShell)
    ollama pull qwen3.5:9b
    ollama pull dolphin-llama3:8b
    ollama pull qwen2.5-coder:14b
    ollama pull qwen2.5-coder:7b
    ollama list

### Automatic Installed Model Detection
- Checks and populates locally available Ollama models in the UI dropdown (aligned with ollama list and the local Ollama API) instead of hardcoding a single model.
- After pulling a new model, refresh the page (Ctrl+Shift+R) so it appears in the dropdown.
- Typical split: qwen3.5:9b for general triage and summaries, qwen2.5-coder:14b / 7b for scripts and code, and dolphin-llama3:8b for alternative text passes.

## Quick Start
    cd "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
    node serve.js

Open in browser: http://127.0.0.1:8765/
