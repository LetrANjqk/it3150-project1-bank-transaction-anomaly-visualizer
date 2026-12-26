import { findSimpleCycles } from '../wasm/engine.js';
import { formatMoney } from './format.js';
import { computeCycleStepVisual } from './graph-adapter.js';
import { PlaybackController } from './playback.js';
import { PlaybackBar } from './playback-bar.js';

const CYCLE_STEP_LABELS = {
  init: { label: 'Khởi tạo', badgeClass: 'badge-info' },
  visit: { label: 'Thăm đỉnh', badgeClass: 'badge-info' },
  'skip-time': { label: 'Cắt tỉa giờ', badgeClass: 'badge-warning' },
  'cycle-found': { label: 'Tìm thấy', badgeClass: 'badge-accent' },
  backtrack: { label: 'Quay lui', badgeClass: 'badge-neutral' },
  done: { label: 'Hoàn tất', badgeClass: 'badge-neutral' },
};

function formatCycleStepMeta(step) {
  const parts = [];
  if (Array.isArray(step.path) && step.path.length > 0) {
    parts.push(`Đường đi: ${step.path.join(' → ')}`);
  }
  if (step.activeEdge?.timePoint) {
    parts.push(`Mốc giờ: ${step.activeEdge.timePoint}`);
  }
  if (typeof step.foundCyclesCount === 'number' && step.foundCyclesCount > 0) {
    parts.push(`Đã thấy: ${step.foundCyclesCount}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Bộ điều khiển giao diện Chức năng 2 — Phát hiện chu trình đơn độ dài k (DFS)
 * kèm trình phát mô phỏng từng bước đọc từ mảng `steps[]` của C++ WebAssembly.
 */
export class CyclePanel {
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
    this.overrideCycle = null;
    this.cycleStepIndices = [];

    this.formEl = document.getElementById('cycle-form');
    this.startSelectEl = document.getElementById('cycle-start-select');
    this.kInputEl = document.getElementById('cycle-k-input');
    this.incTimeCheckEl = document.getElementById('cycle-inc-time');
    this.stopFirstCheckEl = document.getElementById('cycle-stop-first');
    this.maxCyclesInputEl = document.getElementById('cycle-max-cycles');
    this.errorEl = document.getElementById('cycle-error');
    this.summaryEl = document.getElementById('cycle-summary');
    this.resultsEl = document.getElementById('cycle-results');
    this.playbackContainerEl = document.getElementById('cycle-playback-container');

    this.controller = new PlaybackController({ baseIntervalMs: 850 });
    this.playbackBar = new PlaybackBar(this.playbackContainerEl, this.controller, {
      idPrefix: 'cycle',
      stepTypeLabels: CYCLE_STEP_LABELS,
      formatMeta: formatCycleStepMeta,
      emptyText: 'Chọn tài khoản xuất phát, nhập độ dài k ≥ 2 rồi nhấn "Chạy DFS chu trình".',
    });

    this.unsubscribePlayback = this.controller.subscribe((pbState) => {
      // Nếu người dùng tự tua sang bước khác bước done thì bỏ ghi đè chu trình
      if (pbState.currentStep && pbState.currentStep.type !== 'done') {
        this.overrideCycle = null;
      }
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

    this.startSelectEl.addEventListener('change', () => this.#clearError());
    this.kInputEl.addEventListener('input', () => this.#clearError());
    this.maxCyclesInputEl.addEventListener('input', () => this.#clearError());
  }

  #clearError() {
    this.errorEl.classList.add('hidden');
    this.errorEl.textContent = '';
  }

  #showError(message) {
    this.errorEl.textContent = message;
    this.errorEl.classList.remove('hidden');
  }

  #syncAccountOptions(graph) {
    const accounts = graph.getAccounts().sort();
    const prevValue = this.startSelectEl.value;
    this.startSelectEl.replaceChildren();

    if (accounts.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Chưa có tài khoản';
      this.startSelectEl.appendChild(opt);
      this.startSelectEl.disabled = true;
      return;
    }

    this.startSelectEl.disabled = false;
    for (const acc of accounts) {
      const opt = document.createElement('option');
      opt.value = acc;
      opt.textContent = acc;
      this.startSelectEl.appendChild(opt);
    }

    if (prevValue && accounts.includes(prevValue)) {
      this.startSelectEl.value = prevValue;
    } else {
      this.startSelectEl.value = accounts[0];
    }
  }

  #handleRun() {
    this.#clearError();
    const { graph } = this.appState.getState();

    if (graph.accounts.size < 2) {
      this.#showError('Cần ít nhất 2 tài khoản hợp lệ trong đồ thị để tìm chu trình đơn.');
      return;
    }

    const startAccount = this.startSelectEl.value.trim();
    if (!startAccount || !graph.hasAccount(startAccount)) {
      this.#showError('Vui lòng chọn tài khoản xuất phát hợp lệ trong đồ thị.');
      return;
    }

    const rawK = this.kInputEl.value.trim();
    const k = Number(rawK);
    if (!rawK || !Number.isInteger(k) || k < 2 || k > 15) {
      this.#showError('Độ dài chu trình k phải là số nguyên từ 2 đến 15.');
      this.kInputEl.focus();
      return;
    }

    const rawMaxCycles = this.maxCyclesInputEl.value.trim();
    const maxCycles = rawMaxCycles ? Number(rawMaxCycles) : 50;
    if (!Number.isInteger(maxCycles) || maxCycles < 1 || maxCycles > 500) {
      this.#showError('Giới hạn số chu trình phải là số nguyên từ 1 đến 500.');
      this.maxCyclesInputEl.focus();
      return;
    }

    const requireIncreasingTime = this.incTimeCheckEl.checked;
    const stopOnFirst = this.stopFirstCheckEl.checked;

    const result = findSimpleCycles(graph, {
      startAccount,
      k,
      requireIncreasingTime,
      stopOnFirst,
      maxCycles,
      maxSteps: 5000,
    });

    if (!result.ok) {
      this.#showError(result.error || 'Không thể chạy thuật toán tìm chu trình.');
      return;
    }

    this.lastResult = result;
    this.overrideCycle = null;
    this.cycleStepIndices = [];
    for (let i = 0; i < result.steps.length; i += 1) {
      if (result.steps[i].type === 'cycle-found') {
        this.cycleStepIndices.push(i);
      }
    }

    this.#renderResults(result);
    this.controller.load(result.steps, { initialIndex: 0, autoPlay: false });

    const summaryMsg =
      `DFS (k=${k}, từ ${startAccount}): tìm được ${result.cycles.length} chu trình, ` +
      `ghi lại ${result.steps.length} bước mô phỏng.`;
    this.onStatus?.(summaryMsg);
  }

  #renderResults(result) {
    this.summaryEl.replaceChildren();
    this.resultsEl.replaceChildren();

    if (!result) {
      this.summaryEl.classList.add('hidden');
      this.resultsEl.classList.add('hidden');
      return;
    }

    this.summaryEl.classList.remove('hidden');
    const cycleBadge = document.createElement('span');
    cycleBadge.className = `badge ${result.cycles.length > 0 ? 'badge-accent' : 'badge-neutral'} mono`;
    cycleBadge.textContent = `${result.cycles.length} chu trình`;

    const stepBadge = document.createElement('span');
    stepBadge.className = 'badge badge-info mono';
    stepBadge.textContent = `${result.steps.length} bước`;

    this.summaryEl.append(cycleBadge, stepBadge);

    if (result.stoppedEarly) {
      const earlyBadge = document.createElement('span');
      earlyBadge.className = 'badge badge-warning';
      earlyBadge.textContent = 'Đã dừng sớm';
      this.summaryEl.appendChild(earlyBadge);
    }

    if (result.stepsTruncated) {
      const truncBadge = document.createElement('span');
      truncBadge.className = 'badge badge-danger';
      truncBadge.textContent = 'Log bị cắt (maxSteps)';
      this.summaryEl.appendChild(truncBadge);
    }

    this.resultsEl.classList.remove('hidden');

    if (result.cycles.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'detail-empty';
      empty.textContent = result.requireIncreasingTime
        ? `Không tìm thấy chu trình đơn độ dài k = ${result.k} từ ${result.startAccount} thỏa ràng buộc thời gian không giảm.`
        : `Không tìm thấy chu trình đơn độ dài k = ${result.k} từ ${result.startAccount}.`;
      this.resultsEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < result.cycles.length; i += 1) {
      const cycle = result.cycles[i];
      const stepIdx = this.cycleStepIndices[i];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-item';
      btn.title = stepIdx !== undefined
        ? 'Nhấn để nhảy tới bước phát hiện chu trình này'
        : 'Bước chi tiết đã bị cắt gọn; nhấn để tô sáng chu trình này trên đồ thị';

      const head = document.createElement('div');
      head.className = 'result-item-head';

      const label = document.createElement('span');
      label.className = 'badge badge-accent mono';
      label.textContent = `Chu trình #${i + 1}`;

      const money = document.createElement('span');
      money.className = 'result-money mono val-pos';
      money.textContent = `Tổng cạnh: ${formatMoney(cycle.totalMoney)}`;

      head.append(label, money);

      const route = document.createElement('div');
      route.className = 'result-route mono';
      route.textContent = cycle.nodes.join(' → ');

      btn.append(head, route);

      const times = cycle.edges
        .map((e) => e.timePoint)
        .filter((t) => typeof t === 'string' && t.length > 0);
      if (times.length > 0) {
        const meta = document.createElement('div');
        meta.className = 'result-meta mono';
        meta.textContent = `Thời gian: ${times.join(' ≤ ')}`;
        btn.appendChild(meta);
      }

      btn.addEventListener('click', () => {
        if (stepIdx !== undefined) {
          this.overrideCycle = null;
          this.controller.seek(stepIdx);
        } else {
          // Gọi last() trước để subscribe không xóa nhầm overrideCycle khi log bị cắt (không có bước done)
          this.controller.last();
          this.overrideCycle = cycle;
          this.onVisualChange?.(this.getCurrentVisual());
        }
      });

      this.resultsEl.appendChild(btn);
    }
  }

  /**
   * Đặt lại danh sách tài khoản và xóa kết quả mô phỏng cũ khi người dùng nạp đồ thị mới.
   *
   * @param {import('../wasm/engine.js').TransactionGraph} graph
   */
  resetForNewGraph(graph) {
    this.#clearError();
    this.lastResult = null;
    this.overrideCycle = null;
    this.cycleStepIndices = [];
    this.#syncAccountOptions(graph);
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
    return computeCycleStepVisual(pbState.currentStep, {
      startAccount: this.lastResult.startAccount,
      overrideCycle: this.overrideCycle,
    });
  }

  destroy() {
    this.unsubscribePlayback?.();
    this.controller.dispose();
    this.playbackBar.destroy();
  }
}
