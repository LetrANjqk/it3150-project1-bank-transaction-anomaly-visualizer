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
 * Khởi tạo module WebAssembly C++17 một lần duy nhất (chạy được trên cả trình duyệt lẫn Node.js).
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
 * Chuyển đổi chuỗi thời gian HH:MM:SS hợp lệ sang số giây trong ngày (0..86399) qua C++ Wasm.
 * Trả về null nếu không hợp lệ.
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
    // Giữ nguyên số âm -0 thành "-0" để C++ phát đúng cảnh báo <= 0
    return Object.is(rawMoney, -0) ? '-0' : String(rawMoney);
  }
  return '';
}

/**
 * Kiểm tra tính hợp lệ 5 trường của một giao dịch qua C++ Wasm.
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
 * Phân tích dữ liệu giao dịch nhiều dòng qua C++ Wasm.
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
 * Đối tượng JS bọc `bank::ResidualGraph` cấp phát trên vùng nhớ Wasm.
 * Nhớ gọi `dispose()` khi dùng xong để giải phóng bộ nhớ native ngay lập tức.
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

    // Đồng bộ lại dữ liệu phản chiếu để các tham chiếu cạnh khớp với luồng mới từ C++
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
 * Đối tượng JS bọc `bank::TransactionGraph` (nằm trong `BankAnalyzer`).
 * Toàn bộ thao tác đồ thị và thuật toán đều chạy trong C++17 WebAssembly.
 * Nhớ gọi `dispose()` khi thay đồ thị mới để giải phóng vùng nhớ Wasm.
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
   * Phân tích văn bản thô và dựng `TransactionGraph` trong một lần gọi C++ Wasm duy nhất.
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
 * Chức năng 1: Sắp xếp tài khoản bằng `std::sort` trong C++ Wasm (O(V log V)).
 */
export function getSortedAccounts(graph, options = {}) {
  const sortBy = typeof options?.sortBy === 'string' ? options.sortBy : 'accountId';
  const order = typeof options?.order === 'string' ? options.order : 'asc';
  return JSON.parse(graph._requireAnalyzer().getSortedAccountsJson(sortBy, order));
}

/**
 * Chức năng 1: Tra cứu thống kê chi tiết và danh sách giao dịch của tài khoản qua C++ Wasm.
 */
export function getAccountDetail(graph, accountId) {
  if (typeof accountId !== 'string') {
    return null;
  }
  return JSON.parse(graph._requireAnalyzer().getAccountDetailJson(accountId));
}

/**
 * Chức năng 1: Lọc danh sách giao dịch theo mã ATM qua C++ Wasm.
 */
export function filterByAtm(graph, atmCode = '') {
  const code = typeof atmCode === 'string' ? atmCode : '';
  return JSON.parse(graph._requireAnalyzer().filterByAtmJson(code));
}

/**
 * Chức năng 1: Lấy danh sách mã ATM đã sắp xếp tăng dần qua C++ Wasm.
 */
export function getAtmList(graph) {
  return JSON.parse(graph._requireAnalyzer().getAtmListJson());
}

/**
 * Chức năng 2: Tìm chu trình đơn có hướng độ dài đúng k (DFS quay lui) qua C++ Wasm.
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
 * Chức năng 3: Tính luồng cực đại Edmonds-Karp & lát cắt Min-Cut qua C++ Wasm.
 */
export function computeMaxFlow(graph, options = {}) {
  const source = typeof options?.source === 'string' ? options.source : '';
  const sink = typeof options?.sink === 'string' ? options.sink : '';
  return JSON.parse(graph._requireAnalyzer().computeMaxFlowJson(source, sink));
}
