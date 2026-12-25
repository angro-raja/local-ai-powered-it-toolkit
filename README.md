<p align="center">
  <img src="docs/logo.svg" width="84" height="84" alt="ITKit Net Radar Logo" />
</p>

<h1 align="center">ITKit v3.0 — Native Windows IT Ops Powerhouse</h1>

<p align="center">
  <img src="https://img.shields.io/badge/version-3.0.0-e11d48?style=flat-square" />
  <img src="https://img.shields.io/badge/app-ITKIT.exe%20(.NET%208)-ff2e55?style=flat-square" />
  <img src="https://img.shields.io/badge/UI-WebView2%20Crimson%20Glass-9f1239?style=flat-square" />
  <img src="https://img.shields.io/badge/AI-Ollama%20Local%20LLM-a78bfa?style=flat-square" />
  <img src="https://img.shields.io/badge/privacy-100%25%20local-34d399?style=flat-square" />
  <img src="https://img.shields.io/badge/license-MIT-4c0519?style=flat-square" />
</p>

**ITKit v3.0** is now a **standalone native Windows desktop application (`ITKIT.exe`)** built with **.NET 8 WPF + Microsoft Edge WebView2** — featuring the **Net Radar** app icon, a deep **Crimson Liquid Glass UI**, all frontend & backend assets embedded inside a single **1.5 MB executable**, and optional **100% local Ollama AI**.

No Node.js required for the desktop app! Just launch **`ITKIT.exe`**.

---

## Screenshots

### Operations Console (Radial Gauges, Live Telemetry & Storage Volumes)
![ITKit v3.0 Dashboard](docs/screenshots/dashboard.png)

### Packet Analyzer (3-Pane Inspector & Real `.pcap` Support)
![ITKit v3.0 Packet Analyzer](docs/screenshots/packet-analyzer.png)

### System & Health
![ITKit v3.0 System & Health](docs/screenshots/sysmon.png)

### Network Diagnostics & IPv4 Subnet Calculator
![ITKit v3.0 Network Diagnostics](docs/screenshots/netdiag.png)

---

## Install Desktop App (`ITKIT.exe`) — 1-Line PowerShell

Downloads `ITKIT.exe` from GitHub, creates a **Desktop shortcut** with the **Net Radar** icon, and registers the `itkit` command:

```powershell
iex ((curl.exe -sSL 'https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/install.ps1') -join "`n")
```

Or download [`release/ITKIT.exe`](release/ITKIT.exe) directly and double-click it.

### Requirements
- Windows 10 / 11 (x64)
- [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/download/dotnet/8.0) *(usually already installed on modern Windows dev machines)*
- Microsoft Edge WebView2 Runtime *(built into Windows 11)*
- **Ollama** (optional — only needed for tools with the **`AI`** badge)

---

## Features & Tool Categories

| Category | Tools |
| :--- | :--- |
| **Overview** | **Dashboard** (SVG CPU/RAM radial gauges, 60s dual sparkline, socket breakdown, disk usage bars) · **System & Health** (drives, top RAM processes, interfaces, sockets, ARP) |
| **Network** | **Packet Analyzer** `AI` (3-pane inspector, display filters, hex/ASCII dump, stream view, `.pcap` import/export, live sockets & simulated lab) · **Net Diag & Subnet** (Ping, DNS, TCP port check, IPv4 CIDR) · **TLS & HTTP Inspector** (SSL cert expiry, cipher, security headers score) · **Socket & ARP Audit** `AI` |
| **Security & Logs** | **Log & Error Analysis** `AI` · **Config & Security Audit** `AI` · **Firewall Rules** `AI` |
| **Ops & Utilities** | **IT Utility Box** (offline Base64/URL, JWT decoder, SHA-1/256/512, Password generator, JSON formatter, Unix timestamp) · **Script Generator** `AI` · **CLI Explainer** `AI` · **Servers & Playbooks** |
| **Reference** | **Ports & Services** · **Windows CMD / PS** · **Linux Bash / CLI** |

---

## Build `ITKIT.exe` from Source

```powershell
cd desktop
dotnet publish ITKIT.csproj -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish
```

The Node.js fallback server (`npm start` → `node serve.js`) is also still included in the repository for cross-platform development.

---

## Uninstall

```powershell
iex ((curl.exe -sSL 'https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/uninstall.ps1') -join "`n")
```

## License

MIT — see [LICENSE](LICENSE).
