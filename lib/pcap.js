'use strict';

/**
 * Pure-JS PCAP / Ethernet / IPv4 / IPv6 / ARP / TCP / UDP / ICMP / DNS / HTTP / TLS
 * binary encoder & decoder. Zero external dependencies.
 * Generated .pcap files open directly in Wireshark / tshark / tcpdump.
 */

const ETH_TYPE_IPV4 = 0x0800;
const ETH_TYPE_ARP = 0x0806;
const ETH_TYPE_IPV6 = 0x86dd;

const PROTO_ICMP = 1;
const PROTO_TCP = 6;
const PROTO_UDP = 17;
const PROTO_ICMPV6 = 58;

function macToBytes(mac) {
  const parts = String(mac || '02:00:00:00:00:01').split(':').map(x => parseInt(x, 16) & 0xff);
  while (parts.length < 6) parts.push(0);
  return Buffer.from(parts.slice(0, 6));
}

function bytesToMac(buf, offset) {
  const out = [];
  for (let i = 0; i < 6; i++) out.push(buf[offset + i].toString(16).padStart(2, '0'));
  return out.join(':');
}

function ip4ToBytes(ip) {
  const parts = String(ip || '127.0.0.1').split('.').map(x => Math.max(0, Math.min(255, parseInt(x, 10) || 0)));
  while (parts.length < 4) parts.push(0);
  return Buffer.from(parts.slice(0, 4));
}

