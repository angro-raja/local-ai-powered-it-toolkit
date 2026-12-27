<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="ITKit Net Radar Logo" />
</p>

<h1 align="center">ITKit - v4.0</h1>

<p align="center">
  <img src="https://img.shields.io/badge/version-4.0.0-f43f5e?style=flat-square" />
  <img src="https://img.shields.io/badge/desktop-ITKIT.exe%20(.NET%208)-ff2e55?style=flat-square" />
  <img src="https://img.shields.io/badge/UI-WebView2%20Crimson%20Glass-9f1239?style=flat-square" />
  <img src="https://img.shields.io/badge/size-1.5%20MB%20single--file-a78bfa?style=flat-square" />
  <img src="https://img.shields.io/badge/privacy-100%25%20local-34d399?style=flat-square" />
  <img src="https://img.shields.io/badge/license-MIT-4c0519?style=flat-square" />
</p>

**ITKit - v4.0 — Systems & Net Workbench** is a standalone, privacy-first **Windows desktop application (`ITKIT.exe`)** built with **.NET 8 WPF + Microsoft Edge WebView2**. Featuring the sharp **Obsidian Carbon** design, **live `CPU | RAM | UP` telemetry right under the Net Radar logo**, persistent **Tabs Workbench** (with optional live **`Split`** view), and the new **Homelab Monitor** (Agentless Ping/Ports, Proxmox VE API, & Glances Docker).

---

## Screenshots

### Homelab Monitor (Sample Preview)
> *Preview generated using the built-in `Load Sample Lab` button — ready for real Proxmox VE, Linux/Docker, NAS, Raspberry Pi, or Windows Server hosts.*

![ITKit Homelab Monitor](docs/screenshots/homelab-preview.png)

### Homelab Monitor + Packet Analyzer (Split Mode)
![ITKit Homelab Split](docs/screenshots/homelab-split.png)

### Operations Console (Dashboard)
![ITKit Dashboard](docs/screenshots/dashboard.png)

### Packet Analyzer (3-Pane Inspector & `.pcap` Support)
![ITKit Packet Analyzer](docs/screenshots/packet-analyzer.png)

### Windows CMD & PowerShell Reference (60+ Commands)
![ITKit Windows CMD Reference](docs/screenshots/win-cmd.png)

### Linux BASH & CLI Reference (67+ Commands)
![ITKit Linux BASH Reference](docs/screenshots/linux-bash.png)

### System & Health
![ITKit System & Health](docs/screenshots/sysmon.png)

### Network Diagnostics & IPv4 Subnet Calculator
![ITKit Network Diagnostics](docs/screenshots/netdiag.png)

---

## Install & Uninstall (One-Line PowerShell)

**Install** — downloads `ITKIT.exe`, creates a **Desktop shortcut** (`ITKit.lnk`) with the **Net Radar** icon, and registers the `itkit` CLI command:

```powershell
irm https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/install.ps1 | iex
```

**Uninstall** — cleanly removes the app, shortcut, and CLI wrapper:

```powershell
irm https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/uninstall.ps1 | iex
```

Or download [`release/ITKIT.exe`](release/ITKIT.exe) directly and double-click it. It always opens **maximized** (filling the screen while keeping the taskbar visible).

