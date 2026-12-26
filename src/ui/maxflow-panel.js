import { computeMaxFlow } from '../wasm/engine.js';
import { formatMoney } from './format.js';
import { computeMaxFlowStepVisual } from './graph-adapter.js';
import { PlaybackController } from './playback.js';
import { PlaybackBar } from './playback-bar.js';

const MAXFLOW_STEP_LABELS = {
  init: { label: 'Khởi tạo', badgeClass: 'badge-info' },
  'augment-path': { label: 'Đường tăng luồng', badgeClass: 'badge-warning' },
  'flow-updated': { label: 'Cập nhật luồng', badgeClass: 'badge-accent' },
  'min-cut': { label: 'Min-Cut', badgeClass: 'badge-danger' },
};

function formatMaxFlowStepMeta(step) {
  const parts = [];
  if (step.type === 'augment-path' || step.type === 'flow-updated') {
    parts.push(`Bottleneck: ${formatMoney(step.bottleneck)}`);
  }
  parts.push(`Tổng luồng: ${formatMoney(step.totalFlow)}`);
  if (step.type === 'min-cut' && step.minCut) {
    parts.push(`Sức chứa Min-Cut: ${formatMoney(step.minCut.totalCapacity)}`);
  }
  return parts.join(' · ');
}

/**
 * Bộ điều khiển giao diện Chức năng 3 — Luồng cực đại (Edmonds-Karp) & Min-Cut
 * kèm trình phát mô phỏng từng bước đọc từ mảng `steps[]` của C++ WebAssembly.
 */
export class MaxFlowPanel {
  /**
   * @param {import('./state.js').AppState} appState
   * @param {{
   *   onVisualChange?: (visual: object | null) => void,
   *   onStatus?: (message: string) => void,
   * }} [callbacks]
   */
  constructor(appState, callbacks = {}) {
    this.appState = appState;
    this.onVisualChange = callbacks.onVisualChange;
    this.onStatus = callbacks.onStatus;

    this.lastResult = null;
    this.augmentStepIndices = [];
    this.minCutStepIndex = -1;

    this.formEl = document.getElementById('maxflow-form');
    this.sourceSelectEl = document.getElementById('maxflow-source-select');
    this.sinkSelectEl = document.getElementById('maxflow-sink-select');
    this.swapBtn = document.getElementById('maxflow-swap-btn');
    this.errorEl = document.getElementById('maxflow-error');
    this.metricsEl = document.getElementById('maxflow-metrics');
    this.pathsEl = document.getElementById('maxflow-paths');
    this.minCutEl = document.getElementById('maxflow-mincut');
    this.playbackContainerEl = document.getElementById('maxflow-playback-container');

    this.controller = new PlaybackController({ baseIntervalMs: 1000 });
    this.playbackBar = new PlaybackBar(this.playbackContainerEl, this.controller, {
      idPrefix: 'maxflow',
      stepTypeLabels: MAXFLOW_STEP_LABELS,
      formatMeta: formatMaxFlowStepMeta,
      emptyText: 'Chọn nguồn S, đích T (S ≠ T) rồi nhấn "Tính Max-Flow & Min-Cut".',
    });

    this.unsubscribePlayback = this.controller.subscribe((pbState) => {
      this.playbackBar.render(pbState);
      this.onVisualChange?.(this.getCurrentVisual());
    });

    this.#bindEvents();
  }

