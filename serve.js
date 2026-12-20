// ITKIT_LIVE_CAPTURE_START
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
let activeCapture = null;
const captureClients = new Set();

function resolveCaptureBinary() {
  const candidates = process.platform === "win32"
    ? [
        "tshark",
        "C:\\Program Files\\Wireshark\\tshark.exe",
        "pktmon",
        "C:\\Windows\\System32\\pktmon.exe"
      ]
    : ["tshark", "/usr/bin/tshark", "tcpdump", "/usr/sbin/tcpdump"];

  for (const bin of candidates) {
    if (bin.includes("\\") || bin.includes("/")) {
      if (fs.existsSync(bin)) return bin;
      continue;
    }
    try {
      const out = execFileSync(process.platform === "win32" ? "where" : "which", [bin], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"]
      }).trim();
      if (out) return out.split(/\r?\n/)[0].trim();
    } catch {}
  }
  return null;
}

function broadcastCapture(payload) {
  const line = "data: " + JSON.stringify(payload) + "\n\n";
  for (const res of captureClients) {
    try { res.write(line); } catch {}
  }
}

function handleCaptureRoute(req, res) {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/api/capture/status") {
    const backend = resolveCaptureBinary();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ running: Boolean(activeCapture), backend }));
    return true;
  }
  if (url.pathname === "/api/capture/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    });
    res.write("data: " + JSON.stringify({ type: "status", running: Boolean(activeCapture), backend: resolveCaptureBinary() }) + "\n\n");
    captureClients.add(res);
    req.on("close", () => captureClients.delete(res));
    return true;
  }
  if (url.pathname === "/api/capture/start" && req.method === "POST") {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", () => {
      if (activeCapture && activeCapture.proc && activeCapture.proc.exitCode === null) {
        res.writeHead(409, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Capture is already running. Click Stop first." }));
        return;
      }
      activeCapture = null;

      const backend = resolveCaptureBinary();
      if (!backend) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          error: "No live capture binary found (tshark.exe / Wireshark or pktmon.exe). Paste flows for Parse & Flag / Local AI Audit."
        }));
        return;
      }

      let cfg = {};
      try { cfg = JSON.parse(body || "{}"); } catch {}
      const filter = String(cfg.filter || "").trim();
      const lower = backend.toLowerCase();

      let args = [];
      if (lower.endsWith("tshark.exe") || lower === "tshark") {
        args = ["-l", "-n"];
        if (cfg.iface) args.push("-i", String(cfg.iface));
        if (filter) args.push("-f", filter);
      } else if (lower.endsWith("tcpdump") || lower.endsWith("tcpdump.exe")) {
        args = ["-l", "-nn"];
        if (cfg.iface) args.push("-i", String(cfg.iface));
        if (filter) args.push(filter);
      } else {
        args = ["start", "--etw", "-m", "real-time", "-p", "0"];
      }

      let proc;
      try {
        proc = spawn(backend, args, { windowsHide: true });
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Spawn failed: " + err.message }));
        return;
      }

      activeCapture = { proc, backend, startedAt: Date.now() };
      broadcastCapture({ type: "status", running: true, backend });

      proc.stdout.on("data", (buf) => {
        const lines = buf.toString("utf8").split(/\r?\n/).filter(Boolean);
        for (const raw of lines) {
          broadcastCapture({ type: "packet", ts: new Date().toISOString().slice(11, 23), raw });
        }
      });
      proc.stderr.on("data", (buf) => {
        const msg = buf.toString("utf8").trim();
        if (msg) broadcastCapture({ type: "info", raw: msg });
      });
      proc.on("error", (err) => {
        activeCapture = null;
        broadcastCapture({ type: "status", running: false, error: err.message });
      });
      proc.on("exit", (code) => {
        activeCapture = null;
        broadcastCapture({ type: "status", running: false, code });
      });

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, backend }));
    });
    return true;
  }
  if (url.pathname === "/api/capture/stop" && req.method === "POST") {
    if (activeCapture && activeCapture.proc) {
      try { activeCapture.proc.kill(); } catch {}
      if (activeCapture.backend.toLowerCase().includes("pktmon")) {
        try { spawn("pktmon", ["stop"], { windowsHide: true }); } catch {}
      }
      activeCapture = null;
    }
    broadcastCapture({ type: "status", running: false });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return true;
  }
  return false;
}
// ITKIT_LIVE_CAPTURE_END
const http = require('http');
const fs = require('fs');
const path = require('path');

const htmlFile = path.join(__dirname, 'src', 'index.html');
const ollamaHost = process.env.OLLAMA_HOST || '127.0.0.1';
const ollamaPort = Number(process.env.OLLAMA_PORT || 11434);
const listenHost = process.env.ITKIT_HOST || '127.0.0.1';
const listenPort = Number(process.env.ITKIT_PORT || 8765);
const STANDBY_MS = 15 * 60 * 1000;

