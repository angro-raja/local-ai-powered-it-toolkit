'use strict';

const os = require('os');
const dns = require('dns').promises;
const net = require('net');
const tls = require('tls');
const http = require('http');
const https = require('https');
const { execFile } = require('child_process');

let prevCpu = os.cpus();

function getCpuPercent() {
  const cur = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;
  for (let i = 0; i < cur.length; i++) {
    const p = prevCpu[i] ? prevCpu[i].times : cur[i].times;
    const c = cur[i].times;
    const pTotal = p.user + p.nice + p.sys + p.idle + p.irq;
    const cTotal = c.user + c.nice + c.sys + c.idle + c.irq;
    idleDiff += c.idle - p.idle;
    totalDiff += cTotal - pTotal;
  }
  prevCpu = cur;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 1000) / 10));
}

function getInterfaces() {
  const map = os.networkInterfaces();
  const list = [];
  for (const [name, addrs] of Object.entries(map)) {
    if (!addrs) continue;
    const ipv4 = addrs.find(a => a.family === 'IPv4' && !a.internal);
    const ipv4Any = ipv4 || addrs.find(a => a.family === 'IPv4');
    const ipv6 = addrs.find(a => a.family === 'IPv6' && !a.internal);
    if (!ipv4Any && !ipv6) continue;
    list.push({
      name,
      ipv4: ipv4Any ? ipv4Any.address : '',
      netmask: ipv4Any ? ipv4Any.netmask : '',
      ipv6: ipv6 ? ipv6.address : '',
      mac: (ipv4Any || ipv6).mac || '00:00:00:00:00:00',
      internal: Boolean((ipv4Any || ipv6).internal)
    });
  }
  return list;
}

function runFile(bin, args, timeout = 5000) {
  return new Promise(resolve => {
    execFile(bin, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? err.message : '' });
    });
  });
}

async function getSockets() {
  if (process.platform === 'win32') {
    const r = await runFile('netstat', ['-ano'], 5000);
    const rows = [];
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = line.trim().match(/^(TCP|UDP)\s+(\S+)\s+(\S+)\s+(\S+)?\s*(\d+)$/i);
      if (!m) continue;
      const proto = m[1].toUpperCase();
      const local = m[2];
      const remote = m[3];
      const state = proto === 'UDP' ? 'STATELESS' : (m[4] || 'UNKNOWN');
      const pid = Number(m[5] || 0);
      const lPort = Number(local.slice(local.lastIndexOf(':') + 1)) || 0;
      const rPort = remote.includes('*') ? 0 : (Number(remote.slice(remote.lastIndexOf(':') + 1)) || 0);
      rows.push({
        proto,
        local,
        remote,
        localAddr: local.slice(0, local.lastIndexOf(':')).replace(/^\[|\]$/g, ''),
        localPort: lPort,
        remoteAddr: remote.slice(0, remote.lastIndexOf(':')).replace(/^\[|\]$/g, ''),
        remotePort: rPort,
        state,
        pid
      });
    }
    return rows;
  }

  const r = await runFile('ss', ['-tunap'], 5000);
  const rows = [];
  for (const line of r.stdout.split(/\r?\n/).slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 6) continue;
    const proto = parts[0].toUpperCase().startsWith('UDP') ? 'UDP' : 'TCP';
    const state = parts[1];
    const local = parts[4];
    const remote = parts[5];
    const pidMatch = line.match(/pid=(\d+)/);
    rows.push({
      proto,
      local,
      remote,
      localAddr: local.slice(0, local.lastIndexOf(':')),
      localPort: Number(local.slice(local.lastIndexOf(':') + 1)) || 0,
      remoteAddr: remote.slice(0, remote.lastIndexOf(':')),
      remotePort: Number(remote.slice(remote.lastIndexOf(':') + 1)) || 0,
      state,
      pid: pidMatch ? Number(pidMatch[1]) : 0
    });
  }
  return rows;
}

