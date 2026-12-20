# ITKit v2.4 — Local AI-Powered IT Toolkit

<img width="1605" height="893" alt="image" src="https://github.com/user-attachments/assets/31068e9b-5d4f-4d0b-9d97-9de908552a5a" />

A fast, minimalist, **local & privacy-first** IT sysadmin and troubleshooting toolkit running on `http://127.0.0.1:8765`. Built with **zero external npm dependencies** and powered locally by Ollama using **`qwen3.5:9b`** — no cloud APIs, no telemetry, no token costs.

---

## Prerequisites

- **OS:** Windows 10 / 11
- **Node.js:** v18+ LTS (includes `npm`)
- **Git:** Installed and available in `PATH`
- **Ollama:** Installed locally with `qwen3.5:9b`

---

## Installation

```powershell
Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id # ITKit v2.4 — Local AI-Powered IT Toolkit

<img width="1605" height="893" alt="image" src="https://github.com/user-attachments/assets/31068e9b-5d4f-4d0b-9d97-9de908552a5a" />

A fast, minimalist, **local & privacy-first** IT sysadmin and troubleshooting toolkit running on `http://127.0.0.1:8765`. Built with **zero external npm dependencies** and powered locally by Ollama using **`qwen3.5:9b`** — no cloud APIs, no telemetry, no token costs.

---

## Prerequisites

- **OS:** Windows 10 / 11
- **Node.js:** v18+ LTS (includes `npm`)
- **Git:** Installed and available in `PATH`
- **Ollama:** Installed locally with `qwen3.5:9b`

---

## Installation

```powershell
npm install -g github:angro-raja/local-ai-powered-it-toolkit; Write-Host "If the installation completed without errors, open cmd or a new terminal and type: itkit" -ForegroundColor Green
```

---

## Opening Guide

If the installation completed without errors, open **cmd** (Command Prompt) or a new PowerShell window and type:

```text
itkit
```

This starts the local server on **`http://127.0.0.1:8765/`**.

---

## Install Ollama + `qwen3.5:9b`

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama list
```

> **Model note:** ITKit is configured to use **`qwen3.5:9b`** for all local AI features. After pulling or updating the model, refresh the browser with **`Ctrl + Shift + R`**.

---

## What Changed in v2.4.0

| Area | Status | Notes |
| :--- | :--- | :--- |
| **Core Server & UI** | Active | Stable local server on `127.0.0.1:8765` |
| **Local AI Engine** | Active | Configured for `qwen3.5:9b` via Ollama |
| **Packet Analyser / Tracer** | Disabled | Removed from UI; `/api/capture/*` returns `410` for stability |
| **npm Dependencies** | None | Uses Node.js core modules only |

---

## Clean Uninstall (Including Cache & Logs)

```powershell
npm uninstall -g local-ai-powered-it-toolkit
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit" -ErrorAction SilentlyContinue
```

### Optional: Remove `qwen3.5:9b` & Ollama Cache

```powershell
ollama rm qwen3.5:9b
Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
```
.OwningProcess -Force -ErrorAction SilentlyContinue }; npm install -g github:angro-raja/local-ai-powered-it-toolkit; Write-Host "If the installation completed without errors, open cmd or a new terminal and type: itkit" -ForegroundColor Green
```

---

## Opening Guide

If the installation completed without errors, open **cmd** (Command Prompt) or a new PowerShell window and type:

```text
itkit
```

This starts the local server on **`http://127.0.0.1:8765/`**.

---

## Install Ollama + `qwen3.5:9b`

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama list
```

> **Model note:** ITKit is configured to use **`qwen3.5:9b`** for all local AI features. After pulling or updating the model, refresh the browser with **`Ctrl + Shift + R`**.

---

## What Changed in v2.4.0

| Area | Status | Notes |
| :--- | :--- | :--- |
| **Core Server & UI** | Active | Stable local server on `127.0.0.1:8765` |
| **Local AI Engine** | Active | Configured for `qwen3.5:9b` via Ollama |
| **Packet Analyser / Tracer** | Disabled | Removed from UI; `/api/capture/*` returns `410` for stability |
| **npm Dependencies** | None | Uses Node.js core modules only |

---

## Clean Uninstall (Including Cache & Logs)

```powershell
npm uninstall -g local-ai-powered-it-toolkit
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit" -ErrorAction SilentlyContinue
```

### Optional: Remove `qwen3.5:9b` & Ollama Cache

```powershell
ollama rm qwen3.5:9b
Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
```
