import { FLOAT_EPS } from '../wasm/engine.js';
import { formatMoney } from './format.js';

/**
 * Tạo ID cạnh Cytoscape xác định cho một cạnh có hướng đã gộp.
 * Dùng mã hóa JSON để tránh va chạm khi mã tài khoản chứa dấu gạch dưới hoặc ký tự đặc biệt.
 *
 * @param {string} from
 * @param {string} to
 * @returns {string}
 */
export function makeEdgeId(from, to) {
  return JSON.stringify([from, to]);
}

function scaleValue(value, maxValue, minOut, maxOut) {
  if (!Number.isFinite(value) || !Number.isFinite(maxValue) || maxValue <= 0) {
    return minOut;
  }
  const ratio = Math.min(1, Math.max(0, value / maxValue));
  return Math.round((minOut + ratio * (maxOut - minOut)) * 100) / 100;
}

/**
 * Chuyển đổi `TransactionGraph` thành cấu trúc `{ nodes, edges }` cho Cytoscape.js.
 * Hàm thuần — chạy trực tiếp trên Node.js để kiểm thử đơn vị.
 *
 * @param {import('../wasm/engine.js').TransactionGraph} graph
 * @returns {{ nodes: Array<object>, edges: Array<object> }}
 */
export function buildCytoscapeElements(graph) {
  if (!graph) {
    return { nodes: [], edges: [] };
  }

  const accountIds = graph.getAccounts();
  const rawEdges = graph.getAllEdges();

  let maxVolume = 0;
  const statsByAccount = new Map();
  for (const id of accountIds) {
    const stats = graph.getAccountStats(id);
    if (!stats) continue;
    const totalVolume = stats.totalSent + stats.totalReceived;
    if (totalVolume > maxVolume) {
      maxVolume = totalVolume;
    }
    statsByAccount.set(id, { stats, totalVolume });
  }

  let maxEdgeMoney = 0;
  for (const edge of rawEdges) {
    if (edge.totalMoney > maxEdgeMoney) {
      maxEdgeMoney = edge.totalMoney;
    }
  }

  const nodes = [];
  for (const [id, entry] of statsByAccount.entries()) {
    const { stats, totalVolume } = entry;
    nodes.push({
      group: 'nodes',
      data: {
        id,
        label: id,
        totalSent: stats.totalSent,
        totalReceived: stats.totalReceived,
        totalVolume,
        netFlow: stats.netFlow,
        sentCount: stats.sentCount,
        receivedCount: stats.receivedCount,
        txCount: stats.txCount,
        size: scaleValue(totalVolume, maxVolume, 38, 62),
      },
    });
  }

  const edges = rawEdges.map((edge) => {
    const atmSet = new Set();
    for (const tx of edge.transactions) {
      if (tx.atm) {
        atmSet.add(tx.atm);
      }
    }
    const atms = Array.from(atmSet).sort();
    const moneyText = formatMoney(edge.totalMoney);
    const label = edge.count > 1 ? `${moneyText} (${edge.count} GD)` : moneyText;

    return {
      group: 'edges',
      data: {
        id: makeEdgeId(edge.from, edge.to),
        source: edge.from,
        target: edge.to,
        totalMoney: edge.totalMoney,
        count: edge.count,
        label,
        defaultLabel: label,
        atms,
        width: scaleValue(edge.totalMoney, maxEdgeMoney, 2, 7),
      },
    };
  });

  return { nodes, edges };
}

/**
 * Tính tập đỉnh/cạnh cần tô sáng cho lựa chọn hiện tại và bộ lọc ATM.
 * Hàm thuần — `GraphView` sẽ áp dụng các tập này thành class CSS của Cytoscape.
 *
 * @param {import('../wasm/engine.js').TransactionGraph} graph
 * @param {{ selectedAccount?: string | null, selectedEdge?: { from: string, to: string } | null, activeAtm?: string }} [options]
 */