async function getArpTable() {
  const r = await runFile('arp', ['-a'], 5000);
  const entries = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    const win = line.trim().match(/^(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f]{2}(?:-[0-9a-f]{2}){5})\s+(\S+)/i);
    if (win) {
      entries.push({ ip: win[1], mac: win[2].replace(/-/g, ':').toLowerCase(), type: win[3] });
      continue;
    }
    const lin = line.trim().match(/\(([\d.]+)\)\s+at\s+([0-9a-f:]+)\s+\[?(\w+)\]?/i);
    if (lin) {
      entries.push({ ip: lin[1], mac: lin[2].toLowerCase(), type: lin[3] });
    }
  }
  return entries;
}

async function getOverview() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const cpuPct = getCpuPercent();
  const [sockets, arp] = await Promise.all([getSockets(), getArpTable()]);
  const listening = sockets.filter(s => s.state === 'LISTENING' || s.state === 'LISTEN').length;
  const established = sockets.filter(s => s.state === 'ESTABLISHED' || s.state === 'ESTAB').length;
  const timeWait = sockets.filter(s => s.state === 'TIME_WAIT').length;
  const udpCount = sockets.filter(s => s.proto === 'UDP').length;

  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    nodeVersion: process.version,
    uptimeSec: Math.floor(os.uptime()),
    cpu: {
      model: (os.cpus()[0]?.model || 'CPU').trim(),
      cores: os.cpus().length,
      percent: cpuPct
    },
    memory: {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      percent: Math.round((usedMem / totalMem) * 1000) / 10
    },
    network: {
      interfaces: getInterfaces(),
      totalSockets: sockets.length,
      listeningSockets: listening,
      establishedSockets: established,
      timeWaitSockets: timeWait,
      udpSockets: udpCount,
      arpEntries: arp.length
    },
    ts: new Date().toISOString()
  };
}

function isValidHost(host) {
  return typeof host === 'string' && host.length > 0 && host.length <= 253 && /^[a-zA-Z0-9._:-]+$/.test(host);
}

async function pingHost(host, count = 4) {
  if (!isValidHost(host)) throw new Error('Invalid hostname or IP address');
  const n = Math.max(1, Math.min(10, Number(count) || 4));
  const args = process.platform === 'win32' ? ['-n', String(n), '-w', '1500', host] : ['-c', String(n), '-W', '2', host];
  const r = await runFile('ping', args, 15000);
  const times = [];
  for (const m of r.stdout.matchAll(/(?:time|aeg)[=<]\s*([\d.]+)\s*ms/gi)) {
    times.push(Number(m[1]));
  }
  const avg = times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 100) / 100 : null;
  return {
    host,
    ok: times.length > 0,
    sent: n,
    received: times.length,
    lossPct: Math.round(((n - times.length) / n) * 100),
    minMs: times.length ? Math.min(...times) : null,
    avgMs: avg,
    maxMs: times.length ? Math.max(...times) : null,
    raw: (r.stdout || r.stderr || r.error).trim()
  };
}

async function dnsLookup(host, type = 'ALL') {
  if (!isValidHost(host)) throw new Error('Invalid hostname or IP address');
  const results = {};
  const want = String(type || 'ALL').toUpperCase();
  const safe = async (key, fn) => {
    try { results[key] = await fn(); }
    catch (err) { results[key] = { error: err.code || err.message }; }
  };

  if (net.isIP(host)) {
    await safe('PTR', () => dns.reverse(host));
  } else {
    if (want === 'ALL' || want === 'A') await safe('A', () => dns.resolve4(host, { ttl: true }));
    if (want === 'ALL' || want === 'AAAA') await safe('AAAA', () => dns.resolve6(host, { ttl: true }));
    if (want === 'ALL' || want === 'MX') await safe('MX', () => dns.resolveMx(host));
    if (want === 'ALL' || want === 'TXT') await safe('TXT', () => dns.resolveTxt(host));
    if (want === 'ALL' || want === 'NS') await safe('NS', () => dns.resolveNs(host));
    if (want === 'ALL' || want === 'CNAME') await safe('CNAME', () => dns.resolveCname(host));
  }
  return { host, type: want, results, ts: new Date().toISOString() };
}

