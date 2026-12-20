# ITKit v1.3 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Includes real-time NDJSON streaming diagnostics, zero-dep socket/ARP/`pktmon` audits, Server Ops playbooks, and CLI references — launched from your terminal via `itkit`.

## Requirements
- **Windows 10/11**
- **Node.js** (18+ recommended)
- **Git**
- **Ollama** installed and running locally (`http://127.0.0.1:11434`)

## Installation (Git Clone)

1. Clone the repository:
```powershell
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd local-ai-powered-it-toolkit
```

2. Register the `itkit` CLI command in your User PATH (does **not** create Desktop shortcuts):
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
```

3. Pull the required Ollama model:
```powershell
ollama pull qwen3.5:9b
```

4. Verify Ollama and the model are ready:
```powershell
ollama list
ollama run qwen3.5:9b "ping"
```

## Usage
Open a **new** CMD or PowerShell window and run:
```cmd
itkit
```
This starts the local server + Ollama streaming proxy on `http://127.0.0.1:8765` (if not already running) and opens it in your default browser.

Additional commands:
```cmd
itkit status
itkit stop
```

## Features
- **AI Tools (8):** Log & Error Analysis, Zero-Dep Sockets & ARP, Monitoring Report, Config & Security Audit, Script Generator (with `SteveTheKiller/killer-scripts` quick-load cards), Firewall Rules, Incident Report, CLI Command Explainer.
- **Server Ops:** Server inventory templates, PowerShell playbooks (WinRM / SSH / Local), and zero-dependency socket/ARP/`pktmon` script builder.
- **References:** Ports & Services, Windows CMD/PS commands, Linux Bash/CLI commands, and Killer Scripts.
- **Live Streaming UI:** Real-time timer, indeterminate/progress bar, token count, and tokens/sec readout.

## Troubleshooting
- **`itkit` is not recognized:** Close and reopen CMD/PowerShell after running `.\scripts\install.ps1`.
- **OLLAMA: OFFLINE:** Ensure Ollama is running (`ollama serve` or the tray app) and listening on `127.0.0.1:11434`.
- **Model missing:** Run `ollama pull qwen3.5:9b` and click **Ping** in the top bar.
- **Port 8765 already in use:** Run `itkit stop` and then `itkit`.

## Uninstall
Stops the background server and removes the `bin` folder from your User PATH:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
```

## License
MIT