function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Pick the transaction on an edge with the smallest valid `timeSeconds`
 * satisfying `timeSeconds >= minTimeSeconds` (or any valid time if null).
 *
 * @param {{ transactions: Array<object> }} edge
 * @param {number | null} minTimeSeconds
 * @returns {object | null}
 */
function pickEarliestValidTx(edge, minTimeSeconds) {
  let best = null;
  for (const tx of edge.transactions) {
    if (!Number.isFinite(tx.timeSeconds)) {
      continue;
    }
    if (minTimeSeconds !== null && tx.timeSeconds < minTimeSeconds) {
      continue;
    }
    if (best === null || tx.timeSeconds < best.timeSeconds) {
      best = tx;
    }
  }
  return best;
}

function buildEdgeInfo(edge, chosenTx) {
  return {
    from: edge.from,
    to: edge.to,
    totalMoney: edge.totalMoney,
    count: edge.count,
    timePoint: chosenTx?.timePoint ?? null,
    timeSeconds: Number.isFinite(chosenTx?.timeSeconds) ? chosenTx.timeSeconds : null,
    txMoney: chosenTx?.money ?? null,
    atm: chosenTx?.atm ?? null,
  };
}

/**
 * Find simple directed cycles of exact length `k` starting and ending at `startAccount`
 * using backtracking DFS, pre-recording self-contained simulation `steps[]`.
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @param {{
 *   startAccount: string,
 *   k: number,
 *   requireIncreasingTime?: boolean,
 *   stopOnFirst?: boolean,
 *   maxCycles?: number,
 *   maxSteps?: number,
 * }} [options]
 */