function bytesToIp4(buf, offset) {
  return `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
}

function bytesToIp6(buf, offset) {
  const groups = [];
  for (let i = 0; i < 16; i += 2) {
    groups.push(buf.readUInt16BE(offset + i).toString(16));
  }
  return groups.join(':').replace(/(^|:)0(:0)+(:|$)/, '::');
}

function ipChecksum(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    sum += i + 1 < buf.length ? buf.readUInt16BE(i) : buf[i] << 8;
  }
  while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
  return (~sum) & 0xffff;
}

function encodeDnsQuery(domain, qtype = 1) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(Math.floor(Math.random() * 65535), 0); // ID
  header.writeUInt16BE(0x0100, 2); // Standard query, recursion desired
  header.writeUInt16BE(1, 4); // QDCOUNT
  const labels = String(domain || 'example.com').split('.').filter(Boolean);
  const qParts = labels.map(l => {
    const b = Buffer.from(l, 'ascii');
    return Buffer.concat([Buffer.from([b.length]), b]);
  });
  qParts.push(Buffer.from([0]));
  const tail = Buffer.alloc(4);
  tail.writeUInt16BE(qtype, 0);
  tail.writeUInt16BE(1, 2); // IN
  return Buffer.concat([header, ...qParts, tail]);
}

function encodeDnsResponse(domain, ip, qtype = 1) {
  const query = encodeDnsQuery(domain, qtype);
  query.writeUInt16BE(0x8180, 2); // Response, no error
  query.writeUInt16BE(1, 6); // ANCOUNT
  const answer = Buffer.alloc(16);
  answer.writeUInt16BE(0xc00c, 0); // pointer to name
  answer.writeUInt16BE(1, 2); // A
  answer.writeUInt16BE(1, 4); // IN
  answer.writeUInt32BE(300, 6); // TTL
  answer.writeUInt16BE(4, 10); // RDLENGTH
  ip4ToBytes(ip).copy(answer, 12);
  return Buffer.concat([query, answer]);
}

function decodeDnsName(buf, startOffset, dnsStart) {
  const labels = [];
  let offset = startOffset;
  let jumped = false;
  let nextOffset = offset;
  let guard = 0;
  while (offset < buf.length && guard++ < 64) {
    const len = buf[offset];
    if (len === 0) {
      if (!jumped) nextOffset = offset + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (offset + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[offset + 1];
      if (!jumped) nextOffset = offset + 2;
      offset = dnsStart + ptr;
      jumped = true;
      continue;
    }
    if (offset + 1 + len > buf.length) break;
    labels.push(buf.toString('ascii', offset + 1, offset + 1 + len));
    offset += 1 + len;
    if (!jumped) nextOffset = offset;
  }
  return { name: labels.join('.'), nextOffset };
}

function buildEthernetFrame({
  srcMac = '02:a1:b2:c3:d4:01',
  dstMac = '02:e5:f6:a7:b8:02',
  etherType = ETH_TYPE_IPV4,
  payload = Buffer.alloc(0)
}) {
  const hdr = Buffer.alloc(14);
  macToBytes(dstMac).copy(hdr, 0);
  macToBytes(srcMac).copy(hdr, 6);
  hdr.writeUInt16BE(etherType, 12);
  return Buffer.concat([hdr, payload]);
}

function buildArpFrame({
  op = 1,
  srcMac = '02:a1:b2:c3:d4:01',
  srcIp = '10.0.10.20',
  dstMac = 'ff:ff:ff:ff:ff:ff',
  dstIp = '10.0.10.1'
}) {
  const arp = Buffer.alloc(28);
  arp.writeUInt16BE(1, 0); // Ethernet
  arp.writeUInt16BE(0x0800, 2); // IPv4
  arp[4] = 6; arp[5] = 4;
  arp.writeUInt16BE(op, 6); // 1=req, 2=reply
  macToBytes(srcMac).copy(arp, 8);
  ip4ToBytes(srcIp).copy(arp, 14);
  macToBytes(op === 1 ? '00:00:00:00:00:00' : dstMac).copy(arp, 18);
  ip4ToBytes(dstIp).copy(arp, 24);
  return buildEthernetFrame({ srcMac, dstMac, etherType: ETH_TYPE_ARP, payload: arp });
}

function buildIpv4Packet({ srcIp, dstIp, protocol, ttl = 64, payload = Buffer.alloc(0), id = 0x1000 }) {
  const hdr = Buffer.alloc(20);
  hdr[0] = 0x45; // v4, IHL=5
  hdr[1] = 0x00;
  hdr.writeUInt16BE(20 + payload.length, 2);
  hdr.writeUInt16BE(id & 0xffff, 4);
  hdr.writeUInt16BE(0x4000, 6); // DF
  hdr[8] = ttl;
  hdr[9] = protocol;
  ip4ToBytes(srcIp).copy(hdr, 12);
  ip4ToBytes(dstIp).copy(hdr, 16);
  hdr.writeUInt16BE(ipChecksum(hdr), 10);
  return Buffer.concat([hdr, payload]);
}

function buildTcpSegment({ srcPort, dstPort, seq = 1000, ack = 0, flags = 0x18, window = 64240, payload = Buffer.alloc(0) }) {
  const hdr = Buffer.alloc(20);
  hdr.writeUInt16BE(srcPort & 0xffff, 0);
  hdr.writeUInt16BE(dstPort & 0xffff, 2);
  hdr.writeUInt32BE(seq >>> 0, 4);
  hdr.writeUInt32BE(ack >>> 0, 8);
  hdr[12] = 0x50; // data offset 5 (20 bytes)
  hdr[13] = flags & 0xff;
  hdr.writeUInt16BE(window & 0xffff, 14);
  hdr.writeUInt16BE(0, 16); // checksum placeholder
  hdr.writeUInt16BE(0, 18);
  return Buffer.concat([hdr, payload]);
}

function buildUdpDatagram({ srcPort, dstPort, payload = Buffer.alloc(0) }) {
  const hdr = Buffer.alloc(8);
  hdr.writeUInt16BE(srcPort & 0xffff, 0);
  hdr.writeUInt16BE(dstPort & 0xffff, 2);
  hdr.writeUInt16BE(8 + payload.length, 4);
  hdr.writeUInt16BE(0, 6);
  return Buffer.concat([hdr, payload]);
}

function buildIcmpPacket({ type = 8, code = 0, id = 1, seq = 1, payload = Buffer.from('itkit-ping-probe') }) {
  const hdr = Buffer.alloc(8);
  hdr[0] = type;
  hdr[1] = code;
  hdr.writeUInt16BE(id & 0xffff, 4);
  hdr.writeUInt16BE(seq & 0xffff, 6);
  const full = Buffer.concat([hdr, payload]);
  full.writeUInt16BE(ipChecksum(full), 2);
  return full;
}

function tcpFlagNames(flags) {
  const list = [];
  if (flags & 0x02) list.push('SYN');
  if (flags & 0x10) list.push('ACK');
  if (flags & 0x01) list.push('FIN');
  if (flags & 0x04) list.push('RST');
  if (flags & 0x08) list.push('PSH');
  if (flags & 0x20) list.push('URG');
  return list;
}

function decodeEthernetFrame(rawBuf, meta = {}) {
  const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf);
  const layers = [];
  let src = '';
  let dst = '';
  let srcPort = null;
  let dstPort = null;
  let protocol = 'ETH';
  let info = '';
  let flags = [];
  let payloadText = '';
  const alerts = [];

  layers.push({
    name: `Frame (${buf.length} bytes on wire)`,
    fields: [
      ['Length', `${buf.length} bytes`],
      ['Capture Source', meta.source || 'pcap'],
      ['Timestamp', meta.ts || new Date().toISOString()]
    ]
  });

  if (buf.length < 14) {
    return {
      src: 'unknown', dst: 'unknown', srcPort: null, dstPort: null,
      protocol: 'ETH', length: buf.length, info: 'Truncated frame',
      flags, layers, payloadText, alerts, hex: buf.toString('hex')
    };
  }

  const dstMac = bytesToMac(buf, 0);
  const srcMac = bytesToMac(buf, 6);
  const etherType = buf.readUInt16BE(12);
  const etName = etherType === ETH_TYPE_IPV4 ? 'IPv4 (0x0800)'
    : etherType === ETH_TYPE_ARP ? 'ARP (0x0806)'
    : etherType === ETH_TYPE_IPV6 ? 'IPv6 (0x86dd)'
    : `0x${etherType.toString(16).padStart(4, '0')}`;

  layers.push({
    name: `Ethernet II, Src: ${srcMac}, Dst: ${dstMac}`,
    fields: [
      ['Destination', dstMac],
      ['Source', srcMac],
      ['Type', etName]
    ]
  });

  let offset = 14;

  if (etherType === ETH_TYPE_ARP && buf.length >= offset + 28) {
    protocol = 'ARP';
    const op = buf.readUInt16BE(offset + 6);
    const sMac = bytesToMac(buf, offset + 8);
    const sIp = bytesToIp4(buf, offset + 14);
    const dMac = bytesToMac(buf, offset + 18);
    const dIp = bytesToIp4(buf, offset + 24);
    src = sIp; dst = dIp;
    info = op === 1 ? `Who has ${dIp}? Tell ${sIp}` : `${sIp} is at ${sMac}`;
    if (op === 2 && sIp === dIp) alerts.push('GARP');
    layers.push({
      name: `Address Resolution Protocol (${op === 1 ? 'request' : 'reply'})`,
      fields: [
        ['Opcode', op === 1 ? 'request (1)' : `reply (${op})`],
        ['Sender MAC', sMac],
        ['Sender IP', sIp],
        ['Target MAC', dMac],
        ['Target IP', dIp]
      ]
    });
  } else if ((etherType === ETH_TYPE_IPV4 && buf.length >= offset + 20) || (etherType === ETH_TYPE_IPV6 && buf.length >= offset + 40)) {
    let l4Proto = 0;
    let l4Offset = 0;
    let l4End = buf.length;

    if (etherType === ETH_TYPE_IPV4) {
      const ihl = (buf[offset] & 0x0f) * 4;
      const totalLen = buf.readUInt16BE(offset + 2);
      const ttl = buf[offset + 8];
      l4Proto = buf[offset + 9];
      src = bytesToIp4(buf, offset + 12);
      dst = bytesToIp4(buf, offset + 16);
      l4Offset = offset + ihl;
      l4End = Math.min(buf.length, offset + totalLen);
      layers.push({
        name: `Internet Protocol Version 4, Src: ${src}, Dst: ${dst}`,
        fields: [
          ['Header Length', `${ihl} bytes`],
          ['Total Length', `${totalLen} bytes`],
          ['TTL', String(ttl)],
          ['Protocol', l4Proto === PROTO_TCP ? 'TCP (6)' : l4Proto === PROTO_UDP ? 'UDP (17)' : l4Proto === PROTO_ICMP ? 'ICMP (1)' : String(l4Proto)],
          ['Source Address', src],
          ['Destination Address', dst]
        ]
      });
    } else {
      const payloadLen = buf.readUInt16BE(offset + 4);
      l4Proto = buf[offset + 6];
      const hopLimit = buf[offset + 7];
      src = bytesToIp6(buf, offset + 8);
      dst = bytesToIp6(buf, offset + 24);
      l4Offset = offset + 40;
      l4End = Math.min(buf.length, l4Offset + payloadLen);
      layers.push({
        name: `Internet Protocol Version 6, Src: ${src}, Dst: ${dst}`,
        fields: [
          ['Payload Length', `${payloadLen} bytes`],
          ['Next Header', String(l4Proto)],
          ['Hop Limit', String(hopLimit)],
          ['Source Address', src],
          ['Destination Address', dst]
        ]
      });
    }

    if (l4Proto === PROTO_TCP && buf.length >= l4Offset + 20) {
      protocol = 'TCP';
      srcPort = buf.readUInt16BE(l4Offset);
      dstPort = buf.readUInt16BE(l4Offset + 2);
      const seq = buf.readUInt32BE(l4Offset + 4);
      const ack = buf.readUInt32BE(l4Offset + 8);
      const dataOff = ((buf[l4Offset + 12] >> 4) & 0x0f) * 4;
      const flagByte = buf[l4Offset + 13];
      const win = buf.readUInt16BE(l4Offset + 14);
      flags = tcpFlagNames(flagByte);
      const payStart = l4Offset + dataOff;
      const payload = buf.subarray(payStart, Math.max(payStart, l4End));
      payloadText = payload.toString('utf8').replace(/[^\x20-\x7e\r\n\t]/g, '.');

      layers.push({
        name: `Transmission Control Protocol, Src Port: ${srcPort}, Dst Port: ${dstPort}, Seq: ${seq}, Len: ${payload.length}`,
        fields: [
          ['Source Port', String(srcPort)],
          ['Destination Port', String(dstPort)],
          ['Sequence Number', String(seq)],
          ['Acknowledgment Number', String(ack)],
          ['Flags', `0x${flagByte.toString(16).padStart(2, '0')} [${flags.join(', ')}]`],
          ['Window Size', String(win)],
          ['Payload Length', `${payload.length} bytes`]
        ]
      });

      info = `${srcPort} → ${dstPort} [${flags.join(', ')}] Seq=${seq} Ack=${ack} Win=${win} Len=${payload.length}`;
      if (flags.includes('RST')) alerts.push('RST');
      if ([4444, 1337, 31337, 5555, 6667].includes(srcPort) || [4444, 1337, 31337, 5555, 6667].includes(dstPort)) {
        alerts.push('SUS-PORT');
      }

      if (payload.length > 0) {
        const ascii = payload.toString('ascii');
        if (/^(GET|POST|PUT|DELETE|HEAD|OPTIONS|HTTP\/1\.)/.test(ascii)) {
          protocol = 'HTTP';
          const firstLine = ascii.split(/\r?\n/)[0].slice(0, 100);
          info = firstLine;
          layers.push({
            name: 'Hypertext Transfer Protocol',
            fields: ascii.split(/\r?\n/).slice(0, 8).filter(Boolean).map((line, idx) => {
              const sep = line.indexOf(':');
              return sep > 0 && idx > 0 ? [line.slice(0, sep), line.slice(sep + 1).trim()] : [`Line ${idx + 1}`, line];
            })
          });
          if (/authorization:\s*basic/i.test(ascii) || /(password|passwd|secret)=/i.test(ascii)) {
            alerts.push('CLEARTEXT-AUTH');
          }
        } else if (srcPort === 443 || dstPort === 443 || (payload[0] === 0x16 && payload[1] === 0x03)) {
          protocol = 'TLS';
          const ct = payload[0];
          const ctName = ct === 0x16 ? 'Handshake' : ct === 0x17 ? 'Application Data' : ct === 0x15 ? 'Alert' : `Record(0x${ct.toString(16)})`;
          info = `TLSv1.3 ${ctName} (${srcPort} → ${dstPort}, Len=${payload.length})`;
          layers.push({
            name: `Transport Layer Security (${ctName})`,
            fields: [
              ['Content Type', ctName],
              ['Version', `0x${payload.readUInt16BE(1).toString(16)}`],
              ['Length', `${payload.length} bytes`]
            ]
          });
        } else if (srcPort === 22 || dstPort === 22 || ascii.startsWith('SSH-')) {
          protocol = 'SSH';
          info = ascii.startsWith('SSH-') ? ascii.trim().slice(0, 80) : `SSHv2 Encrypted packet (${srcPort} → ${dstPort}, Len=${payload.length})`;
          layers.push({
            name: 'SSH Protocol',
            fields: [['Banner / Info', info]]
          });
        } else if (srcPort === 445 || dstPort === 445) {
          protocol = 'SMB2';
          info = `SMB2 Session/Tree (${srcPort} → ${dstPort}, Len=${payload.length})`;
        } else if (srcPort === 3389 || dstPort === 3389) {
          protocol = 'RDP';
          info = `RDP Frame (${srcPort} → ${dstPort}, Len=${payload.length})`;
        } else if (srcPort === 5432 || dstPort === 5432) {
          protocol = 'PGSQL';
          info = `PostgreSQL (${srcPort} → ${dstPort}, Len=${payload.length})`;
        }
      }
    } else if (l4Proto === PROTO_UDP && buf.length >= l4Offset + 8) {
      protocol = 'UDP';
      srcPort = buf.readUInt16BE(l4Offset);
      dstPort = buf.readUInt16BE(l4Offset + 2);
      const udpLen = buf.readUInt16BE(l4Offset + 4);
      const payload = buf.subarray(l4Offset + 8, Math.max(l4Offset + 8, l4End));
      payloadText = payload.toString('utf8').replace(/[^\x20-\x7e\r\n\t]/g, '.');
      info = `${srcPort} → ${dstPort} Len=${payload.length}`;
      layers.push({
        name: `User Datagram Protocol, Src Port: ${srcPort}, Dst Port: ${dstPort}`,
        fields: [
          ['Source Port', String(srcPort)],
          ['Destination Port', String(dstPort)],
          ['Length', String(udpLen)],
          ['Payload Length', `${payload.length} bytes`]
        ]
      });

      if ((srcPort === 53 || dstPort === 53) && payload.length >= 12) {
        protocol = 'DNS';
        const txId = payload.readUInt16BE(0);
        const dnsFlags = payload.readUInt16BE(2);
        const isResp = (dnsFlags & 0x8000) !== 0;
        const qdCount = payload.readUInt16BE(4);
        let qName = '';
        let qType = 1;
        if (qdCount > 0) {
          const decoded = decodeDnsName(payload, 12, 0);
          qName = decoded.name;
          if (decoded.nextOffset + 2 <= payload.length) qType = payload.readUInt16BE(decoded.nextOffset);
        }
        const qtName = { 1: 'A', 2: 'NS', 5: 'CNAME', 15: 'MX', 16: 'TXT', 28: 'AAAA', 12: 'PTR' }[qType] || `TYPE${qType}`;
        info = `Standard query${isResp ? ' response' : ''} 0x${txId.toString(16).padStart(4, '0')} ${qtName} ${qName}`;
        layers.push({
          name: `Domain Name System (${isResp ? 'response' : 'query'})`,
          fields: [
            ['Transaction ID', `0x${txId.toString(16).padStart(4, '0')}`],
            ['Flags', isResp ? 'Response' : 'Query'],
            ['Query Name', qName || '(root)'],
            ['Type', qtName]
          ]
        });
      } else if (srcPort === 123 || dstPort === 123) {
        protocol = 'NTP';
        info = `NTPv4 Client/Server (${srcPort} → ${dstPort})`;
      } else if (srcPort === 443 || dstPort === 443) {
        protocol = 'QUIC';
        info = `QUIC / HTTP3 Datagram (${srcPort} → ${dstPort}, Len=${payload.length})`;
      }
    } else if ((l4Proto === PROTO_ICMP || l4Proto === PROTO_ICMPV6) && buf.length >= l4Offset + 4) {
      protocol = l4Proto === PROTO_ICMP ? 'ICMP' : 'ICMPv6';
      const type = buf[l4Offset];
      const code = buf[l4Offset + 1];
      const id = buf.length >= l4Offset + 6 ? buf.readUInt16BE(l4Offset + 4) : 0;
      const seq = buf.length >= l4Offset + 8 ? buf.readUInt16BE(l4Offset + 6) : 0;
      const typeName = type === 8 ? 'Echo (ping) request' : type === 0 ? 'Echo (ping) reply' : type === 3 ? 'Destination unreachable' : `Type ${type}`;
      info = `${typeName} id=0x${id.toString(16).padStart(4, '0')}, seq=${seq}`;
      layers.push({
        name: `Internet Control Message Protocol (${typeName})`,
        fields: [
          ['Type', `${type} (${typeName})`],
          ['Code', String(code)],
          ['Identifier', `0x${id.toString(16).padStart(4, '0')}`],
          ['Sequence', String(seq)]
        ]
      });
    }
  }

  return {
    src,
    dst,
    srcPort,
    dstPort,
    protocol,
    length: buf.length,
    info,
    flags,
    layers,
    payloadText,
    alerts,
    hex: buf.toString('hex')
  };
}

function parsePcapBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) {
    throw new Error('Invalid PCAP file: smaller than 24-byte global header');
  }
  const magic = buf.readUInt32LE(0);
  let le = true;
  let nano = false;
  if (magic === 0xa1b2c3d4) { le = true; nano = false; }
  else if (magic === 0xd4c3b2a1) { le = false; nano = false; }
  else if (magic === 0xa1b23c4d) { le = true; nano = true; }
  else if (magic === 0x4d3cb2a1) { le = false; nano = true; }
  else {
    throw new Error(`Unsupported file signature 0x${magic.toString(16)} (expected classic .pcap)`);
  }

  const readU32 = off => le ? buf.readUInt32LE(off) : buf.readUInt32BE(off);
  const linkType = readU32(20);
  const packets = [];
  let offset = 24;
  let idx = 1;

  while (offset + 16 <= buf.length && packets.length < 5000) {
    const tsSec = readU32(offset);
    const tsFrac = readU32(offset + 4);
    const inclLen = readU32(offset + 8);
    offset += 16;
    if (offset + inclLen > buf.length) break;
    const raw = buf.subarray(offset, offset + inclLen);
    offset += inclLen;

    const ms = nano ? Math.floor(tsFrac / 1e6) : Math.floor(tsFrac / 1e3);
    const ts = new Date(tsSec * 1000 + ms).toISOString();
    const decoded = linkType === 1
      ? decodeEthernetFrame(raw, { source: 'pcap-file', ts })
      : {
          src: 'raw', dst: 'raw', srcPort: null, dstPort: null,
          protocol: 'RAW', length: raw.length, info: `LinkType ${linkType} frame`,
          flags: [], layers: [{ name: `Raw Packet (LinkType ${linkType})`, fields: [['Length', `${raw.length} bytes`]] }],
          payloadText: raw.toString('utf8').replace(/[^\x20-\x7e\r\n\t]/g, '.'),
          alerts: [], hex: raw.toString('hex')
        };

    packets.push({ id: idx++, ts, relTime: 0, source: 'pcap-file', ...decoded });
  }

  if (packets.length) {
    const t0 = new Date(packets[0].ts).getTime();
    packets.forEach(p => { p.relTime = Math.max(0, (new Date(p.ts).getTime() - t0) / 1000); });
  }
  return packets;
}

function buildPcapBuffer(packets) {
  const globalHdr = Buffer.alloc(24);
  globalHdr.writeUInt32LE(0xa1b2c3d4, 0); // magic
  globalHdr.writeUInt16LE(2, 4); // version major
  globalHdr.writeUInt16LE(4, 6); // version minor
  globalHdr.writeInt32LE(0, 8); // thiszone
  globalHdr.writeUInt32LE(0, 12); // sigfigs
  globalHdr.writeUInt32LE(65535, 16); // snaplen
  globalHdr.writeUInt32LE(1, 20); // LINKTYPE_ETHERNET

  const chunks = [globalHdr];
  for (const p of packets) {
    const raw = Buffer.from(p.hex || '', 'hex');
    if (!raw.length) continue;
    const msTotal = p.ts ? new Date(p.ts).getTime() : Date.now();
    const sec = Math.floor(msTotal / 1000);
    const usec = (msTotal % 1000) * 1000;
    const recHdr = Buffer.alloc(16);
    recHdr.writeUInt32LE(sec >>> 0, 0);
    recHdr.writeUInt32LE(usec >>> 0, 4);
    recHdr.writeUInt32LE(raw.length, 8);
    recHdr.writeUInt32LE(raw.length, 12);
    chunks.push(recHdr, raw);
  }
  return Buffer.concat(chunks);
}

module.exports = {
  ETH_TYPE_IPV4,
  ETH_TYPE_ARP,
  ETH_TYPE_IPV6,
  PROTO_ICMP,
  PROTO_TCP,
  PROTO_UDP,
  encodeDnsQuery,
  encodeDnsResponse,
  buildEthernetFrame,
  buildArpFrame,
  buildIpv4Packet,
  buildTcpSegment,
  buildUdpDatagram,
  buildIcmpPacket,
  decodeEthernetFrame,
  parsePcapBuffer,
  buildPcapBuffer
};
