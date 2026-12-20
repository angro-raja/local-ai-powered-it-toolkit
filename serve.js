// ITKIT_CAPTURE_ENGINE_START
const __itkitCp = require("child_process");
const __itkitFs = require("fs");
const __itkitPath = require("path");
const __itkitClients = new Set();
let __itkitCap = null;
let __itkitSim = null;

function __itkitBroadcast(payload) {
  const frame = "data: " + JSON.stringify(payload) + "\n\n";
  for (const client of __itkitClients) {
    try { client.write(frame); } catch { __itkitClients.delete(client); }
  }
}

function __itkitResolveBin() {
  const candidates = [
    "C:\\Program Files\\Wireshark\\tshark.exe",
    "C:\\Windows\\System32\\PktMon.exe",
    "/usr/bin/tcpdump",
    "/usr/sbin/tcpdump"
  ];
  for (const c of candidates) {
    try { if (__itkitFs.existsSync(c)) return c; } catch {}
  }
  return null;
}

function __itkitStopCapture() {
  if (__itkitSim) { clearInterval(__itkitSim); __itkitSim = null; }
  if (__itkitCap && __itkitCap.proc) {
    try { __itkitCap.proc.kill(); } catch {}
  }
  __itkitCap = null;
  __itkitBroadcast({ type: "status", running: false, backend: "stopped" });
}

function __itkitStartSim(filter) {
  const samples = [
    "10.0.0.12.51422 > 1.1.1.1.443: Flags [P.], seq 101, win 64240, TLSv1.3",
    "10.0.0.88.39104 > 10.0.0.1.4444: Flags [S], seq 901, win 1024",
    "ARP, Reply 192.168.1.1 is-at aa:bb:cc:dd:ee:ff (duplicate IP)",
    "192.168.1.24.53 > 192.168.1.10.52911: TXT 8f9a7c6b5e4d3c2b1a0f9e8d7c6b5a4f.tunnel.local",
    "192.168.1.40.5353 > 224.0.0.251.5353: UDP mDNS PTR _workstation._tcp.local"
  ];
  let idx = 0;
  __itkitCap = { proc: null, backend: "sim-stream" };
  __itkitBroadcast({ type: "status", running: true, backend: "sim-stream" });
  const pushOne = () => {
    const raw = samples[idx++ % samples.length];
    if (!filter || raw.toLowerCase().includes(filter)) {
      __itkitBroadcast({ type: "packet", ts: new Date().toISOString().slice(11, 23), raw });
    }
  };
  pushOne();
  __itkitSim = setInterval(pushOne, 900);
}

function handleCaptureRoute(req, res) {
  const url = new URL(req.url || "/", "http://127.0.0.1:8765");
  if (!url.pathname.startsWith("/api/capture/")) return false;

  if (url.pathname === "/api/capture/status" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({
      ok: true,
      running: Boolean(__itkitCap),
      backend: __itkitCap ? __itkitCap.backend : (__itkitResolveBin() || "sim-stream"),
      interfaces: ["auto (default)", "Ethernet", "Wi-Fi", "Loopback"]
    }));
    return true;
  }

  if (url.pathname === "/api/capture/stream" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });
    res.write("data: " + JSON.stringify({
      type: "status",
      running: Boolean(__itkitCap),
      backend: __itkitCap ? __itkitCap.backend : "ready"
    }) + "\n\n");
    __itkitClients.add(res);
    const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 15000);
    req.on("close", () => { clearInterval(ping); __itkitClients.delete(res); });
    return true;
  }

  if (url.pathname === "/api/capture/start" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; });
    req.on("end", () => {
      try {
        __itkitStopCapture();
        let cfg = {};
        try { cfg = JSON.parse(body || "{}"); } catch {}
        const filter = String(cfg.filter || "").trim().toLowerCase();
        const bin = __itkitResolveBin();
        const mode = String(cfg.mode || "auto");

        if (mode !== "sim" && bin && bin.toLowerCase().includes("tshark")) {
          try {
            const proc = __itkitCp.spawn(bin, ["-l", "-n"], { windowsHide: true });
            __itkitCap = { proc, backend: bin };
            __itkitBroadcast({ type: "status", running: true, backend: bin });
            proc.stdout.on("data", buf => {
              buf.toString("utf8").split(/\r?\n/).filter(Boolean).forEach(raw => {
                if (!filter || raw.toLowerCase().includes(filter)) {
                  __itkitBroadcast({ type: "packet", ts: new Date().toISOString().slice(11, 23), raw });
                }
              });
            });
            proc.on("error", () => __itkitStartSim(filter));
            proc.on("exit", () => { if (__itkitCap && __itkitCap.proc === proc) __itkitStartSim(filter); });
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, backend: bin }));
            return;
          } catch {}
        }

        __itkitStartSim(filter);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, backend: "sim-stream" }));
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message || "Capture start failed" }));
      }
    });
    return true;
  }

  if (url.pathname === "/api/capture/stop" && req.method === "POST") {
    __itkitStopCapture();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, running: false }));
    return true;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Unknown capture endpoint" }));
  return true;
}
// ITKIT_CAPTURE_ENGINE_END
// ITKIT_LIVE_CAPTURE_START
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
let activeCapture = null;
let simTimer = null;
const captureClients = new Set();

function resolveCaptureBinary() {
  const candidates = process.platform === "win32"
    ? ["tshark", "C:\\Program Files\\Packet Engine\\tshark.exe", "pktmon", "C:\\Windows\\System32\\pktmon.exe"]
    : ["tshark", "/usr/bin/tshark", "tcpdump", "/usr/sbin/tcpdump"];
  for (const bin of candidates) {
    if (bin.includes("\\") || bin.includes("/")) {
      if (fs.existsSync(bin)) return bin;
      continue;
    }
    try {
      const out = execFileSync(process.platform === "win32" ? "where" : "which", [bin], {
        encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]
      }).trim();
      if (out) return out.split(/\r?\n/)[0].trim();
    } catch {}
  }
  return null;
}

function listCaptureInterfaces(bin) {
  if (!bin || !bin.toLowerCase().includes("tshark")) return ["auto (default)"];
  try {
    const out = execFileSync(bin, ["-D"], { encoding: "utf8", timeout: 4000 });
    const list = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    return list.length ? list : ["auto (default)"];
  } catch {
    return ["auto (default)"];
  }
}

function broadcastCapture(payload) {
  const line = "data: " + JSON.stringify(payload) + "\n\n";
  for (const res of captureClients) {
    try { res.write(line); } catch {}
  }
}

function stopActiveCapture() {
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
  if (activeCapture && activeCapture.proc) {
    try { activeCapture.proc.kill(); } catch {}
    if (activeCapture.backend && activeCapture.backend.toLowerCase().includes("pktmon")) {
      try { spawn("pktmon", ["stop"], { windowsHide: true }); } catch {}
    }
  }
  activeCapture = null;
  broadcastCapture({ type: "status", running: false, mode: "stopped" });
}


const __itkitClients = new Set();
function __itkitBroadcast(payload) {
  const msg = "data: " + JSON.stringify(payload) + "\n\n";
  for (const r of __itkitClients) {
    try { r.write(msg); } catch {}
  }
}

// ITKIT_LIVE_CAPTURE_END
const http = require('http');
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
      version: '2.1.0',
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
  if (handleCaptureRoute(req, res)) return;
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
  console.log(`ITKit v2.1 listening on http://${listenHost}:${listenPort}`);
});
