# ITKit v2.4 - Local AI-Powered IT Toolkit

![Version](https://img.shields.io/badge/version-2.4.0-red?style=flat-square)
![Runtime](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![AI](https://img.shields.io/badge/Ollama-qwen3.5%3A9b-black?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-zero-blue?style=flat-square)
![Privacy](https://img.shields.io/badge/privacy-100%25%20local-success?style=flat-square)

Local and privacy-first IT sysadmin toolkit running on `http://127.0.0.1:8765`. Zero external npm dependencies, powered locally by Ollama with `qwen3.5:9b`.

---

## Prerequisites

- Windows 10 / 11
- Node.js 18+ LTS (`npm` in `PATH`)
- Git in `PATH`
- Ollama with `qwen3.5:9b`

---

## Installation (PowerShell)

Frees port `8765`, clears stale cache, installs globally from GitHub, and confirms when ready:

```powershell
taskkill /F /IM node.exe 2>$null; npm uninstall -g local-ai-powered-it-toolkit 2>$null; npm cache clean --force; Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit","$env:LOCALAPPDATA\itkit-app","$env:LOCALAPPDATA\itkit-bin" -ErrorAction SilentlyContinue; npm install -g github:angro-raja/local-ai-powered-it-toolkit; if ($LASTEXITCODE -eq 0) { Write-Host "If the installation completed without errors, open cmd and type: itkit" -ForegroundColor Green }
```

---

## Opening Guide

Open **cmd** (Command Prompt) and type:

```text
itkit
```

This starts the server on `http://127.0.0.1:8765`. Keep that window open while using the UI; press `Ctrl + C` to stop it.

---

## Install Ollama + `qwen3.5:9b`

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama list
```

After pulling or updating the model, refresh the browser with `Ctrl + Shift + R`.

---

## What Changed in v2.4.0

| Area | Status | Notes |
| :--- | :--- | :--- |
| Core Server & UI | Active | Local server on `127.0.0.1:8765` |
| Local AI Engine | Active | Exclusively `qwen3.5:9b` via Ollama |
| Packet Analyser / Tracer | Disabled | `/api/capture/*` returns `410` |
| npm Dependencies | None | Node.js core modules only |

---

## Clean Uninstall (Port, Cache, Logs & Package)

```powershell
taskkill /F /IM node.exe 2>$null
npm uninstall -g local-ai-powered-it-toolkit
npm cache clean --force
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit","$env:LOCALAPPDATA\itkit-app","$env:LOCALAPPDATA\itkit-bin","$env:APPDATA\npm-cache" -ErrorAction SilentlyContinue
```

### Optional: Remove `qwen3.5:9b` and Ollama Cache

```powershell
ollama rm qwen3.5:9b
Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
```
