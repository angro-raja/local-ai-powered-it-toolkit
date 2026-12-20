# ITKit v1.4

Zero-dependency local IT & Server Ops web toolkit powered by **Ollama** (`qwen3.5:9b`), with NDJSON streaming, **Network Protocol Analyser**, and safe 15-minute model standby.

## 1. Install
```cmd
npm install -g github:angro-raja/local-ai-powered-it-toolkit
```
If CMD does not recognize `itkit`, add `npm prefix -g` (e.g. `%APPDATA%\\npm`) to User PATH and open a **new** CMD window.


If npm blocks postinstall scripts, run: `npm install -g --allow-scripts=local-ai-powered-it-toolkit github:angro-raja/local-ai-powered-it-toolkit`
## 2. Model (optional)
```cmd
ollama pull qwen3.5:9b
```

## 3. Run
```cmd
itkit
itkit status
itkit stop
```

## Features
- **Network Protocol Analyser** - flow parsing, filters, and protocol diagnostics
- **Log & Error Analysis**, **Zero-Dep Sockets & ARP**, **Monitoring Report**, **Config & Security Audit**, **Script Generator**, **Firewall Rules**, **Incident Report**, **CLI Command Explainer**
- **Server Ops & References** - playbooks, ports, CMD/PowerShell/Linux references
- **Safe 15m Standby** - `keep_alive: "15m"`, auto-unload after 15 min idle, click the top-bar pill to unload now

## Uninstall
```cmd
npm uninstall -g local-ai-powered-it-toolkit
```
Optional (remove model too):
```cmd
ollama rm qwen3.5:9b
```

## License
MIT
