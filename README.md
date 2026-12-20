# ITKit v2.4 — Local AI-Powered IT Toolkit

![Version](https://img.shields.io/badge/version-2.4.0-red?style=flat-square)
![Runtime](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![AI](https://img.shields.io/badge/Ollama-qwen3.5%3A9b-black?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-zero-blue?style=flat-square)
![Privacy](https://img.shields.io/badge/privacy-100%25%20local-success?style=flat-square)

A fast, minimalist, **local & privacy-first** IT sysadmin and troubleshooting toolkit running on `http://127.0.0.1:8765`. Built with **zero external npm dependencies** and powered locally by Ollama using **`qwen3.5:9b`** — no cloud APIs, no telemetry, no token costs.

---

## Prerequisites

- **OS:** Windows 10 / 11 (PowerShell 5.1+)
- **Node.js:** v18+ LTS
- **Git:** Installed and available in `PATH`
- **Ollama:** Installed locally with `qwen3.5:9b`

---

## One-Command Installation (PowerShell)

Paste this block into PowerShell. It clones the repository and creates the `itkit` launcher command in your user `PATH`:

```powershell
$ErrorActionPreference = "Stop"
$dir = Join-Path$env:LOCALAPPDATA "itkit-app"
if (!(Test-Path $dir)) {
  git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git $dir
} else {
  git -C $dir pull --rebase
}
$bin = Join-Path$env:LOCALAPPDATA "itkit-bin"
New-Item -ItemType Directory -Force -Path $bin | Out-Null
$cmd = Join-Path$bin "itkit.cmd"
@(
  "@echo off",
  "node -c `"$dir\serve.js`" || exit /b 1",
  "start `"`" `"http://127.0.0.1:8765/`"",
  "node `"$dir\serve.js`""
) | Set-Content -Path $cmd -Encoding ASCII$uPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($uPath -notlike "*$bin*") {
  [Environment]::SetEnvironmentVariable("Path", "$uPath;$bin", "User")
}
$env:Path += ";$bin"
Write-Host "If the installation completed without errors, open cmd or a new terminal and type: itkit" -ForegroundColor Green
```

---

## Opening Guide

If the installation completed without errors, open **cmd** (Command Prompt) or a new PowerShell window and type:

```text
itkit
```

This checks `serve.js` syntax, starts the local server on **`http://127.0.0.1:8765/`**, and opens the toolkit in your browser.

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
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*serve.js*" } \vert{} ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null }
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit-app" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\itkit-bin" -ErrorAction SilentlyContinue
```

### Optional: Remove `qwen3.5:9b` & Ollama Cache

```powershell
ollama rm qwen3.5:9b
Remove-Item -Recurse -Force "$env:USERPROFILE\.ollama" -ErrorAction SilentlyContinue
```
