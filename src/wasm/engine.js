import createAlgoModule from './algo.js';

export const FLOAT_EPS = 1e-9;

export const VALID_SORT_FIELDS = new Set([
  'accountId',
  'totalSent',
  'totalReceived',
  'totalVolume',
  'netFlow',
  'txCount',
]);

let wasmModule = null;
let initPromise = null;

function requireModule() {
  if (!wasmModule) {
    throw new Error(
      'WebAssembly engine chưa được khởi tạo. Hãy gọi `await initEngine()` trước khi sử dụng.',
    );
  }
  return wasmModule;
}

/**
 * Initialize the C++17 WebAssembly module once (works in both browser and Node.js).
 *
 * @returns {Promise<object>}
 */
export async function initEngine() {
  if (wasmModule) {
    return wasmModule;
  }
  if (!initPromise) {
    initPromise = createAlgoModule()
      .then((mod) => {
        wasmModule = mod;
        return mod;
      })
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}

export function isEngineReady() {
  return wasmModule !== null;
}

/**
 * Parse a strict HH:MM:SS timestamp into seconds (0..86399) via C++ Wasm.
 * Returns null if invalid.
 *
 * @param {unknown} timeStr
 * @returns {number | null}
 */
export function parseTimeToSeconds(timeStr) {
  if (typeof timeStr !== 'string') {
    return null;
  }
  const seconds = requireModule().parseTimeToSeconds(timeStr);
  return seconds >= 0 ? seconds : null;
}

function serializeMoneyArg(rawMoney) {
  if (typeof rawMoney === 'string') {
    return rawMoney;
  }
  if (typeof rawMoney === 'number') {
    if (!Number.isFinite(rawMoney)) {
      return String(rawMoney);
    }
    // Preserve -0 as "-0" so C++ emits the <= 0 warning accurately
    return Object.is(rawMoney, -0) ? '-0' : String(rawMoney);
  }
  return '';
}

/**
 * Validate the five fields of a single transaction via C++ Wasm.
 *
 * @param {object} fields
 * @param {number | null} [lineNumber=null]
 * @param {string} [raw='']
 */
export function validateTransactionFields(fields, lineNumber = null, raw = '') {
  if (!fields || typeof fields !== 'object') {
    return {
      ok: false,
      severity: 'error',
      issue: {
        lineNumber,
        raw: typeof raw === 'string' ? raw : '',
        field: 'from',
        message: 'Thiếu dữ liệu giao dịch.',
      },
    };
  }

  const from = typeof fields.from === 'string' ? fields.from : '';
  const to = typeof fields.to === 'string' ? fields.to : '';
  const moneyStr = serializeMoneyArg(fields.money);
  const timePoint = typeof fields.timePoint === 'string' ? fields.timePoint : '';
  const atm = typeof fields.atm === 'string' ? fields.atm : '';
  const lineNum = Number.isInteger(lineNumber) && lineNumber > 0 ? lineNumber : 0;
  const rawLine = typeof raw === 'string' ? raw : '';

  const json = requireModule().validateTransactionFieldsJson(
    from,
    to,
    moneyStr,
    timePoint,
    atm,
    lineNum,
    rawLine,
  );
  return JSON.parse(json);
}

/**
 * Parse raw multi-line transaction text via C++ Wasm.
 *
 * @param {unknown} rawText
 */
export function parseTransactions(rawText) {
  const input = typeof rawText === 'string' ? rawText : '';
  return JSON.parse(requireModule().parseTransactionsJson(input));
}

function hydrateSnapshot(target, snapshot) {
  target.accounts = new Set(snapshot.accounts);
  target.atms = new Set(snapshot.atms);
  target.transactions = snapshot.transactions;
  target.adjacency = new Map();
  target.accountStats = new Map();

  for (const acc of snapshot.accounts) {
    target.adjacency.set(acc, new Map());
  }
  for (const edge of snapshot.edges) {
    if (!target.adjacency.has(edge.from)) {
      target.adjacency.set(edge.from, new Map());
    }
    target.adjacency.get(edge.from).set(edge.to, edge);
  }
  for (const [accId, stats] of Object.entries(snapshot.accountStats)) {
    target.accountStats.set(accId, stats);
  }
  target._summary = snapshot.summary;
}

/**
 * JS handle wrapping a C++ `bank::ResidualGraph` allocated on the Wasm heap.
 * Call `dispose()` when done to release native memory immediately.
 */
export class ResidualGraph {
  /**
   * @param {object} wasmResidual
   */
  constructor(wasmResidual) {
    this._wasm = wasmResidual;
    this.nodes = new Set();
    this.adj = new Map();
    this._edgePositions = new WeakMap();
    this._syncFromWasm();
  }

  _syncFromWasm() {
    if (!this._wasm) return;
    const nodeList = JSON.parse(this._wasm.getNodesJson());
    this.nodes = new Set(nodeList);
    this.adj = new Map();
    this._edgePositions = new WeakMap();

    for (const u of nodeList) {
      const edges = JSON.parse(this._wasm.getEdgesJson(u));
      for (let i = 0; i < edges.length; i += 1) {
        this._edgePositions.set(edges[i], { from: u, index: i });
      }
      this.adj.set(u, edges);
    }
  }

  getEdges(u) {
    return this.adj.get(u) ?? [];
  }

  residualCapacity(edge) {
    return edge.capacity - edge.flow;
  }

  augment(edge, delta) {
    if (!this._wasm) {
      throw new Error('ResidualGraph đã bị giải phóng (disposed).');
    }
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new RangeError(`Lưu lượng tăng thêm phải > 0, nhận được: ${delta}.`);
    }
    const pos = this._edgePositions.get(edge);
    if (!pos) {
      throw new RangeError('Không tìm thấy cạnh tương ứng trong mạng thặng dư C++.');
    }

    const errMsg = this._wasm.augment(pos.from, pos.index, delta);
    if (errMsg) {
      throw new RangeError(errMsg);
    }

    // Re-sync mirror state so edge references reflect updated C++ flows
    const fwdEdges = JSON.parse(this._wasm.getEdgesJson(pos.from));
    const updatedFwd = fwdEdges[pos.index];
    edge.flow = updatedFwd.flow;

    const revList = this.adj.get(edge.to);
    if (revList && revList[edge.rev]) {
      const revEdgesWasm = JSON.parse(this._wasm.getEdgesJson(edge.to));
      revList[edge.rev].flow = revEdgesWasm[edge.rev].flow;
    }
  }

  getOriginalEdges() {
    const original = [];
    for (const edgeList of this.adj.values()) {
      for (const edge of edgeList) {
        if (edge.isOriginal) {
          original.push(edge);
        }
      }
    }
    return original;
  }

  dispose() {
    if (this._wasm) {
      this._wasm.delete();
      this._wasm = null;
    }
  }
}