export function computeHighlightState(graph, options = {}) {
  const rawAccount = typeof options?.selectedAccount === 'string' ? options.selectedAccount.trim() : '';
  const selectedAccount = rawAccount && graph?.hasAccount?.(rawAccount) ? rawAccount : null;

  const candidateEdge =
    options?.selectedEdge &&
    typeof options.selectedEdge.from === 'string' &&
    typeof options.selectedEdge.to === 'string'
      ? graph?.getEdge?.(options.selectedEdge.from.trim(), options.selectedEdge.to.trim())
      : null;

  const activeAtm = typeof options?.activeAtm === 'string' ? options.activeAtm.trim() : '';

  const matchedNodes = new Set();
  const matchedEdges = new Set();
  const outgoingEdges = new Set();
  const incomingEdges = new Set();
  const atmEdges = new Set();
  const atmNodes = new Set();

  if (!graph) {
    return {
      active: false,
      matchedNodes,
      matchedEdges,
      outgoingEdges,
      incomingEdges,
      atmEdges,
      atmNodes,
      selectedNode: null,
      selectedEdgeId: null,
    };
  }

  if (activeAtm) {
    for (const edge of graph.getAllEdges()) {
      const hasAtm = edge.transactions.some((tx) => tx.atm === activeAtm);
      if (hasAtm) {
        const eid = makeEdgeId(edge.from, edge.to);
        atmEdges.add(eid);
        atmNodes.add(edge.from);
        atmNodes.add(edge.to);
        matchedEdges.add(eid);
        matchedNodes.add(edge.from);
        matchedNodes.add(edge.to);
      }
    }
  }

  let selectedEdgeId = null;
  if (candidateEdge) {
    selectedEdgeId = makeEdgeId(candidateEdge.from, candidateEdge.to);
    matchedEdges.add(selectedEdgeId);
    matchedNodes.add(candidateEdge.from);
    matchedNodes.add(candidateEdge.to);
  }

  if (selectedAccount) {
    matchedNodes.add(selectedAccount);
    for (const edge of graph.getAllEdges()) {
      const eid = makeEdgeId(edge.from, edge.to);
      if (edge.from === selectedAccount) {
        outgoingEdges.add(eid);
        matchedEdges.add(eid);
        matchedNodes.add(edge.to);
      } else if (edge.to === selectedAccount) {
        incomingEdges.add(eid);
        matchedEdges.add(eid);
        matchedNodes.add(edge.from);
      }
    }
  }

  const active = Boolean(selectedAccount || selectedEdgeId || atmEdges.size > 0);

  return {
    active,
    matchedNodes,
    matchedEdges,
    outgoingEdges,
    incomingEdges,
    atmEdges,
    atmNodes,
    selectedNode: selectedAccount,
    selectedEdgeId,
  };
}

/**
 * Chuyển đổi một bước mô phỏng của Chức năng 2 (DFS chu trình đơn độ dài k)
 * thành tập trạng thái tô sáng thuần cho Cytoscape.js.
 *
 * @param {object | null} step
 * @param {{ startAccount?: string, overrideCycle?: object | null }} [context]
 */
export function computeCycleStepVisual(step, context = {}) {
  const pathNodes = new Set();
  const cycleNodes = new Set();
  const pathEdges = new Set();
  const cycleEdges = new Set();
  const matchedNodes = new Set();
  const matchedEdges = new Set();

  let startNode = typeof context?.startAccount === 'string' && context.startAccount.trim()
    ? context.startAccount.trim()
    : null;
  let currentNode = null;
  let activeEdgeId = null;
  let prunedEdgeId = null;
  let backtrackEdgeId = null;

  const applyCycleHighlight = (cycle) => {
    if (!cycle) return;
    if (Array.isArray(cycle.nodes)) {
      for (const n of cycle.nodes) {
        cycleNodes.add(n);
        matchedNodes.add(n);
      }
      if (!startNode && cycle.nodes.length > 0) {
        startNode = cycle.nodes[0];
      }
    }
    if (Array.isArray(cycle.edges)) {
      for (const e of cycle.edges) {
        const eid = makeEdgeId(e.from, e.to);
        cycleEdges.add(eid);
        matchedEdges.add(eid);
      }
    }
  };

  const applyPath = (nodes) => {
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
      pathNodes.add(n);
      matchedNodes.add(n);
    }
    for (let i = 0; i < nodes.length - 1; i += 1) {
      const eid = makeEdgeId(nodes[i], nodes[i + 1]);
      pathEdges.add(eid);
      matchedEdges.add(eid);
    }
  };

  const overrideCycle = context?.overrideCycle ?? null;

  if (!step) {
    if (overrideCycle) {
      applyCycleHighlight(overrideCycle);
    }
    return {
      mode: 'cycles',
      active: matchedNodes.size > 0 || matchedEdges.size > 0,
      startNode,
      currentNode,
      pathNodes,
      cycleNodes,
      pathEdges,
      activeEdgeId,
      prunedEdgeId,
      backtrackEdgeId,
      cycleEdges,
      matchedNodes,
      matchedEdges,
    };
  }

  if (Array.isArray(step.path) && step.path.length > 0 && !startNode) {
    startNode = step.path[0];
  }
  if (typeof step.currentNode === 'string' && step.currentNode) {
    currentNode = step.currentNode;
  }

  const edgeIdFromActive = step.activeEdge && step.activeEdge.from && step.activeEdge.to
    ? makeEdgeId(step.activeEdge.from, step.activeEdge.to)
    : null;

  switch (step.type) {
    case 'init': {
      startNode = currentNode || startNode;
      currentNode = startNode;
      if (startNode) {
        matchedNodes.add(startNode);
      }
      break;
    }
    case 'visit': {
      applyPath(step.path);
      if (currentNode) {
        matchedNodes.add(currentNode);
      }
      if (edgeIdFromActive) {
        activeEdgeId = edgeIdFromActive;
        matchedEdges.add(edgeIdFromActive);
      }
      break;
    }
    case 'skip-time': {
      applyPath(step.path);
      if (currentNode) {
        matchedNodes.add(currentNode);
      }
      if (edgeIdFromActive) {
        prunedEdgeId = edgeIdFromActive;
        matchedEdges.add(edgeIdFromActive);
        if (step.activeEdge.from) matchedNodes.add(step.activeEdge.from);
        if (step.activeEdge.to) matchedNodes.add(step.activeEdge.to);
      }
      break;
    }
    case 'backtrack': {
      applyPath(step.path);
      if (currentNode) {
        matchedNodes.add(currentNode);
      }
      if (edgeIdFromActive) {
        backtrackEdgeId = edgeIdFromActive;
        matchedEdges.add(edgeIdFromActive);
        if (step.activeEdge.from) matchedNodes.add(step.activeEdge.from);
        if (step.activeEdge.to) matchedNodes.add(step.activeEdge.to);
      }
      break;
    }
    case 'cycle-found': {
      applyPath(step.path);
      applyCycleHighlight(step.cycle);
      if (edgeIdFromActive) {
        activeEdgeId = edgeIdFromActive;
        matchedEdges.add(edgeIdFromActive);
      }
      break;
    }
    case 'done': {
      if (overrideCycle) {
        applyCycleHighlight(overrideCycle);
      } else if (startNode) {
        matchedNodes.add(startNode);
      }
      break;
    }
    default: {
      applyPath(step.path);
      if (startNode) matchedNodes.add(startNode);
      break;
    }
  }

  return {
    mode: 'cycles',
    active: matchedNodes.size > 0 || matchedEdges.size > 0,
    startNode,
    currentNode,
    pathNodes,
    cycleNodes,
    pathEdges,
    activeEdgeId,
    prunedEdgeId,
    backtrackEdgeId,
    cycleEdges,
    matchedNodes,
    matchedEdges,
  };
}

