'use strict';

window.ITKIT_APP = (() => {
  const { AI_TOOLS, KILLER_SCRIPTS, PLAYBOOKS, PORTS, WIN_CMDS, LIN_CMDS } = window.ITKIT_DATA;
  const $ = id => document.getElementById(id);

  let activeController = null;
  let activeTimer = null;
  let cpuHistory = new Array(24).fill(0);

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

  // Safe lightweight Markdown renderer with copyable fenced code blocks
  function renderMarkdown(md) {
    const blocks = [];
    let safe = esc(md || '');
    safe = safe.replace(/```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      const raw = code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
      blocks.push(`<div class="code-block"><div class="code-block-head"><span>${lang || 'code'}</span><button class="btn-sec btn-sm" data-copy-code="${idx}">Copy</button></div><pre data-code-idx="${idx}">${code}</pre></div>`);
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
    const sec = $('tab-' + id);
    if (!sec) return;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.open === id));
    document.querySelectorAll('main > section.panel, #ai-panels > section.panel').forEach(s => s.classList.add('hidden'));
    sec.classList.remove('hidden');
    const dd = document.querySelector(`.nav-btn[data-open="${id}"]`)?.closest('details.nav-group');
    if (dd) dd.open = true;
    if (id === 'packet') window.ITKIT_PA?.drawSparkline?.();
    if (id === 'sysmon') refreshSysMonitor();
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

  async function streamOllama({ prompt, outEl, phaseEl, metricsEl, progEl, renderMarkdown: useMd = true }) {
    stopAi();
    activeController = new AbortController();
    const model = $('ai-model').value || 'qwen3.5:9b';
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
        outEl.innerHTML = `<span style="color:var(--err)">Ollama error: ${esc(err.message)}</span><br/><span class="muted">Tip: Start Ollama and run <code>ollama pull qwen3.5:9b</code>, then click Ping.</span>`;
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
      const names = (d.models || []).map(m => m.name);
      if (names.length) {
        sel.innerHTML = names.map(n => `<option value="${esc(n)}" ${n === prevVal ? 'selected' : ''}>${esc(n)}</option>`).join('');
      }
      pill.textContent = names.length ? `OLLAMA: ${names.length} MODEL${names.length > 1 ? 'S' : ''}` : 'OLLAMA: NO MODELS';
      pill.className = `pill ${names.length ? 'pill-ok' : 'pill-warn'}`;
      $('home-ai-val').textContent = names.length ? sel.value : 'Pull Model';
      $('home-ai-sub').textContent = names.length ? `${names.length} local model(s) ready` : 'Run ollama pull qwen3.5:9b';
    } catch {
      pill.textContent = 'OLLAMA: OFFLINE';
      pill.className = 'pill pill-err';
      $('home-ai-val').textContent = 'Offline';
      $('home-ai-sub').textContent = 'Optional — AI tools need Ollama';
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

  async function refreshOverview() {
    try {
      const r = await fetch('/api/sys/overview', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      $('home-cpu-val').textContent = `${d.cpu.percent.toFixed(1)}%`;
      $('home-cpu-sub').textContent = `${d.cpu.cores} cores · ${d.platform}`;
      $('home-cpu-bar').style.width = `${Math.min(100, d.cpu.percent)}%`;

      $('home-ram-val').textContent = `${d.memory.percent.toFixed(1)}%`;
      $('home-ram-sub').textContent = `${fmtBytes(d.memory.usedBytes)} / ${fmtBytes(d.memory.totalBytes)}`;
      $('home-ram-bar').style.width = `${Math.min(100, d.memory.percent)}%`;

      $('home-net-val').textContent = String(d.network.totalSockets);
      $('home-net-sub').textContent = `${d.network.establishedSockets} est · ${d.network.listeningSockets} listen · ${d.network.arpEntries} ARP`;

      $('rail-cpu').textContent = `${d.cpu.percent.toFixed(0)}%`;
      $('rail-ram').textContent = `${d.memory.percent.toFixed(0)}%`;
      $('rail-uptime').textContent = fmtUptime(d.uptimeSec);

      cpuHistory.push(d.cpu.percent);
      cpuHistory.shift();
    } catch {}
  }

  async function refreshSysMonitor() {
    try {
      const [ovR, sockR, arpR] = await Promise.all([
        fetch('/api/sys/overview'), fetch('/api/sys/sockets'), fetch('/api/sys/arp')
      ]);
      const ov = await ovR.json();
      const sock = await sockR.json();
      const arp = await arpR.json();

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
          <td><span class="pill ${s.proto === 'TCP' ? 'pill-info' : 'pill-warn'}">${esc(s.proto)}</span></td>
          <td class="mono">${esc(s.local)}</td>
          <td class="mono">${esc(s.remote)}</td>
          <td class="mono">${esc(s.state)}</td>
          <td class="mono">${s.pid}</td>
        </tr>
      `).join('') || '<tr><td colspan="5" class="muted">No matching sockets.</td></tr>';

      $('sys-arp-body').innerHTML = (arp.entries || []).map(a => `
        <tr>
          <td class="mono">${esc(a.ip)}</td>
          <td class="mono">${esc(a.mac)}</td>
          <td>${esc(a.type)}</td>
        </tr>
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
        <div id="${t.id}-out" class="md-out"><span class="muted">Output will stream here with formatted Markdown &amp; copyable code blocks.</span></div>
      </section>
    `).join('');
  }

  // IPv4 CIDR / Subnet Calculator
  function calcSubnet() {
    const raw = ($('net-cidr').value || '').trim();
    const m = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
    const out = $('subnet-res');
    if (!m) {
      out.innerHTML = '<div class="sub-card"><small>Error</small><b style="color:var(--err)">Use format x.x.x.x/prefix (e.g. 10.0.10.20/24)</b></div>';
      return;
    }
    const octets = m.slice(1, 5).map(Number);
    const prefix = Number(m[5]);
    if (octets.some(o => o > 255) || prefix > 32) {
      out.innerHTML = '<div class="sub-card"><small>Error</small><b style="color:var(--err)">Invalid IPv4 or prefix length</b></div>';
      return;
    }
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
      ['Network Address', `${intToIp(netInt)}/${prefix}`],
      ['Subnet Mask', intToIp(maskInt)],
      ['Wildcard Mask', intToIp(wildInt)],
      ['Broadcast Address', intToIp(bcastInt)],
      ['Usable Range', `${intToIp(first)} – ${intToIp(last)}`],
      ['Usable Hosts', usable.toLocaleString()]
    ].map(([k, v]) => `<div class="sub-card"><small>${k}</small><b>${v}</b></div>`).join('');
  }

  function renderTables() {
    const pq = ($('pq')?.value || '').toLowerCase();
    $('pb').innerHTML = PORTS.filter(p => p.join(' ').toLowerCase().includes(pq))
      .map(p => `<tr><td class="mono"><b>${p[0]}</b></td><td><span class="pill pill-info">${p[1]}</span></td><td><b>${p[2]}</b></td><td class="muted">${p[3]}</td></tr>`).join('');

    const wq = ($('wq')?.value || '').toLowerCase();
    $('wb').innerHTML = WIN_CMDS.filter(x => x.join(' ').toLowerCase().includes(wq))
      .map(x => `<tr><td class="mono"><b>${esc(x[0])}</b></td><td class="muted">${esc(x[1])}</td><td><button class="btn-sec btn-sm" data-copy="${esc(x[0])}">Copy</button></td></tr>`).join('');

    const lq = ($('lq')?.value || '').toLowerCase();
    $('lb').innerHTML = LIN_CMDS.filter(x => x.join(' ').toLowerCase().includes(lq))
      .map(x => `<tr><td class="mono"><b>${esc(x[0])}</b></td><td class="muted">${esc(x[1])}</td><td><button class="btn-sec btn-sm" data-copy="${esc(x[0])}">Copy</button></td></tr>`).join('');

    const kq = ($('kq')?.value || '').toLowerCase();
    $('klist').innerHTML = KILLER_SCRIPTS.filter(x => `${x.name} ${x.tag} ${x.desc} ${x.cmd}`.toLowerCase().includes(kq))
      .map(x => `
        <div class="ks-card">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><strong>${esc(x.name)}</strong><span class="pill">${esc(x.tag)}</span></div>
          <div class="muted" style="font-size:12px">${esc(x.desc)}</div>
          <pre>${esc(x.cmd)}</pre>
          <div class="row" style="margin:0;margin-top:auto">
            <button class="btn-sec btn-sm" data-copy="${esc(x.cmd)}">Copy</button>
            <a class="btn-sec btn-sm" href="${esc(x.url)}" target="_blank" rel="noreferrer">GitHub</a>
          </div>
        </div>
      `).join('');
  }

  function openCmdPalette() {
    const items = [
      { label: 'Packet Analyzer (Wireshark)', tag: 'LIVE', open: 'packet' },
      { label: 'Live System & Socket Monitor', tag: 'SYS', open: 'sysmon' },
      { label: 'Network Diagnostics (Ping / DNS / Ports / Subnet)', tag: 'NET', open: 'netdiag' },
      ...AI_TOOLS.map(t => ({ label: t.title, tag: t.pill, open: t.id })),
      { label: 'Servers & Playbooks', tag: 'OPS', open: 'wd-servers' },
      { label: 'Zero-Dep Net Audit (PS)', tag: 'PS', open: 'wd-net' },
      { label: 'Ports & Services Reference', tag: 'REF', open: 'ports' },
      { label: 'Windows CMD / PS Manual', tag: 'WIN', open: 'win' },
      { label: 'Linux Bash / CLI Manual', tag: 'LIN', open: 'linux' },
      { label: 'Killer Scripts Library', tag: 'PS', open: 'killer' }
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
    if ('packet analyzer wireshark pcap tshark'.includes(term)) hits.push({ label: 'Packet Analyzer (Wireshark-style)', open: 'packet' });
    if ('system monitor cpu ram sockets arp'.includes(term)) hits.push({ label: 'Live System & Socket Monitor', open: 'sysmon' });
    if ('ping dns port subnet cidr calculator'.includes(term)) hits.push({ label: 'Network Diagnostics', open: 'netdiag' });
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

  function initTheme() {
    const saved = localStorage.getItem('itkit_theme') || 'crimson';
    document.documentElement.setAttribute('data-theme', saved);
    $('btn-theme').textContent = saved === 'cyan' ? 'Crimson' : 'Cyan';
    $('btn-theme').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'cyan' ? 'crimson' : 'cyan';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('itkit_theme', next);
      $('btn-theme').textContent = next === 'cyan' ? 'Crimson' : 'Cyan';
      window.ITKIT_PA?.drawSparkline?.();
    });
  }

  function init() {
    renderAiPanels();
    initTheme();

    // Server Ops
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
    PLAYBOOKS.forEach((p, i) => {
      const o = document.createElement('option');
      o.value = i; o.textContent = p[0];
      $('wd-pb').appendChild(o);
    });
    const showPb = () => { $('wd-pb-code').textContent = PLAYBOOKS[Number($('wd-pb').value) || 0][1]; };
    $('wd-pb').addEventListener('change', showPb);
    showPb();

    const buildNetPs = () => {
      const port = $('wd-port').value.trim();
      const sec = Number($('wd-sec').value) || 0;
      const filt = port ? ` | Where-Object { $_.LocalPort -eq ${port} -or $_.RemotePort -eq ${port} }` : '';
      const pkt = sec > 0 ? `\npktmon filter remove; ${port ? `pktmon filter add -p ${port}; ` : ''}pktmon start --etw -m real-time -o $env:TEMP\\itkit.etl; Start-Sleep -Seconds ${sec}; pktmon stop` : '';
      $('wd-net-code').textContent = `Get-NetTCPConnection${filt} | Select-Object -First 40 LocalAddress,LocalPort,RemoteAddress,RemotePort,State,OwningProcess | Format-Table -AutoSize\nGet-NetNeighbor -AddressFamily IPv4 | Where-Object State -ne "Unreachable" | Format-Table -AutoSize${pkt}`;
    };
    $('wd-port').addEventListener('input', buildNetPs);
    $('wd-sec').addEventListener('input', buildNetPs);
    buildNetPs();

    // Diagnostics actions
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
      const d = await r.json();
      $('net-diag-out').textContent = JSON.stringify(d, null, 2);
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
      const lines = (d.sockets || []).slice(0, 60).map(s => `${s.proto} ${s.local} -> ${s.remote} ${s.state} PID=${s.pid}`).join('\n');
      openTab('ai-net');
      $('ai-net-in').value = lines;
      showToast('Loaded live sockets into AI Audit', 'ok');
    });

    // Tables filters
    ['pq', 'wq', 'lq', 'kq'].forEach(id => $(id)?.addEventListener('input', renderTables));
    renderTables();

    // Global events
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
      if (copyCode) {
        const pre = copyCode.closest('.code-block')?.querySelector('pre');
        if (pre) cp(pre.textContent, copyCode);
        return;
      }
      const copyOut = e.target.closest('[data-copy-out]');
      if (copyOut) {
        const el = $(copyOut.dataset.copyOut);
        cp(el?.dataset.raw || el?.textContent || '', copyOut);
        return;
      }
      const targetEl = e.target.closest('[data-target]');
      if (targetEl) {
        const el = $(targetEl.dataset.target);
        cp(el?.textContent || el?.value || '', targetEl);
        return;
      }
      const exportMd = e.target.closest('[data-export-md]');
      if (exportMd) {
        const id = exportMd.dataset.exportMd;
        const raw = $(id + '-out')?.dataset.raw || '';
        if (!raw) { showToast('Nothing to export yet.', 'warn'); return; }
        const blob = new Blob([raw], { type: 'text/markdown' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `itkit-${id}.md`;
        a.click();
        return;
      }
      const sampleEl = e.target.closest('[data-sample]');
      if (sampleEl) {
        const t = AI_TOOLS.find(x => x.id === sampleEl.dataset.sample);
        if (t) $(t.id + '-in').value = t.sample;
        return;
      }
      const runEl = e.target.closest('[data-run]');
      if (runEl) {
        const t = AI_TOOLS.find(x => x.id === runEl.dataset.run);
        if (!t) return;
        const text = $(t.id + '-in').value.trim();
        if (!text) { showToast('Enter input or click Load Sample first.', 'warn'); return; }
        streamOllama({
          prompt: `${t.prompt}\n\n${text}`,
          outEl: $(t.id + '-out'),
          phaseEl: $(t.id + '-phase'),
          metricsEl: $(t.id + '-metrics'),
          progEl: $(t.id + '-prog'),
          renderMarkdown: true
        });
        return;
      }
      if (e.target.closest('[data-stop]')) { stopAi(); return; }
      const delSrv = e.target.closest('[data-del-srv]');
      if (delSrv) {
        wdServers.splice(Number(delSrv.dataset.delSrv), 1);
        localStorage.setItem('itkit_wd_srv', JSON.stringify(wdServers));
        renderServers();
      }
    });

    // Boot polling
    pingOllama();
    refreshStandby();
    refreshOverview();
    setInterval(refreshStandby, 5000);
    setInterval(refreshOverview, 3000);

    // Initialize Packet Analyzer module
    window.ITKIT_PA?.init?.();

    // Optional URL deep-link (?tab=packet, ?tab=netdiag, ?tab=sysmon, etc.)
    const initialTab = new URLSearchParams(window.location.search).get('tab');
    if (initialTab) openTab(initialTab);
  }

  document.addEventListener('DOMContentLoaded', init);

  return { openTab, openModal, closeModal, showToast, streamOllama, renderMarkdown };
})();
