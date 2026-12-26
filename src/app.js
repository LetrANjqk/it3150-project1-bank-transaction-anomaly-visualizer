import { initEngine } from './wasm/engine.js';
import { computeHighlightState } from './ui/graph-adapter.js';
import { GraphView } from './ui/graph-view.js';
import { InputPanel } from './ui/input-panel.js';
import { AppState } from './ui/state.js';
import { StatsPanel } from './ui/stats-panel.js';

const FEATURE_HEADERS = {
  stats: {
    title: 'Chức năng 1 — Thống kê & Tra cứu',
    badge: 'Hoạt động',
    badgeClass: 'badge badge-accent',
  },
  cycles: {
    title: 'Chức năng 2 — Chu trình DFS',
    badge: 'Tuần 5',
    badgeClass: 'badge badge-info',
  },
  maxflow: {
    title: 'Chức năng 3 — Max-Flow & Min-Cut',
    badge: 'Tuần 5',
    badgeClass: 'badge badge-info',
  },
};

async function initApp() {
  const overlayEl = document.getElementById('canvas-overlay');
  try {
    await initEngine();
  } catch (err) {
    if (overlayEl) {
      overlayEl.replaceChildren();
      const strong = document.createElement('strong');
      strong.textContent = 'Không thể khởi tạo lõi thuật toán C++ WebAssembly';
      const desc = document.createElement('span');
      desc.textContent = `Chi tiết: ${err?.message ?? String(err)}. Hãy mở ứng dụng qua HTTP server (không mở trực tiếp file://).`;
      overlayEl.append(strong, desc);
      overlayEl.classList.remove('hidden');
    }
    return;
  }

  const appState = new AppState();

  const graphView = new GraphView({
    container: document.getElementById('cy-canvas'),
    overlayEl,
    onSelectNode: (accountId) => appState.selectAccount(accountId),
    onSelectEdge: (from, to) => appState.selectEdge(from, to),
    onClearSelection: () => appState.clearSelection(),
  });

  const inputPanel = new InputPanel(appState);
  const statsPanel = new StatsPanel(appState, {
    onFocusNode: (accountId) => graphView.focusNode(accountId),
  });

  const layoutButtons = Array.from(document.querySelectorAll('[data-layout]'));
  const zoomInBtn = document.getElementById('zoom-in-btn');
  const zoomOutBtn = document.getElementById('zoom-out-btn');
  const fitGraphBtn = document.getElementById('fit-graph-btn');
  const clearSelectionBtn = document.getElementById('clear-selection-btn');
  const liveStatusEl = document.getElementById('live-status');

  const featureTabBtns = Array.from(document.querySelectorAll('[data-feature-tab]'));
  const featurePanels = {
    stats: document.getElementById('feature-panel-stats'),
    cycles: document.getElementById('feature-panel-cycles'),
    maxflow: document.getElementById('feature-panel-maxflow'),
  };
  const rightPanelTitleEl = document.getElementById('right-panel-title');
  const rightPanelBadgeEl = document.getElementById('right-panel-badge');

  for (const btn of layoutButtons) {
    btn.addEventListener('click', () => {
      const layout = btn.dataset.layout;
      if (layout) {
        appState.setLayout(layout);
      }
    });
  }

  zoomInBtn.addEventListener('click', () => graphView.zoomBy(1.25));
  zoomOutBtn.addEventListener('click', () => graphView.zoomBy(0.8));
  fitGraphBtn.addEventListener('click', () => graphView.fit());
  clearSelectionBtn.addEventListener('click', () => appState.clearSelection());

  for (let idx = 0; idx < featureTabBtns.length; idx += 1) {
    const btn = featureTabBtns[idx];
    btn.addEventListener('click', () => {
      const tab = btn.dataset.featureTab;
      if (tab) {
        appState.setActiveFeatureTab(tab);
      }
    });
    btn.addEventListener('keydown', (event) => {
      let nextIdx = -1;
      if (event.key === 'ArrowRight') nextIdx = (idx + 1) % featureTabBtns.length;
      else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + featureTabBtns.length) % featureTabBtns.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = featureTabBtns.length - 1;
      if (nextIdx >= 0) {
        event.preventDefault();
        const target = featureTabBtns[nextIdx];
        target.focus();
        if (target.dataset.featureTab) {
          appState.setActiveFeatureTab(target.dataset.featureTab);
        }
      }
    });
  }

  function syncFeatureTabs(activeTab) {
    for (const btn of featureTabBtns) {
      const isActive = btn.dataset.featureTab === activeTab;
      btn.setAttribute('aria-selected', String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    }
    for (const [key, panel] of Object.entries(featurePanels)) {
      panel.classList.toggle('hidden', key !== activeTab);
    }
    const header = FEATURE_HEADERS[activeTab] ?? FEATURE_HEADERS.stats;
    // Preserve icon SVG by updating text node cleanly
    const icon = rightPanelTitleEl.querySelector('svg');
    rightPanelTitleEl.replaceChildren();
    if (icon) rightPanelTitleEl.appendChild(icon);
    rightPanelTitleEl.appendChild(document.createTextNode(header.title));
    rightPanelBadgeEl.textContent = header.badge;
    rightPanelBadgeEl.className = header.badgeClass;
  }

  function syncLayoutButtons(layoutName) {
    for (const btn of layoutButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.layout === layoutName));
    }
  }

  appState.subscribe((state, meta) => {
    inputPanel.render(state, meta);
    statsPanel.render(state, meta);
    syncFeatureTabs(state.activeFeatureTab);
    syncLayoutButtons(state.layoutName);

    if (meta.graphChanged) {
      graphView.renderGraph(state.graph, state.layoutName);
    } else if (meta.reason === 'layout') {
      graphView.runLayout(state.layoutName);
    }

    if (meta.graphChanged || meta.reason === 'selection' || meta.reason === 'atm') {
      const highlight = computeHighlightState(state.graph, {
        selectedAccount: state.selectedAccount,
        selectedEdge: state.selectedEdge,
        activeAtm: state.activeAtm,
      });
      graphView.applyHighlight(highlight);
    }

    if (state.lastStatusMessage) {
      liveStatusEl.textContent = state.lastStatusMessage;
    }
  });

  // Load default sample dataset on startup
  appState.loadSample('basicCycle');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
