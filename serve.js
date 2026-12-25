#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const { PacketCaptureManager } = require('./lib/capture');
const { OllamaProxy } = require('./lib/ollama');
const sys = require('./lib/system');

const VERSION = '3.0.0';
const SRC_DIR = path.join(__dirname, 'src');
const LISTEN_HOST = process.env.ITKIT_HOST || '127.0.0.1';
const LISTEN_PORT = Number(process.env.ITKIT_PORT || 8765);
const NO_OPEN = process.env.ITKIT_NO_OPEN === '1' || process.argv.includes('--no-open');

const capture = new PacketCaptureManager();
const ollama = new OllamaProxy({
  host: process.env.OLLAMA_HOST || '127.0.0.1',
  port: Number(process.env.OLLAMA_PORT || 11434),
  standbyMinutes: 15,
  version: VERSION
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(obj));
}

function readBody(req, limitBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req, 2 * 1024 * 1024);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
  + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
  + '<stop offset="0%" stop-color="#c2487c"/><stop offset="100%" stop-color="#61162a"/>'
  + '</linearGradient></defs>'
  + '<rect x="2" y="2" width="28" height="28" rx="8" fill="#21151d" stroke="url(#g)" stroke-width="2.2"/>'
  + '<path d="M8.5 11 L14.5 16 L8.5 21" fill="none" stroke="#e79abb" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<line x1="17.5" y1="21.5" x2="23.5" y2="10.5" stroke="#c2487c" stroke-width="2.4" stroke-linecap="round"/>'
  + '</svg>';

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${LISTEN_HOST}:${LISTEN_PORT}`);
  const pathname = urlObj.pathname;

  try {
    if (pathname === '/favicon.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      res.end(FAVICON_SVG);
      return;
    }

    // --- ITKit meta & standby ---
    if (req.method === 'GET' && pathname === '/api/itkit/info') {
      return sendJson(res, 200, { name: 'ITKit', version: VERSION, platform: process.platform, node: process.version });
    }
    if (req.method === 'GET' && pathname === '/api/itkit/standby') {
      return sendJson(res, 200, ollama.getStandbyStatus());
    }
    if (req.method === 'POST' && pathname === '/api/itkit/standby/unload') {
      return sendJson(res, 200, ollama.forceUnload());
    }

    // --- System & Network Diagnostics (zero-dep, read-only) ---
    if (req.method === 'GET' && pathname === '/api/sys/overview') {
      return sendJson(res, 200, await sys.getOverview());
    }
    if (req.method === 'GET' && pathname === '/api/sys/sockets') {
      return sendJson(res, 200, { sockets: await sys.getSockets() });
    }
    if (req.method === 'GET' && pathname === '/api/sys/arp') {
      return sendJson(res, 200, { entries: await sys.getArpTable() });
    }
    if (req.method === 'POST' && pathname === '/api/sys/ping') {
      const body = await readJson(req);
      return sendJson(res, 200, await sys.pingHost(body.host, body.count));
    }
    if (req.method === 'POST' && pathname === '/api/sys/dns') {
      const body = await readJson(req);
      return sendJson(res, 200, await sys.dnsLookup(body.host, body.type));
    }
    if (req.method === 'POST' && pathname === '/api/sys/portcheck') {
      const body = await readJson(req);
      return sendJson(res, 200, await sys.scanPorts(body.host, body.ports));
    }
    if (req.method === 'GET' && pathname === '/api/sys/disks') {
      return sendJson(res, 200, { disks: await sys.getDisks() });
    }
    if (req.method === 'GET' && pathname === '/api/sys/processes') {
      return sendJson(res, 200, { processes: await sys.getTopProcesses() });
    }
    if (req.method === 'POST' && pathname === '/api/sys/tls') {
      const body = await readJson(req);
      return sendJson(res, 200, await sys.inspectTls(body.host, body.port));
    }
    if (req.method === 'POST' && pathname === '/api/sys/http') {
      const body = await readJson(req);
      return sendJson(res, 200, await sys.inspectHttp(body.url));
    }

    // --- Wireshark-style Packet Analyzer API ---
    if (req.method === 'GET' && pathname === '/api/capture/status') {
      return sendJson(res, 200, capture.getStatus());
    }
    if (req.method === 'GET' && pathname === '/api/capture/packets') {
      return sendJson(res, 200, { packets: capture.packets, status: capture.getStatus() });
    }
    if (req.method === 'GET' && pathname === '/api/capture/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      res.flushHeaders?.();
      capture.addClient(res);
      return;
    }
    if (req.method === 'POST' && pathname === '/api/capture/start') {
      const body = await readJson(req);
      const st = capture.start({ mode: body.mode || 'sockets', iface: body.iface || '1', filter: body.filter || '' });
      return sendJson(res, 200, st);
    }
    if (req.method === 'POST' && pathname === '/api/capture/stop') {
      capture.stop();
      return sendJson(res, 200, capture.getStatus());
    }
    if (req.method === 'POST' && pathname === '/api/capture/clear') {
      capture.clear();
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/capture/import') {
      const buf = await readBody(req, 20 * 1024 * 1024);
      const result = capture.importPcap(buf);
      return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === 'GET' && pathname === '/api/capture/export') {
      const buf = capture.exportPcap();
      res.writeHead(200, {
        'Content-Type': 'application/vnd.tcpdump.pcap',
        'Content-Disposition': 'attachment; filename="itkit-capture.pcap"',
        'Content-Length': buf.length
      });
      res.end(buf);
      return;
    }

    // --- Ollama Proxy ---
    if (pathname.startsWith('/api/')) {
      return ollama.proxy(req, res);
    }

    // --- Static Files from src/ ---
    const rel = (pathname === '/' || pathname === '/index.html') ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(SRC_DIR, rel);
    if (!filePath.startsWith(SRC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    });
  } catch (err) {
    if (!res.headersSent) sendJson(res, 400, { error: err.message || 'Bad request' });
    else res.end();
  }
});

server.on('close', () => capture.stop());
process.on('SIGINT', () => { capture.stop(); process.exit(0); });
process.on('SIGTERM', () => { capture.stop(); process.exit(0); });

server.listen(LISTEN_PORT, LISTEN_HOST, () => {
  const url = `http://${LISTEN_HOST}:${LISTEN_PORT}`;
  console.log(`ITKit v${VERSION} listening on ${url}`);
  if (capture.tsharkBin) console.log(`Packet Engine: tshark detected (${capture.tsharkBin})`);
  else console.log('Packet Engine: Zero-Dep Live Sockets + PCAP + Simulated Lab (install Wireshark/tshark for raw NIC capture)');
  if (!NO_OPEN && process.platform === 'win32') {
    exec(`cmd /c start "" "${url}"`, () => {});
  }
});