function checkTcpPort(host, port, timeoutMs = 1200) {
  return new Promise(resolve => {
    const start = Date.now();
    const sock = new net.Socket();
    let done = false;
    const finish = (open, reason) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve({ port, open, latencyMs: Date.now() - start, reason });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true, 'OPEN'));
    sock.once('timeout', () => finish(false, 'TIMEOUT'));
    sock.once('error', err => finish(false, err.code || 'CLOSED'));
    sock.connect(port, host);
  });
}

async function scanPorts(host, portList) {
  if (!isValidHost(host)) throw new Error('Invalid hostname or IP address');
  const ports = Array.isArray(portList)
    ? [...new Set(portList.map(Number).filter(p => Number.isInteger(p) && p >= 1 && p <= 65535))].slice(0, 64)
    : [22, 53, 80, 443, 445, 3389, 5432, 8080];
  const results = await Promise.all(ports.map(p => checkTcpPort(host, p)));
  return { host, checked: results.length, openCount: results.filter(r => r.open).length, results };
}

async function getDisks() {
  if (process.platform === 'win32') {
    const ps = "Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -ne $null -and ($_.Used + $_.Free) -gt 0 } | ForEach-Object { [pscustomobject]@{ name=$_.Name + ':'; used=[int64]$_.Used; free=[int64]$_.Free; total=([int64]$_.Used + [int64]$_.Free) } } | ConvertTo-Json -Compress";
    const r = await runFile('powershell', ['-NoProfile', '-Command', ps], 6000);
    if (!r.ok || !r.stdout.trim()) return [];
    try {
      const parsed = JSON.parse(r.stdout.trim());
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return arr.map(d => ({
        name: d.name,
        usedBytes: Number(d.used) || 0,
        freeBytes: Number(d.free) || 0,
        totalBytes: Number(d.total) || 1,
        percent: Math.round(((Number(d.used) || 0) / (Number(d.total) || 1)) * 1000) / 10
      }));
    } catch { return []; }
  }
  const r = await runFile('df', ['-kP'], 5000);
  const out = [];
  for (const line of r.stdout.split(/\r?\n/).slice(1)) {
    const p = line.trim().split(/\s+/);
    if (p.length < 6) continue;
    const total = Number(p[1]) * 1024;
    const used = Number(p[2]) * 1024;
    const free = Number(p[3]) * 1024;
    if (!total) continue;
    out.push({ name: p[5], usedBytes: used, freeBytes: free, totalBytes: total, percent: Math.round((used / total) * 1000) / 10 });
  }
  return out;
}

async function getTopProcesses() {
  if (process.platform === 'win32') {
    const ps = "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 Name,Id,@{N='CPU';E={[math]::Round([double]$_.CPU,1)}},@{N='MemMB';E={[math]::Round($_.WorkingSet64/1MB,1)}} | ConvertTo-Json -Compress";
    const r = await runFile('powershell', ['-NoProfile', '-Command', ps], 6000);
    if (!r.ok || !r.stdout.trim()) return [];
    try {
      const parsed = JSON.parse(r.stdout.trim());
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return arr.map(x => ({ name: x.Name, pid: x.Id, cpu: Number(x.CPU) || 0, memMb: Number(x.MemMB) || 0 }));
    } catch { return []; }
  }
  const r = await runFile('ps', ['-eo', 'comm,pid,pcpu,rss', '--sort=-rss'], 5000);
  const list = [];
  for (const line of r.stdout.split(/\r?\n/).slice(1, 13)) {
    const p = line.trim().split(/\s+/);
    if (p.length < 4) continue;
    list.push({ name: p[0], pid: Number(p[1]), cpu: Number(p[2]), memMb: Math.round((Number(p[3]) / 1024) * 10) / 10 });
  }
  return list;
}

