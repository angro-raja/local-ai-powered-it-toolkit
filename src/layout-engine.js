'use strict';

window.ITKIT_LAYOUT = (() => {
  const TOOL_META = [
    ['home', 'Dashboard'],
    ['packet', 'Packet Analyzer'],
    ['sysmon', 'System & Health'],
    ['netdiag', 'Net Diag & Subnet'],
    ['tlshttp', 'TLS & HTTP Inspector'],
    ['utils', 'IT Utility Box'],
    ['ai-logs', 'Log & Error Analysis'],
    ['ai-net', 'Socket & ARP Audit'],
    ['ai-cfg', 'Config & Security Audit'],
    ['ai-script', 'Script Generator'],
    ['ai-fw', 'Firewall Rules'],
    ['ai-explain', 'CLI Explainer'],
    ['wd-servers', 'Servers & Playbooks'],
    ['ports', 'Ports & Services'],
    ['win', 'Windows CMD'],
    ['linux', 'Linux BASH']
  ];
  const TOOL_NAMES = Object.fromEntries(TOOL_META);

  const $ = id => document.getElementById(id);

  let state = {
    mode: localStorage.getItem('itkit_layout') || 'classic',
    primary: 'home',
    secondary: 'win',
    tertiary: 'netdiag',
    splitPct: Number(localStorage.getItem('itkit_split_pct') || 52),
    tabs: JSON.parse(localStorage.getItem('itkit_wb_tabs') || '["home","packet","sysmon","win"]'),
    maxTile: null
  };

  const panelPool = () => $('panel-pool');
  const getPanel = id => $('tab-' + id);

  function save() {
    localStorage.setItem('itkit_layout', state.mode);
    localStorage.setItem('itkit_split_pct', String(state.splitPct));
    localStorage.setItem('itkit_wb_tabs', JSON.stringify(state.tabs));
  }

  function parkAllPanels() {
    const pool = panelPool();
    if (!pool) return;
    document.querySelectorAll('section.panel').forEach(sec => {
      sec.classList.add('hidden');
      if (sec.parentElement !== pool) pool.appendChild(sec);
    });
  }

  function mountPanel(slotBodyId, toolId) {
    const body = $(slotBodyId);
    const sec = getPanel(toolId);
    if (!body || !sec) return;
    body.appendChild(sec);
    sec.classList.remove('hidden');

    if (toolId === 'packet') setTimeout(() => window.ITKIT_PA?.drawSparkline?.(), 40);
    if (toolId === 'sysmon') window.ITKIT_APP?.refreshSysMonitor?.();
    if (toolId === 'home') setTimeout(() => window.ITKIT_APP?.drawTelemetryChart?.(), 40);
  }

  function syncSidebarActive() {
    document.querySelectorAll('.nav-btn').forEach(b => {
      const id = b.dataset.open;
      const isActive = id === state.primary ||
        (state.mode === 'split' && id === state.secondary) ||
        (state.mode === 'cockpit' && (id === state.secondary || id === state.tertiary));
      b.classList.toggle('active', isActive);
    });
  }

  function fillSelect(sel, selected) {
    if (!sel) return;
    if (!sel.options.length) {
      sel.innerHTML = TOOL_META.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
    }
    sel.value = selected;
  }

  function renderTabsBar() {
    const bar = $('wb-tabbar');
    if (!bar) return;
    const tabsHtml = state.tabs.map(id => {
      const label = TOOL_NAMES[id] || id;
      const active = id === state.primary ? 'active' : '';
      const closeBtn = state.tabs.length > 1 ? `<span class="wb-x" data-wb-close="${id}" title="Close tab">&times;</span>` : '';
      return `<button class="wb-tab ${active}" data-wb-tab="${id}"><span>${label}</span>${closeBtn}</button>`;
    }).join('');
    const opts = TOOL_META.map(([id, name]) => `<option value="${id}">+ Open ${name}</option>`).join('');
    bar.innerHTML = `${tabsHtml}<select class="wb-add" id="wb-add-sel"><option value="">+ Tab...</option>${opts}</select>`;
    $('wb-add-sel')?.addEventListener('change', e => {
      const val = e.target.value;
      if (!val) return;
      if (!state.tabs.includes(val)) state.tabs.push(val);
      state.primary = val;
      save();
      render();
    });
  }

  function render() {
    document.body.setAttribute('data-layout', state.mode);
    document.querySelectorAll('.layout-btn').forEach(b => b.classList.toggle('active', b.dataset.layout === state.mode));

    // Prevent mounting the exact same DOM panel twice in multi-pane views
    if (state.mode === 'split' && state.secondary === state.primary) {
      state.secondary = state.primary === 'packet' ? 'win' : 'packet';
    }
    if (state.mode === 'cockpit') {
      if (state.secondary === state.primary) state.secondary = state.primary === 'sysmon' ? 'netdiag' : 'sysmon';
      if (state.tertiary === state.primary || state.tertiary === state.secondary) {
        const free = TOOL_META.map(x => x[0]).find(id => id !== state.primary && id !== state.secondary);
        if (free) state.tertiary = free;
      }
    }

    parkAllPanels();

    const s1 = $('slot-1'), s2 = $('slot-2'), s3 = $('slot-3'), rz = $('stage-resizer');
    [s1, s2, s3, rz].forEach(s => s?.classList.remove('tile-max', 'tile-hidden'));

    if (state.mode === 'split') {
      $('stage-grid').style.setProperty('--split-left', `${state.splitPct}%`);
      mountPanel('pane-body-1', state.primary);
      mountPanel('pane-body-2', state.secondary);
      fillSelect($('pane-sel-1'), state.primary);
      fillSelect($('pane-sel-2'), state.secondary);
      if (state.maxTile) {
        [s1, s2].forEach(s => {
          if (!s) return;
          if (s.id === state.maxTile) s.classList.add('tile-max');
          else s.classList.add('tile-hidden');
        });
        rz?.classList.add('tile-hidden');
      }
    } else if (state.mode === 'cockpit') {
      mountPanel('pane-body-1', state.primary);
      mountPanel('pane-body-2', state.secondary);
      mountPanel('pane-body-3', state.tertiary);
      fillSelect($('pane-sel-1'), state.primary);
      fillSelect($('pane-sel-2'), state.secondary);
      fillSelect($('pane-sel-3'), state.tertiary);
      if (state.maxTile) {
        [s1, s2, s3].forEach(s => {
          if (!s) return;
          if (s.id === state.maxTile) s.classList.add('tile-max');
          else s.classList.add('tile-hidden');
        });
      }
    } else if (state.mode === 'tabs') {
      if (!state.tabs.includes(state.primary)) state.tabs.push(state.primary);
      renderTabsBar();
      mountPanel('pane-body-1', state.primary);
    } else {
      // classic or zen
      mountPanel('pane-body-1', state.primary);
    }

    syncSidebarActive();
    save();
  }

  function setMode(mode) {
    if (!['classic', 'split', 'cockpit', 'tabs', 'zen'].includes(mode)) return;
    state.maxTile = null;
    if (mode === 'split' && state.primary === 'home') {
      state.primary = 'packet';
      state.secondary = 'win';
    }
    if (mode === 'cockpit' && state.primary === 'home') {
      state.primary = 'packet';
      state.secondary = 'sysmon';
      state.tertiary = 'netdiag';
    }
    state.mode = mode;
    render();
    window.ITKIT_APP?.showToast?.(`UI Mode: ${mode.toUpperCase()}`, 'info');
  }

  function openTool(id) {
    if (!getPanel(id)) return;
    state.primary = id;
    if (state.mode === 'tabs' && !state.tabs.includes(id)) {
      state.tabs.push(id);
    }
    state.maxTile = null;
    render();
  }

  function applyPreset(p, s) {
    state.mode = 'split';
    state.primary = p;
    state.secondary = s;
    render();
  }

  function initResizer() {
    const resizer = $('stage-resizer');
    const grid = $('stage-grid');
    if (!resizer || !grid) return;
    let dragging = false;
    resizer.addEventListener('mousedown', e => {
      dragging = true;
      resizer.classList.add('dragging');
      e.preventDefault();
    });
    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      const rect = grid.getBoundingClientRect();
      const pct = Math.max(25, Math.min(75, ((e.clientX - rect.left) / rect.width) * 100));
      state.splitPct = Math.round(pct * 10) / 10;
      grid.style.setProperty('--split-left', `${state.splitPct}%`);
    });
    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('dragging');
      save();
      window.ITKIT_PA?.drawSparkline?.();
      window.ITKIT_APP?.drawTelemetryChart?.();
    });
  }

  function initZenDrawer() {
    const head = $('zen-drawer-head');
    const drawer = $('zen-drawer');
    if (!head || !drawer) return;
    head.addEventListener('click', () => drawer.classList.toggle('collapsed'));

    $('zen-b64-enc')?.addEventListener('click', () => {
      try { $('zen-b64-out').textContent = btoa(unescape(encodeURIComponent($('zen-b64-in').value))); }
      catch (e) { $('zen-b64-out').textContent = e.message; }
    });
    $('zen-b64-dec')?.addEventListener('click', () => {
      try { $('zen-b64-out').textContent = decodeURIComponent(escape(atob($('zen-b64-in').value.trim()))); }
      catch (e) { $('zen-b64-out').textContent = e.message; }
    });
    $('zen-ping-btn')?.addEventListener('click', async () => {
      const host = $('zen-ping-in').value.trim();
      if (!host) return;
      $('zen-ping-out').textContent = `Pinging ${host}...`;
      try {
        const r = await fetch('/api/sys/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, count: 2 }) });
        const d = await r.json();
        $('zen-ping-out').textContent = d.error ? d.error : `${d.host}: ${d.received}/${d.sent} ok · avg ${d.avgMs ?? 'n/a'}ms · loss ${d.lossPct}%`;
      } catch (e) { $('zen-ping-out').textContent = e.message; }
    });
  }

  function init() {
    // Layout switcher buttons
    document.querySelectorAll('.layout-btn').forEach(btn => {
      btn.addEventListener('click', () => setMode(btn.dataset.layout));
    });

    // Pane selectors
    $('pane-sel-1')?.addEventListener('change', e => { state.primary = e.target.value; render(); });
    $('pane-sel-2')?.addEventListener('change', e => { state.secondary = e.target.value; render(); });
    $('pane-sel-3')?.addEventListener('change', e => { state.tertiary = e.target.value; render(); });

    // Swap split panes
    $('btn-split-swap')?.addEventListener('click', () => {
      [state.primary, state.secondary] = [state.secondary, state.primary];
      render();
    });

    // Split presets
    document.querySelectorAll('[data-split-preset]').forEach(el => {
      el.addEventListener('click', () => {
        const [a, b] = el.dataset.splitPreset.split(',');
        applyPreset(a, b);
      });
    });

    // Tile maximize buttons (Cockpit)
    document.querySelectorAll('[data-tile-max]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tileMax;
        state.maxTile = state.maxTile === id ? null : id;
        render();
      });
    });

    // Tab bar delegation
    $('wb-tabbar')?.addEventListener('click', e => {
      const closeBtn = e.target.closest('[data-wb-close]');
      if (closeBtn) {
        const id = closeBtn.dataset.wbClose;
        state.tabs = state.tabs.filter(t => t !== id);
        if (state.primary === id) state.primary = state.tabs[0] || 'home';
        save();
        render();
        return;
      }
      const tabBtn = e.target.closest('[data-wb-tab]');
      if (tabBtn) {
        state.primary = tabBtn.dataset.wbTab;
        render();
      }
    });

    initResizer();
    initZenDrawer();

    // Respect URL deep link (?tab=..., ?layout=...)
    const qs = new URLSearchParams(window.location.search);
    const qLayout = qs.get('layout');
    const qTab = qs.get('tab');
    if (qLayout && ['classic', 'split', 'cockpit', 'tabs', 'zen'].includes(qLayout)) {
      state.mode = qLayout;
      if (qLayout === 'split' && !qTab) { state.primary = 'packet'; state.secondary = 'win'; }
      if (qLayout === 'cockpit' && !qTab) { state.primary = 'packet'; state.secondary = 'sysmon'; state.tertiary = 'netdiag'; }
    }
    if (qTab && getPanel(qTab)) state.primary = qTab;

    render();
  }

  return { init, render, setMode, openTool, applyPreset, getMode: () => state.mode };
})();