/**
 * JS handle wrapping a C++ `bank::TransactionGraph` (inside `BankAnalyzer`).
 * All graph operations and algorithms execute in C++17 WebAssembly.
 * Call `dispose()` when replacing a graph to free Wasm heap memory.
 */
export class TransactionGraph {
  /**
   * @param {Array<object>} [transactions=[]]
   * @param {object | null} [existingAnalyzer=null]
   * @param {object | null} [preloadedSnapshot=null]
   */
  constructor(transactions = [], existingAnalyzer = null, preloadedSnapshot = null) {
    const wasm = requireModule();
    const ownedAnalyzer = existingAnalyzer === null;
    this._analyzer = existingAnalyzer ?? new wasm.BankAnalyzer();
    this._disposed = false;

    this.accounts = new Set();
    this.adjacency = new Map();
    this.accountStats = new Map();
    this.atms = new Set();
    this.transactions = [];
    this._summary = {
      nodeCount: 0,
      edgeCount: 0,
      transactionCount: 0,
      totalMoney: 0,
      atmCount: 0,
    };

    try {
      if (preloadedSnapshot) {
        hydrateSnapshot(this, preloadedSnapshot);
      } else if (Array.isArray(transactions) && transactions.length > 0) {
        for (const tx of transactions) {
          this._insertIntoWasm(tx);
        }
        this._syncFromWasm();
      }
    } catch (err) {
      if (ownedAnalyzer && this._analyzer) {
        this._analyzer.delete();
        this._analyzer = null;
        this._disposed = true;
      }
      throw err;
    }
  }

  /**
   * Parse raw text and build a `TransactionGraph` in a single C++ Wasm call.
   *
   * @param {string} rawText
   * @returns {{ parseResult: object, graph: TransactionGraph }}
   */
  static fromRawText(rawText) {
    const wasm = requireModule();
    const analyzer = new wasm.BankAnalyzer();
    const input = typeof rawText === 'string' ? rawText : '';
    try {
      const payload = JSON.parse(analyzer.loadRawText(input));
      const graph = new TransactionGraph([], analyzer, payload.snapshot);
      return {
        parseResult: payload.parseResult,
        graph,
      };
    } catch (err) {
      analyzer.delete();
      throw err;
    }
  }

