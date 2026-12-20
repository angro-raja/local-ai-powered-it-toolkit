# ITKit v1.4

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`). Includes real-time NDJSON streaming diagnostics, **Network Protocol Analyser**, Server Ops playbooks, CLI references, and a safe **15-minute model standby** mechanism. No Desktop shortcuts are created.

## Quick Start (3 Steps)

### 1. Install ITKit via npm
```cmd
npm install -g github:angro-raja/local-ai-powered-it-toolkit
```
No extra script permissions are required.

### One-Line Install With Completion Message
```powershell
npm install -g github:angro-raja/local-ai-powered-it-toolkit; if ($LASTEXITCODE -eq 0) { Write-Host 'Installation finished successfully - type "itkit" in a new command terminal to launch' -ForegroundColor Green }
```


## 2. Install Ollama & pull the model
Choose one option:

- **Windows (winget):**
```powershell
winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements
ollama pull qwen3.5:9b
```

- **Manual:** Download Ollama from `https://ollama.com`, start it, then run:
```cmd
ollama pull qwen3.5:9b
```

### 3. Launch ITKit
Open a **new** Command Prompt (CMD) or PowerShell window:
```cmd
itkit
```
Starts the local server on `http://127.0.0.1:8765` (proxying Ollama on `127.0.0.1:11434`) and opens the UI in your browser.

## Smart Install (npm + optional Ollama/model prompt)
```powershell
npm config set allow-scripts=local-ai-powered-it-toolkit --location=user | Out-Null; npm install -g --allow-scripts=local-ai-powered-it-toolkit github:angro-raja/local-ai-powered-it-toolkit; itkit
```

## CLI Commands
| Command | What it does |
| --- | --- |
| `itkit` | Starts the background server (if needed) and opens ITKit v1.4 |
| `itkit status` | Shows running `serve.js` process details |
| `itkit stop` | Stops the background `serve.js` server |

## Features
- **Network Protocol Analyser** - flow parsing, BPF/display filter matching, and protocol diagnostics
- **Diagnostics & Audits** - Log & Error Analysis, Zero-Dep Sockets & ARP, Monitoring Report, Config & Security Audit
- **Builders & Helpers** - Script Generator, Firewall Rules, Incident Report, CLI Command Explainer
- **Server Ops & References** - inventory templates, PowerShell playbooks, ports, CMD/PowerShell/Linux references
- **Safe 15-Minute Standby** - requests default to `keep_alive: "15m"`, idle models unload automatically after 15 minutes without interrupting active streams, and clicking the top-bar standby pill unloads immediately
- **Streaming Telemetry** - elapsed timer, progress indicator, token counter, tokens/sec readout, and Stop button

## Troubleshooting
- **`'itkit' is not recognized`:** Add your npm global prefix (check with `npm prefix -g`, usually `%APPDATA%\\npm`) to User PATH, then open a **new** CMD window.
- **OLLAMA: OFFLINE:** Make sure Ollama is running on `127.0.0.1:11434`, then click **Ping** in the top bar.
- **Model missing:** Run `ollama list`; if `qwen3.5:9b` is missing, run `ollama pull qwen3.5:9b`.
- **Port 8765 in use:** Run `itkit stop`, then `itkit`.

## Uninstall
```cmd
npm uninstall -g local-ai-powered-it-toolkit
```
Optional (also remove the local model):
```cmd
ollama rm qwen3.5:9b
```

## License
MIT
