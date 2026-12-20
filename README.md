# ITKit v1.3 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Features real-time NDJSON streaming diagnostics, zero-dep socket/ARP/`pktmon` audits, Server Ops playbooks, and CLI references — launched directly from your terminal via `itkit`. No Desktop shortcuts are created.

## Requirements
- **Windows 10 / 11**
- **Node.js** 18+ (for the local HTTP server and Ollama streaming proxy)
- **Git**
- **Ollama** installed and running locally (`http://127.0.0.1:11434`)

## Installation (Git Clone)

1. Clone the repository and enter the folder:
```powershell
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd local-ai-powered-it-toolkit
```

2. Choose an installation option (run from inside the cloned repo folder):

### Option A: Everything in one (CLI + qwen3.5:9b model)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-all.ps1
```

### Option B: Everything except model (CLI only)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-no-model.ps1
```

## Manual Model Check (Optional)
If you used Option B or want to verify Ollama separately:
```powershell
ollama pull qwen3.5:9b
ollama list
ollama run qwen3.5:9b "ping"
```

## Usage
Open a **new** CMD or PowerShell window after installing, then run:
```cmd
itkit
```
This starts the local Node.js server and Ollama streaming proxy on `http://127.0.0.1:8765` (if not already running) and opens ITKit v1.3 in your default browser.

Useful CLI commands:
```cmd
itkit status
itkit stop
```

## Features
- **8 AI Tools (Real-Time Streaming):**
  - **Log & Error Analysis** - root cause, severity, and remediation commands
  - **Zero-Dep Sockets & ARP** - inspect connections, ports, and ARP anomalies without Npcap/Wireshark
  - **Monitoring Report** - CPU, RAM, disk, and ZFS health summary
  - **Config & Security Audit** - SSHD, Nginx, UFW, and Compose review
  - **Script Generator** - PowerShell/Bash generation with `SteveTheKiller/killer-scripts` quick-load cards
  - **Firewall Rules** - UFW, nftables, and Windows Firewall rule generation
  - **Incident Report** - concise post-mortem summary from raw logs
  - **CLI Command Explainer** - flags, risk level, and safer alternatives
- **Server Ops:** Server inventory templates, PowerShell playbooks (WinRM / SSH / Local), and zero-dependency socket/ARP/`pktmon` script builder.
- **References:** Ports & Services, Windows CMD/PS commands, Linux Bash/CLI commands, and Killer Scripts.
- **Live Streaming UI:** Real-time timer, animated progress bar, token count, tokens/sec readout, and Stop button.

## Troubleshooting
- **Script path not found (`.\scripts\install-*.ps1`):** Make sure you first `cd` into the cloned `local-ai-powered-it-toolkit` directory before running the install script.
- **`itkit` is not recognized:** Close and reopen your CMD or PowerShell window so the updated User PATH loads.
- **OLLAMA: OFFLINE:** Start Ollama (`ollama serve` or the tray app) and verify it listens on `http://127.0.0.1:11434`.
- **Model missing:** Run `ollama pull qwen3.5:9b` and click **Ping** in the top bar.
- **Port 8765 already in use:** Run `itkit stop` and then `itkit`.

## Uninstall
Run from inside the cloned `local-ai-powered-it-toolkit` folder:

### Uninstall WITH model (removes qwen3.5:9b)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-all.ps1
```

### Uninstall WITHOUT model (keeps qwen3.5:9b)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-no-model.ps1
```

## License
MIT