  _insertIntoWasm(tx) {
    if (!tx || typeof tx.from !== 'string' || typeof tx.to !== 'string') {
      return false;
    }
    if (!Number.isFinite(tx.money) || tx.money <= 0) {
      return false;
    }
    const id = Number.isInteger(tx.id) && tx.id > 0 ? tx.id : 0;
    const lineNumber = Number.isInteger(tx.lineNumber) && tx.lineNumber > 0 ? tx.lineNumber : 0;
    const timePoint = typeof tx.timePoint === 'string' ? tx.timePoint : '';
    const timeSeconds = Number.isInteger(tx.timeSeconds) ? tx.timeSeconds : -1;
    const atm = typeof tx.atm === 'string' ? tx.atm : '';

    return this._analyzer.addTransaction(
      id,
      lineNumber,
      tx.from,
      tx.to,
      tx.money,
      timePoint,
      timeSeconds,
      atm,
    );
  }

  _syncFromWasm() {
    if (this._disposed || !this._analyzer) return;
    const snapshot = JSON.parse(this._analyzer.getSnapshotJson());
    hydrateSnapshot(this, snapshot);
  }

  _requireAnalyzer() {
    if (this._disposed || !this._analyzer) {
      throw new Error('TransactionGraph đã bị giải phóng (disposed).');
    }
    return this._analyzer;
  }

  addTransaction(tx) {
    this._requireAnalyzer();
    const added = this._insertIntoWasm(tx);
    if (added) {
      this._syncFromWasm();
    }
    return added;
  }

  getAccounts() {
    return Array.from(this.accounts);
  }

  hasAccount(accountId) {
    return this.accounts.has(accountId);
  }

  getNeighbors(accountId) {
    const outEdges = this.adjacency.get(accountId);
    return outEdges ? Array.from(outEdges.values()) : [];
  }

  getEdge(from, to) {
    return this.adjacency.get(from)?.get(to) ?? null;
  }

  getAllEdges() {
    const edges = [];
    for (const outEdges of this.adjacency.values()) {
      for (const edge of outEdges.values()) {
        edges.push(edge);
      }
    }
    return edges;
  }

  getAccountStats(accountId) {
    return this.accountStats.get(accountId) ?? null;
  }

  getSummary() {
    return { ...this._summary };
  }

  buildResidualGraph() {
    return new ResidualGraph(this._requireAnalyzer().buildResidualGraph());
  }

  dispose() {
    if (!this._disposed && this._analyzer) {
      this._analyzer.delete();
      this._analyzer = null;
      this._disposed = true;
    }
  }
}

/**
 * Feature 1: Sort accounts via C++ `std::sort` in WebAssembly (O(V log V)).
 */
export function getSortedAccounts(graph, options = {}) {
  const sortBy = typeof options?.sortBy === 'string' ? options.sortBy : 'accountId';
  const order = typeof options?.order === 'string' ? options.order : 'asc';
  return JSON.parse(graph._requireAnalyzer().getSortedAccountsJson(sortBy, order));
}

/**
 * Feature 1: Query detailed account stats & transaction list via C++ Wasm.
 */
export function getAccountDetail(graph, accountId) {
  if (typeof accountId !== 'string') {
    return null;
  }
  return JSON.parse(graph._requireAnalyzer().getAccountDetailJson(accountId));
}

/**
 * Feature 1: Filter transactions by ATM code via C++ Wasm.
 */
export function filterByAtm(graph, atmCode = '') {
  const code = typeof atmCode === 'string' ? atmCode : '';
  return JSON.parse(graph._requireAnalyzer().filterByAtmJson(code));
}

/**
 * Feature 1: Sorted ATM code list via C++ Wasm.
 */
export function getAtmList(graph) {
  return JSON.parse(graph._requireAnalyzer().getAtmListJson());
}

/**
 * Feature 2: Simple directed cycles of exact length k (DFS backtracking) via C++ Wasm.
 */
export function findSimpleCycles(graph, options = {}) {
  const startAccount = typeof options?.startAccount === 'string' ? options.startAccount : '';
  const rawK = options?.k;
  const k = Number.isInteger(rawK) ? rawK : 0;
  const requireIncreasingTime = Boolean(options?.requireIncreasingTime);
  const stopOnFirst = Boolean(options?.stopOnFirst);
  const maxCycles = Number.isInteger(options?.maxCycles) && options.maxCycles > 0 ? options.maxCycles : 50;
  const maxSteps = Number.isInteger(options?.maxSteps) && options.maxSteps > 0 ? options.maxSteps : 5000;

  return JSON.parse(
    graph._requireAnalyzer().findSimpleCyclesJson(
      startAccount,
      k,
      requireIncreasingTime,
      stopOnFirst,
      maxCycles,
      maxSteps,
    ),
  );
}

/**
 * Feature 3: Edmonds-Karp Max-Flow & Min-Cut via C++ Wasm.
 */
export function computeMaxFlow(graph, options = {}) {
  const source = typeof options?.source === 'string' ? options.source : '';
  const sink = typeof options?.sink === 'string' ? options.sink : '';
  return JSON.parse(graph._requireAnalyzer().computeMaxFlowJson(source, sink));
}
