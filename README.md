# ITKit v1.4 - Local AI-Powered IT Toolkit

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Includes real-time NDJSON streaming diagnostics, zero-dep socket/ARP/`pktmon` audits, Server Ops playbooks, CLI references, and a safe **15-minute model standby** mechanism - launched from your terminal via `itkit`. No Desktop shortcuts are created.

<img width="1585" height="825" alt="image" src="https://github.com/user-attachments/assets/903e79f0-ef81-4978-8930-85ec27fe21c1" />

## Requirements
- **Windows 10 / 11**
- **Node.js** 18+ (local HTTP server and Ollama streaming proxy on `127.0.0.1:8765`)
- **Git** (for cloning and updates)
- **Ollama** installed and running locally (`http://127.0.0.1:11434`)

## Installation (Git Clone)

1. Clone the repository:
```powershell
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd local-ai-powered-it-toolkit
```

2. Choose an installation option (explicit path works from any PowerShell window, including `System32`):

### Option A: Everything in one (User PATH + pulls `qwen3.5:9b`)
```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit\scripts\install-all.ps1"
```

### Option B: Everything except model (User PATH only)
```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit\scripts\install-no-model.ps1"
```

## Model Setup & Verification
Pull the default model and confirm Ollama responds:
```powershell
ollama pull qwen3.5:9b
ollama list
ollama run qwen3.5:9b "ping"
```

## Usage
Open a **new** CMD or PowerShell window after installing:
```cmd
itkit
```
Starts the background Node.js server + Ollama proxy on `http://127.0.0.1:8765` (only when needed) and opens ITKit v1.4 in your browser.

CLI controls:
```cmd
itkit status
itkit stop
```

## Features
- **9 AI Tools (Real-Time NDJSON Streaming):**
  - **Log & Error Analysis** - severity, root cause, remediation commands, prevention
  - **Zero-Dep Sockets & ARP** - inspect connections, ports, PIDs, and ARP anomalies without external drivers
  - **Monitoring Report** - CPU, RAM, disk, and ZFS health summaries
  - **Config & Security Audit** - SSHD, Nginx, UFW, and Compose hardening review
  - **Script Generator** - PowerShell/Bash generation plus `SteveTheKiller/killer-scripts` quick-load cards
  - **Firewall Rules** - UFW, nftables, and Windows Firewall rule builder
  - **Incident Report** - concise post-mortem drafts from raw logs
  - **CLI Command Explainer** - flag breakdown, risk level, and safer dry-run alternatives
  - **Network Protocol Analyser** - Wireshark-style flow parsing, BPF/display filter matching, and AI protocol diagnostics
- **Server Ops:** Inventory templates, PowerShell playbooks (WinRM / SSH / Local), and zero-dependency socket/ARP/`pktmon` script builder.
- **References:** Ports & Services, Windows CMD/PS commands, Linux Bash/CLI commands, and Killer Scripts.
- **Safe 15-Minute Standby:** Requests default to `keep_alive: "15m"`, and the proxy unloads idle models after 15 minutes without interrupting active streams (live countdown in the top bar).
- **Streaming Telemetry:** Elapsed timer, progress indicator, token counter, tokens/sec readout, and Stop button.

## Uninstall

### Uninstall WITH model (stops server, removes PATH, deletes `qwen3.5:9b`)
```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit\scripts\uninstall-all.ps1"
```

### Uninstall WITHOUT model (stops server, removes PATH, keeps `qwen3.5:9b`)
```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit\scripts\uninstall-no-model.ps1"
```

## Troubleshooting
- **`itkit` hits another binary:** Run `where.exe itkit`; remove stray copies (e.g. old Python scripts or `System32` leftovers) and reopen CMD.
- **OLLAMA: OFFLINE:** Start Ollama (`ollama serve` or tray app) on `127.0.0.1:11434`.
- **Model missing:** Run `ollama pull qwen3.5:9b` and click **Ping**.
- **Port 8765 busy:** Run `itkit stop`, then `itkit`.

## License
MIT