export function findSimpleCycles(graph, options = {}) {
  const startAccount =
    typeof options?.startAccount === 'string' ? options.startAccount.trim() : '';
  const k = options?.k;
  const requireIncreasingTime = Boolean(options?.requireIncreasingTime);
  const stopOnFirst = Boolean(options?.stopOnFirst);
  const effectiveMaxCycles =
    Number.isInteger(options?.maxCycles) && options.maxCycles > 0 ? options.maxCycles : 50;
  const effectiveMaxSteps =
    Number.isInteger(options?.maxSteps) && options.maxSteps > 0 ? options.maxSteps : 5000;

  if (!startAccount || !graph?.hasAccount?.(startAccount)) {
    return {
      ok: false,
      error: 'Tài khoản xuất phát không tồn tại trong đồ thị.',
      cycles: [],
      steps: [],
      stepsTruncated: false,
      stoppedEarly: false,
    };
  }

  if (!Number.isInteger(k) || k < 2) {
    return {
      ok: false,
      error: 'Độ dài chu trình k phải là số nguyên >= 2.',
      cycles: [],
      steps: [],
      stepsTruncated: false,
      stoppedEarly: false,
    };
  }

  const cycles = [];
  const steps = [];
  let stepsTruncated = false;
  let stoppedEarly = false;

  const path = [startAccount];
  const visited = new Set([startAccount]);
  const edgePath = [];

  function recordStep({ type, currentNode, activeEdge = null, cycle = null, message }) {
    if (steps.length < effectiveMaxSteps) {
      steps.push({
        index: steps.length,
        type,
        currentNode,
        path: [...path],
        activeEdge,
        foundCyclesCount: cycles.length,
        cycle,
        message,
      });
    } else {
      stepsTruncated = true;
    }
  }

  function getSortedNeighbors(accountId) {
    return graph.getNeighbors(accountId).sort((a, b) => compareStrings(a.to, b.to));
  }

  recordStep({
    type: 'init',
    currentNode: startAccount,
    message: `Bắt đầu tìm chu trình đơn độ dài k = ${k} từ tài khoản ${startAccount}${requireIncreasingTime ? ' (ràng buộc thời gian không giảm t1 <= ... <= tk)' : ''}.`,
  });

  function dfs(currentNode, prevTimeSeconds) {
    if (stoppedEarly) {
      return;
    }

    if (path.length === k) {
      const closingEdge = graph.getEdge(currentNode, startAccount);
      if (!closingEdge) {
        return;
      }

      const chosenTx = requireIncreasingTime
        ? pickEarliestValidTx(closingEdge, prevTimeSeconds)
        : (closingEdge.transactions[0] ?? null);

      if (requireIncreasingTime && !chosenTx) {
        recordStep({
          type: 'skip-time',
          currentNode,
          activeEdge: { from: currentNode, to: startAccount },
          message: `Bỏ qua cạnh đóng chu trình ${currentNode} -> ${startAccount} vì không có giao dịch nào có thời điểm >= bước trước.`,
        });
        return;
      }

      const closingEdgeInfo = buildEdgeInfo(closingEdge, chosenTx);
      const cycleNodes = [...path, startAccount];
      const cycleEdges = [...edgePath, closingEdgeInfo];
      const totalMoney = cycleEdges.reduce((sum, e) => sum + e.totalMoney, 0);
      const cycle = {
        nodes: cycleNodes,
        edges: cycleEdges,
        totalMoney,
      };

      cycles.push(cycle);
      recordStep({
        type: 'cycle-found',
        currentNode,
        activeEdge: closingEdgeInfo,
        cycle,
        message: `Tìm thấy chu trình #${cycles.length}: ${cycleNodes.join(' -> ')} (tổng tiền cạnh: ${totalMoney}).`,
      });

      if (stopOnFirst || cycles.length >= effectiveMaxCycles) {
        stoppedEarly = true;
      }
      return;
    }

    const neighbors = getSortedNeighbors(currentNode);
    for (const edge of neighbors) {
      if (stoppedEarly) {
        break;
      }

      if (visited.has(edge.to)) {
        continue;
      }

      const chosenTx = requireIncreasingTime
        ? pickEarliestValidTx(edge, prevTimeSeconds)
        : (edge.transactions[0] ?? null);

      if (requireIncreasingTime && !chosenTx) {
        recordStep({
          type: 'skip-time',
          currentNode,
          activeEdge: { from: edge.from, to: edge.to },
          message: `Cắt tỉa nhánh ${edge.from} -> ${edge.to} vì không có giao dịch thỏa thời gian không giảm.`,
        });
        continue;
      }

      const edgeInfo = buildEdgeInfo(edge, chosenTx);
      const nextTimeSeconds = requireIncreasingTime ? chosenTx.timeSeconds : null;

      path.push(edge.to);
      visited.add(edge.to);
      edgePath.push(edgeInfo);

      recordStep({
        type: 'visit',
        currentNode: edge.to,
        activeEdge: edgeInfo,
        message: `Đi tới ${edge.to} qua cạnh ${edge.from} -> ${edge.to}${requireIncreasingTime && edgeInfo.timePoint ? ` (lúc ${edgeInfo.timePoint})` : ''}. Đường đi hiện tại: ${path.join(' -> ')}.`,
      });

      dfs(edge.to, nextTimeSeconds);

      edgePath.pop();
      visited.delete(edge.to);
      path.pop();

      if (!stoppedEarly) {
        recordStep({
          type: 'backtrack',
          currentNode,
          activeEdge: { from: edge.from, to: edge.to },
          message: `Quay lui từ ${edge.to} về ${currentNode}.`,
        });
      }
    }
  }

  dfs(startAccount, null);

  recordStep({
    type: 'done',
    currentNode: startAccount,
    message: `Kết thúc tìm kiếm: tìm được ${cycles.length} chu trình đơn độ dài k = ${k}${stoppedEarly ? ' (đã dừng sớm theo giới hạn)' : ''}${stepsTruncated ? ' (danh sách bước bị cắt gọn do đạt trần maxSteps)' : ''}.`,
  });

  return {
    ok: true,
    startAccount,
    k,
    requireIncreasingTime,
    cycles,
    steps,
    stepsTruncated,
    stoppedEarly,
    summary: {
      cycleCount: cycles.length,
      stepCount: steps.length,
    },
  };
}
