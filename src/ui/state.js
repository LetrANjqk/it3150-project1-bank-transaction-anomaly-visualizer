import { parseTransactions, validateTransactionFields } from '../core/parser.js';
import { TransactionGraph } from '../core/graph.js';
import { VALID_SORT_FIELDS } from '../core/stats.js';
import { SAMPLES } from '../data/samples.js';
import { formatTransactionLine } from './format.js';

const VALID_INPUT_TABS = new Set(['samples', 'paste', 'form']);
const VALID_FEATURE_TABS = new Set(['stats', 'cycles', 'maxflow']);
const VALID_LAYOUTS = new Set(['cose', 'circle', 'breadthfirst', 'grid']);

/**
 * Observable client-side state manager for the visualizer.
 * Keeps `rawText` as the single source of truth so sample loading,
 * text pasting, and form entry remain 100% synchronized.
 */
export class AppState {
  constructor() {
    /** @type {Set<Function>} */
    this.listeners = new Set();

    const emptyParse = parseTransactions('');
    this.state = {
      rawText: '',
      activeSampleId: null,
      parseResult: emptyParse,
      graph: new TransactionGraph([]),
      graphVersion: 0,
      activeInputTab: 'samples',
      activeFeatureTab: 'stats',
      sortBy: 'totalVolume',
      sortOrder: 'desc',
      accountSearch: '',
      activeAtm: '',
      selectedAccount: null,
      selectedEdge: null,
      layoutName: 'cose',
      lastStatusMessage: '',
    };
  }

  getState() {
    return this.state;
  }