### Requirements
- **Windows 10 / 11** (x64)
- **[.NET 8 Desktop Runtime](https://dotnet.microsoft.com/download/dotnet/8.0)**
- **Microsoft Edge WebView2 Runtime** *(built into Windows 11)*
- **Ollama** *(optional — used for local AI analysis features)*

---

## Tool Overview

| Category | Tool | What It Does |
| :--- | :--- | :--- |
| **Overview** | **Dashboard** | SVG radial gauges for CPU & RAM, 60s dual telemetry sparkline, active socket breakdown bar, and live storage volume meters. |
| | **System & Health** | Storage drives, top RAM processes, network interfaces, filterable active TCP/UDP sockets with PIDs, and ARP neighbor cache. |
| | **Homelab Monitor** | Multi-host monitoring for **Proxmox VE**, **Linux / Docker**, **NAS (TrueNAS / Unraid)**, **Raspberry Pi**, and **Windows Server** — supports zero-setup agentless **Ping + TCP ports + HTTP**, **Proxmox read-only API Token**, **Glances JSON**, auto-poll intervals (10s/30s), latency sparklines, and a built-in **Load Sample Lab** preview. |
| | **Packet Analyzer** | Built-in 3-pane packet inspector (Packet List, Dissection Tree, Hex/ASCII Dump), display filter engine, live throughput sparkline, Follow Stream, Top Talkers stats, real `.pcap` import/export, Live Sockets mode, Simulated Lab mode, and optional Ollama packet audit — zero extra installs required. |
| | **Net Diag & Subnet** | Native Ping (4x), DNS lookup, TCP port connectivity checker, and instant IPv4 CIDR / Subnet calculator. |
| | **TLS & HTTP Inspector** | SSL/TLS certificate inspection (expiry days, trust status, issuer, protocol, cipher, SHA-256 fingerprint) and HTTP security header scoring (`HSTS`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`). |
| | **Socket & ARP Audit** | Analyze suspicious sockets, ports, PIDs, and ARP cache anomalies using local Ollama. |
| **Security & Logs** | **Log & Error Analysis** | Root cause, severity, and exact remediation commands from pasted logs. |
| | **Config & Security Audit** | Review SSHD, Nginx, UFW, Docker Compose, or firewall configurations with hardened replacements. |
| | **Firewall Rules** | Generate safe UFW, nftables, and Windows Firewall (`New-NetFirewallRule`) rules. |
| **Ops & Utilities** | **IT Utility Box** | 100% offline Base64/URL encode & decode, JWT decoder (with expiry check), SHA-1/256/512 hash generator, secure password generator with entropy calculation, JSON formatter/minifier, and Unix timestamp converter. |
| | **Script Generator** | Generate clean PowerShell or Bash automation scripts. |
| | **CLI Explainer** | Flag-by-flag breakdown, risk level, and safe dry-run alternatives. |
| | **Servers & Playbooks** | Persistent server inventory (`localStorage`) with copyable WinRM / SSH / Local playbooks. |
| **Reference** | **Ports & Services** | Searchable TCP/UDP port reference table. |
| | **Windows CMD** | **60+ categorized commands** with `CMD` / `PS` badges, category filter chips (*Network, System, Storage, Processes, Security, Firewall, Packages*), instant search, and one-click Copy. |
| | **Linux BASH** | **67+ categorized commands** with category filter chips (*Network, Systemd, Storage, Processes, Security, Docker, Files*), instant search, and one-click Copy. |

---

## Architecture

```text
local-ai-powered-it-toolkit/
├── release/
│   └── ITKIT.exe              # Ready-to-run single-file desktop app (win-x64)
├── desktop/
│   ├── ITKIT.csproj           # .NET 8 WPF + WebView2 project (embeds src/ & icon)
│   ├── ITKIT.ico              # Multi-resolution Net Radar icon (16–256px)
│   ├── MainWindow.xaml(.cs)   # Maximized dark crimson desktop shell
│   ├── LocalServer.cs         # Native C# HTTP/SSE backend (Win32 CPU/RAM, TLS, HTTP, Ollama proxy)
│   └── PcapCodec.cs           # Native C# Ethernet/IP/TCP/UDP/ICMP/DNS/HTTP/TLS & PCAP codec
├── src/
│   ├── index.html             # Workspace layout
│   ├── styles.css             # Deep Crimson Glass design system
│   ├── data.js                # 60+ Windows CMD, 67+ Linux BASH, ports, playbooks & prompts
│   ├── packet-analyzer.js     # 3-pane packet inspector, display filter engine & sparkline
│   └── app.js                 # Telemetry gauges, diagnostics, TLS/HTTP, utility box & Markdown
├── docs/
│   ├── logo.svg               # Net Radar vector logo
│   └── screenshots/           # Application screenshots
├── scripts/
│   ├── install.ps1            # 1-line Windows desktop installer
│   └── uninstall.ps1          # Clean uninstaller
└── serve.js + lib/            # Optional cross-platform Node.js server fallback
```

---

## Build from Source

```powershell
cd desktop
dotnet publish ITKIT.csproj -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish
```

### Connecting a Real Homelab (Optional)

- **Agentless (Zero Setup):** Click **Homelab Monitor → `+ Add System`**, pick a preset, enter the IP/hostname & ports → instant Ping, latency sparkline, and TCP service checks.
- **Linux / Docker (Full CPU/RAM/Disk via Glances):** Run this one-liner on your server (or click **Copy Glances Docker Cmd** in the app):
  ```bash
  docker run -d --name glances --restart unless-stopped -p 61208:61208 -v /var/run/docker.sock:/var/run/docker.sock:ro nicolargo/glances:latest-full glances -w
  ```
  Then enter `http://<server-ip>:61208` as the node URL in ITKit.
- **Proxmox VE:** Create a read-only API Token (`PVEAPIToken=user@pve!itkit=...`), pick the **Proxmox VE** preset, and paste your URL (`https://<pve-ip>:8006`) + token.

### Required Local AI Models (Optional)

ITKit uses **only two dedicated local Ollama models** and automatically selects the right one per tool:

| Model | Size | VRAM (Q4) | Used By | Why This Model |
| :--- | :--- | :--- | :--- | :--- |
| **`qwen3.5:9b`** | ~6.6 GB | ~6–7 GB | Log & Error Analysis, Socket & ARP Audit, Config & Security Audit, CLI Explainer, Packet Analyzer Audit | Best accuracy/size balance for diagnostics, reasoning & security triage within 8 GB VRAM. |
| **`qwen2.5-coder:7b`** | ~4.7 GB | ~5 GB | Script Generator, Firewall Rules Builder | Fast, specialized PowerShell / Bash / UFW / nftables code generation fitting comfortably in 8 GB VRAM. |

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama pull qwen2.5-coder:7b
```

ITKit checks strictly for these two models (`OLLAMA: 2/2 READY`) and includes a **15-minute idle standby** (click the `STANDBY` pill to unload immediately).

### System Spec Requirements

| Tier | Without Local AI | With Local AI (Recommended) |
| :--- | :--- | :--- |
| **OS** | Windows 10 / 11 (x64) | Windows 10 / 11 (x64) |
| **CPU** | Any modern dual-core+ | 6–8 cores (e.g. Ryzen 7 / Core i7) |
| **RAM** | 4 GB | **16 GB minimum · 32 GB recommended** |
| **GPU / VRAM** | Not required | **8 GB VRAM** (AMD or NVIDIA) for full GPU speed |
| **Disk** | ~50 MB | **~12 GB free** (for both models) |
| **Runtime** | .NET 8 Desktop Runtime + WebView2 *(built into Win 11)* | + Ollama |

*(Verified on: AMD Ryzen 7 5800H · 31.3 GB RAM · AMD Radeon RX 6600M 8 GB.)*

---

## Keyboard Shortcuts

- **`Ctrl + K`** — Quick Jump Command Palette
- **`Esc`** — Close open modal / palette
- **`Enter`** — Search globally across tools, commands, ports & playbooks

## License

MIT — see [LICENSE](LICENSE).
