'use strict';

const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const pcap = require('./pcap');
const sys = require('./system');

const MAX_PACKETS = 1500;

class PacketCaptureManager {
  constructor() {
    this.clients = new Set();
    this.packets = [];
    this.nextId = 1;
    this.running = false;
    this.mode = 'stopped';
    this.backend = 'none';
    this.startTime = 0;
    this.timer = null;
    this.proc = null;
    this.seenSocketKeys = new Set();
    this.seqCounter = 1000;
    this.tsharkBin = this.detectTshark();
  }

  detectTshark() {
    const candidates = process.platform === 'win32'
      ? ['tshark', 'C:\\Program Files\\Wireshark\\tshark.exe', 'C:\\Program Files (x86)\\Wireshark\\tshark.exe']
      : ['tshark', '/usr/bin/tshark', '/usr/local/bin/tshark'];
    for (const c of candidates) {
      if (c.includes('\\') || c.includes('/')) {
        if (fs.existsSync(c)) return c;
        continue;
      }
      try {
        const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [c], {
          encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2500
        }).trim();
        if (out) return out.split(/\r?\n/)[0].trim();
      } catch {}
    }
    return null;
  }

  listInterfaces() {
    const list = [];
    if (this.tsharkBin) {
      try {
        const out = execFileSync(this.tsharkBin, ['-D'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
        for (const line of out.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
          list.push({ id: line.split('.')[0].trim(), label: line });
        }
      } catch {}
    }
    return list;
  }

  getStatus() {
    return {
      running: this.running,
      mode: this.mode,
      backend: this.backend,
      packetCount: this.packets.length,
      tsharkAvailable: Boolean(this.tsharkBin),
      tsharkPath: this.tsharkBin,
      interfaces: this.listInterfaces()
    };
  }

  addClient(res) {
    this.clients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'status', ...this.getStatus() })}\n\n`);
    res.on('close', () => this.clients.delete(res));
  }

  broadcast(payload) {
    const msg = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.clients) {
      try { res.write(msg); } catch { this.clients.delete(res); }
    }
  }

  pushPacket(pkt) {
    const now = Date.now();
    if (!this.startTime) this.startTime = now;
    const record = {
      id: this.nextId++,
      ts: pkt.ts || new Date(now).toISOString(),
      relTime: Math.round(((now - this.startTime) / 1000) * 10000) / 10000,
      source: pkt.source || this.mode,
      ...pkt
    };
    this.packets.push(record);
    if (this.packets.length > MAX_PACKETS) {
      this.packets.splice(0, this.packets.length - MAX_PACKETS);
    }
    this.broadcast({ type: 'packet', packet: record });
    return record;
  }

  clear() {
    this.packets = [];
    this.nextId = 1;
    this.startTime = Date.now();
    this.seenSocketKeys.clear();
    this.broadcast({ type: 'clear' });
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.proc) {
      try { this.proc.kill(); } catch {}
      this.proc = null;
    }
    this.running = false;
    this.mode = 'stopped';
    this.backend = 'none';
    this.broadcast({ type: 'status', ...this.getStatus() });
  }

  start({ mode = 'sockets', iface = '1', filter = '' } = {}) {
    this.stop();
    this.startTime = Date.now();
    this.seenSocketKeys.clear();

    if (mode === 'tshark' && this.tsharkBin) {
      return this.startTshark(iface, filter);
    }
    if (mode === 'sim') {
      return this.startSimulator();
    }
    return this.startSocketMonitor();
  }

  startSocketMonitor() {
    this.running = true;
    this.mode = 'sockets';
    this.backend = 'Zero-Dep Live Sockets & ARP';
    this.broadcast({ type: 'status', ...this.getStatus() });

    const poll = async () => {
      try {
        const sockets = await sys.getSockets();
        const batch = [];
        for (const s of sockets) {
          if (s.state === 'LISTENING' || s.state === 'LISTEN') continue;
          const srcIp = s.localAddr === '0.0.0.0' || s.localAddr === '::' ? '127.0.0.1' : s.localAddr;
          const dstIp = s.remoteAddr === '0.0.0.0' || s.remoteAddr === '::' || s.remoteAddr === '*' ? '127.0.0.1' : s.remoteAddr;
          const isV4 = /^\d+\.\d+\.\d+\.\d+$/.test(srcIp) && /^\d+\.\d+\.\d+\.\d+$/.test(dstIp);
          if (!isV4) continue;

          const key = `${s.proto}|${srcIp}:${s.localPort}|${dstIp}:${s.remotePort}|${s.state}|${s.pid}`;
          if (this.seenSocketKeys.has(key)) continue;
          this.seenSocketKeys.add(key);
          batch.push({ s, srcIp, dstIp });
          if (batch.length >= 12) break;
        }

        for (const { s, srcIp, dstIp } of batch) {
          const isTcp = s.proto === 'TCP';
          const flagsByte = s.state === 'SYN_SENT' ? 0x02 : s.state === 'CLOSE_WAIT' || s.state === 'FIN_WAIT_2' ? 0x11 : s.state === 'TIME_WAIT' ? 0x14 : 0x18;
          const payloadNote = `FLOW ${s.state} PID=${s.pid} ${srcIp}:${s.localPort} -> ${dstIp}:${s.remotePort}`;
          const l4 = isTcp
            ? pcap.buildTcpSegment({ srcPort: s.localPort, dstPort: s.remotePort, seq: this.seqCounter += 64, ack: 1, flags: flagsByte, payload: Buffer.from(payloadNote) })
            : pcap.buildUdpDatagram({ srcPort: s.localPort, dstPort: s.remotePort, payload: Buffer.from(payloadNote) });
          const ip = pcap.buildIpv4Packet({ srcIp, dstIp, protocol: isTcp ? pcap.PROTO_TCP : pcap.PROTO_UDP, payload: l4, id: this.nextId });
          const frame = pcap.buildEthernetFrame({ payload: ip });
          const decoded = pcap.decodeEthernetFrame(frame, { source: 'live-socket' });
          decoded.info = `[PID ${s.pid} · ${s.state}] ${decoded.info}`;
          this.pushPacket(decoded);
        }
        if (this.seenSocketKeys.size > 4000) this.seenSocketKeys.clear();
      } catch {}
    };

    poll();
    this.timer = setInterval(poll, 1600);
    return this.getStatus();
  }

  startTshark(iface, filter) {
    this.running = true;
    this.mode = 'tshark';
    this.backend = `tshark (${iface})`;
    const args = ['-l', '-i', String(iface || '1'), '-T', 'fields', '-E', 'separator=\t',
      '-e', 'frame.time_epoch', '-e', 'ip.src', '-e', 'ip.dst', '-e', 'tcp.srcport', '-e', 'tcp.dstport',
      '-e', 'udp.srcport', '-e', 'udp.dstport', '-e', '_ws.col.Protocol', '-e', 'frame.len', '-e', '_ws.col.Info'
    ];
    if (filter && /^[a-zA-Z0-9\s.=<>!&|():/"'-]+$/.test(filter)) args.push('-Y', filter);

    try {
      this.proc = spawn(this.tsharkBin, args, { windowsHide: true });
    } catch (err) {
      this.running = false;
      this.mode = 'stopped';
      this.broadcast({ type: 'error', error: err.message });
      return this.getStatus();
    }

    let buf = '';
    this.proc.stdout.on('data', chunk => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const [epoch, src, dst, tsp, tdp, usp, udp, proto, len, info] = line.split('\t');
        const srcPort = Number(tsp || usp) || null;
        const dstPort = Number(tdp || udp) || null;
        this.pushPacket({
          ts: epoch ? new Date(Number(epoch) * 1000).toISOString() : new Date().toISOString(),
          source: 'tshark',
          src: src || 'local',
          dst: dst || 'remote',
          srcPort,
          dstPort,
          protocol: proto || 'OTHER',
          length: Number(len) || 64,
          info: info || '',
          flags: [],
          alerts: /retransmission|malformed|rst/i.test(info || '') ? ['ANOMALY'] : [],
          layers: [{ name: `tshark live (${proto || 'FRAME'})`, fields: [['Source', src || 'n/a'], ['Destination', dst || 'n/a'], ['Info', info || '']] }],
          payloadText: info || '',
          hex: Buffer.from(line).toString('hex')
        });
      }
    });

    this.proc.stderr.on('data', errChunk => {
      const msg = errChunk.toString('utf8').trim();
      if (/permission|denied|npcap|not found/i.test(msg)) {
        this.broadcast({ type: 'error', error: msg });
      }
    });

    this.proc.on('close', () => {
      if (this.mode === 'tshark') {
        this.running = false;
        this.mode = 'stopped';
        this.proc = null;
        this.broadcast({ type: 'status', ...this.getStatus() });
      }
    });

    this.broadcast({ type: 'status', ...this.getStatus() });
    return this.getStatus();
  }

  startSimulator() {
    this.running = true;
    this.mode = 'sim';
    this.backend = 'Simulated Lab Traffic (DEMO)';
    this.broadcast({ type: 'status', ...this.getStatus() });

    const emitSample = () => {
      const pick = Math.random();
      const sPort = 49152 + Math.floor(Math.random() * 14000);
      let frame;

      if (pick < 0.22) {
        const domains = ['api.github.com', 'ollama.local', 'cloudflare-dns.com', 'update.microsoft.com', 'registry.npmjs.org'];
        const d = domains[Math.floor(Math.random() * domains.length)];
        const isResp = Math.random() > 0.5;
        const dnsPayload = isResp ? pcap.encodeDnsResponse(d, '140.82.121.6') : pcap.encodeDnsQuery(d, 1);
        const l4 = pcap.buildUdpDatagram({ srcPort: isResp ? 53 : sPort, dstPort: isResp ? sPort : 53, payload: dnsPayload });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: isResp ? '1.1.1.1' : '10.0.10.20', dstIp: isResp ? '10.0.10.20' : '1.1.1.1', protocol: pcap.PROTO_UDP, payload: l4 }) });
      } else if (pick < 0.42) {
        const httpReq = `GET /api/v1/health HTTP/1.1\r\nHost: srv-01.internal\r\nUser-Agent: ITKit-Probe/3.0\r\nAccept: application/json\r\n\r\n`;
        const l4 = pcap.buildTcpSegment({ srcPort: sPort, dstPort: 80, seq: this.seqCounter += 120, ack: 441, flags: 0x18, payload: Buffer.from(httpReq) });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: '10.0.10.20', dstIp: '10.0.10.50', protocol: pcap.PROTO_TCP, payload: l4 }) });
      } else if (pick < 0.62) {
        const tlsRec = Buffer.concat([Buffer.from([0x17, 0x03, 0x03, 0x00, 0x20]), Buffer.alloc(32, 0xab)]);
        const l4 = pcap.buildTcpSegment({ srcPort: sPort, dstPort: 443, seq: this.seqCounter += 240, ack: 882, flags: 0x18, payload: tlsRec });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: '10.0.10.20', dstIp: '140.82.121.4', protocol: pcap.PROTO_TCP, payload: l4 }) });
      } else if (pick < 0.74) {
        const op = Math.random() > 0.5 ? 1 : 2;
        frame = pcap.buildArpFrame({ op, srcMac: '02:a1:b2:c3:d4:01', srcIp: op === 1 ? '10.0.10.20' : '10.0.10.1', dstMac: op === 1 ? 'ff:ff:ff:ff:ff:ff' : '02:a1:b2:c3:d4:01', dstIp: op === 1 ? '10.0.10.1' : '10.0.10.20' });
      } else if (pick < 0.84) {
        const isReq = Math.random() > 0.5;
        const icmp = pcap.buildIcmpPacket({ type: isReq ? 8 : 0, id: 0x04d2, seq: this.nextId });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: isReq ? '10.0.10.20' : '10.0.10.1', dstIp: isReq ? '10.0.10.1' : '10.0.10.20', protocol: pcap.PROTO_ICMP, payload: icmp }) });
      } else if (pick < 0.93) {
        const ssh = Buffer.from('SSH-2.0-OpenSSH_9.6p1 Ubuntu\r\n');
        const l4 = pcap.buildTcpSegment({ srcPort: sPort, dstPort: 22, seq: this.seqCounter += 64, ack: 1, flags: 0x18, payload: ssh });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: '10.0.10.20', dstIp: '10.0.10.10', protocol: pcap.PROTO_TCP, payload: l4 }) });
      } else {
        // TCP RST or unusual port alert for demo inspection
        const isRst = Math.random() > 0.4;
        const l4 = pcap.buildTcpSegment({
          srcPort: isRst ? 443 : sPort,
          dstPort: isRst ? sPort : 4444,
          seq: this.seqCounter += 1,
          ack: 0,
          flags: isRst ? 0x04 : 0x02
        });
        frame = pcap.buildEthernetFrame({ payload: pcap.buildIpv4Packet({ srcIp: isRst ? '198.51.100.77' : '10.0.10.20', dstIp: isRst ? '10.0.10.20' : '203.0.113.42', protocol: pcap.PROTO_TCP, payload: l4 }) });
      }

      const decoded = pcap.decodeEthernetFrame(frame, { source: 'simulated-lab' });
      this.pushPacket(decoded);
    };

    // Burst initial frames so UI feels alive right away
    for (let i = 0; i < 6; i++) emitSample();
    this.timer = setInterval(emitSample, 650);
    return this.getStatus();
  }

  importPcap(buffer) {
    this.stop();
    const parsed = pcap.parsePcapBuffer(buffer);
    this.packets = parsed;
    this.nextId = parsed.length + 1;
    this.broadcast({ type: 'bulk', packets: parsed });
    return { count: parsed.length };
  }

  exportPcap() {
    return pcap.buildPcapBuffer(this.packets);
  }
}

module.exports = { PacketCaptureManager };
