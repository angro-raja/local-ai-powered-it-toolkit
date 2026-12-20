# ITKit v2.4 — Local AI-Powered IT Toolkit

![Version](https://img.shields.io/badge/version-2.4.0-red?style=flat-square)
![Runtime](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![AI](https://img.shields.io/badge/Ollama-qwen3.5%3A9b-black?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-zero-blue?style=flat-square)
![Privacy](https://img.shields.io/badge/privacy-100%25%20local-success?style=flat-square)

A fast, minimalist, **local & privacy-first** IT sysadmin and troubleshooting toolkit running on `http://127.0.0.1:8765`. Built with **zero external npm dependencies** and powered locally by Ollama using **`qwen3.5:9b`** — no cloud APIs, no telemetry, no token costs.

---

## Key Highlights

- **Local & Private:** Everything runs locally on your machine.
- **Zero npm Dependencies:** `serve.js` uses only built-in Node.js core modules (`http`, `fs`, `path`, `child_process`). No `npm install` required.
- **Local Ollama AI (`qwen3.5:9b`):** Built and tuned specifically to run with **`qwen3.5:9b`**.
- **Clean Dark UI:** High-contrast dark interface with red accents designed for speed and readability.

---

## Prerequisites

- **OS:** Windows 10 / 11 (PowerShell 5.1+)
- **Node.js:** v18+ LTS
- **Git:** Installed and available in `PATH`
- **Ollama:** Installed locally with `qwen3.5:9b`

---

## Installation & Quick Start

### 1. Clone the repository
```powershell
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
```

### 2. Run the server
No `npm install` is needed because ITKit has zero external dependencies.
```powershell
node -c serve.js
node serve.js
```

Open in your browser: **http://127.0.0.1:8765/**

> **Tip (paths with spaces):** When launching `serve.js` in the background via PowerShell `Start-Process`, wrap the file path in quotes so spaces in folder names like `GitHub Projektid` do not trigger `MODULE_NOT_FOUND`.

---

## Install Ollama + `qwen3.5:9b`

Install Ollama using `winget` and pull the required model:
```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama list
```

> **Model note:** ITKit is configured to use **`qwen3.5:9b`** by default for all local AI features. After pulling or updating the model, refresh the browser with **`Ctrl + Shift + R`**.

---

## What Changed in v2.4.0

| Area | Status | Notes |
| :--- | :--- | :--- |
| **Core Server & UI** | Active | Stable local server on `127.0.0.1:8765` |
| **Local AI Engine** | Active | Configured for `qwen3.5:9b` via Ollama |
| **Packet Analyser / Tracer** | Disabled | Removed from UI; `/api/capture/*` returns `410` for stability |
| **npm Dependencies** | None | Uses Node.js core modules only |

---

## Troubleshooting

- **`MODULE_NOT_FOUND` on background launch:** Ensure the path to `serve.js` is quoted when passed to `Start-Process`.
- **`ERR_CONNECTION_REFUSED`:** Confirm `node serve.js` is running and listening on port `8765`.
- **Model not responding:** Verify `qwen3.5:9b` is installed with `ollama list` and refresh the browser (`Ctrl + Shift + R`).
- **Check syntax:** Run `node -c serve.js` inside the repo directory.

---

## Clean Uninstall (Including Cache & Logs)

Stop any running server process, wipe local logs/cache, and remove the repository folder:
```powershell
# 1. Stop running serve.js processes
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*serve.js*" } \vert{} ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null }

# 2. Remove ITKit local logs and cache
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit" -ErrorAction SilentlyContinue

# 3. Delete repository folder
Remove-Item -Recurse -Force "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit" -ErrorAction SilentlyContinue
```

### Optional: Remove `qwen3.5:9b` & Ollama Cache
```powershell
ollama rm qwen3.5:9b
# Or wipe ALL downloaded Ollama model weights and cache:
Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
```

---

## License
Personal / local IT toolkit project by **Angro Raja** (`angro-raja`).
