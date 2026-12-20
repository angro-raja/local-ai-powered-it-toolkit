# ITKit v1.3 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Includes real-time NDJSON streaming diagnostics, zero-dep socket/ARP/`pktmon` audits, Server Ops playbooks, and CLI references - launched from your terminal via `itkit`.

## Requirements
- **Windows 10/11**
- **Node.js** (18+ recommended)
- **Git**
- **Ollama** installed and running locally (`http://127.0.0.1:11434`)

## Installation (Git Clone)

First, clone the repository:
```powershell
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd local-ai-powered-it-toolkit
```

### Option A: Everything in one (CLI + qwen3.5:9b model)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-all.ps1
```

### Option B: Everything except model (CLI only)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-no-model.ps1
```

## Usage
Open a **new** CMD or PowerShell window and run:
```cmd
itkit
itkit status
itkit stop
```

## Uninstall

### Uninstall WITH model (removes qwen3.5:9b)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-all.ps1
```

### Uninstall WITHOUT model (keeps qwen3.5:9b)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-no-model.ps1
```

## Features
- **AI Tools (8):** Log & Error Analysis, Zero-Dep Sockets & ARP, Monitoring Report, Config & Security Audit, Script Generator (with `SteveTheKiller/killer-scripts` cards), Firewall Rules, Incident Report, CLI Command Explainer.
- **Server Ops:** Server inventory templates, PowerShell playbooks (WinRM / SSH / Local), and zero-dependency socket/ARP/`pktmon` script builder.
- **References:** Ports & Services, Windows CMD/PS commands, Linux Bash/CLI commands, and Killer Scripts.
- **Live Streaming UI:** Real-time timer, progress bar, token count, and tokens/sec readout.

## License
MIT