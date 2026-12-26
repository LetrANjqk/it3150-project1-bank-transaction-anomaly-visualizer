import { formatMoney } from './format.js';

/**
 * Build a deterministic Cytoscape edge ID for a directed merged edge.
 * Uses JSON encoding so account IDs containing underscores or special chars never collide.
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
 * Transform a `TransactionGraph` into Cytoscape.js `{ nodes, edges }` elements.
 * Pure function — runs cleanly in Node.js for unit testing.
 *
 * @param {import('../core/graph.js').TransactionGraph} graph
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
        atms,
        width: scaleValue(edge.totalMoney, maxEdgeMoney, 2, 7),
      },
    };
  });

  return { nodes, edges };
}

/**
 * Compute node/edge highlight sets for the current selection and ATM filter.
 * Pure function — `GraphView` applies these sets as Cytoscape classes.
 *
 * @param {import('../core/graph.js').TransactionGraph} graph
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
