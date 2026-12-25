'use strict';

const http = require('http');

class OllamaProxy {
  constructor({ host = '127.0.0.1', port = 11434, standbyMinutes = 15, version = '3.0.0' } = {}) {
    this.host = host;
    this.port = port;
    this.version = version;
    this.standbyMs = standbyMinutes * 60 * 1000;
    this.standbyMinutes = standbyMinutes;
    this.activeStreams = 0;
    this.lastModel = 'qwen3.5:9b';
    this.lastActivity = Date.now();
    this.unloadedForStandby = false;

    setInterval(() => {
      if (this.activeStreams > 0 || this.unloadedForStandby) return;
      if (Date.now() - this.lastActivity >= this.standbyMs) {
        this.unloadedForStandby = true;
        this.unloadModel(this.lastModel);
      }
    }, 15000).unref();
  }

  getStandbyStatus() {
    const remainingMs = Math.max(0, this.standbyMs - (Date.now() - this.lastActivity));
    return {
      version: this.version,
      standbyMinutes: this.standbyMinutes,
      activeStreams: this.activeStreams,
      lastModel: this.lastModel,
      unloadedForStandby: this.unloadedForStandby,
      remainingSeconds: Math.ceil(remainingMs / 1000)
    };
  }

  unloadModel(modelName) {
    if (!modelName) return;
    const payload = JSON.stringify({ model: modelName, keep_alive: 0, prompt: '' });
    const req = http.request({
      hostname: this.host,
      port: this.port,
      path: '/api/generate',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
    }, res => res.resume());
    req.on('error', () => {});
    req.end(payload);
  }

  forceUnload() {
    this.unloadedForStandby = true;
    this.unloadModel(this.lastModel);
    return { ok: true, unloaded: this.lastModel };
  }

  proxy(req, res) {
    const cleanUrl = (req.url || '/').split('?')[0];
    const isGenerate = req.method === 'POST' && (cleanUrl === '/api/generate' || cleanUrl === '/api/chat');

    if (isGenerate) {
      const chunks = [];
      req.on('data', d => chunks.push(d));
      req.on('end', () => {
        let raw = Buffer.concat(chunks);
        try {
          const parsed = JSON.parse(raw.toString('utf8'));
          if (parsed && typeof parsed === 'object') {
            if (parsed.model) this.lastModel = parsed.model;
            if (parsed.keep_alive === undefined) parsed.keep_alive = `${this.standbyMinutes}m`;
            raw = Buffer.from(JSON.stringify(parsed), 'utf8');
          }
        } catch {}

        this.activeStreams++;
        this.unloadedForStandby = false;
        this.lastActivity = Date.now();

        const proxyReq = http.request({
          hostname: this.host,
          port: this.port,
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
            this.activeStreams = Math.max(0, this.activeStreams - 1);
            this.lastActivity = Date.now();
          });
        });

        proxyReq.setTimeout(180000, () => proxyReq.destroy(new Error('Ollama proxy timeout (180s)')));
        proxyReq.on('error', err => {
          this.activeStreams = Math.max(0, this.activeStreams - 1);
          if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: err.message }));
        });
        proxyReq.end(raw);
      });
      return;
    }

    const proxyReq = http.request({
      hostname: this.host,
      port: this.port,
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
}

module.exports = { OllamaProxy };
