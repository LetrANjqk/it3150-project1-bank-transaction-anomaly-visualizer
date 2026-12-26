import { FLOAT_EPS } from './graph.js';

function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareEdges(a, b) {
  const fromCmp = compareStrings(a.from, b.from);
  return fromCmp !== 0 ? fromCmp : compareStrings(a.to, b.to);
}

function snapshotOriginalEdges(residual) {
  return residual
    .getOriginalEdges()
    .map((edge) => ({
      from: edge.from,
      to: edge.to,
      flow: edge.flow,
      capacity: edge.capacity,
    }))
    .sort(compareEdges);
}

function findShortestAugmentingPath(residual, source, sink) {
  const queue = [source];
  let head = 0;
  /** @type {Map<string, object | null>} */
  const parentEdge = new Map();
  parentEdge.set(source, null);

  while (head < queue.length) {
    const u = queue[head];
    head += 1;

    for (const edge of residual.getEdges(u)) {
      if (!parentEdge.has(edge.to) && residual.residualCapacity(edge) > FLOAT_EPS) {
        parentEdge.set(edge.to, edge);
        if (edge.to === sink) {
          const pathEdges = [];
          let curr = sink;
          while (curr !== source) {
            const e = parentEdge.get(curr);
            pathEdges.push(e);
            curr = e.from;
          }
          pathEdges.reverse();
          return pathEdges;
        }
        queue.push(edge.to);
      }
    }
  }

  return null;
}

function findReachableNodes(residual, source) {
  const visited = new Set([source]);
  const queue = [source];
  let head = 0;

  while (head < queue.length) {
    const u = queue[head];
    head += 1;

    for (const edge of residual.getEdges(u)) {
      if (!visited.has(edge.to) && residual.residualCapacity(edge) > FLOAT_EPS) {
        visited.add(edge.to);
        queue.push(edge.to);
      }
    }
  }

  return visited;
}

/**
 * Compute maximum flow from `source` (S) to `sink` (T) using Edmonds-Karp
 * and derive the minimum s-t cut on the final residual graph, pre-recording
 * self-contained simulation `steps[]`.
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @param {{ source?: string, sink?: string }} [options]
 */
