# ITKit v3.0 — Local AI-Powered IT Toolkit & Packet Analyzer

![Version](https://img.shields.io/badge/version-3.0.0-ff2e55?style=flat-square)
![Runtime](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![AI](https://img.shields.io/badge/Ollama-Local%20LLM-7c3aed?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-zero-06b6d4?style=flat-square)
![Privacy](https://img.shields.io/badge/privacy-100%25%20local-34d399?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)

**ITKit v3.0** is a complete architectural and visual rewrite of the zero-dependency, privacy-first IT & Network Operations toolkit running locally on `http://127.0.0.1:8765`.  
It introduces a **Liquid Obsidian Glass UI**, a **Wireshark-style 3-pane Packet Analyzer** with real `.pcap` import/export, live system & socket monitoring, native network diagnostics, an interactive IPv4 subnet calculator, and an upgraded local **Ollama AI** suite.

---

## Screenshots

### Operations Console (Liquid Glass Dashboard)
![ITKit v3.0 Dashboard](docs/screenshots/dashboard.png)

### Packet Analyzer (Wireshark-Style 3-Pane Inspector)
![ITKit v3.0 Packet Analyzer](docs/screenshots/packet-analyzer.png)

### Live System & Socket Monitor
![ITKit v3.0 System & Socket Monitor](docs/screenshots/sysmon.png)

### Network Diagnostics & IPv4 Subnet Calculator
![ITKit v3.0 Network Diagnostics](docs/screenshots/netdiag.png)

---

## What's New in v3.0.0

| Feature | Details |
| :--- | :--- |
| **Liquid Obsidian Glass UI** | Rebuilt from scratch with layered frosted glass (`backdrop-filter`), animated aurora mesh background, specular highlights, **Crimson / Arctic Cyan** theme switcher, and **`Ctrl+K` Command Palette**. |
| **Packet Analyzer (Wireshark-style)** | Full 3-pane layout: color-coded Packet List, expandable **Protocol Dissection Tree** (Frame, Ethernet II, IPv4/IPv6, ARP, TCP, UDP, ICMP, DNS, HTTP, TLS, SSH), and **Raw Hex / ASCII Byte Dump**. |
| **Display Filter Engine** | Filter live with `tcp`, `udp`, `dns`, `http`, `tls`, `ssh`, `arp`, `icmp`, `alert`, `ip.addr == ...`, `ip.src == ...`, `tcp.port == 443`, `len > 100`, `info contains "..."`, `&&`, `||`, `!`, and quick chips. |
| **Real `.pcap` Import & Export** | Pure-JS binary parser/writer — drag & drop classic `.pcap` files directly into the UI or export captured traffic to `.pcap` that opens directly in **Wireshark / tshark / tcpdump**. |
| **3 Capture Modes** | **Live Sockets & Flow Monitor** (zero-dep, works without admin/drivers), **tshark Raw NIC Capture** (auto-detected when Wireshark is installed), and **Simulated Lab Traffic (DEMO)** for testing & learning. |
| **Follow Stream & Stats** | Reconstruct conversations between endpoints, view Top Talkers / Top Conversations, live PPS/BPS sparkline, and protocol breakdown bar. |
| **AI Deep Packet Audit** | Send filtered/captured packets directly to your local Ollama model for anomaly detection, filter suggestions, and remediation steps. |
| **System & Socket Monitor** | Live CPU/RAM gauges, network interfaces (IPv4/MAC), filterable active TCP/UDP sockets with PIDs, ARP neighbor table, and one-click **Audit Sockets with AI**. |
| **Network Diagnostics** | Native zero-dep **Ping (4x)**, **DNS Lookup** (A, AAAA, MX, TXT, NS, CNAME, PTR), **TCP Port Checker**, and instant **IPv4 CIDR / Subnet Calculator**. |
| **Upgraded AI Suite (8 Tools)** | Streaming Markdown renderer with copyable fenced code blocks, live token/s metrics, Stop button, `.md` export, dynamic Ollama model discovery, and 15-minute idle standby with one-click unload. |
| **Zero External Dependencies** | Built exclusively on Node.js core modules (`http`, `fs`, `path`, `os`, `dns`, `net`, `child_process`). |

---

## Project Architecture

```text
local-ai-powered-it-toolkit/
├── serve.js                 # HTTP server, API router, static serving & SSE stream
├── lib/
│   ├── capture.js           # PacketCaptureManager (Live Sockets, tshark, Simulated Lab)
│   ├── pcap.js              # Pure-JS Ethernet/IP/TCP/UDP/ICMP/DNS/HTTP/TLS & PCAP codec
│   ├── system.js            # Zero-dep CPU, RAM, sockets, ARP, ping, DNS, port check
│   └── ollama.js            # Ollama streaming proxy & 15-minute model standby manager
├── src/
│   ├── index.html           # Semantic v3.0 workspace shell
│   ├── styles.css           # Liquid Obsidian Glass design system (Crimson & Cyan themes)
│   ├── data.js              # AI tools, playbooks, ports, Windows/Linux commands, Killer Scripts
│   ├── packet-analyzer.js   # Wireshark-style 3-pane UI, filter engine, hex dump, stats
│   └── app.js               # Dashboard, Markdown renderer, Command Palette, diagnostics
├── docs/screenshots/        # UI screenshots for README
├── bin/itkit.cmd            # Windows global CLI wrapper
└── scripts/                 # PowerShell launcher & helper scripts
```

---

## Prerequisites

- **Windows 10 / 11**, Linux, or macOS
- **Node.js 18+ LTS** (`npm` in `PATH`)
- **Git** in `PATH`
- **Ollama** (optional — required only for the AI Suite & AI Packet Audit; `qwen3.5:9b` recommended)
- **Wireshark / `tshark`** (optional — auto-detected for raw NIC live capture; Live Sockets, PCAP import/export, and Simulated Lab work without it)

---

## Installation (Windows — 1-Line PowerShell)

No Git required, works on **all** Node/npm versions (including npm 12+, avoids `EALLOWGIT` / `EALLOWREMOTE`):

```powershell
iex ((curl.exe -sSL 'https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/install.ps1') -join "`n")
```

Then simply run in any **cmd** or **PowerShell** window:

```text
itkit
```

### Alternative: Global npm install (npm 12+ requires `--allow-git=all`)

```powershell
npm install -g --allow-git=all github:angro-raja/local-ai-powered-it-toolkit
```

### Run from Source

```bash
git clone https://github.com/angro-raja/local-ai-powered-it-toolkit.git
cd local-ai-powered-it-toolkit
npm start
```

Open `http://127.0.0.1:8765` (opens automatically on Windows). Press `Ctrl + C` to stop.

### Optional Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `ITKIT_PORT` | `8765` | Web UI listen port |
| `ITKIT_HOST` | `127.0.0.1` | Bind address |
| `OLLAMA_HOST` | `127.0.0.1` | Ollama API host |
| `OLLAMA_PORT` | `11434` | Ollama API port |
| `ITKIT_NO_OPEN` | `0` | Set to `1` to disable auto-opening the browser |

---

## Install Ollama + Model (Optional)

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
ollama list
```

ITKit v3.0 automatically discovers **all** models installed in your local Ollama instance when you click **Ping**.

---

## Clean Uninstall

```powershell
iex ((curl.exe -sSL 'https://raw.githubusercontent.com/angro-raja/local-ai-powered-it-toolkit/main/scripts/uninstall.ps1') -join "`n")
```

---

## License

MIT — see [LICENSE](LICENSE).
