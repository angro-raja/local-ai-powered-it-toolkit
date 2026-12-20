# ITKit v1.4 - Local IT & Server Ops Toolkit

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Includes real-time NDJSON streaming diagnostics, **Network Protocol Analyser**, zero-dep socket/ARP/`pktmon` audits, Server Ops playbooks, CLI references, and a safe **15-minute model standby** mechanism (click the standby pill to unload idle models immediately). No Desktop shortcuts are created.

## Requirements
- **Windows 10 / 11**
- **Node.js** 18+ (includes `npm`)
- **Ollama** installed and running locally (`http://127.0.0.1:11434`)

## Install via npm (No Git Clone)

### Option A: Everything in one (npm install + User PATH + `qwen3.5:9b`)
```powershell
npm install -g github:angro-raja/local-ai-powered-it-toolkit
\ = Join-Path (npm root -g) "local-ai-powered-it-toolkit"
npm --prefix \ run install:all
```

### Option B: CLI & Web UI only (without pulling model)
```powershell
npm install -g github:angro-raja/local-ai-powered-it-toolkit
\ = Join-Path (npm root -g) "local-ai-powered-it-toolkit"
npm --prefix \ run install:cli
```

## Model Setup & Verification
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
- **Tools (Real-Time NDJSON Streaming):**
  - **Log & Error Analysis** - severity, root cause, remediation commands, prevention
  - **Network Protocol Analyser** - Wireshark-style flow parsing, BPF/display filter matching, and protocol diagnostics
  - **Zero-Dep Sockets & ARP** - inspect connections, ports, PIDs, and ARP anomalies without external drivers
  - **Monitoring Report** - CPU, RAM, disk, and ZFS health summaries
  - **Config & Security Audit** - SSHD, Nginx, UFW, and Compose hardening review
  - **Script Generator** - PowerShell/Bash generation plus `SteveTheKiller/killer-scripts` quick-load cards
  - **Firewall Rules** - UFW, nftables, and Windows Firewall rule builder
  - **Incident Report** - concise post-mortem drafts from raw logs
  - **CLI Command Explainer** - flag breakdown, risk level, and safer dry-run alternatives
- **Server Ops:** Inventory templates, PowerShell playbooks (WinRM / SSH / Local), and zero-dependency socket/ARP/`pktmon` script builder.
- **References:** Ports & Services, Windows CMD/PS commands, Linux Bash/CLI commands, and Killer Scripts.
- **Safe 15-Minute Standby:** Requests default to `keep_alive: "15m"`, proxy unloads idle models after 15 minutes without interrupting active streams, and clicking the top-bar standby pill unloads immediately.
- **Streaming Telemetry:** Elapsed timer, progress indicator, token counter, tokens/sec readout, and Stop button.

## Uninstall via npm

### Uninstall WITH model (removes `qwen3.5:9b`, cleans PATH, uninstalls npm package)
```powershell
\ = Join-Path (npm root -g) "local-ai-powered-it-toolkit"
if (Test-Path (Join-Path \ "package.json")) { npm --prefix \ run uninstall:all }
npm uninstall -g local-ai-powered-it-toolkit
```

### Uninstall WITHOUT model (keeps `qwen3.5:9b`, cleans PATH, uninstalls npm package)
```powershell
\ = Join-Path (npm root -g) "local-ai-powered-it-toolkit"
if (Test-Path (Join-Path \ "package.json")) { npm --prefix \ run uninstall:cli }
npm uninstall -g local-ai-powered-it-toolkit
```

## Troubleshooting
- **`npm --prefix` ENOENT:** Avoid leading slashes before drive letters; use `\ = Join-Path (npm root -g) "local-ai-powered-it-toolkit"`.
- **`itkit` hits another binary:** Run `where.exe itkit`; remove stray copies (e.g. old Python scripts or `System32` leftovers) and reopen CMD.
- **OLLAMA: OFFLINE:** Start Ollama (`ollama serve` or tray app) on `127.0.0.1:11434`.
- **Model missing:** Run `ollama pull qwen3.5:9b` and click **Ping**.
- **Port 8765 busy:** Run `itkit stop`, then `itkit`.

## License
MIT