  /**
   * Subscribe to state changes. Returns an unsubscribe function.
   *
   * @param {(state: object, meta: { reason: string, graphChanged: boolean }) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  #emit(reason, graphChanged = false) {
    const meta = { reason, graphChanged };
    for (const listener of this.listeners) {
      listener(this.state, meta);
    }
  }

  #applyRawText(rawText, { sampleId = null, statusMessage = '' } = {}) {
    const text = typeof rawText === 'string' ? rawText : '';
    const parseResult = parseTransactions(text);
    const graph = new TransactionGraph(parseResult.transactions);

    const prev = this.state;
    const nextSelectedAccount =
      prev.selectedAccount && graph.hasAccount(prev.selectedAccount) ? prev.selectedAccount : null;

    const nextSelectedEdge =
      prev.selectedEdge && graph.getEdge(prev.selectedEdge.from, prev.selectedEdge.to)
        ? prev.selectedEdge
        : null;

    const nextActiveAtm = prev.activeAtm && graph.atms.has(prev.activeAtm) ? prev.activeAtm : '';

    const summary = graph.getSummary();
    const defaultMsg =
      summary.nodeCount > 0
        ? `Đã nạp ${summary.nodeCount} tài khoản, ${summary.edgeCount} cạnh gộp (${summary.transactionCount} giao dịch hợp lệ).`
        : 'Chưa có giao dịch hợp lệ để hiển thị đồ thị.';

    this.state = {
      ...prev,
      rawText: text,
      activeSampleId: sampleId,
      parseResult,
      graph,
      graphVersion: prev.graphVersion + 1,
      selectedAccount: nextSelectedAccount,
      selectedEdge: nextSelectedEdge,
      activeAtm: nextActiveAtm,
      lastStatusMessage: statusMessage || defaultMsg,
    };

    this.#emit('data', true);
    return { parseResult, graph };
  }

  loadRawText(rawText, options = {}) {
    return this.#applyRawText(rawText, {
      sampleId: options?.sampleId ?? null,
      statusMessage: options?.statusMessage ?? '',
    });
  }

  loadSample(sampleId) {
    const sample = SAMPLES[sampleId];
    if (!sample) {
      return { ok: false, error: `Không tìm thấy bộ dữ liệu mẫu "${sampleId}".` };
    }
    const result = this.#applyRawText(sample.data, {
      sampleId: sample.id,
      statusMessage: `Đã nạp mẫu "${sample.name}".`,
    });
    return { ok: true, sample, ...result };
  }

  clearData() {
    this.#applyRawText('', {
      sampleId: null,
      statusMessage: 'Đã xóa toàn bộ dữ liệu giao dịch.',
    });
  }

  addTransactionFromForm(fields) {
    const validation = validateTransactionFields(fields);
    if (!validation.ok) {
      return validation;
    }

    const line = formatTransactionLine(validation.transaction);
    const current = this.state.rawText;
    const nextText =
      current.trim().length === 0
        ? line
        : `${current.replace(/\s*$/, '')}\n${line}`;

    this.#applyRawText(nextText, {
      sampleId: null,
      statusMessage: `Đã thêm giao dịch ${validation.transaction.from} → ${validation.transaction.to} (${validation.transaction.atm}).`,
    });

    return { ok: true, transaction: validation.transaction, line };
  }

  setSort(sortBy, order = 'desc') {
    const nextSortBy = VALID_SORT_FIELDS.has(sortBy) ? sortBy : 'totalVolume';
    const nextOrder = order === 'asc' ? 'asc' : 'desc';
    if (this.state.sortBy === nextSortBy && this.state.sortOrder === nextOrder) {
      return;
    }
    this.state = {
      ...this.state,
      sortBy: nextSortBy,
      sortOrder: nextOrder,
    };
    this.#emit('sort');
  }

  toggleSort(sortBy) {
    const nextSortBy = VALID_SORT_FIELDS.has(sortBy) ? sortBy : 'totalVolume';
    let nextOrder = nextSortBy === 'accountId' ? 'asc' : 'desc';
    if (this.state.sortBy === nextSortBy) {
      nextOrder = this.state.sortOrder === 'asc' ? 'desc' : 'asc';
    }
    this.setSort(nextSortBy, nextOrder);
  }

  setAccountSearch(query) {
    const nextQuery = typeof query === 'string' ? query : '';
    if (this.state.accountSearch === nextQuery) {
      return;
    }
    this.state = {
      ...this.state,
      accountSearch: nextQuery,
    };
    this.#emit('search');
  }

  setAtmFilter(atmCode) {
    const normalized = typeof atmCode === 'string' ? atmCode.trim() : '';
    const nextAtm =
      normalized && this.state.graph.atms.has(normalized) ? normalized : '';
    if (this.state.activeAtm === nextAtm) {
      return;
    }
    this.state = {
      ...this.state,
      activeAtm: nextAtm,
      lastStatusMessage: nextAtm
        ? `Đang lọc giao dịch qua cây ${nextAtm}.`
        : 'Đã bỏ lọc ATM, hiển thị tất cả giao dịch.',
    };
    this.#emit('atm');
  }

  selectAccount(accountId) {
    const normalized = typeof accountId === 'string' ? accountId.trim() : '';
    const nextAccount =
      normalized && this.state.graph.hasAccount(normalized) ? normalized : null;
    this.state = {
      ...this.state,
      selectedAccount: nextAccount,
      selectedEdge: null,
      lastStatusMessage: nextAccount
        ? `Đang xem chi tiết tài khoản ${nextAccount}.`
        : 'Đã bỏ chọn tài khoản.',
    };
    this.#emit('selection');
  }

  selectEdge(from, to) {
    const cleanFrom = typeof from === 'string' ? from.trim() : '';
    const cleanTo = typeof to === 'string' ? to.trim() : '';
    const edge =
      cleanFrom && cleanTo ? this.state.graph.getEdge(cleanFrom, cleanTo) : null;
    const nextEdge = edge ? { from: edge.from, to: edge.to } : null;
    this.state = {
      ...this.state,
      selectedAccount: null,
      selectedEdge: nextEdge,
      lastStatusMessage: nextEdge
        ? `Đang xem chi tiết cạnh gộp ${nextEdge.from} → ${nextEdge.to} (${edge.count} giao dịch).`
        : 'Đã bỏ chọn cạnh.',
    };
    this.#emit('selection');
  }

  clearDetail() {
    if (!this.state.selectedAccount && !this.state.selectedEdge) {
      return;
    }
    const label = this.state.selectedEdge
      ? `Đã đóng chi tiết cạnh ${this.state.selectedEdge.from} → ${this.state.selectedEdge.to}.`
      : 'Đã đóng chi tiết tài khoản.';
    this.state = {
      ...this.state,
      selectedAccount: null,
      selectedEdge: null,
      lastStatusMessage: label,
    };
    this.#emit('selection');
  }

  clearSelection() {
    if (!this.state.selectedAccount && !this.state.selectedEdge && !this.state.activeAtm) {
      return;
    }
    this.state = {
      ...this.state,
      selectedAccount: null,
      selectedEdge: null,
      activeAtm: '',
      lastStatusMessage: 'Đã bỏ toàn bộ lựa chọn và bộ lọc ATM.',
    };
    this.#emit('selection');
  }

  setLayout(layoutName) {
    const nextLayout = VALID_LAYOUTS.has(layoutName) ? layoutName : 'cose';
    if (this.state.layoutName === nextLayout) {
      return;
    }
    this.state = {
      ...this.state,
      layoutName: nextLayout,
      lastStatusMessage: `Đã chuyển bố cục đồ thị sang ${nextLayout}.`,
    };
    this.#emit('layout');
  }

  setActiveInputTab(tab) {
    if (!VALID_INPUT_TABS.has(tab) || this.state.activeInputTab === tab) {
      return;
    }
    this.state = {
      ...this.state,
      activeInputTab: tab,
    };
    this.#emit('inputTab');
  }

  setActiveFeatureTab(tab) {
    if (!VALID_FEATURE_TABS.has(tab) || this.state.activeFeatureTab === tab) {
      return;
    }
    this.state = {
      ...this.state,
      activeFeatureTab: tab,
    };
    this.#emit('featureTab');
  }
}
