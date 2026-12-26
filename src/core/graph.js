export const FLOAT_EPS = 1e-9;

/**
 * Directed weighted graph representing bank accounts and merged transactions.
 * Parallel transactions in the same direction (from -> to) are aggregated into
 * a single edge while preserving every underlying transaction record.
 */
export class TransactionGraph {
  constructor(transactions = []) {
    /** @type {Set<string>} */
    this.accounts = new Set();
    /** @type {Map<string, Map<string, { from: string, to: string, totalMoney: number, count: number, transactions: Array<object> }>>} */
    this.adjacency = new Map();
    /** @type {Map<string, { accountId: string, totalSent: number, totalReceived: number, netFlow: number, sentCount: number, receivedCount: number, txCount: number, transactions: Array<object> }>} */
    this.accountStats = new Map();
    /** @type {Set<string>} */
    this.atms = new Set();
    /** @type {Array<object>} */
    this.transactions = [];

    if (Array.isArray(transactions)) {
      for (const tx of transactions) {
        this.addTransaction(tx);
      }
    }
  }

  #ensureAccount(accountId) {
    if (!this.accounts.has(accountId)) {
      this.accounts.add(accountId);
      this.adjacency.set(accountId, new Map());
      this.accountStats.set(accountId, {
        accountId,
        totalSent: 0,
        totalReceived: 0,
        netFlow: 0,
        sentCount: 0,
        receivedCount: 0,
        txCount: 0,
        transactions: [],
      });
    }
  }

  /**
   * Add a single transaction to the graph.
   * Performs defensive validation against self-transfers and non-positive amounts.
   *
   * @param {{ from: string, to: string, money: number, timePoint?: string, timeSeconds?: number, atm?: string }} tx
   * @returns {boolean} True if the transaction was added, false if ignored.
   */
  addTransaction(tx) {
    if (!tx || typeof tx.from !== 'string' || typeof tx.to !== 'string') {
      return false;
    }

    const from = tx.from.trim();
    const to = tx.to.trim();
    if (!from || !to || from === to || !Number.isFinite(tx.money) || tx.money <= 0) {
      return false;
    }

    const atm = typeof tx.atm === 'string' ? tx.atm.trim() : '';
    const needsAtmNorm = typeof tx.atm === 'string' && atm !== tx.atm;
    const normalizedTx =
      from === tx.from && to === tx.to && !needsAtmNorm
        ? tx
        : { ...tx, from, to, ...(needsAtmNorm ? { atm } : {}) };

    this.#ensureAccount(from);
    this.#ensureAccount(to);

    const outEdges = this.adjacency.get(from);
    let edge = outEdges.get(to);
    if (!edge) {
      edge = {
        from,
        to,
        totalMoney: 0,
        count: 0,
        transactions: [],
      };
      outEdges.set(to, edge);
    }

    edge.totalMoney += normalizedTx.money;
    edge.count += 1;
    edge.transactions.push(normalizedTx);

    const senderStats = this.accountStats.get(from);
    senderStats.totalSent += normalizedTx.money;
    senderStats.sentCount += 1;
    senderStats.txCount += 1;
    senderStats.netFlow = senderStats.totalReceived - senderStats.totalSent;
    senderStats.transactions.push(normalizedTx);

    const receiverStats = this.accountStats.get(to);
    receiverStats.totalReceived += normalizedTx.money;
    receiverStats.receivedCount += 1;
    receiverStats.txCount += 1;
    receiverStats.netFlow = receiverStats.totalReceived - receiverStats.totalSent;
    receiverStats.transactions.push(normalizedTx);

    if (atm) {
      this.atms.add(atm);
    }

    this.transactions.push(normalizedTx);
    return true;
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
    let edgeCount = 0;
    let totalMoney = 0;

    for (const outEdges of this.adjacency.values()) {
      edgeCount += outEdges.size;
      for (const edge of outEdges.values()) {
        totalMoney += edge.totalMoney;
      }
    }

    return {
      nodeCount: this.accounts.size,
      edgeCount,
      transactionCount: this.transactions.length,
      totalMoney,
      atmCount: this.atms.size,
    };
  }

  buildResidualGraph() {
    return new ResidualGraph(this);
  }
}

/**
 * Residual network using paired forward/backward edges linked by reverse index.
 * Properly handles graphs that contain opposing edges (A -> B and B -> A)
 * without overwriting capacities or conflating their flows.
 */
export class ResidualGraph {
  /**
   * @param {TransactionGraph} transactionGraph
   */
  constructor(transactionGraph) {
    /** @type {Set<string>} */
    this.nodes = new Set(transactionGraph.getAccounts());
    /** @type {Map<string, Array<{ from: string, to: string, capacity: number, flow: number, isOriginal: boolean, rev: number }>>} */
    this.adj = new Map();

    for (const node of this.nodes) {
      this.adj.set(node, []);
    }

    for (const edge of transactionGraph.getAllEdges()) {
      const fwdList = this.adj.get(edge.from);
      const revList = this.adj.get(edge.to);
      const fwdIndex = fwdList.length;
      const revIndex = revList.length;

      fwdList.push({
        from: edge.from,
        to: edge.to,
        capacity: edge.totalMoney,
        flow: 0,
        isOriginal: true,
        rev: revIndex,
      });

      revList.push({
        from: edge.to,
        to: edge.from,
        capacity: 0,
        flow: 0,
        isOriginal: false,
        rev: fwdIndex,
      });
    }
  }

  getEdges(u) {
    return this.adj.get(u) ?? [];
  }

  residualCapacity(edge) {
    return edge.capacity - edge.flow;
  }

  /**
   * Push `delta` units of flow along `edge` and subtract `delta` from its paired reverse edge.
   *
   * @param {{ from: string, to: string, capacity: number, flow: number, isOriginal: boolean, rev: number }} edge
   * @param {number} delta
   */
  augment(edge, delta) {
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new RangeError(`Lưu lượng tăng thêm phải > 0, nhận được: ${delta}.`);
    }

    const remaining = this.residualCapacity(edge);
    if (delta > remaining + FLOAT_EPS) {
      throw new RangeError(
        `Lưu lượng tăng thêm (${delta}) vượt quá sức chứa còn lại (${remaining}) trên cạnh ${edge.from} -> ${edge.to}.`,
      );
    }

    const appliedDelta = delta > remaining ? remaining : delta;
    if (appliedDelta <= 0) {
      throw new RangeError(
        `Cạnh ${edge.from} -> ${edge.to} không còn sức chứa thặng dư để tăng luồng.`,
      );
    }
    edge.flow += appliedDelta;
    const revEdge = this.adj.get(edge.to)[edge.rev];
    revEdge.flow -= appliedDelta;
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
}
