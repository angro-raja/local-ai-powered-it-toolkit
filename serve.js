const http = require('http');
const fs = require('fs');
const path = require('path');

const htmlFile = path.join(__dirname, 'src', 'index.html');
const ollamaHost = process.env.OLLAMA_HOST || '127.0.0.1';
const ollamaPort = Number(process.env.OLLAMA_PORT || 11434);
const listenHost = process.env.ITKIT_HOST || '127.0.0.1';
const listenPort = Number(process.env.ITKIT_PORT || 8765);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function proxyOllama(req, res) {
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
  console.log(`ITKit v1.3 listening on http://${listenHost}:${listenPort}`);
});