  #bindEvents() {
    this.formEl.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#handleRun();
    });

    this.swapBtn.addEventListener('click', () => {
      const s = this.sourceSelectEl.value;
      const t = this.sinkSelectEl.value;
      if (!s && !t) return;
      this.sourceSelectEl.value = t;
      this.sinkSelectEl.value = s;
      this.#clearError();
    });

    this.sourceSelectEl.addEventListener('change', () => this.#clearError());
    this.sinkSelectEl.addEventListener('change', () => this.#clearError());
  }

  #clearError() {
    this.errorEl.classList.add('hidden');
    this.errorEl.textContent = '';
  }

  #showError(message) {
    this.errorEl.textContent = message;
    this.errorEl.classList.remove('hidden');
  }

  #populateSelect(selectEl, accounts, preferredValue) {
    selectEl.replaceChildren();
    if (accounts.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Chưa có tài khoản';
      selectEl.appendChild(opt);
      selectEl.disabled = true;
      return;
    }

    selectEl.disabled = false;
    for (const acc of accounts) {
      const opt = document.createElement('option');
      opt.value = acc;
      opt.textContent = acc;
      selectEl.appendChild(opt);
    }

    if (preferredValue && accounts.includes(preferredValue)) {
      selectEl.value = preferredValue;
    }
  }

  #syncEndpointOptions(graph) {
    const accounts = graph.getAccounts().sort();
    const prevSource = this.sourceSelectEl.value;
    const prevSink = this.sinkSelectEl.value;

    this.#populateSelect(this.sourceSelectEl, accounts, prevSource);
    this.#populateSelect(this.sinkSelectEl, accounts, prevSink);

    if (accounts.length > 0) {
      if (!prevSource || !accounts.includes(prevSource)) {
        this.sourceSelectEl.value = accounts[0];
      }
      if (!prevSink || !accounts.includes(prevSink)) {
        this.sinkSelectEl.value = accounts[accounts.length - 1];
      }
      if (accounts.length >= 2 && this.sourceSelectEl.value === this.sinkSelectEl.value) {
        this.sinkSelectEl.value =
          this.sourceSelectEl.value === accounts[0] ? accounts[accounts.length - 1] : accounts[0];
      }
    }

    this.swapBtn.disabled = accounts.length < 2;
  }

  #handleRun() {
    this.#clearError();
    const { graph } = this.appState.getState();

    if (graph.accounts.size < 2) {
      this.#showError('Cần ít nhất 2 tài khoản hợp lệ trong đồ thị để tính luồng cực đại.');
      return;
    }

    const source = this.sourceSelectEl.value.trim();
    const sink = this.sinkSelectEl.value.trim();

    if (!source || !graph.hasAccount(source)) {
      this.#showError('Vui lòng chọn tài khoản nguồn (S) hợp lệ.');
      return;
    }
    if (!sink || !graph.hasAccount(sink)) {
      this.#showError('Vui lòng chọn tài khoản đích (T) hợp lệ.');
      return;
    }
    if (source === sink) {
      this.#showError('Tài khoản nguồn (S) và đích (T) phải khác nhau.');
      this.sinkSelectEl.focus();
      return;
    }

    const result = computeMaxFlow(graph, { source, sink });
    if (!result.ok) {
      this.#showError(result.error || 'Không thể tính luồng cực đại.');
      return;
    }

    this.lastResult = result;
    this.augmentStepIndices = [];
    this.minCutStepIndex = -1;
    for (let i = 0; i < result.steps.length; i += 1) {
      const s = result.steps[i];
      if (s.type === 'augment-path') {
        this.augmentStepIndices.push(i);
      } else if (s.type === 'min-cut') {
        this.minCutStepIndex = i;
      }
    }

    this.#renderResults(result);
    this.controller.load(result.steps, { initialIndex: 0, autoPlay: false });

    const summaryMsg =
      `Edmonds-Karp (${source} → ${sink}): Max-Flow = ${formatMoney(result.maxFlow)}, ` +
      `Min-Cut gồm ${result.minCut.edges.length} cạnh (${result.steps.length} bước).`;
    this.onStatus?.(summaryMsg);
  }

  #buildMetricBox(label, valueText, valueClass = '') {
    const box = document.createElement('div');
    box.className = 'metric-box';
    const labelEl = document.createElement('span');
    labelEl.className = 'metric-label';
    labelEl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = `metric-val ${valueClass}`;
    valEl.textContent = valueText;
    box.append(labelEl, valEl);
    return box;
  }

  #renderResults(result) {
    this.metricsEl.replaceChildren();
    this.pathsEl.replaceChildren();
    this.minCutEl.replaceChildren();

    if (!result) {
      this.metricsEl.classList.add('hidden');
      this.pathsEl.classList.add('hidden');
      this.minCutEl.classList.add('hidden');
      return;
    }

    this.metricsEl.classList.remove('hidden');
    this.metricsEl.append(
      this.#buildMetricBox('Max-Flow', formatMoney(result.maxFlow), 'val-pos'),
      this.#buildMetricBox('Tổng Min-Cut', formatMoney(result.minCut.totalCapacity), 'val-danger'),
      this.#buildMetricBox('Số đường tăng', String(result.augmentingPaths.length), 'val-info'),
    );

    // Danh sách đường tăng luồng (BFS)
    this.pathsEl.classList.remove('hidden');
    const pathsHead = document.createElement('div');
    pathsHead.className = 'section-head';
    const pathsTitle = document.createElement('h4');
    pathsTitle.className = 'section-title';
    pathsTitle.textContent = 'Các đường tăng luồng (BFS)';
    pathsHead.appendChild(pathsTitle);
    this.pathsEl.appendChild(pathsHead);

    if (result.augmentingPaths.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'detail-empty';
      empty.textContent = `Không tồn tại đường đi có sức chứa dư từ ${result.source} đến ${result.sink} (Max-Flow = 0).`;
      this.pathsEl.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'result-list';

      for (let i = 0; i < result.augmentingPaths.length; i += 1) {
        const p = result.augmentingPaths[i];
        const hasReverse = Array.isArray(p.edges) && p.edges.some((e) => e.isReverse);
        const stepIdx = this.augmentStepIndices[i];

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'result-item';
        btn.title = 'Nhấn để nhảy tới bước BFS tìm thấy đường tăng luồng này';

        const head = document.createElement('div');
        head.className = 'result-item-head';

        const leftBadges = document.createElement('div');
        leftBadges.className = 'result-badges';
        const iterBadge = document.createElement('span');
        iterBadge.className = 'badge badge-warning mono';
        iterBadge.textContent = `Lần #${i + 1}`;
        leftBadges.appendChild(iterBadge);

        if (hasReverse) {
          const revBadge = document.createElement('span');
          revBadge.className = 'badge badge-reverse';
          revBadge.textContent = 'Cạnh ngược';
          leftBadges.appendChild(revBadge);
        }

        const bn = document.createElement('span');
        bn.className = 'result-money mono val-pos';
        bn.textContent = `+${formatMoney(p.bottleneck)}`;

        head.append(leftBadges, bn);

        const route = document.createElement('div');
        route.className = 'result-route mono';
        route.textContent = p.nodes.join(' → ');

        btn.append(head, route);

        if (stepIdx !== undefined) {
          btn.addEventListener('click', () => this.controller.seek(stepIdx));
        }

        list.appendChild(btn);
      }

      this.pathsEl.appendChild(list);
    }

    // Hộp tóm tắt lát cắt nhỏ nhất (Min-Cut)
    this.minCutEl.classList.remove('hidden');
    const mcHead = document.createElement('div');
    mcHead.className = 'section-head';
    const mcTitle = document.createElement('h4');
    mcTitle.className = 'section-title';
    mcTitle.textContent = 'Lát cắt nhỏ nhất (Min-Cut)';
    mcHead.appendChild(mcTitle);

    if (this.minCutStepIndex >= 0) {
      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'inline-link-btn';
      jumpBtn.textContent = 'Xem trên đồ thị';
      jumpBtn.addEventListener('click', () => this.controller.seek(this.minCutStepIndex));
      mcHead.appendChild(jumpBtn);
    }

    const setsBox = document.createElement('div');
    setsBox.className = 'mincut-sets mono';

    const reachLine = document.createElement('div');
    reachLine.textContent = `R (tới được): { ${result.minCut.reachable.join(', ')} }`;
    const unreachLine = document.createElement('div');
    unreachLine.textContent = `V \\ R (còn lại): { ${result.minCut.unreachable.join(', ')} }`;
    setsBox.append(reachLine, unreachLine);

    this.minCutEl.append(mcHead, setsBox);

    if (result.minCut.edges.length === 0) {
      const noCut = document.createElement('div');
      noCut.className = 'field-hint';
      noCut.textContent = 'Không có cạnh nào đi từ tập R sang tập V \\ R.';
      this.minCutEl.appendChild(noCut);
    } else {
      const edgeList = document.createElement('div');
      edgeList.className = 'mincut-edge-list';
      for (const e of result.minCut.edges) {
        const row = document.createElement('div');
        row.className = 'mincut-edge-item mono';
        const routeSpan = document.createElement('span');
        routeSpan.textContent = `${e.from} → ${e.to}`;
        const flowSpan = document.createElement('span');
        flowSpan.className = 'val-danger';
        flowSpan.textContent = `${formatMoney(e.flow)} / ${formatMoney(e.capacity)}`;
        row.append(routeSpan, flowSpan);
        edgeList.appendChild(row);
      }
      this.minCutEl.appendChild(edgeList);
    }
  }

  /**
   * Đặt lại danh sách S/T và xóa kết quả mô phỏng cũ khi người dùng nạp đồ thị mới.
   *
   * @param {import('../wasm/engine.js').TransactionGraph} graph
   */
  resetForNewGraph(graph) {
    this.#clearError();
    this.lastResult = null;
    this.augmentStepIndices = [];
    this.minCutStepIndex = -1;
    this.#syncEndpointOptions(graph);
    this.#renderResults(null);
    this.controller.clear();
  }

  pause() {
    this.controller.pause();
  }

  getCurrentVisual() {
    if (!this.lastResult) {
      return null;
    }
    const pbState = this.controller.getState();
    return computeMaxFlowStepVisual(pbState.currentStep, {
      source: this.lastResult.source,
      sink: this.lastResult.sink,
    });
  }

  destroy() {
    this.unsubscribePlayback?.();
    this.controller.dispose();
    this.playbackBar.destroy();
  }
}