/**
 * Chuyển đổi một bước mô phỏng của Chức năng 3 (Edmonds-Karp & Min-Cut)
 * thành tập trạng thái tô sáng và nhãn `flow / capacity` cho Cytoscape.js.
 *
 * Lưu ý quan trọng: khi `pathEdge.isReverse === true`, cạnh ngược `from -> to`
 * trên mạng thặng dư thực chất đang hoàn trả luồng của cạnh gốc `to -> from`.
 *
 * @param {object | null} step
 * @param {{ source?: string, sink?: string }} [context]
 */
export function computeMaxFlowStepVisual(step, context = {}) {
  const sourceNode = typeof context?.source === 'string' && context.source.trim()
    ? context.source.trim()
    : null;
  const sinkNode = typeof context?.sink === 'string' && context.sink.trim()
    ? context.sink.trim()
    : null;

  const pathNodes = new Set();
  const forwardPathEdges = new Set();
  const reversePathEdges = new Set();
  const saturatedEdges = new Set();
  const partialFlowEdges = new Set();
  const minCutEdges = new Set();
  const reachableNodes = new Set();
  const unreachableNodes = new Set();
  const edgeLabels = new Map();

  if (!step) {
    return {
      mode: 'maxflow',
      active: false,
      sourceNode,
      sinkNode,
      pathNodes,
      forwardPathEdges,
      reversePathEdges,
      saturatedEdges,
      partialFlowEdges,
      minCutEdges,
      reachableNodes,
      unreachableNodes,
      edgeLabels,
    };
  }

  if (Array.isArray(step.edgeFlows)) {
    for (const e of step.edgeFlows) {
      const eid = makeEdgeId(e.from, e.to);
      edgeLabels.set(eid, `${formatMoney(e.flow)} / ${formatMoney(e.capacity)}`);
      if (e.capacity > FLOAT_EPS && e.capacity - e.flow <= FLOAT_EPS) {
        saturatedEdges.add(eid);
      } else if (e.flow > FLOAT_EPS) {
        partialFlowEdges.add(eid);
      }
    }
  }

  if (Array.isArray(step.pathNodes)) {
    for (const n of step.pathNodes) {
      pathNodes.add(n);
    }
  }

  if (Array.isArray(step.pathEdges)) {
    for (const e of step.pathEdges) {
      if (e.isReverse) {
        // Cạnh ngược từ `e.from -> e.to` hoàn trả luồng trên cạnh gốc `e.to -> e.from`
        reversePathEdges.add(makeEdgeId(e.to, e.from));
      } else {
        forwardPathEdges.add(makeEdgeId(e.from, e.to));
      }
    }
  }

  if (step.type === 'min-cut' && step.minCut) {
    if (Array.isArray(step.minCut.reachable)) {
      for (const n of step.minCut.reachable) {
        reachableNodes.add(n);
      }
    }
    if (Array.isArray(step.minCut.unreachable)) {
      for (const n of step.minCut.unreachable) {
        unreachableNodes.add(n);
      }
    }
    if (Array.isArray(step.minCut.edges)) {
      for (const e of step.minCut.edges) {
        minCutEdges.add(makeEdgeId(e.from, e.to));
      }
    }
  }

  return {
    mode: 'maxflow',
    active: true,
    sourceNode,
    sinkNode,
    pathNodes,
    forwardPathEdges,
    reversePathEdges,
    saturatedEdges,
    partialFlowEdges,
    minCutEdges,
    reachableNodes,
    unreachableNodes,
    edgeLabels,
  };
}
