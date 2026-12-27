'use strict';

window.ITKIT_APP = (() => {
  const { AI_TOOLS, PLAYBOOKS, PORTS, WIN_CMDS, LIN_CMDS } = window.ITKIT_DATA;
  const $ = id => document.getElementById(id);

  let activeController = null;
  let activeTimer = null;
  const cpuHistory = new Array(30).fill(0);
  const ramHistory = new Array(30).fill(0);
  const GAUGE_CIRC = 2 * Math.PI * 40;

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtBytes(b) {
    const gb = b / (1024 ** 3);
    return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(b / (1024 ** 2))} MB`;
  }

  function fmtUptime(sec) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
  }

  function heatColor(pct, fallback) {
    if (pct >= 85) return '#ff3b64';
    if (pct >= 65) return '#fbbf24';
    return fallback;
  }

  function showToast(msg, kind = 'info') {
    const wrap = $('toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `pill pill-${kind}`;
    el.style.cssText = 'box-shadow:0 12px 30px rgba(0,0,0,0.45);padding:8px 14px;font-size:11.5px;transition:opacity 0.3s';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 2800);
  }

  function cp(text, el) {
    navigator.clipboard?.writeText(text).then(() => {
      if (el) {
        const prev = el.textContent;
        el.textContent = 'Copied!';
        setTimeout(() => el.textContent = prev, 950);
      }
      showToast('Copied to clipboard', 'ok');
    }).catch(() => {});
  }

  function renderMarkdown(md) {
    const blocks = [];
    let safe = esc(md || '');
    safe = safe.replace(/```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push(`<div class="code-block"><div class="code-block-head"><span>${lang || 'code'}</span><button class="btn-sec btn-sm" data-copy-code="${idx}">Copy</button></div><pre>${code}</pre></div>`);
      return `\u0000BLOCK_${idx}\u0000`;
    });

    safe = safe
      .replace(/^###\s+(.*)$/gm, '<h3>$1</h3>')
      .replace(/^##\s+(.*)$/gm, '<h2>$1</h2>')
      .replace(/^#\s+(.*)$/gm, '<h1>$1</h1>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/^\s*[-*]\s+(.*)$/gm, '<li>$1</li>')
      .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
      .replace(/<\/ul>\s*<ul>/g, '')
      .replace(/\r?\n{2,}/g, '</p><p>')
      .replace(/\r?\n/g, '<br/>');

    safe = `<p>${safe}</p>`.replace(/<p>\s*(<h[1-3]>|<div class="code-block">|<ul>)/g, '$1').replace(/(<\/h[1-3]>|<\/div>|<\/ul>)\s*<\/p>/g, '$1');
    return safe.replace(/\u0000BLOCK_(\d+)\u0000/g, (_, i) => blocks[Number(i)] || '');
  }

  function openTab(id) {
    if (window.ITKIT_LAYOUT) {
      window.ITKIT_LAYOUT.openTool(id);
      return;
    }
    const sec = $('tab-' + id);
    if (!sec) return;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.open === id));
    document.querySelectorAll('section.panel').forEach(s => s.classList.add('hidden'));
    sec.classList.remove('hidden');
  }

  function openModal(title, htmlBody) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = htmlBody;
    $('modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-backdrop').classList.add('hidden');
  }

  function stopAi() {
    if (activeController) { activeController.abort(); activeController = null; }
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
  }

  const REQUIRED_MODELS = ['qwen3.5:9b', 'qwen2.5-coder:7b'];
  let installedModels = [];

  async function streamOllama({ prompt, outEl, phaseEl, metricsEl, progEl, model: preferredModel, renderMarkdown: useMd = true }) {
    stopAi();
    activeController = new AbortController();
    const selVal = $('ai-model').value || 'qwen3.5:9b';
    const model = (preferredModel && (!installedModels.length || installedModels.includes(preferredModel)))
      ? preferredModel
      : selVal;
    if ($('ai-model') && $('ai-model').value !== model && REQUIRED_MODELS.includes(model)) $('ai-model').value = model;
    const t0 = performance.now();
    let tokens = 0;
    let streaming = false;

    const setProg = (pct, indet) => {
      if (!progEl) return;
      progEl.className = indet ? 'ai-prog indet' : 'ai-prog';
      progEl.firstElementChild.style.width = `${pct}%`;
    };

    const tick = () => {
      const s = (performance.now() - t0) / 1000;
      const tps = s > 0.2 ? (tokens / s).toFixed(1) : '0.0';
      if (metricsEl) metricsEl.textContent = `${s.toFixed(1)}s · ${tokens} tok · ${tps} tok/s`;
      if (phaseEl && !streaming) phaseEl.textContent = `Connecting to ${model} (${s.toFixed(1)}s)...`;
    };

    setProg(35, true);
    if (phaseEl) phaseEl.textContent = `Connecting to ${model}...`;
    outEl.dataset.raw = '';
    outEl.innerHTML = '';
    activeTimer = setInterval(tick, 100);

    try {
      const resp = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: activeController.signal,
        body: JSON.stringify({ model, prompt, stream: true, think: false, options: { num_ctx: 4096, temperature: 0.2 } })
      });
      if (!resp.ok || !resp.body) throw new Error(`HTTP ${resp.status} — is Ollama running?`);

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let full = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const obj = JSON.parse(line);
          if (obj.error) throw new Error(obj.error);
          if (obj.response) {
            if (!streaming) { streaming = true; if (phaseEl) phaseEl.textContent = `Streaming (${model})...`; }
            full += obj.response;
            tokens++;
            outEl.dataset.raw = full;
            outEl.innerHTML = useMd ? renderMarkdown(full) : esc(full);
          }
          if (obj.done && obj.eval_count) tokens = obj.eval_count;
        }
      }
      tick();
      setProg(100, false);
      if (phaseEl) phaseEl.textContent = 'Done';
    } catch (err) {
      setProg(0, false);
      if (err.name === 'AbortError') {
        if (phaseEl) phaseEl.textContent = 'Stopped';
      } else {
        if (phaseEl) phaseEl.textContent = 'Offline / Error';
        outEl.innerHTML = `<span style="color:var(--err)">Ollama error: ${esc(err.message)}</span>`;
      }
    } finally {
      if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
      activeController = null;
    }
  }

  async function pingOllama() {
    const pill = $('ai-pill');
    const sel = $('ai-model');
    const prevVal = sel.value;
    pill.textContent = 'OLLAMA: ...';
    try {
      const r = await fetch('/api/tags', { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      installedModels = (d.models || []).map(m => m.name);
      const ready = REQUIRED_MODELS.filter(rm => installedModels.includes(rm));
      sel.innerHTML = REQUIRED_MODELS.map(n => {
        const ok = installedModels.includes(n);
        return `<option value="${esc(n)}" ${n === prevVal ? 'selected' : ''}>${esc(n)}${ok ? '' : ' (missing)'}</option>`;
      }).join('');
      pill.textContent = `OLLAMA: ${ready.length}/${REQUIRED_MODELS.length} READY`;
      pill.className = `pill ${ready.length === REQUIRED_MODELS.length ? 'pill-ok' : ready.length > 0 ? 'pill-warn' : 'pill-err'}`;
      if ($('home-ai-badge')) {
        $('home-ai-badge').textContent = ready.length ? `${ready.length}/2 READY` : 'PULL';
        $('home-ai-badge').className = `pill ${ready.length === REQUIRED_MODELS.length ? 'pill-ok' : 'pill-warn'}`;
      }
    } catch {
      installedModels = [];
      pill.textContent = 'OLLAMA: OFFLINE';
      pill.className = 'pill pill-err';
      if ($('home-ai-badge')) {
        $('home-ai-badge').textContent = 'OFFLINE';
        $('home-ai-badge').className = 'pill pill-err';
      }
    }
  }

  async function refreshStandby() {
    const el = $('standby-pill');
    if (!el) return;
    try {
      const r = await fetch('/api/itkit/standby', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      if (d.activeStreams > 0) {
        el.textContent = 'MODEL: BUSY';
        el.className = 'pill pill-ok pill-click';
      } else if (d.unloadedForStandby) {
        el.textContent = 'STANDBY: OFF';
        el.className = 'pill pill-click';
      } else {
        const s = Number(d.remainingSeconds || 0);
        el.textContent = `STANDBY: ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        el.className = 'pill pill-click';
      }
    } catch {}
  }

  function setGauge(ringId, txtId, pct, baseColor) {
    const ring = $(ringId);
    const txt = $(txtId);
    if (!ring || !txt) return;
    const clamped = Math.max(0, Math.min(100, pct));
    ring.style.strokeDashoffset = String(GAUGE_CIRC * (1 - clamped / 100));
    ring.style.stroke = heatColor(clamped, baseColor);
    txt.textContent = `${clamped.toFixed(0)}%`;
  }

  function drawTelemetryChart() {
    const canvas = $('mon-spark');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width = canvas.clientWidth || 380;
    const h = canvas.height = 96;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal gridlines
    ctx.strokeStyle = 'rgba(255, 200, 218, 0.06)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach(f => {
      const y = h * f;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    });

    const drawSeries = (data, color, fillAlpha) => {
      const step = w / (data.length - 1);
      ctx.beginPath();
      data.forEach((v, i) => {
        const x = i * step;
        const y = h - 6 - (Math.max(0, Math.min(100, v)) / 100) * (h - 14);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, color + fillAlpha);
      grad.addColorStop(1, color + '00');
      ctx.fillStyle = grad;
      ctx.fill();
    };

    drawSeries(ramHistory, '#38bdf8', '28');
    drawSeries(cpuHistory, '#ff2e55', '38');
  }

  function renderDiskBars(disks, targetId) {
    const el = $(targetId);
    if (!el) return;
    if (!disks || !disks.length) {
      el.innerHTML = '<span class="muted mono" style="font-size:11px">No drives detected</span>';
      return;
    }
    el.innerHTML = disks.slice(0, 4).map(d => {
      const col = heatColor(d.percent, '#34d399');
      return `<div class="disk-item">
        <div class="disk-row"><span><b>${esc(d.name)}</b></span><span class="muted">${fmtBytes(d.usedBytes)} / ${fmtBytes(d.totalBytes)} (${d.percent}%)</span></div>
        <div class="disk-track"><div class="disk-fill" style="width:${Math.min(100, d.percent)}%;background:${col}"></div></div>
      </div>`;
    }).join('');
  }

  async function refreshOverview() {
    try {
      const r = await fetch('/api/sys/overview', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();

      setGauge('g-cpu-ring', 'g-cpu-txt', d.cpu.percent, '#ff2e55');
      $('home-cpu-sub').textContent = `${d.cpu.cores} cores`;

      setGauge('g-ram-ring', 'g-ram-txt', d.memory.percent, '#38bdf8');
      $('home-ram-sub').textContent = `${fmtBytes(d.memory.usedBytes)} / ${fmtBytes(d.memory.totalBytes)}`;

      cpuHistory.push(d.cpu.percent); cpuHistory.shift();
      ramHistory.push(d.memory.percent); ramHistory.shift();
      drawTelemetryChart();

      const n = d.network;
      const total = Math.max(1, n.totalSockets);
      $('home-sock-bar').innerHTML = [
        [n.establishedSockets, '#34d399', 'Established'],
        [n.listeningSockets, '#38bdf8', 'Listening'],
        [n.timeWaitSockets || 0, '#fbbf24', 'TimeWait'],
        [n.udpSockets || 0, '#a78bfa', 'UDP']
      ].map(([v, c, lbl]) => `<i title="${lbl}: ${v}" style="width:${(v / total * 100).toFixed(1)}%;background:${c}"></i>`).join('');
      $('home-net-sub').innerHTML = `<span><b>${n.totalSockets}</b> sockets (${n.establishedSockets} est · ${n.listeningSockets} listen)</span><span>${n.arpEntries} ARP</span>`;

      $('rail-cpu').textContent = `${d.cpu.percent.toFixed(0)}%`;
      $('rail-ram').textContent = `${d.memory.percent.toFixed(0)}%`;
      $('rail-uptime').textContent = fmtUptime(d.uptimeSec);

      // Update Cockpit top telemetry strip if present
      if ($('ck-cpu')) {
        $('ck-cpu').textContent = `${d.cpu.percent.toFixed(0)}%`;
        $('ck-cpu-bar').style.width = `${Math.min(100, d.cpu.percent)}%`;
        $('ck-ram').textContent = `${d.memory.percent.toFixed(0)}%`;
        $('ck-ram-bar').style.width = `${Math.min(100, d.memory.percent)}%`;
        $('ck-sock').textContent = `${n.totalSockets}`;
        $('ck-up').textContent = fmtUptime(d.uptimeSec);
      }
    } catch {}
  }

  async function refreshDisksHome() {
    try {
      const r = await fetch('/api/sys/disks', { cache: 'no-store' });
      const d = await r.json();
      renderDiskBars(d.disks || [], 'home-disks');
    } catch {}
  }

  async function refreshSysMonitor() {
    try {
      const [ovR, sockR, arpR, diskR, procR] = await Promise.all([
        fetch('/api/sys/overview'), fetch('/api/sys/sockets'), fetch('/api/sys/arp'),
        fetch('/api/sys/disks'), fetch('/api/sys/processes')
      ]);
      const [ov, sock, arp, disk, proc] = await Promise.all([ovR.json(), sockR.json(), arpR.json(), diskR.json(), procR.json()]);

      renderDiskBars(disk.disks || [], 'sys-disk-list');

      $('sys-proc-body').innerHTML = (proc.processes || []).map(p => `
        <tr><td class="mono"><b>${esc(p.name)}</b></td><td class="mono muted">${p.pid}</td><td class="mono">${p.cpu}s</td><td class="mono">${p.memMb} MB</td></tr>
      `).join('') || '<tr><td colspan="4" class="muted">No data</td></tr>';

      $('sys-ifaces').innerHTML = (ov.network.interfaces || []).map(i => `
        <div class="sub-card">
          <small>${esc(i.name)} ${i.internal ? '(loopback)' : ''}</small>
          <b>${esc(i.ipv4 || i.ipv6 || '—')}</b>
          <div class="mono muted" style="font-size:10.5px;margin-top:3px">MAC: ${esc(i.mac)}</div>
        </div>
      `).join('');

      const q = ($('sys-sock-filter')?.value || '').trim().toLowerCase();
      const sockets = (sock.sockets || []).filter(s => `${s.proto} ${s.local} ${s.remote} ${s.state} ${s.pid}`.toLowerCase().includes(q));
      $('sys-sock-body').innerHTML = sockets.slice(0, 200).map(s => `
        <tr>
          <td><span class="pill ${s.proto === 'TCP' ? 'pill-info' : 'pill-violet'}">${esc(s.proto)}</span></td>
          <td class="mono">${esc(s.local)}</td>
          <td class="mono">${esc(s.remote)}</td>
          <td class="mono">${esc(s.state)}</td>
          <td class="mono">${s.pid}</td>
        </tr>
      `).join('') || '<tr><td colspan="5" class="muted">No matching sockets.</td></tr>';

      $('sys-arp-body').innerHTML = (arp.entries || []).map(a => `
        <tr><td class="mono">${esc(a.ip)}</td><td class="mono">${esc(a.mac)}</td><td>${esc(a.type)}</td></tr>
      `).join('') || '<tr><td colspan="3" class="muted">No ARP entries found.</td></tr>';
    } catch {}
  }

  function renderAiPanels() {
    $('ai-panels').innerHTML = AI_TOOLS.map(t => `
      <section id="tab-${t.id}" class="panel hidden">
        <div class="panel-head">
          <div><h2>${esc(t.title)}</h2><p>${esc(t.desc)}</p></div>
          <span class="pill">${esc(t.pill)}</span>
        </div>
        <div class="row" style="margin-top:0">
          <button class="btn-sec" data-sample="${t.id}">Load Sample</button>
          <button class="btn" data-run="${t.id}">${esc(t.btn)}</button>
          <button class="btn-sec" data-stop="1">Stop</button>
          <button class="btn-sec" data-copy-out="${t.id}-out">Copy Output</button>
          <button class="btn-sec" data-export-md="${t.id}">Export .md</button>
        </div>
        <textarea id="${t.id}-in" placeholder="Paste logs, config, sockets, or describe your task..."></textarea>
        <div class="ai-status-bar">
          <span><b id="${t.id}-phase">Ready</b></span>
          <span id="${t.id}-metrics">0.0s · 0 tok · 0.0 tok/s</span>
        </div>
        <div class="ai-prog" id="${t.id}-prog"><i></i></div>
        <div id="${t.id}-out" class="md-out"><span class="muted">Output streams here with formatted Markdown &amp; copyable code blocks.</span></div>
      </section>
    `).join('');
  }

  function calcSubnet() {
    const raw = ($('net-cidr').value || '').trim();
    const m = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
    const out = $('subnet-res');
    if (!m) { out.innerHTML = '<div class="sub-card"><small>Error</small><b style="color:var(--err)">Format: x.x.x.x/prefix</b></div>'; return; }
    const octets = m.slice(1, 5).map(Number);
    const prefix = Number(m[5]);
    if (octets.some(o => o > 255) || prefix > 32) { out.innerHTML = '<div class="sub-card"><small>Error</small><b style="color:var(--err)">Invalid IPv4/CIDR</b></div>'; return; }
    const ipInt = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
    const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const netInt = (ipInt & maskInt) >>> 0;
    const bcastInt = (netInt | (~maskInt >>> 0)) >>> 0;
    const wildInt = (~maskInt) >>> 0;
    const intToIp = n => `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
    const totalHosts = 2 ** (32 - prefix);
    const usable = prefix >= 31 ? totalHosts : Math.max(0, totalHosts - 2);
    const first = prefix >= 31 ? netInt : (netInt + 1) >>> 0;
    const last = prefix >= 31 ? bcastInt : (bcastInt - 1) >>> 0;

    out.innerHTML = [
      ['Network', `${intToIp(netInt)}/${prefix}`],
      ['Subnet Mask', intToIp(maskInt)],
      ['Wildcard', intToIp(wildInt)],
      ['Broadcast', intToIp(bcastInt)],
      ['Usable Range', `${intToIp(first)} – ${intToIp(last)}`],
      ['Usable Hosts', usable.toLocaleString()]
    ].map(([k, v]) => `<div class="sub-card"><small>${k}</small><b>${v}</b></div>`).join('');
  }

  let winCat = 'All';
  let linCat = 'All';

  function renderCategoryChips(targetId, items, activeCat, onPick) {
    const el = $(targetId);
    if (!el) return;
    const cats = ['All', ...new Set(items.map(x => x[2]).filter(Boolean))];
    el.innerHTML = cats.map(c => `<span class="chip ${c === activeCat ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</span>`).join('');
    el.querySelectorAll('[data-cat]').forEach(ch => ch.onclick = () => onPick(ch.dataset.cat));
  }

  function renderTables() {
    const pq = ($('pq')?.value || '').toLowerCase();
    $('pb').innerHTML = PORTS.filter(p => p.join(' ').toLowerCase().includes(pq))
      .map(p => `<tr><td class="mono"><b>${p[0]}</b></td><td><span class="pill pill-info">${p[1]}</span></td><td><b>${p[2]}</b></td><td class="muted">${p[3]}</td></tr>`).join('');

    renderCategoryChips('win-cats', WIN_CMDS, winCat, c => { winCat = c; renderTables(); });
    const wq = ($('wq')?.value || '').toLowerCase();
    const wList = WIN_CMDS.filter(x => (winCat === 'All' || x[2] === winCat) && x.join(' ').toLowerCase().includes(wq));
    if ($('win-count')) $('win-count').textContent = `${wList.length} / ${WIN_CMDS.length} commands`;
    $('wb').innerHTML = wList.map(x => `
      <tr>
        <td><span class="shell-tag ${x[3] === 'PS' ? 'shell-ps' : 'shell-cmd'}">${esc(x[3] || 'CMD')}</span></td>
        <td class="cmd-cell"><b>${esc(x[0])}</b></td>
        <td class="muted">${esc(x[1])}</td>
        <td><span class="cat-tag">${esc(x[2] || '')}</span></td>
        <td><button class="btn-sec btn-sm" data-copy="${esc(x[0])}">Copy</button></td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:18px">No matching commands.</td></tr>';

    renderCategoryChips('lin-cats', LIN_CMDS, linCat, c => { linCat = c; renderTables(); });
    const lq = ($('lq')?.value || '').toLowerCase();
    const lList = LIN_CMDS.filter(x => (linCat === 'All' || x[2] === linCat) && x.join(' ').toLowerCase().includes(lq));
    if ($('lin-count')) $('lin-count').textContent = `${lList.length} / ${LIN_CMDS.length} commands`;
    $('lb').innerHTML = lList.map(x => `
      <tr>
        <td class="cmd-cell"><b>${esc(x[0])}</b></td>
        <td class="muted">${esc(x[1])}</td>
        <td><span class="cat-tag">${esc(x[2] || '')}</span></td>
        <td><button class="btn-sec btn-sm" data-copy="${esc(x[0])}">Copy</button></td>
      </tr>
    `).join('') || '<tr><td colspan="4" class="muted" style="text-align:center;padding:18px">No matching commands.</td></tr>';
  }

  function initUtilityBox() {
    document.querySelectorAll('.utab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.utab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ['b64', 'jwt', 'hash', 'pass', 'json', 'time'].forEach(k => {
          $('upane-' + k).classList.toggle('hidden', k !== btn.dataset.utab);
        });
      });
    });

    $('u-b64-enc').onclick = () => { try { $('u-b64-out').textContent = btoa(unescape(encodeURIComponent($('u-b64-in').value))); } catch (e) { $('u-b64-out').textContent = e.message; } };
    $('u-b64-dec').onclick = () => { try { $('u-b64-out').textContent = decodeURIComponent(escape(atob($('u-b64-in').value.trim()))); } catch (e) { $('u-b64-out').textContent = e.message; } };
    $('u-url-enc').onclick = () => { $('u-b64-out').textContent = encodeURIComponent($('u-b64-in').value); };
    $('u-url-dec').onclick = () => { try { $('u-b64-out').textContent = decodeURIComponent($('u-b64-in').value); } catch (e) { $('u-b64-out').textContent = e.message; } };

    $('u-jwt-dec').onclick = () => {
      try {
        const parts = $('u-jwt-in').value.trim().split('.');
        if (parts.length < 2) throw new Error('Invalid JWT (expected 3 dot-separated parts)');
        const dec = s => JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')));
        const header = dec(parts[0]);
        const payload = dec(parts[1]);
        const expNote = payload.exp ? `\nEXP: ${new Date(payload.exp * 1000).toISOString()} (${payload.exp * 1000 < Date.now() ? 'EXPIRED' : 'VALID'})` : '';
        $('u-jwt-out').textContent = `HEADER:\n${JSON.stringify(header, null, 2)}\n\nPAYLOAD:\n${JSON.stringify(payload, null, 2)}${expNote}`;
      } catch (e) { $('u-jwt-out').textContent = `Error: ${e.message}`; }
    };

    $('u-hash-run').onclick = async () => {
      const data = new TextEncoder().encode($('u-hash-in').value);
      const toHex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      const [s1, s256, s512] = await Promise.all([
        crypto.subtle.digest('SHA-1', data),
        crypto.subtle.digest('SHA-256', data),
        crypto.subtle.digest('SHA-512', data)
      ]);
      $('u-hash-out').textContent = `SHA-1:   ${toHex(s1)}\nSHA-256: ${toHex(s256)}\nSHA-512: ${toHex(s512)}`;
    };

    $('u-pw-gen').onclick = () => {
      const len = Math.max(8, Math.min(128, Number($('u-pw-len').value) || 24));
      const cnt = Math.max(1, Math.min(20, Number($('u-pw-cnt').value) || 5));
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+[]{}';
      const out = [];
      for (let i = 0; i < cnt; i++) {
        const arr = new Uint32Array(len);
        crypto.getRandomValues(arr);
        out.push(Array.from(arr, x => chars[x % chars.length]).join(''));
      }
      const entropy = Math.round(len * Math.log2(chars.length));
      $('u-pw-out').textContent = `Entropy: ~${entropy} bits\n\n` + out.join('\n');
    };

    $('u-json-fmt').onclick = () => { try { $('u-json-out').textContent = JSON.stringify(JSON.parse($('u-json-in').value), null, 2); } catch (e) { $('u-json-out').textContent = `Invalid JSON: ${e.message}`; } };
    $('u-json-min').onclick = () => { try { $('u-json-out').textContent = JSON.stringify(JSON.parse($('u-json-in').value)); } catch (e) { $('u-json-out').textContent = `Invalid JSON: ${e.message}`; } };

    $('u-ts-now').onclick = () => { $('u-ts-in').value = String(Math.floor(Date.now() / 1000)); $('u-ts-conv').click(); };
    $('u-ts-conv').onclick = () => {
      const raw = Number($('u-ts-in').value.trim());
      if (Number.isNaN(raw)) { $('u-ts-out').textContent = 'Enter a numeric Unix timestamp.'; return; }
      const ms = raw > 1e12 ? raw : raw * 1000;
      const d = new Date(ms);
      $('u-ts-out').textContent = `UTC:   ${d.toUTCString()}\nISO:   ${d.toISOString()}\nLocal: ${d.toString()}`;
    };
  }

  function initTlsHttp() {
    $('btn-tls-check').addEventListener('click', async () => {
      let host = $('tls-host').value.trim().replace(/^https?:\/\//i, '').split('/')[0];
      const port = Number($('tls-port').value) || 443;
      $('tls-out').textContent = `Inspecting TLS certificate for ${host}:${port}...`;
      $('http-checks').innerHTML = '';
      const r = await fetch('/api/sys/tls', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, port }) });
      const d = await r.json();
      if (d.error) { $('tls-summary').innerHTML = ''; $('tls-out').textContent = `Error: ${d.error}`; return; }
      const dayColor = d.daysLeft < 14 ? 'var(--err)' : d.daysLeft < 30 ? 'var(--warn)' : 'var(--ok)';
      $('tls-summary').innerHTML = [
        ['Status', d.authorized ? 'TRUSTED' : (d.authError || 'UNTRUSTED'), d.authorized ? 'var(--ok)' : 'var(--err)'],
        ['Days Remaining', `${d.daysLeft}d`, dayColor],
        ['Protocol', d.protocol, 'var(--violet)'],
        ['Cipher', d.cipher, 'var(--info)'],
        ['Issuer', d.issuer?.O || d.issuer?.CN || '—', 'var(--text)'],
        ['Handshake', `${d.latencyMs} ms`, 'var(--text)']
      ].map(([k, v, c]) => `<div class="sub-card"><small>${k}</small><b style="color:${c}">${esc(v)}</b></div>`).join('');
      $('tls-out').textContent = JSON.stringify({ subject: d.subject, issuer: d.issuer, validFrom: d.validFrom, validTo: d.validTo, serialNumber: d.serialNumber, fingerprint256: d.fingerprint256, san: d.san }, null, 2);
    });

    $('btn-http-check').addEventListener('click', async () => {
      const url = $('tls-host').value.trim();
      $('tls-out').textContent = `Checking HTTP headers for ${url}...`;
      const r = await fetch('/api/sys/http', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      const d = await r.json();
      if (d.error) { $('tls-summary').innerHTML = ''; $('http-checks').innerHTML = ''; $('tls-out').textContent = `Error: ${d.error}`; return; }
      const scCol = d.securityScore >= 80 ? 'var(--ok)' : d.securityScore >= 50 ? 'var(--warn)' : 'var(--err)';
      $('tls-summary').innerHTML = [
        ['HTTP Status', `${d.statusCode} ${d.statusMessage}`, d.statusCode < 400 ? 'var(--ok)' : 'var(--err)'],
        ['Latency', `${d.latencyMs} ms`, 'var(--info)'],
        ['HTTP Version', `HTTP/${d.httpVersion}`, 'var(--text)'],
        ['Security Score', `${d.securityScore}%`, scCol]
      ].map(([k, v, c]) => `<div class="sub-card"><small>${k}</small><b style="color:${c}">${esc(v)}</b></div>`).join('');
      $('http-checks').innerHTML = (d.securityChecks || []).map(c => `
        <div class="chk-item"><span>${esc(c.label)}</span><b style="color:${c.ok ? 'var(--ok)' : 'var(--err)'}">${c.ok ? 'PRESENT' : 'MISSING'}</b></div>
      `).join('');
      $('tls-out').textContent = JSON.stringify(d.headers, null, 2);
    });
  }

  function openCmdPalette() {
    const items = [
      { label: 'Dashboard', tag: 'HOME', open: 'home' },
      { label: 'Packet Analyzer', tag: 'LIVE', open: 'packet' },
      { label: 'System & Health', tag: 'SYS', open: 'sysmon' },
      { label: 'Net Diag & Subnet Calculator', tag: 'NET', open: 'netdiag' },
      { label: 'TLS & HTTP Inspector', tag: 'SSL', open: 'tlshttp' },
      { label: 'IT Utility Box', tag: 'UTIL', open: 'utils' },
      ...AI_TOOLS.map(t => ({ label: t.title, tag: 'AI', open: t.id })),
      { label: 'Servers & Playbooks', tag: 'OPS', open: 'wd-servers' },
      { label: 'Ports & Services', tag: 'REF', open: 'ports' },
      { label: 'Windows CMD', tag: 'WIN', open: 'win' },
      { label: 'Linux BASH', tag: 'LIN', open: 'linux' }
    ];
    const render = q => items.filter(i => `${i.label} ${i.tag}`.toLowerCase().includes(q.toLowerCase()))
      .map(i => `<div class="cmd-item" data-cmd-open="${i.open}"><span>${esc(i.label)}</span><span class="pill">${esc(i.tag)}</span></div>`).join('');

    openModal('Quick Jump (Ctrl + K)', `<input id="cmd-inp" placeholder="Type a tool name..." style="margin-bottom:10px" /><div id="cmd-list">${render('')}</div>`);
    const inp = $('cmd-inp');
    inp.focus();
    inp.addEventListener('input', () => { $('cmd-list').innerHTML = render(inp.value); });
  }

  function searchAll() {
    const term = ($('q').value || '').trim().toLowerCase();
    openTab('search');
    const hits = [];
    if ('packet analyzer pcap tshark'.includes(term)) hits.push({ label: 'Packet Analyzer', open: 'packet' });
    if ('system health cpu ram disk process socket arp'.includes(term)) hits.push({ label: 'System & Health', open: 'sysmon' });
    if ('tls ssl certificate http header hsts csp'.includes(term)) hits.push({ label: 'TLS & HTTP Inspector', open: 'tlshttp' });
    if ('base64 jwt hash sha password json epoch unix utility'.includes(term)) hits.push({ label: 'IT Utility Box', open: 'utils' });
    if ('ping dns port subnet cidr calculator'.includes(term)) hits.push({ label: 'Net Diag & Subnet Calculator', open: 'netdiag' });
    AI_TOOLS.forEach(t => { if (`${t.title} ${t.desc}`.toLowerCase().includes(term)) hits.push({ label: `AI: ${t.title}`, open: t.id }); });
    PLAYBOOKS.forEach(p => { if (`${p[0]} ${p[1]}`.toLowerCase().includes(term)) hits.push({ label: `PLAYBOOK: ${p[0]}`, open: 'wd-servers' }); });
    WIN_CMDS.forEach(x => { if (x.join(' ').toLowerCase().includes(term)) hits.push({ label: `WIN: ${x[0]}`, copy: x[0] }); });
    LIN_CMDS.forEach(x => { if (x.join(' ').toLowerCase().includes(term)) hits.push({ label: `LIN: ${x[0]}`, copy: x[0] }); });
    PORTS.forEach(x => { if (x.join(' ').toLowerCase().includes(term)) hits.push({ label: `PORT ${x[0]}/${x[1]}: ${x[2]}`, open: 'ports' }); });

    $('search-res').innerHTML = hits.map(h => `
      <div class="cmd-item" style="border:1px solid var(--line);margin-bottom:6px" ${h.open ? `data-open="${h.open}"` : `data-copy="${esc(h.copy)}"`}>
        <span class="mono">${esc(h.label)}</span><span class="pill">${h.open ? 'OPEN' : 'COPY'}</span>
      </div>
    `).join('') || '<div class="out">No matches found.</div>';
  }

  function init() {
    renderAiPanels();
    initUtilityBox();
    initTlsHttp();

    let wdServers = JSON.parse(localStorage.getItem('itkit_wd_srv') || '[{"name":"localhost","host":"127.0.0.1","mode":"Local"}]');
    const renderServers = () => {
      $('wd-srv-list').innerHTML = wdServers.map((s, i) => `
        <div class="cmd-item" style="border:1px solid var(--line);margin-bottom:6px">
          <span class="mono"><b>${esc(s.name)}</b> (${esc(s.host)}) — ${esc(s.mode)}</span>
          <button class="btn-sec btn-sm" data-del-srv="${i}">Remove</button>
        </div>
      `).join('');
    };
    renderServers();
    $('wd-add-srv').addEventListener('click', () => {
      wdServers.push({ name: $('wd-sname').value.trim() || 'srv', host: $('wd-shost').value.trim() || '127.0.0.1', mode: $('wd-smode').value });
      localStorage.setItem('itkit_wd_srv', JSON.stringify(wdServers));
      renderServers();
    });
    PLAYBOOKS.forEach((p, i) => { const o = document.createElement('option'); o.value = i; o.textContent = p[0]; $('wd-pb').appendChild(o); });
    const showPb = () => { $('wd-pb-code').textContent = PLAYBOOKS[Number($('wd-pb').value) || 0][1]; };
    $('wd-pb').addEventListener('change', showPb);
    showPb();

    $('btn-ping-host').addEventListener('click', async () => {
      const host = $('net-host').value.trim();
      $('net-diag-out').textContent = `Pinging ${host}...`;
      const r = await fetch('/api/sys/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, count: 4 }) });
      const d = await r.json();
      if (d.error) { $('net-diag-out').textContent = `Error: ${d.error}`; return; }
      $('net-diag-out').textContent = `Host: ${d.host} | Sent: ${d.sent} | Recv: ${d.received} | Loss: ${d.lossPct}% | Avg: ${d.avgMs ?? 'n/a'} ms (Min ${d.minMs ?? '-'} / Max ${d.maxMs ?? '-'})\n\n${d.raw}`;
    });
    $('btn-dns-host').addEventListener('click', async () => {
      const host = $('net-host').value.trim();
      $('net-diag-out').textContent = `Resolving DNS for ${host}...`;
      const r = await fetch('/api/sys/dns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, type: 'ALL' }) });
      $('net-diag-out').textContent = JSON.stringify(await r.json(), null, 2);
    });
    $('btn-port-check').addEventListener('click', async () => {
      const host = $('net-host').value.trim();
      const ports = $('net-ports').value.split(',').map(x => Number(x.trim())).filter(Boolean);
      $('net-diag-out').textContent = `Checking TCP ports on ${host}...`;
      const r = await fetch('/api/sys/portcheck', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, ports }) });
      const d = await r.json();
      if (d.error) { $('net-diag-out').textContent = `Error: ${d.error}`; return; }
      $('net-diag-out').textContent = `Host: ${d.host} — ${d.openCount}/${d.checked} open\n` + d.results.map(x => `  Port ${String(x.port).padEnd(6)} ${x.open ? 'OPEN  ' : 'CLOSED'} (${x.latencyMs}ms · ${x.reason})`).join('\n');
    });

    $('net-cidr').addEventListener('input', calcSubnet);
    calcSubnet();

    $('sys-refresh').addEventListener('click', refreshSysMonitor);
    $('sys-sock-filter').addEventListener('input', refreshSysMonitor);
    $('sys-send-ai').addEventListener('click', async () => {
      const r = await fetch('/api/sys/sockets');
      const d = await r.json();
      openTab('ai-net');
      $('ai-net-in').value = (d.sockets || []).slice(0, 60).map(s => `${s.proto} ${s.local} -> ${s.remote} ${s.state} PID=${s.pid}`).join('\n');
      showToast('Loaded live sockets into AI Audit', 'ok');
    });

    ['pq', 'wq', 'lq'].forEach(id => $(id)?.addEventListener('input', renderTables));
    renderTables();

    $('btn-search').addEventListener('click', searchAll);
    $('q').addEventListener('keydown', e => { if (e.key === 'Enter') searchAll(); });
    $('btn-ping').addEventListener('click', pingOllama);
    $('btn-cmd').addEventListener('click', openCmdPalette);
    $('modal-close').addEventListener('click', closeModal);
    $('modal-backdrop').addEventListener('click', e => { if (e.target === $('modal-backdrop')) closeModal(); });

    $('standby-pill').addEventListener('click', async () => {
      const r = await fetch('/api/itkit/standby/unload', { method: 'POST' });
      if (r.ok) { showToast('Idle model unloaded from memory', 'ok'); refreshStandby(); }
    });

    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
      if (e.key === 'Escape') closeModal();
    });

    document.addEventListener('click', e => {
      const openEl = e.target.closest('[data-open]');
      if (openEl) { openTab(openEl.dataset.open); return; }
      const cmdOpen = e.target.closest('[data-cmd-open]');
      if (cmdOpen) { closeModal(); openTab(cmdOpen.dataset.cmdOpen); return; }
      const copyEl = e.target.closest('[data-copy]');
      if (copyEl) { cp(copyEl.dataset.copy, copyEl); return; }
      const copyCode = e.target.closest('[data-copy-code]');
      if (copyCode) { const pre = copyCode.closest('.code-block')?.querySelector('pre'); if (pre) cp(pre.textContent, copyCode); return; }
      const copyOut = e.target.closest('[data-copy-out]');
      if (copyOut) { const el = $(copyOut.dataset.copyOut); cp(el?.dataset.raw || el?.textContent || '', copyOut); return; }
      const targetEl = e.target.closest('[data-target]');
      if (targetEl) { const el = $(targetEl.dataset.target); cp(el?.textContent || el?.value || '', targetEl); return; }
      const exportMd = e.target.closest('[data-export-md]');
      if (exportMd) {
        const id = exportMd.dataset.exportMd;
        const raw = $(id + '-out')?.dataset.raw || '';
        if (!raw) { showToast('Nothing to export yet.', 'warn'); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([raw], { type: 'text/markdown' }));
        a.download = `itkit-${id}.md`;
        a.click();
        return;
      }
      const sampleEl = e.target.closest('[data-sample]');
      if (sampleEl) { const t = AI_TOOLS.find(x => x.id === sampleEl.dataset.sample); if (t) $(t.id + '-in').value = t.sample; return; }
      const runEl = e.target.closest('[data-run]');
      if (runEl) {
        const t = AI_TOOLS.find(x => x.id === runEl.dataset.run);
        if (!t) return;
        const text = $(t.id + '-in').value.trim();
        if (!text) { showToast('Enter input or click Load Sample first.', 'warn'); return; }
        streamOllama({ prompt: `${t.prompt}\n\n${text}`, outEl: $(t.id + '-out'), phaseEl: $(t.id + '-phase'), metricsEl: $(t.id + '-metrics'), progEl: $(t.id + '-prog'), model: t.model, renderMarkdown: true });
        return;
      }
      if (e.target.closest('[data-stop]')) { stopAi(); return; }
      const delSrv = e.target.closest('[data-del-srv]');
      if (delSrv) { wdServers.splice(Number(delSrv.dataset.delSrv), 1); localStorage.setItem('itkit_wd_srv', JSON.stringify(wdServers)); renderServers(); }
    });

    pingOllama();
    refreshStandby();
    refreshOverview();
    refreshDisksHome();
    setInterval(refreshStandby, 5000);
    setInterval(refreshOverview, 2000);
    setInterval(refreshDisksHome, 15000);

    window.ITKIT_PA?.init?.();
    window.ITKIT_HOMELAB?.init?.();
    window.ITKIT_LAYOUT?.init?.();
  }

  document.addEventListener('DOMContentLoaded', init);

  return { openTab, openModal, closeModal, showToast, streamOllama, renderMarkdown, refreshSysMonitor, drawTelemetryChart };
})();
