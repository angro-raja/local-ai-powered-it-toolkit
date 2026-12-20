# ITKit v1.3 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops toolkit powered by Ollama (qwen3.5:9b) with real-time NDJSON streaming diagnostics, Server Ops playbooks, CLI references, and an itkit CLI launcher.

## Easy Install (PowerShell)
```powershell
irm https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/bootstrap.ps1 | iex
```

Or from a local clone:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
```

## Pull Required Ollama Model (PowerShell)
```powershell
ollama pull qwen3.5:9b
```

Verify the model is installed and responsive:
```powershell
ollama list
ollama run qwen3.5:9b "ping"
```

## Usage (CMD / PowerShell)
```cmd
itkit
itkit status
itkit stop
```

## Uninstall
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
```