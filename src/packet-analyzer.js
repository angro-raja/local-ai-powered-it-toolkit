'use strict';

window.ITKIT_PA = (() => {
  const PROTO_COLORS = {
    HTTP: '#22c55e', DNS: '#38bdf8', TLS: '#a855f7', QUIC: '#8b5cf6',
    TCP: '#94a3b8', UDP: '#06b6d4', ARP: '#fbbf24', ICMP: '#f472b6',
    ICMPv6: '#f472b6', SSH: '#818cf8', SMB2: '#fb923c', ALERT: '#f43f5e'
  };

  let allPackets = [];
  let filteredPackets = [];
  let selectedId = null;
  let autoScroll = true;
  let eventSource = null;
  let status = { running: false, mode: 'stopped', backend: 'none', tsharkAvailable: false, interfaces: [] };
  let ppsHistory = new Array(36).fill(0);
  let lastTickCount = 0;
  let lastTickBytes = 0;
  let lastBps = 0;
  let lastPps = 0;
  let totalBytes = 0;

  const $ = id => document.getElementById(id);

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtBytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  // Wireshark-style display filter evaluator
  function compileClause(raw) {
    const c = raw.trim();
    if (!c) return () => true;
    if (c.startsWith('!')) {
      const inner = compileClause(c.slice(1));
      return p => !inner(p);
    }
    const low = c.toLowerCase();
    // Keyword shortcuts
    if (/^(tcp|udp|dns|http|tls|quic|arp|icmp|icmpv6|ssh|smb2|rdp|ntp)$/.test(low)) {
      return p => String(p.protocol || '').toLowerCase() === low;
    }
    if (low === 'alert' || low === 'alerts' || low === 'anomaly') {
      return p => (p.alerts && p.alerts.length > 0);
    }
    if (low === 'rst' || low === 'syn' || low === 'fin' || low === 'ack') {
      const u = low.toUpperCase();
      return p => (p.flags || []).includes(u) || String(p.info || '').toUpperCase().includes(u);
    }

    // field contains "val"
    let m = c.match(/^([a-z0-9_.]+)\s+contains\s+["']?(.+?)["']?$/i);
    if (m) {
      const field = m[1].toLowerCase();
      const val = m[2].toLowerCase();
      return p => getFieldVal(p, field).toLowerCase().includes(val);
    }

    // field == / != / > / < val
    m = c.match(/^([a-z0-9_.]+)\s*(==|!=|>=|<=|>|<)\s*["']?([^"']+)["']?$/i);
    if (m) {
      const field = m[1].toLowerCase();
      const op = m[2];
      const val = m[3].trim();
      const numVal = Number(val);
      return p => {
        if (field === 'port') {
          const hit = p.srcPort === numVal || p.dstPort === numVal;
          return op === '!=' ? !hit : hit;
        }
        if (field === 'ip.addr') {
          const hit = p.src === val || p.dst === val;
          return op === '!=' ? !hit : hit;
        }
        if (field === 'tcp.port') {
          const hit = p.srcPort === numVal || p.dstPort === numVal;
          return op === '!=' ? !hit : hit;
        }
        if (field === 'udp.port') {
          const hit = p.srcPort === numVal || p.dstPort === numVal;
          return op === '!=' ? !hit : hit;
        }
        const actual = getFieldVal(p, field);
        const numAct = Number(actual);
        if (op === '==') return actual.toLowerCase() === val.toLowerCase();
        if (op === '!=') return actual.toLowerCase() !== val.toLowerCase();
        if (op === '>') return !Number.isNaN(numAct) && numAct > numVal;
        if (op === '>=') return !Number.isNaN(numAct) && numAct >= numVal;
        if (op === '<') return !Number.isNaN(numAct) && numAct < numVal;
        if (op === '<=') return !Number.isNaN(numAct) && numAct <= numVal;
        return false;
      };
    }

    // Free text fallback
    return p => `${p.src} ${p.dst} ${p.protocol} ${p.info} ${(p.alerts || []).join(' ')}`.toLowerCase().includes(low);
  }

  function getFieldVal(p, field) {
    switch (field) {
      case 'ip.src': case 'src': return String(p.src || '');
      case 'ip.dst': case 'dst': return String(p.dst || '');
      case 'proto': case 'protocol': return String(p.protocol || '');
      case 'len': case 'length': case 'frame.len': return String(p.length || 0);
      case 'info': return String(p.info || '');
      case 'flags': return (p.flags || []).join(',');
      case 'srcport': case 'tcp.srcport': case 'udp.srcport': return String(p.srcPort || '');
      case 'dstport': case 'tcp.dstport': case 'udp.dstport': return String(p.dstPort || '');
      case 'source': return String(p.source || '');
      default: return String(p.info || '');
    }
  }

  function compileFilter(expr) {
    const trimmed = (expr || '').trim();
    if (!trimmed) return () => true;
    const orGroups = trimmed.split(/\s*\|\|\s*/).map(g => {
      const andClauses = g.split(/\s*&&\s*/).map(compileClause);
      return p => andClauses.every(fn => fn(p));
    });
    return p => orGroups.some(fn => fn(p));
  }

  function renderHexDump(hexStr) {
    if (!hexStr) return 'No raw frame bytes available.';
    const clean = hexStr.replace(/[^0-9a-f]/gi, '');
    const bytes = [];
    for (let i = 0; i < clean.length; i += 2) {
      bytes.push(parseInt(clean.slice(i, i + 2), 16));
    }
    const lines = [];
    for (let off = 0; off < bytes.length; off += 16) {
      const slice = bytes.slice(off, off + 16);
      const offHex = off.toString(16).padStart(4, '0');
      const hexLeft = slice.slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(' ');
      const hexRight = slice.slice(8, 16).map(b => b.toString(16).padStart(2, '0')).join(' ');
      const hexCol = (hexLeft + (hexRight ? '  ' + hexRight : '')).padEnd(48, ' ');
      const asc = slice.map(b => (b >= 32 && b <= 126) ? String.fromCharCode(b) : '.').join('');
      lines.push(`<span class="off">${offHex}</span>  ${hexCol}  <span class="asc">${esc(asc)}</span>`);
    }
    return lines.join('\n');
  }

  function renderDetails(pkt) {
    const treeEl = $('pa-tree');
    const hexEl = $('pa-hex');
    if (!pkt) {
      treeEl.innerHTML = '<div class="muted mono" style="font-size:11.5px">Select any packet row above to inspect protocol layers.</div>';
      hexEl.innerHTML = '<span class="muted">No packet selected.</span>';
      return;
    }

    const layers = pkt.layers || [];
    treeEl.innerHTML = layers.map((layer, idx) => `
      <details class="layer" ${idx >= layers.length - 2 ? 'open' : ''}>
        <summary>${esc(layer.name)}</summary>
        ${(layer.fields || []).map(([k, v]) => `
          <div class="layer-kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>
        `).join('')}
      </details>
    `).join('') || '<div class="muted">No layer breakdown available.</div>';

    hexEl.innerHTML = renderHexDump(pkt.hex);
  }

  function renderStats() {
    const flows = new Set();
    const protoCounts = {};
    let alertCount = 0;

    for (const p of filteredPackets) {
      if (p.src && p.dst) flows.add(`${p.src}:${p.srcPort || 0}-${p.dst}:${p.dstPort || 0}-${p.protocol}`);
      protoCounts[p.protocol] = (protoCounts[p.protocol] || 0) + 1;
      if (p.alerts && p.alerts.length) alertCount++;
    }

    $('pa-k-total').textContent = `${filteredPackets.length}/${allPackets.length}`;
    $('pa-k-pps').textContent = `${lastPps.toFixed(1)}`;
    $('pa-k-bps').textContent = `${fmtBytes(lastBps)}/s`;
    $('pa-k-flows').textContent = String(flows.size);
    $('pa-k-alerts').textContent = String(alertCount);
    $('pa-k-alerts').style.color = alertCount > 0 ? 'var(--err)' : 'var(--ok)';

    // Protocol breakdown bar
    const total = filteredPackets.length || 1;
    const entries = Object.entries(protoCounts).sort((a, b) => b[1] - a[1]);
    $('pa-proto-bar').innerHTML = entries.map(([proto, count]) => {
      const pct = (count / total) * 100;
      const color = PROTO_COLORS[proto] || '#64748b';
      return `<i title="${esc(proto)}: ${count} (${pct.toFixed(1)}%)" style="width:${pct.toFixed(2)}%;background:${color}"></i>`;
    }).join('');
    $('pa-proto-legend').innerHTML = entries.slice(0, 8).map(([proto, count]) => {
      const color = PROTO_COLORS[proto] || '#64748b';
      return `<span class="mono" style="font-size:10.5px;display:inline-flex;align-items:center;gap:4px"><i style="width:8px;height:8px;border-radius:2px;background:${color};display:inline-block"></i>${esc(proto)} ${count}</span>`;
    }).join(' ');
  }

  function drawSparkline() {
    const canvas = $('pa-spark');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width = canvas.clientWidth || 260;
    const h = canvas.height = 42;
    ctx.clearRect(0, 0, w, h);

    const max = Math.max(4, ...ppsHistory);
    const step = w / (ppsHistory.length - 1);

    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ff2e55';
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, accent + '66');
    grad.addColorStop(1, accent + '05');

    ctx.beginPath();
    ppsHistory.forEach((v, i) => {
      const x = i * step;
      const y = h - 4 - (v / max) * (h - 10);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function buildRowHtml(p) {
    const hasAlert = p.alerts && p.alerts.length > 0;
    const cls = `${hasAlert ? 'proto-ALERT' : `proto-${p.protocol || 'TCP'}`} ${p.id === selectedId ? 'pa-row-selected' : ''}`;
    const alertBadge = hasAlert ? ` ⚠` : '';
    return `<tr class="${cls}" data-pkt-id="${p.id}">
      <td>${p.id}</td>
      <td>${Number(p.relTime || 0).toFixed(4)}</td>
      <td>${esc(p.src || '')}</td>
      <td>${esc(p.dst || '')}</td>
      <td><b>${esc(p.protocol || '')}</b>${alertBadge}</td>
      <td>${p.length || 0}</td>
      <td title="${esc(p.info || '')}">${esc(p.info || '')}</td>
    </tr>`;
  }

  function applyFilter() {
    const expr = $('pa-filter').value;
    const fn = compileFilter(expr);
    filteredPackets = allPackets.filter(fn);
    $('pa-filter').classList.toggle('valid', Boolean(expr.trim()));
    const tbody = $('pa-tbody');
    tbody.innerHTML = filteredPackets.slice(-600).map(buildRowHtml).join('') ||
      '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">No packets captured yet. Choose a source above and click <b>Start Capture</b> (try <b>Simulated Lab</b> or <b>Live Sockets</b>), or drop a <b>.pcap</b> file.</td></tr>';
    renderStats();
  }

  function updateStatusUI(st) {
    status = { ...status, ...st };
    const pill = $('pa-status-pill');
    const dot = $('nav-pa-dot');
    if (status.running) {
      pill.textContent = `LIVE · ${status.backend}`;
      pill.className = 'pill pill-ok';
      dot?.classList.add('live');
      $('pa-start').disabled = true;
      $('pa-stop').disabled = false;
    } else {
      pill.textContent = status.tsharkAvailable ? 'READY · tshark detected' : 'READY · Zero-Dep';
      pill.className = 'pill pill-info';
      dot?.classList.remove('live');
      $('pa-start').disabled = false;
      $('pa-stop').disabled = true;
    }

    const modeSel = $('pa-mode');
    const tsharkOpt = modeSel?.querySelector('option[value="tshark"]');
    if (tsharkOpt) {
      tsharkOpt.disabled = !status.tsharkAvailable;
      tsharkOpt.textContent = status.tsharkAvailable ? 'tshark Raw NIC Capture (Wireshark)' : 'tshark Raw NIC (install Wireshark)';
    }

    const ifaceSel = $('pa-iface');
    if (ifaceSel && status.interfaces && status.interfaces.length) {
      ifaceSel.innerHTML = status.interfaces.map(i => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('');
      ifaceSel.classList.toggle('hidden', modeSel.value !== 'tshark');
    } else if (ifaceSel) {
      ifaceSel.classList.add('hidden');
    }
  }

  function connectStream() {
    if (eventSource) return;
    eventSource = new EventSource('/api/capture/stream');
    eventSource.onmessage = ev => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'status') {
          updateStatusUI(msg);
        } else if (msg.type === 'packet' && msg.packet) {
          allPackets.push(msg.packet);
          totalBytes += Number(msg.packet.length || 0);
          if (allPackets.length > 1500) allPackets.splice(0, allPackets.length - 1500);
          const fn = compileFilter($('pa-filter').value);
          if (fn(msg.packet)) {
            filteredPackets.push(msg.packet);
            const tbody = $('pa-tbody');
            if (filteredPackets.length === 1) tbody.innerHTML = '';
            tbody.insertAdjacentHTML('beforeend', buildRowHtml(msg.packet));
            while (tbody.children.length > 600) tbody.firstElementChild.remove();
            if (autoScroll) {
              const wrap = $('pa-list-wrap');
              wrap.scrollTop = wrap.scrollHeight;
            }
          }
          renderStats();
        } else if (msg.type === 'bulk' && Array.isArray(msg.packets)) {
          allPackets = msg.packets;
          totalBytes = allPackets.reduce((a, b) => a + Number(b.length || 0), 0);
          selectedId = allPackets[0]?.id || null;
          applyFilter();
          renderDetails(allPackets[0] || null);
        } else if (msg.type === 'clear') {
          allPackets = [];
          filteredPackets = [];
          totalBytes = 0;
          selectedId = null;
          applyFilter();
          renderDetails(null);
        } else if (msg.type === 'error') {
          window.ITKIT_APP?.showToast?.(`Capture warning: ${msg.error}`, 'err');
        }
      } catch {}
    };
  }

  function showFollowStream() {
    const pkt = allPackets.find(p => p.id === selectedId);
    if (!pkt) {
      window.ITKIT_APP?.showToast?.('Select a packet first to follow its stream.', 'warn');
      return;
    }
    const stream = allPackets.filter(p =>
      (p.src === pkt.src && p.dst === pkt.dst && p.srcPort === pkt.srcPort && p.dstPort === pkt.dstPort) ||
      (p.src === pkt.dst && p.dst === pkt.src && p.srcPort === pkt.dstPort && p.dstPort === pkt.srcPort)
    );
    const body = stream.map(s => {
      const dir = s.src === pkt.src ? '→' : '←';
      return `<div style="margin-bottom:8px;padding:8px 10px;border-radius:8px;background:${s.src === pkt.src ? 'rgba(56,189,248,0.08)' : 'rgba(255,46,85,0.08)'};border:1px solid var(--line)">
        <div class="mono" style="font-size:10.5px;color:var(--muted)">#${s.id} ${esc(s.src)}:${s.srcPort || ''} ${dir} ${esc(s.dst)}:${s.dstPort || ''} · ${esc(s.protocol)} · ${s.length}B</div>
        <pre style="margin:4px 0 0;white-space:pre-wrap;font-size:11.5px;font-family:var(--font-mono)">${esc(s.payloadText || s.info)}</pre>
      </div>`;
    }).join('');
    window.ITKIT_APP?.openModal?.(`Follow Stream (${pkt.src}:${pkt.srcPort || '*'} ↔ ${pkt.dst}:${pkt.dstPort || '*'} — ${stream.length} frames)`, body);
  }

  function showTalkersModal() {
    const talkers = {};
    const convos = {};
    for (const p of filteredPackets) {
      talkers[p.src] = (talkers[p.src] || 0) + Number(p.length || 0);
      talkers[p.dst] = (talkers[p.dst] || 0) + Number(p.length || 0);
      const ck = [p.src, p.dst].sort().join(' ↔ ');
      convos[ck] = (convos[ck] || 0) + 1;
    }
    const topT = Object.entries(talkers).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const topC = Object.entries(convos).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const html = `
      <h4 style="margin:0 0 8px;color:var(--accent-soft)">Top Talkers (by bytes)</h4>
      <div class="table-wrap" style="margin-bottom:16px"><table><thead><tr><th>IP Address</th><th>Volume</th></tr></thead>
      <tbody>${topT.map(([ip, b]) => `<tr><td class="mono">${esc(ip)}</td><td class="mono">${fmtBytes(b)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No data</td></tr>'}</tbody></table></div>
      <h4 style="margin:0 0 8px;color:var(--accent-soft)">Top Conversations (by packets)</h4>
      <div class="table-wrap"><table><thead><tr><th>Endpoints</th><th>Packets</th></tr></thead>
      <tbody>${topC.map(([c, n]) => `<tr><td class="mono">${esc(c)}</td><td class="mono">${n}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No data</td></tr>'}</tbody></table></div>
    `;
    window.ITKIT_APP?.openModal?.('Protocol & Endpoint Statistics', html);
  }

  async function aiAnalyzeCapture() {
    const target = filteredPackets.length ? filteredPackets.slice(-80) : allPackets.slice(-80);
    if (!target.length) {
      window.ITKIT_APP?.showToast?.('Capture or import packets first before AI analysis.', 'warn');
      return;
    }
    const lines = target.map(p =>
      `#${p.id} ${Number(p.relTime || 0).toFixed(3)}s ${p.src}:${p.srcPort || '-'} -> ${p.dst}:${p.dstPort || '-'} ${p.protocol} ${p.length}B ${p.alerts?.length ? `[${p.alerts.join(',')}] ` : ''}${p.info}`
    ).join('\n');

    $('pa-ai-wrap').classList.remove('hidden');
    const outEl = $('pa-ai-out');
    const phaseEl = $('pa-ai-phase');
    phaseEl.textContent = 'Analyzing capture with local Ollama...';
    outEl.innerHTML = '<span class="muted">Streaming deep packet inspection...</span>';

    await window.ITKIT_APP.streamOllama({
      prompt: `You are a senior Wireshark / DFIR network analyst. Analyze this packet capture summary in concise Markdown:\n1) Traffic Summary & Top Protocols\n2) Security Anomalies / Suspicious Flows / Alerts\n3) Recommended Wireshark Display Filters\n4) Safe Investigation & Remediation Steps\n\nPackets:\n${lines}`,
      outEl,
      phaseEl,
      renderMarkdown: true
    });
  }

  function init() {
    const panel = $('tab-packet');
    if (!panel) return;

    // Load initial existing packets & status
    fetch('/api/capture/packets').then(r => r.json()).then(d => {
      if (d.status) updateStatusUI(d.status);
      if (Array.isArray(d.packets) && d.packets.length) {
        allPackets = d.packets;
        totalBytes = allPackets.reduce((a, b) => a + Number(b.length || 0), 0);
        selectedId = allPackets[0].id;
        applyFilter();
        renderDetails(allPackets[0]);
      }
    }).catch(() => {});

    connectStream();

    // Update throughput sparkline every second
    setInterval(() => {
      const curCount = allPackets.length;
      const dCount = Math.max(0, curCount - lastTickCount);
      const dBytes = Math.max(0, totalBytes - lastTickBytes);
      lastTickCount = curCount;
      lastTickBytes = totalBytes;
      lastPps = dCount;
      lastBps = dBytes;
      ppsHistory.push(dCount);
      ppsHistory.shift();
      drawSparkline();
      if ($('tab-packet') && !$('tab-packet').classList.contains('hidden')) {
        $('pa-k-pps').textContent = `${lastPps.toFixed(1)}`;
        $('pa-k-bps').textContent = `${fmtBytes(lastBps)}/s`;
      }
    }, 1000);

    $('pa-mode').addEventListener('change', () => {
      $('pa-iface').classList.toggle('hidden', $('pa-mode').value !== 'tshark' || !status.interfaces?.length);
    });

    $('pa-start').addEventListener('click', async () => {
      const mode = $('pa-mode').value;
      const iface = $('pa-iface').value || '1';
      const filter = $('pa-filter').value.trim();
      const r = await fetch('/api/capture/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, iface, filter })
      });
      const st = await r.json().catch(() => ({}));
      updateStatusUI(st);
    });

    $('pa-stop').addEventListener('click', async () => {
      const r = await fetch('/api/capture/stop', { method: 'POST' });
      const st = await r.json().catch(() => ({}));
      updateStatusUI(st);
    });

    $('pa-clear').addEventListener('click', () => fetch('/api/capture/clear', { method: 'POST' }));
    $('pa-autoscroll').addEventListener('click', e => {
      autoScroll = !autoScroll;
      e.currentTarget.textContent = `Auto-Scroll: ${autoScroll ? 'ON' : 'OFF'}`;
    });
    $('pa-follow').addEventListener('click', showFollowStream);
    $('pa-stats').addEventListener('click', showTalkersModal);
    $('pa-ai-btn').addEventListener('click', aiAnalyzeCapture);
    $('pa-export').addEventListener('click', () => {
      if (!allPackets.length) {
        window.ITKIT_APP?.showToast?.('Nothing to export yet.', 'warn');
        return;
      }
      window.location.href = '/api/capture/export';
    });

    const importInput = $('pa-import-file');
    $('pa-import').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      const r = await fetch('/api/capture/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: buf
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) window.ITKIT_APP?.showToast?.(`Loaded ${j.count} packets from ${file.name}`, 'ok');
      else window.ITKIT_APP?.showToast?.(j.error || 'Invalid PCAP file', 'err');
      importInput.value = '';
    });

    // Drag & drop PCAP onto packet table
    const listWrap = $('pa-list-wrap');
    listWrap.addEventListener('dragover', e => { e.preventDefault(); listWrap.style.borderColor = 'var(--accent)'; });
    listWrap.addEventListener('dragleave', () => { listWrap.style.borderColor = ''; });
    listWrap.addEventListener('drop', async e => {
      e.preventDefault();
      listWrap.style.borderColor = '';
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      const r = await fetch('/api/capture/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: buf
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) window.ITKIT_APP?.showToast?.(`Imported ${j.count} packets from ${file.name}`, 'ok');
      else window.ITKIT_APP?.showToast?.(j.error || 'Invalid PCAP file', 'err');
    });

    $('pa-filter').addEventListener('input', applyFilter);
    $('pa-filter-clear').addEventListener('click', () => { $('pa-filter').value = ''; applyFilter(); });

    document.querySelectorAll('[data-pa-chip]').forEach(chip => {
      chip.addEventListener('click', () => {
        const val = chip.dataset.paChip;
        $('pa-filter').value = $('pa-filter').value === val ? '' : val;
        applyFilter();
      });
    });

    $('pa-tbody').addEventListener('click', e => {
      const tr = e.target.closest('tr[data-pkt-id]');
      if (!tr) return;
      selectedId = Number(tr.dataset.pktId);
      document.querySelectorAll('#pa-tbody tr.pa-row-selected').forEach(r => r.classList.remove('pa-row-selected'));
      tr.classList.add('pa-row-selected');
      const pkt = allPackets.find(p => p.id === selectedId);
      renderDetails(pkt);
    });

    applyFilter();
    drawSparkline();
  }

  return { init, applyFilter, drawSparkline };
})();
