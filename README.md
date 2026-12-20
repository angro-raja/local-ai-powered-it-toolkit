# ITKit v1.3 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops toolkit powered by Ollama (qwen3.5:9b) with real-time NDJSON streaming diagnostics, Server Ops playbooks, CLI references, and an itkit CLI launcher.

## Features
- 8 AI Tools: Log & Error Analysis, Zero-Dep Sockets & ARP, Monitoring Report, Config & Security Audit, Script Generator (includes SteveTheKiller/killer-scripts cards), Firewall Rules, Incident Report, CLI Command Explainer.
- Server Ops: Server inventory templates, PowerShell playbooks, and zero-dependency socket/ARP/pktmon script generator.
- CLI Launcher: Starts the local Node.js server + Ollama streaming proxy on http://127.0.0.1:8765 only when itkit is invoked. No Desktop shortcuts.

## Install
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
```

Restart CMD/PowerShell and run:
```cmd
itkit
itkit status
itkit stop
```

## Uninstall
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
```