export function computeMaxFlow(graph, options = {}) {
  const source = typeof options?.source === 'string' ? options.source.trim() : '';
  const sink = typeof options?.sink === 'string' ? options.sink.trim() : '';

  if (!source || !graph?.hasAccount?.(source)) {
    return {
      ok: false,
      error: 'Tài khoản nguồn (S) không tồn tại trong đồ thị.',
      source,
      sink,
      maxFlow: 0,
      augmentingPaths: [],
      edgeFlows: [],
      minCut: { reachable: [], unreachable: [], edges: [], totalCapacity: 0 },
      steps: [],
    };
  }

  if (!sink || !graph?.hasAccount?.(sink)) {
    return {
      ok: false,
      error: 'Tài khoản đích (T) không tồn tại trong đồ thị.',
      source,
      sink,
      maxFlow: 0,
      augmentingPaths: [],
      edgeFlows: [],
      minCut: { reachable: [], unreachable: [], edges: [], totalCapacity: 0 },
      steps: [],
    };
  }

  if (source === sink) {
    return {
      ok: false,
      error: 'Tài khoản nguồn (S) và đích (T) phải khác nhau.',
      source,
      sink,
      maxFlow: 0,
      augmentingPaths: [],
      edgeFlows: [],
      minCut: { reachable: [], unreachable: [], edges: [], totalCapacity: 0 },
      steps: [],
    };
  }

  const residual = graph.buildResidualGraph();
  const augmentingPaths = [];
  const steps = [];
  let maxFlow = 0;
  let iteration = 0;

  steps.push({
    index: steps.length,
    type: 'init',
    iteration: 0,
    pathNodes: [],
    pathEdges: [],
    bottleneck: 0,
    totalFlow: 0,
    edgeFlows: snapshotOriginalEdges(residual),
    minCut: null,
    message: `Khởi tạo đồ thị thặng dư để tìm luồng cực đại từ ${source} đến ${sink} (Edmonds-Karp).`,
  });

  while (true) {
    const pathEdgeObjects = findShortestAugmentingPath(residual, source, sink);
    if (!pathEdgeObjects) {
      break;
    }

    let bottleneck = Infinity;
    for (const edge of pathEdgeObjects) {
      const rem = residual.residualCapacity(edge);
      if (rem < bottleneck) {
        bottleneck = rem;
      }
    }

    if (!Number.isFinite(bottleneck) || bottleneck <= FLOAT_EPS) {
      break;
    }

    iteration += 1;
    const pathNodes = [source, ...pathEdgeObjects.map((e) => e.to)];
    const pathEdges = pathEdgeObjects.map((e) => ({
      from: e.from,
      to: e.to,
      isReverse: !e.isOriginal,
      residualBefore: residual.residualCapacity(e),
    }));
    const hasReverseEdge = pathEdges.some((e) => e.isReverse);

    steps.push({
      index: steps.length,
      type: 'augment-path',
      iteration,
      pathNodes,
      pathEdges,
      bottleneck,
      totalFlow: maxFlow,
      edgeFlows: snapshotOriginalEdges(residual),
      minCut: null,
      message: `Lần ${iteration}: BFS tìm thấy đường tăng luồng ${pathNodes.join(' -> ')} với bottleneck = ${bottleneck}${hasReverseEdge ? ' (có đi qua cạnh ngược để hoàn trả luồng)' : ''}.`,
    });

    for (const edge of pathEdgeObjects) {
      residual.augment(edge, bottleneck);
    }
    maxFlow += bottleneck;

    augmentingPaths.push({
      nodes: pathNodes,
      edges: pathEdges,
      bottleneck,
    });

    steps.push({
      index: steps.length,
      type: 'flow-updated',
      iteration,
      pathNodes,
      pathEdges,
      bottleneck,
      totalFlow: maxFlow,
      edgeFlows: snapshotOriginalEdges(residual),
      minCut: null,
      message: `Cập nhật luồng +${bottleneck} dọc theo ${pathNodes.join(' -> ')}. Tổng luồng hiện tại: ${maxFlow}.`,
    });
  }

  const reachableSet = findReachableNodes(residual, source);
  const reachable = Array.from(reachableSet).sort(compareStrings);
  const unreachable = Array.from(residual.nodes)
    .filter((node) => !reachableSet.has(node))
    .sort(compareStrings);

  const minCutEdges = residual
    .getOriginalEdges()
    .filter((edge) => reachableSet.has(edge.from) && !reachableSet.has(edge.to))
    .map((edge) => ({
      from: edge.from,
      to: edge.to,
      capacity: edge.capacity,
      flow: edge.flow,
    }))
    .sort(compareEdges);

  const totalCapacity = minCutEdges.reduce((sum, edge) => sum + edge.capacity, 0);
  const minCut = {
    reachable,
    unreachable,
    edges: minCutEdges,
    totalCapacity,
  };
  const finalEdgeFlows = snapshotOriginalEdges(residual);

  steps.push({
    index: steps.length,
    type: 'min-cut',
    iteration,
    pathNodes: [],
    pathEdges: [],
    bottleneck: 0,
    totalFlow: maxFlow,
    edgeFlows: finalEdgeFlows,
    minCut,
    message: `Không còn đường tăng luồng. Max-Flow = ${maxFlow}; Min-Cut gồm ${minCutEdges.length} cạnh với tổng sức chứa = ${totalCapacity}.`,
  });

  return {
    ok: true,
    source,
    sink,
    maxFlow,
    augmentingPaths,
    edgeFlows: finalEdgeFlows,
    minCut,
    steps,
  };
}
