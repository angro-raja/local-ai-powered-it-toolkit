'use strict';

window.ITKIT_LAYOUT = (() => {
  const TOOL_META = [
    ['home', 'Dashboard'],
    ['packet', 'Packet Analyzer'],
    ['sysmon', 'System & Health'],
    ['homelab', 'Homelab Monitor'],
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
  const DESIGNS = ['crimson', 'carbon', 'slate', 'emerald', 'velvet'];
  const $ = id => document.getElementById(id);

  const DEFAULT_TABS = ['home', 'sysmon', 'packet'];

  let state = {
    design: 'carbon',
    primary: localStorage.getItem('itkit_primary') || 'home',
    secondary: localStorage.getItem('itkit_secondary') || 'packet',
    splitOn: localStorage.getItem('itkit_split_on') === '1',
    splitPct: Number(localStorage.getItem('itkit_split_pct') || 52),
    tabs: (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem('itkit_wb_tabs_v2') || 'null');
        return Array.isArray(parsed) && parsed.length ? parsed : [...DEFAULT_TABS];
      } catch {
        return [...DEFAULT_TABS];
      }
    })()
  };

  const getPanel = id => $('tab-' + id);

  function save() {
    localStorage.setItem('itkit_design', state.design);
    localStorage.setItem('itkit_primary', state.primary);
    localStorage.setItem('itkit_secondary', state.secondary);
    localStorage.setItem('itkit_split_on', state.splitOn ? '1' : '0');
    localStorage.setItem('itkit_split_pct', String(state.splitPct));
    localStorage.setItem('itkit_wb_tabs_v2', JSON.stringify(state.tabs));
  }

  function restoreAndTrackSidebarGroups() {
    const groups = Array.from(document.querySelectorAll('aside.rail details.nav-group'));
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('itkit_nav_open') || 'null'); } catch {}
    groups.forEach((g, idx) => {
      const key = g.querySelector('summary .sum-left')?.textContent?.trim() || String(idx);
      if (saved && typeof saved[key] === 'boolean') g.open = saved[key];
      g.addEventListener('toggle', () => {
        const cur = {};
        groups.forEach((el, i) => {
          const k = el.querySelector('summary .sum-left')?.textContent?.trim() || String(i);
          cur[k] = el.open;
        });
        localStorage.setItem('itkit_nav_open', JSON.stringify(cur));
      });
    });
  }

  function parkAllPanels() {
    const pool = $('panel-pool');
    if (!pool) return;
    document.querySelectorAll('section.panel').forEach(sec => {
      sec.classList.add('hidden');
      if (sec.parentElement !== pool) pool.appendChild(sec);
    });
  }

  function mountPanel(bodyId, toolId) {
    const body = $(bodyId);
    const sec = getPanel(toolId);
    if (!body || !sec) return;
    body.appendChild(sec);
    sec.classList.remove('hidden');
    if (toolId === 'packet') setTimeout(() => window.ITKIT_PA?.drawSparkline?.(), 40);
    if (toolId === 'sysmon') window.ITKIT_APP?.refreshSysMonitor?.();
    if (toolId === 'home') setTimeout(() => window.ITKIT_APP?.drawTelemetryChart?.(), 40);
  }

  function fillSelect(sel, selected) {
    if (!sel) return;
    if (!sel.options.length) sel.innerHTML = TOOL_META.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
    sel.value = selected;
  }

  function renderTabsBar() {
    const bar = $('wb-tabbar');
    if (!bar) return;
    const tabsHtml = state.tabs.map(id => {
      const active = id === state.primary ? 'active' : '';
      const closeBtn = state.tabs.length > 1 ? `<span class="wb-x" data-wb-close="${id}" title="Close tab">&times;</span>` : '';
      return `<button class="wb-tab ${active}" data-wb-tab="${id}"><span>${TOOL_NAMES[id] || id}</span>${closeBtn}</button>`;
    }).join('');
    const opts = TOOL_META.map(([id, name]) => `<option value="${id}">+ ${name}</option>`).join('');
    bar.innerHTML = `${tabsHtml}
      <div class="wb-right">
        <button class="btn-sec btn-sm" id="wb-split-toggle" style="${state.splitOn ? 'border-color:var(--accent-line);background:var(--accent-glass);color:#fff' : ''}">
          ${state.splitOn ? '&#9638; Split: ON' : '&#9638; Split'}
        </button>
        <select class="wb-add" id="wb-add-sel"><option value="">+ Tab...</option>${opts}</select>
      </div>`;

    $('wb-add-sel')?.addEventListener('change', e => {
      const val = e.target.value;
      if (!val) return;
      if (!state.tabs.includes(val)) state.tabs.push(val);
      state.primary = val;
      save(); render();
    });
    $('wb-split-toggle')?.addEventListener('click', () => {
      state.splitOn = !state.splitOn;
      if (state.splitOn && state.secondary === state.primary) {
        state.secondary = state.primary === 'win' ? 'packet' : 'win';
      }
      save(); render();
    });
  }

  function applyDesign(name) {
    if (!DESIGNS.includes(name)) name = 'crimson';
    state.design = name;
    document.documentElement.setAttribute('data-design', name);
    document.querySelectorAll('.design-btn').forEach(b => b.classList.toggle('active', b.dataset.design === name));
    save();
    setTimeout(() => {
      window.ITKIT_PA?.drawSparkline?.();
      window.ITKIT_APP?.drawTelemetryChart?.();
    }, 30);
  }

  function render() {
    document.body.classList.toggle('split-on', state.splitOn);
    if (state.splitOn && state.secondary === state.primary) {
      state.secondary = state.primary === 'packet' ? 'win' : 'packet';
    }
    if (!state.tabs.includes(state.primary)) state.tabs.push(state.primary);

    parkAllPanels();
    renderTabsBar();

    if (state.splitOn) {
      $('stage-grid').style.setProperty('--split-left', `${state.splitPct}%`);
      mountPanel('pane-body-1', state.primary);
      mountPanel('pane-body-2', state.secondary);
      fillSelect($('pane-sel-1'), state.primary);
      fillSelect($('pane-sel-2'), state.secondary);
    } else {
      mountPanel('pane-body-1', state.primary);
    }

    document.querySelectorAll('.nav-btn').forEach(b => {
      const id = b.dataset.open;
      b.classList.toggle('active', id === state.primary || (state.splitOn && id === state.secondary));
    });
    save();
  }

  function openTool(id) {
    if (!getPanel(id)) return;
    state.primary = id;
    if (!state.tabs.includes(id)) state.tabs.push(id);
    render();
  }

  function initResizer() {
    const resizer = $('stage-resizer');
    const grid = $('stage-grid');
    if (!resizer || !grid) return;
    let dragging = false;
    resizer.addEventListener('mousedown', e => { dragging = true; resizer.classList.add('dragging'); e.preventDefault(); });
    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      const rect = grid.getBoundingClientRect();
      state.splitPct = Math.round(Math.max(25, Math.min(75, ((e.clientX - rect.left) / rect.width) * 100)) * 10) / 10;
      grid.style.setProperty('--split-left', `${state.splitPct}%`);
    });
    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false; resizer.classList.remove('dragging'); save();
      window.ITKIT_PA?.drawSparkline?.();
      window.ITKIT_APP?.drawTelemetryChart?.();
    });
  }

  function init() {
    document.querySelectorAll('.design-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        applyDesign(btn.dataset.design);
        window.ITKIT_APP?.showToast?.(`Design: ${btn.dataset.design.toUpperCase()}`, 'info');
      });
    });

    $('pane-sel-1')?.addEventListener('change', e => { state.primary = e.target.value; if (!state.tabs.includes(state.primary)) state.tabs.push(state.primary); render(); });
    $('pane-sel-2')?.addEventListener('change', e => { state.secondary = e.target.value; render(); });
    $('btn-split-swap')?.addEventListener('click', () => { [state.primary, state.secondary] = [state.secondary, state.primary]; render(); });

    $('wb-tabbar')?.addEventListener('click', e => {
      const closeBtn = e.target.closest('[data-wb-close]');
      if (closeBtn) {
        const id = closeBtn.dataset.wbClose;
        state.tabs = state.tabs.filter(t => t !== id);
        if (state.primary === id) state.primary = state.tabs[0] || 'home';
        save(); render(); return;
      }
      const tabBtn = e.target.closest('[data-wb-tab]');
      if (tabBtn) { state.primary = tabBtn.dataset.wbTab; render(); }
    });

    initResizer();
    restoreAndTrackSidebarGroups();

    const qs = new URLSearchParams(window.location.search);
    state.design = qs.get('design') || 'carbon';
    if (qs.get('tab') && getPanel(qs.get('tab'))) state.primary = qs.get('tab');
    if (qs.get('split') === '1') state.splitOn = true;
    if (qs.get('sampleLab') === '1') window.ITKIT_HOMELAB?.loadSample?.();

    applyDesign(state.design);
    render();
  }

  return { init, render, openTool, applyDesign };
})();