let activeStreams = 0;
let lastModel = 'qwen3.5:9b';
let lastActivity = Date.now();
let unloadedForStandby = false;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function unloadModel(modelName) {
  if (!modelName) return;
  const payload = JSON.stringify({ model: modelName, keep_alive: 0, prompt: '' });
  const req = http.request({
    hostname: ollamaHost,
    port: ollamaPort,
    path: '/api/generate',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
  }, res => { res.resume(); });
  req.on('error', () => {});
  req.end(payload);
}

setInterval(() => {
  if (activeStreams > 0 || unloadedForStandby) return;
  if (Date.now() - lastActivity >= STANDBY_MS) {
    unloadedForStandby = true;
    unloadModel(lastModel);
  }
}, 15000).unref();

function proxyOllama(req, res) {
  const cleanUrl = (req.url || '/').split('?')[0];
  const isGenerate = req.method === 'POST' && cleanUrl === '/api/generate';

  if (req.method === 'GET' && cleanUrl === '/api/itkit/standby') {
    const remainingMs = Math.max(0, STANDBY_MS - (Date.now() - lastActivity));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({
      version: '1.7.0',
      standbyMinutes: 15,
      activeStreams,
      lastModel,
      unloadedForStandby,
      remainingSeconds: Math.ceil(remainingMs / 1000)
    }));
    return;
  }

  if (req.method === 'POST' && cleanUrl === '/api/itkit/standby/unload') {
    unloadedForStandby = true;
    unloadModel(lastModel);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, unloaded: lastModel }));
    return;
  }

  if (isGenerate) {
    const chunks = [];
    req.on('data', d => chunks.push(d));
    req.on('end', () => {
      let raw = Buffer.concat(chunks);
      try {
        const parsed = JSON.parse(raw.toString('utf8'));
        if (parsed && typeof parsed === 'object') {
          if (parsed.model) lastModel = parsed.model;
          if (parsed.keep_alive === undefined) parsed.keep_alive = '15m';
          raw = Buffer.from(JSON.stringify(parsed), 'utf8');
        }
      } catch {}

      activeStreams++;
      unloadedForStandby = false;
      lastActivity = Date.now();

      const proxyReq = http.request({
        hostname: ollamaHost,
        port: ollamaPort,
        path: req.url,
        method: req.method,
        headers: { 'Content-Type': 'application/json', 'Content-Length': raw.length }
      }, proxyRes => {
        res.writeHead(proxyRes.statusCode || 502, {
          'Content-Type': proxyRes.headers['content-type'] || 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });
        proxyRes.pipe(res);
        proxyRes.on('end', () => {
          activeStreams = Math.max(0, activeStreams - 1);
          lastActivity = Date.now();
        });
      });

      proxyReq.setTimeout(180000, () => proxyReq.destroy(new Error('Ollama proxy timeout (180s)')));
      proxyReq.on('error', err => {
        activeStreams = Math.max(0, activeStreams - 1);
        if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      });
      proxyReq.end(raw);
    });
    return;
  }

  const proxyReq = http.request({
    hostname: ollamaHost,
    port: ollamaPort,
    path: req.url,
    method: req.method,
    headers: { 'Content-Type': 'application/json' }
  }, proxyRes => {
    res.writeHead(proxyRes.statusCode || 502, {
      'Content-Type': proxyRes.headers['content-type'] || 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    proxyRes.pipe(res);
  });

  proxyReq.setTimeout(180000, () => proxyReq.destroy(new Error('Ollama proxy timeout (180s)')));
  proxyReq.on('error', err => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: err.message }));
  });
  req.pipe(proxyReq);
}

http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  if (cleanUrl === '/favicon.svg') {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="6" fill="#26060e" stroke="#ff2e55" stroke-width="2.5"/><path d="M8 10.5 L14.5 16 L8 21.5" fill="none" stroke="#ff2e55" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="17.5" y1="22.5" x2="24" y2="9.5" stroke="#ff2e55" stroke-width="2.6" stroke-linecap="round"/></svg>';
    res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(svg);
    return;
  }
  if (cleanUrl.startsWith('/api/')) return proxyOllama(req, res);

  const filePath = (cleanUrl === '/' || cleanUrl === '/index.html')
    ? htmlFile
    : path.join(__dirname, cleanUrl.replace(/^\/+/, ''));

  if (!filePath.startsWith(__dirname)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(listenPort, listenHost, () => {
  console.log(`ITKit v1.7 listening on http://${listenHost}:${listenPort}`);
});