function inspectTls(host, port = 443) {
  return new Promise((resolve, reject) => {
    if (!isValidHost(host)) return reject(new Error('Invalid hostname or IP'));
    const p = Math.max(1, Math.min(65535, Number(port) || 443));
    const start = Date.now();
    const sock = tls.connect({
      host,
      port: p,
      servername: net.isIP(host) ? undefined : host,
      rejectUnauthorized: false,
      timeout: 6000
    }, () => {
      try {
        const cert = sock.getPeerCertificate(true) || {};
        const protocol = sock.getProtocol();
        const cipher = sock.getCipher();
        const authorized = sock.authorized;
        const authError = sock.authorizationError || null;
        const validToMs = cert.valid_to ? new Date(cert.valid_to).getTime() : 0;
        const daysLeft = validToMs ? Math.floor((validToMs - Date.now()) / 86400000) : null;
        const san = cert.subjectaltname ? cert.subjectaltname.split(',').map(s => s.trim()) : [];
        const info = {
          host,
          port: p,
          latencyMs: Date.now() - start,
          authorized,
          authError,
          protocol,
          cipher: cipher ? cipher.name : 'unknown',
          subject: cert.subject || {},
          issuer: cert.issuer || {},
          validFrom: cert.valid_from || '',
          validTo: cert.valid_to || '',
          daysLeft,
          expired: daysLeft !== null && daysLeft < 0,
          serialNumber: cert.serialNumber || '',
          fingerprint256: cert.fingerprint256 || '',
          san
        };
        sock.end();
        resolve(info);
      } catch (err) {
        sock.destroy();
        reject(err);
      }
    });
    sock.setTimeout(6000, () => { sock.destroy(); reject(new Error('TLS connection timed out')); });
    sock.on('error', err => reject(err));
  });
}

function inspectHttp(rawUrl) {
  return new Promise((resolve, reject) => {
    let urlObj;
    try {
      const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      urlObj = new URL(normalized);
    } catch { return reject(new Error('Invalid URL')); }
    const mod = urlObj.protocol === 'https:' ? https : http;
    const start = Date.now();
    const req = mod.request(urlObj, { method: 'GET', timeout: 7000, rejectUnauthorized: false, headers: { 'User-Agent': 'ITKit/3.0' } }, res => {
      res.resume();
      const h = res.headers || {};
      const checks = [
        { header: 'strict-transport-security', label: 'HSTS', ok: Boolean(h['strict-transport-security']) },
        { header: 'content-security-policy', label: 'CSP', ok: Boolean(h['content-security-policy']) },
        { header: 'x-frame-options', label: 'X-Frame-Options', ok: Boolean(h['x-frame-options']) },
        { header: 'x-content-type-options', label: 'X-Content-Type-Options', ok: Boolean(h['x-content-type-options']) },
        { header: 'referrer-policy', label: 'Referrer-Policy', ok: Boolean(h['referrer-policy']) },
        { header: 'permissions-policy', label: 'Permissions-Policy', ok: Boolean(h['permissions-policy']) }
      ];
      const score = Math.round((checks.filter(c => c.ok).length / checks.length) * 100);
      resolve({
        url: urlObj.toString(),
        statusCode: res.statusCode,
        statusMessage: res.statusMessage || '',
        latencyMs: Date.now() - start,
        httpVersion: res.httpVersion,
        headers: h,
        securityScore: score,
        securityChecks: checks
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('HTTP request timed out')); });
    req.on('error', err => reject(err));
    req.end();
  });
}

module.exports = {
  getOverview,
  getSockets,
  getArpTable,
  getInterfaces,
  getDisks,
  getTopProcesses,
  pingHost,
  dnsLookup,
  scanPorts,
  inspectTls,
  inspectHttp
};
