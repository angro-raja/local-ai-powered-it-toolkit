'use strict';

window.ITKIT_HOMELAB = (() => {
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'itkit_homelab_nodes_v1';

  const PRESETS = {
    proxmox: { label: 'Proxmox VE', ports: '22,8006', hint: 'https://192.168.1.10:8006', mode: 'proxmox', icon: 'PVE' },
    docker:  { label: 'Linux / Docker', ports: '22,80,443,9000', hint: 'http://192.168.1.20:61208', mode: 'glances', icon: 'DOC' },
    nas:     { label: 'NAS (TrueNAS / Unraid)', ports: '22,80,443,445', hint: 'https://192.168.1.30', mode: 'probe', icon: 'NAS' },
    pi:      { label: 'Raspberry Pi / DNS', ports: '22,53,80', hint: 'http://192.168.1.5:80/admin', mode: 'probe', icon: 'RPI' },
    win:     { label: 'Windows Server', ports: '445,3389,5985', hint: '', mode: 'probe', icon: 'WIN' },
    custom:  { label: 'Custom Host', ports: '22,80,443', hint: '', mode: 'probe', icon: 'SRV' }
  };

  const SAMPLE_LAB = [
    {
      id: 'demo-pve', name: 'pve-01', host: '192.168.10.10', type: 'proxmox', mode: 'proxmox',
      ports: [22, 8006], demo: true, online: true, pingMs: 0.9, lossPct: 0,
      cpuPct: 24.6, memPct: 61.2, diskPct: 48.0, uptime: '18d 4h',
      openPorts: [22, 8006], latency: [0.8, 1.1, 0.9, 1.0, 0.7, 0.9, 1.2, 0.8, 0.9, 0.9],
      meta: '3 VMs · 5 LXCs running'
    },
    {
      id: 'demo-nas', name: 'truenas-01', host: '192.168.10.20', type: 'nas', mode: 'probe',
      ports: [22, 80, 443, 445], demo: true, online: true, pingMs: 1.4, lossPct: 0,
      cpuPct: 9.2, memPct: 72.4, diskPct: 63.5, uptime: '42d 11h',
      openPorts: [22, 80, 443, 445], latency: [1.3, 1.5, 1.2, 1.6, 1.4, 1.3, 1.5, 1.4, 1.2, 1.4],
      meta: 'ZFS tank: ONLINE (14.2 TB free)'
    },
    {
      id: 'demo-doc', name: 'docker-01', host: '192.168.10.30', type: 'docker', mode: 'glances',
      ports: [22, 80, 443, 9000], demo: true, online: true, pingMs: 1.1, lossPct: 0,
      cpuPct: 38.4, memPct: 54.0, diskPct: 31.8, uptime: '11d 9h',
      openPorts: [22, 80, 443, 9000], latency: [1.0, 1.2, 1.5, 1.1, 0.9, 1.2, 1.1, 1.0, 1.3, 1.1],
      meta: '12 containers · Traefik, Grafana, Postgres'
    },
    {
      id: 'demo-pi', name: 'rpi-dns', host: '192.168.10.5', type: 'pi', mode: 'probe',
      ports: [22, 53, 80], demo: true, online: true, pingMs: 2.3, lossPct: 0,
      cpuPct: 14.0, memPct: 28.5, diskPct: 22.1, uptime: '64d 2h',
      openPorts: [22, 53, 80], latency: [2.1, 2.4, 2.2, 2.8, 2.3, 2.0, 2.4, 2.2, 2.5, 2.3],
      meta: 'Pi-hole + WireGuard · 24% blocked'
    },
    {
      id: 'demo-win', name: 'win-dc01', host: '192.168.10.40', type: 'win', mode: 'probe',
      ports: [445, 3389, 5985], demo: true, online: true, pingMs: 1.8, lossPct: 0,
      cpuPct: 19.5, memPct: 49.0, diskPct: 57.2, uptime: '9d 16h',
      openPorts: [445, 3389, 5985], latency: [1.9, 1.7, 2.0, 1.8, 1.9, 1.6, 1.8, 2.1, 1.7, 1.8],
      meta: 'AD DS · DNS · SMB3'
    },
    {
      id: 'demo-bkp', name: 'offsite-bkp', host: '10.8.0.14', type: 'custom', mode: 'probe',
      ports: [22, 443], demo: true, online: false, pingMs: null, lossPct: 100,
      cpuPct: null, memPct: null, diskPct: null, uptime: '—',
      openPorts: [], latency: [12, 14, 15, 0, 0, 0, 0, 0, 0, 0],
      meta: 'Last backup: 6h ago (WireGuard offline)'
    }
  ];

  let nodes = [];
  let pollTimer = null;

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadNodes() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(saved)) nodes = saved;
    } catch { nodes = []; }
  }

  function saveNodes() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes));
  }

  function drawMiniSpark(samples, online) {
    const arr = Array.isArray(samples) && samples.length ? samples : [0, 0];
    const max = Math.max(2, ...arr);
    const w = 120, h = 24;
    const step = w / Math.max(1, arr.length - 1);
    const pts = arr.map((v, i) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`).join(' ');
    const col = online ? '#34d399' : '#f43f5e';
    return `<svg viewBox="0 0 ${w} ${h}" class="hl-spark"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  function barHtml(label, pct, color) {
    if (pct === null || pct === undefined) return '';
    const c = pct >= 85 ? '#f43f5e' : pct >= 70 ? '#fbbf24' : color;
    return `<div class="hl-meter">
      <div class="hl-meter-row"><span>${label}</span><b>${pct.toFixed(1)}%</b></div>
      <div class="disk-track"><div class="disk-fill" style="width:${Math.min(100, pct)}%;background:${c}"></div></div>
    </div>`;
  }

  function renderSummary() {
    const total = nodes.length;
    const online = nodes.filter(n => n.online === true).length;
    const offline = nodes.filter(n => n.online === false).length;
    const pings = nodes.filter(n => typeof n.pingMs === 'number').map(n => n.pingMs);
    const avgPing = pings.length ? `${(pings.reduce((a, b) => a + b, 0) / pings.length).toFixed(1)} ms` : '—';
    const isDemo = nodes.some(n => n.demo);

    $('hl-k-total').textContent = String(total);
    $('hl-k-online').textContent = String(online);
    $('hl-k-offline').textContent = String(offline);
    $('hl-k-ping').textContent = avgPing;
    $('hl-demo-badge')?.classList.toggle('hidden', !isDemo);
  }

  function renderGrid() {
    renderSummary();
    const grid = $('hl-grid');
    if (!grid) return;

    if (!nodes.length) {
      grid.innerHTML = `<div class="hl-empty">
        <strong>No homelab systems added yet</strong>
        <p class="muted">Add any Linux server, Proxmox VE host, NAS, Raspberry Pi, or Windows Server above — or click <b>Load Sample Lab</b> to preview the layout right now.</p>
        <div class="row" style="justify-content:center;margin-top:10px">
          <button class="btn" id="hl-empty-sample">Load Sample Lab</button>
          <button class="btn-sec" id="hl-empty-guide">Copy Glances Docker Agent</button>
        </div>
      </div>`;
      $('hl-empty-sample')?.addEventListener('click', loadSample);
      $('hl-empty-guide')?.addEventListener('click', copyGlancesCmd);
      return;
    }

    grid.innerHTML = nodes.map(n => {
      const preset = PRESETS[n.type] || PRESETS.custom;
      const stCls = n.online === true ? 'pill-ok' : n.online === false ? 'pill-err' : 'pill-warn';
      const stTxt = n.online === true ? 'ONLINE' : n.online === false ? 'OFFLINE' : 'PENDING';
      const portChips = (n.ports || []).map(p => {
        const isOpen = (n.openPorts || []).includes(p);
        return `<span class="hl-port ${isOpen ? 'open' : ''}">:${p}</span>`;
      }).join('');

      return `<div class="hl-card ${n.online === false ? 'is-offline' : ''}">
        <div class="hl-card-head">
          <div class="hl-card-title">
            <span class="hl-ico">${preset.icon}</span>
            <div>
              <strong>${esc(n.name)}${n.demo ? ' <span class="hl-demo-tag">SAMPLE</span>' : ''}</strong>
              <div class="mono muted" style="font-size:11px">${esc(n.host)}</div>
            </div>
          </div>
          <span class="pill ${stCls}">${stTxt}</span>
        </div>

        <div class="hl-lat-row">
          <div><small class="muted">PING</small> <b class="mono">${typeof n.pingMs === 'number' ? n.pingMs.toFixed(1) + ' ms' : '—'}</b></div>
          <div><small class="muted">UP</small> <b class="mono">${esc(n.uptime || '—')}</b></div>
          ${drawMiniSpark(n.latency, n.online !== false)}
        </div>

        <div class="hl-meters">
          ${barHtml('CPU', n.cpuPct, '#f43f5e')}
          ${barHtml('RAM', n.memPct, '#38bdf8')}
          ${barHtml('DISK', n.diskPct, '#34d399')}
        </div>

        <div class="hl-ports">${portChips || '<span class="muted mono" style="font-size:10.5px">No ports configured</span>'}</div>
        ${n.meta ? `<div class="hl-meta mono">${esc(n.meta)}</div>` : ''}

        <div class="hl-actions">
          <button class="btn-sec btn-sm" data-hl-poll="${esc(n.id)}">Check</button>
          <button class="btn-sec btn-sm" data-hl-del="${esc(n.id)}">Remove</button>
        </div>
      </div>`;
    }).join('');
  }

  async function pollNode(node) {
    if (node.demo) {
      if (node.online) {
        const j = (Math.random() - 0.5) * 0.4;
        node.pingMs = Math.max(0.3, Math.round((node.pingMs + j) * 10) / 10);
        node.latency = [...(node.latency || []).slice(-9), node.pingMs];
      }
      renderGrid();
      return;
    }

    try {
      const r = await fetch('/api/homelab/probe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: node.host, ports: node.ports || [22, 80, 443], httpUrl: node.httpUrl || '' })
      });
      const d = await r.json();
      if (d.ping) {
        node.online = Boolean(d.ping.ok);
        node.pingMs = d.ping.avgMs;
        node.lossPct = d.ping.lossPct;
        node.latency = [...(node.latency || []).slice(-9), typeof d.ping.avgMs === 'number' ? d.ping.avgMs : 0];
      }
      if (d.ports?.results) {
        node.openPorts = d.ports.results.filter(p => p.open).map(p => p.port);
      }
      if (d.http && !d.http.error) {
        node.meta = `HTTP ${d.http.statusCode} · ${d.http.latencyMs}ms · Sec ${d.http.securityScore}%`;
      }

      if (node.mode === 'glances' && node.endpoint) {
        const gr = await fetch('/api/homelab/glances', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: node.endpoint })
        });
        const gd = await gr.json();
        if (gd.ok) { node.cpuPct = gd.cpuPct; node.memPct = gd.memPct; node.online = true; }
      } else if (node.mode === 'proxmox' && node.endpoint && node.token) {
        const pr = await fetch('/api/homelab/proxmox', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: node.endpoint, token: node.token })
        });
        const pd = await pr.json();
        if (pd.ok && pd.nodes?.length) {
          const n0 = pd.nodes[0];
          node.cpuPct = n0.cpuPct;
          node.memPct = Math.round((n0.memUsed / Math.max(1, n0.memMax)) * 1000) / 10;
          node.diskPct = Math.round((n0.diskUsed / Math.max(1, n0.diskMax)) * 1000) / 10;
          node.meta = `${pd.guests?.length || 0} VMs/LXCs · ${n0.name}`;
          node.online = true;
        }
      }
    } catch (err) {
      node.online = false;
      node.meta = err.message;
    }
    saveNodes();
    renderGrid();
  }

  async function pollAll() {
    for (const n of nodes) await pollNode(n);
  }

  function loadSample() {
    nodes = JSON.parse(JSON.stringify(SAMPLE_LAB));
    saveNodes();
    renderGrid();
    window.ITKIT_APP?.showToast?.('Loaded sample homelab preview', 'ok');
  }

  function copyGlancesCmd() {
    const cmd = 'docker run -d --name glances --restart unless-stopped -p 61208:61208 -v /var/run/docker.sock:/var/run/docker.sock:ro nicolargo/glances:latest-full glances -w';
    navigator.clipboard?.writeText(cmd);
    window.ITKIT_APP?.showToast?.('Copied Glances Docker command!', 'ok');
  }

  function addNode() {
    const name = $('hl-name').value.trim() || 'node-01';
    const host = $('hl-host').value.trim();
    if (!host) { window.ITKIT_APP?.showToast?.('Enter an IP address or hostname.', 'warn'); return; }
    const type = $('hl-type').value;
    const preset = PRESETS[type] || PRESETS.custom;
    const ports = ($('hl-ports').value || preset.ports).split(',').map(x => Number(x.trim())).filter(p => p >= 1 && p <= 65535);
    const endpoint = $('hl-endpoint').value.trim();
    const token = $('hl-token').value.trim();

    const newNode = {
      id: 'node-' + Date.now(),
      name, host, type, mode: token ? 'proxmox' : (endpoint.includes('61208') ? 'glances' : 'probe'),
      ports, endpoint, token, httpUrl: endpoint && !endpoint.includes('61208') && !token ? endpoint : '',
      online: null, pingMs: null, cpuPct: null, memPct: null, diskPct: null,
      openPorts: [], latency: [], uptime: '—', meta: ''
    };
    nodes.push(newNode);
    saveNodes();
    renderGrid();
    $('hl-name').value = '';
    $('hl-host').value = '';
    $('hl-endpoint').value = '';
    $('hl-token').value = '';
    $('hl-add-drawer')?.classList.add('hidden');
    pollNode(newNode);
    window.ITKIT_APP?.showToast?.(`Added ${name} (${host})`, 'ok');
  }

  function setAutoPoll(sec) {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (sec > 0) pollTimer = setInterval(pollAll, sec * 1000);
  }

  function init() {
    if (!$('tab-homelab')) return;
    loadNodes();
    renderGrid();

    $('hl-toggle-add')?.addEventListener('click', () => $('hl-add-drawer').classList.toggle('hidden'));
    $('hl-type')?.addEventListener('change', e => {
      const p = PRESETS[e.target.value] || PRESETS.custom;
      $('hl-ports').value = p.ports;
      $('hl-endpoint').placeholder = p.hint || 'Optional HTTP / Glances / Proxmox URL';
      $('hl-token-wrap')?.classList.toggle('hidden', e.target.value !== 'proxmox');
    });
    $('hl-add-btn')?.addEventListener('click', addNode);
    $('hl-poll-all')?.addEventListener('click', pollAll);
    $('hl-load-sample')?.addEventListener('click', loadSample);
    $('hl-clear-all')?.addEventListener('click', () => { nodes = []; saveNodes(); renderGrid(); });
    $('hl-copy-agent')?.addEventListener('click', copyGlancesCmd);
    $('hl-interval')?.addEventListener('change', e => setAutoPoll(Number(e.target.value) || 0));

    $('hl-grid')?.addEventListener('click', e => {
      const pollBtn = e.target.closest('[data-hl-poll]');
      if (pollBtn) {
        const n = nodes.find(x => x.id === pollBtn.dataset.hlPoll);
        if (n) pollNode(n);
        return;
      }
      const delBtn = e.target.closest('[data-hl-del]');
      if (delBtn) {
        nodes = nodes.filter(x => x.id !== delBtn.dataset.hlDel);
        saveNodes(); renderGrid();
      }
    });
  }

  return { init, renderGrid, loadSample, pollAll };
})();
