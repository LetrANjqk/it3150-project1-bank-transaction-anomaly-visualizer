import { describe, test, assertEqual, assertDeepEqual, assertTruthy } from './runner.js';
import {
  parseTransactions,
  TransactionGraph,
  findSimpleCycles,
} from '../src/wasm/engine.js';
import { SAMPLES } from '../src/data/samples.js';
import {
  formatMoney,
  formatSignedMoney,
  formatTransactionLine,
} from '../src/ui/format.js';
import {
  MIN_NODE_SIZE,
  MAX_NODE_SIZE,
  buildCytoscapeElements,
  computeHighlightState,
  computeMinNodeSizeForLabel,
  computeEdgeLabelOffsets,
  makeEdgeId,
} from '../src/ui/graph-adapter.js';
import { AppState } from '../src/ui/state.js';

describe('samples.js — multiCluster12 dataset', () => {
  test('parses cleanly with 12 accounts, 18 transactions, 6 ATMs, merged & bidirectional edges', () => {
    const sample = SAMPLES.multiCluster12;
    assertTruthy(sample, 'multiCluster12 must exist');

    const parsed = parseTransactions(sample.data);
    assertEqual(parsed.errors.length, 0);
    assertEqual(parsed.warnings.length, 0);
    assertEqual(parsed.transactions.length, 18);

    const graph = new TransactionGraph(parsed.transactions);
    const summary = graph.getSummary();
    assertEqual(summary.nodeCount, 12);
    assertEqual(summary.edgeCount, 16);
    assertEqual(summary.transactionCount, 18);
    assertEqual(summary.atmCount, 6);

    // Cạnh song song được gộp tiền
    assertEqual(graph.getEdge('T00001', 'T00002').count, 2);
    assertEqual(graph.getEdge('T00001', 'T00002').totalMoney, 3500);
    assertEqual(graph.getEdge('T00005', 'T00009').count, 2);
    assertEqual(graph.getEdge('T00005', 'T00009').totalMoney, 3000);

    // Cặp cạnh ngược chiều nhau
    assertTruthy(graph.getEdge('T00003', 'T00004'));
    assertTruthy(graph.getEdge('T00004', 'T00003'));
    assertTruthy(graph.getEdge('T00007', 'T00008'));
    assertTruthy(graph.getEdge('T00008', 'T00007'));

    // Tồn tại chu trình độ dài 3 và 4 theo thời gian tăng dần
    const c3 = findSimpleCycles(graph, {
      startAccount: 'T00001',
      k: 3,
      requireIncreasingTime: true,
      stopOnFirst: true,
    });
    assertEqual(c3.ok, true);
    assertEqual(c3.cycles.length, 1);
    assertDeepEqual(c3.cycles[0].nodes, ['T00001', 'T00002', 'T00003', 'T00001']);

    const c4 = findSimpleCycles(graph, {
      startAccount: 'T00005',
      k: 4,
      requireIncreasingTime: true,
      stopOnFirst: true,
    });
    assertEqual(c4.ok, true);
    assertEqual(c4.cycles.length, 1);
    assertDeepEqual(c4.cycles[0].nodes, ['T00005', 'T00006', 'T00007', 'T00008', 'T00005']);
  });
});

describe('ui/format.js — formatting helpers', () => {
  test('formatMoney formats integers, decimals, IEEE noise, negative zero, and non-finite safely', () => {
    assertEqual(formatMoney(0), '0');
    assertEqual(formatMoney(-0), '0');
    assertEqual(formatMoney(1500), '1.500');
    assertEqual(formatMoney(0.1 + 0.2), '0,3');
    assertEqual(formatMoney(12345.678), '12.345,68');
    assertEqual(formatMoney(NaN), '0');
    assertEqual(formatMoney(Infinity), '0');
  });

  test('formatSignedMoney prefixes positive and negative numbers clearly', () => {
    assertEqual(formatSignedMoney(1500), '+1.500');
    assertEqual(formatSignedMoney(-250.5), '-250,5');
    assertEqual(formatSignedMoney(0), '0');
    assertEqual(formatSignedMoney(-1e-12), '0');
  });

  test('formatMoney and formatSignedMoney handle rounding boundaries symmetrically', () => {
    assertEqual(formatMoney(0.004), '0');
    assertEqual(formatMoney(0.005), '0,01');
    assertEqual(formatMoney(1.005), '1,01');
    assertEqual(formatMoney(1000000), '1.000.000');
    assertEqual(formatMoney(-Infinity), '0');
    assertEqual(formatSignedMoney(1.005), '+1,01');
    assertEqual(formatSignedMoney(-1.005), '-1,01');
  });

  test('formatTransactionLine emits canonical 5-field line', () => {
    const line = formatTransactionLine({
      from: 'T00001',
      to: 'T00002',
      money: 1500,
      timePoint: '08:15:00',
      atm: 'ATM01',
    });
    assertEqual(line, 'T00001 T00002 1500 08:15:00 ATM01');
  });
});

describe('ui/graph-adapter.js — Cytoscape element & highlight builders', () => {
  test('buildCytoscapeElements builds scaled nodes and merged edge labels', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);
    const { nodes, edges } = buildCytoscapeElements(graph);

    assertEqual(nodes.length, 6);
    assertEqual(edges.length, 7);

    const sizes = nodes.map((n) => n.data.size);
    assertTruthy(Math.max(...sizes) === MAX_NODE_SIZE, `largest node should reach max size ${MAX_NODE_SIZE}`);
    assertTruthy(Math.min(...sizes) >= MIN_NODE_SIZE, `smallest node should be at least ${MIN_NODE_SIZE}`);

    const merged = edges.find((e) => e.data.id === makeEdgeId('T00001', 'T00002'));
    assertTruthy(merged);
    assertEqual(merged.data.count, 2);
    assertEqual(merged.data.totalMoney, 2000);
    assertEqual(merged.data.label, '2.000 (2 GD)');
    assertDeepEqual(merged.data.atms, ['ATM01', 'ATM02']);

    const single = edges.find((e) => e.data.id === makeEdgeId('T00002', 'T00003'));
    assertEqual(single.data.label, '1.800');
  });

  test('buildCytoscapeElements handles empty/null graph and avoids id collisions', () => {
    assertDeepEqual(buildCytoscapeElements(null), { nodes: [], edges: [] });
    assertDeepEqual(buildCytoscapeElements(new TransactionGraph([])), { nodes: [], edges: [] });

    // Hai cặp tài khoản bị va chạm nếu ghép chuỗi `from__to`: ("A__B" -> "C") và ("A" -> "B__C")
    const collisionGraph = new TransactionGraph([
      { from: 'A__B', to: 'C', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM1' },
      { from: 'A', to: 'B__C', money: 200, timePoint: '08:01:00', timeSeconds: 28860, atm: 'ATM1' },
    ]);
    const { edges } = buildCytoscapeElements(collisionGraph);
    const ids = new Set(edges.map((e) => e.data.id));
    assertEqual(ids.size, 2, 'edge IDs must be unique even with underscore collisions');
  });

  test('computeHighlightState highlights account directions, selected edge, and ATM filter', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const idle = computeHighlightState(graph, {});
    assertEqual(idle.active, false);

    const acct = computeHighlightState(graph, { selectedAccount: 'T00001' });
    assertEqual(acct.active, true);
    assertEqual(acct.selectedNode, 'T00001');
    assertTruthy(acct.outgoingEdges.has(makeEdgeId('T00001', 'T00002')));
    assertTruthy(acct.outgoingEdges.has(makeEdgeId('T00001', 'T00004')));
    assertTruthy(acct.incomingEdges.has(makeEdgeId('T00003', 'T00001')));
    assertTruthy(acct.matchedNodes.has('T00002'));
    assertTruthy(acct.matchedNodes.has('T00003'));

    const atm = computeHighlightState(graph, { activeAtm: 'ATM04' });
    assertEqual(atm.active, true);
    assertEqual(atm.atmEdges.size, 2);
    assertTruthy(atm.atmEdges.has(makeEdgeId('T00005', 'T00006')));
    assertTruthy(atm.atmEdges.has(makeEdgeId('T00006', 'T00002')));

    const edge = computeHighlightState(graph, {
      selectedEdge: { from: 'T00001', to: 'T00002' },
    });
    assertEqual(edge.active, true);
    assertEqual(edge.selectedEdgeId, makeEdgeId('T00001', 'T00002'));
    assertTruthy(edge.matchedNodes.has('T00001'));
    assertTruthy(edge.matchedNodes.has('T00002'));
  });

  test('buildCytoscapeElements falls back to min sizes when volume/money are 0 and omits empty ATMs', () => {
    const zeroGraph = {
      getAccounts: () => ['A', 'B'],
      getAccountStats: (id) => ({
        accountId: id,
        totalSent: 0,
        totalReceived: 0,
        netFlow: 0,
        sentCount: 0,
        receivedCount: 0,
        txCount: 0,
      }),
      getAllEdges: () => [
        { from: 'A', to: 'B', totalMoney: 0, count: 1, transactions: [{ atm: '' }, { atm: 'ATM1' }] },
      ],
    };

    const { nodes, edges } = buildCytoscapeElements(zeroGraph);
    assertEqual(nodes[0].data.size, MIN_NODE_SIZE);
    assertEqual(edges[0].data.width, 2);
    assertDeepEqual(edges[0].data.atms, ['ATM1']);
  });

  test('computeMinNodeSizeForLabel scales node size for long account IDs and clamps at 82', () => {
    assertEqual(computeMinNodeSizeForLabel('T00001'), 59);
    assertEqual(computeMinNodeSizeForLabel('A'), MIN_NODE_SIZE);
    assertTruthy(computeMinNodeSizeForLabel('ACC_12345') > MIN_NODE_SIZE);
    assertEqual(computeMinNodeSizeForLabel('VERY_LONG_ACCOUNT_IDENTIFIER_999'), 82);

    const longGraph = new TransactionGraph([
      { from: 'ACC_LONG_NAME', to: 'T1', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM1' },
    ]);
    const { nodes } = buildCytoscapeElements(longGraph);
    const longNode = nodes.find((n) => n.data.id === 'ACC_LONG_NAME');
    assertTruthy(longNode && longNode.data.size === 82);
    longGraph.dispose();
  });

  test('computeEdgeLabelOffsets separates crossing edge labels and avoids short-edge node overlap', () => {
    // 2 cạnh cắt nhau trực giao tại đúng tâm (100, 100)
    const crossingNodes = [
      { id: 'A', x: 0, y: 100, radius: 30 },
      { id: 'B', x: 200, y: 100, radius: 30 },
      { id: 'C', x: 100, y: 0, radius: 30 },
      { id: 'D', x: 100, y: 200, radius: 30 },
    ];
    const crossingEdges = [
      { id: 'e1', source: 'A', target: 'B', label: '1.800', midpoint: { x: 100, y: 100 } },
      { id: 'e2', source: 'C', target: 'D', label: '900', midpoint: { x: 100, y: 100 } },
    ];
    const offCross = computeEdgeLabelOffsets(crossingNodes, crossingEdges);
    const o1 = offCross.get('e1');
    const o2 = offCross.get('e2');
    assertTruthy(o1 && o2);
    assertTruthy(
      Math.hypot(o1.dx - o2.dx, o1.dy - o2.dy) >= 15,
      'nhãn 2 cạnh cắt nhau phải được đẩy tách khỏi nhau',
    );

    // Cạnh rất ngắn khiến nhãn dài chạm node đầu mút -> phải tự dịch lệch ra ngoài
    const shortNodes = [
      { id: 'S', x: 0, y: 0, radius: 32 },
      { id: 'T', x: 76, y: 0, radius: 32 },
    ];
    const shortEdges = [
      { id: 'eShort', source: 'S', target: 'T', label: '2.000 / 2.000', midpoint: { x: 38, y: 0 } },
    ];
    const offShort = computeEdgeLabelOffsets(shortNodes, shortEdges);
    const os = offShort.get('eShort');
    assertTruthy(os && Math.hypot(os.dx, os.dy) > 0, 'nhãn cạnh ngắn phải dịch ra khỏi node đầu mút');
  });

  test('computeHighlightState keeps JSON edge IDs consistent on collisions and combines filters safely', () => {
    const collisionGraph = new TransactionGraph([
      { from: 'A__B', to: 'C', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM1' },
      { from: 'A', to: 'B__C', money: 200, timePoint: '08:01:00', timeSeconds: 28860, atm: 'ATM2' },
    ]);
    const { edges } = buildCytoscapeElements(collisionGraph);
    const idSecond = edges.find((e) => e.data.source === 'A' && e.data.target === 'B__C').data.id;

    const hlCollision = computeHighlightState(collisionGraph, {
      selectedAccount: 'A',
      selectedEdge: { from: 'A', to: 'B__C' },
      activeAtm: 'ATM2',
    });
    assertEqual(hlCollision.selectedEdgeId, idSecond);
    assertEqual(hlCollision.selectedEdgeId, makeEdgeId('A', 'B__C'));
    assertTruthy(hlCollision.outgoingEdges.has(idSecond));
    assertTruthy(hlCollision.atmEdges.has(idSecond));

    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const nullRes = computeHighlightState(null, { selectedAccount: 'T00001', activeAtm: 'ATM01' });
    assertEqual(nullRes.active, false);

    const combined = computeHighlightState(graph, {
      selectedAccount: '  T00001  ',
      selectedEdge: { from: 'T00004', to: 'T00005' },
      activeAtm: '  ATM04  ',
    });
    assertEqual(combined.active, true);
    assertEqual(combined.selectedNode, 'T00001');
    assertEqual(combined.selectedEdgeId, makeEdgeId('T00004', 'T00005'));
    assertEqual(combined.atmEdges.size, 2);

    const missing = computeHighlightState(graph, {
      selectedAccount: 'NO_SUCH',
      selectedEdge: { from: 'T00001', to: 'NO_SUCH' },
      activeAtm: 'ATM_NO_SUCH',
    });
    assertEqual(missing.active, false);
    assertEqual(missing.selectedNode, null);
    assertEqual(missing.selectedEdgeId, null);
    assertEqual(missing.matchedNodes.size, 0);
  });
});

describe('ui/state.js — AppState synchronization & edge cases', () => {
  test('loads samples, keeps rawText as source of truth, and notifies subscribers', () => {
    const appState = new AppState();
    const events = [];
    const unsubscribe = appState.subscribe((state, meta) => {
      events.push({ reason: meta.reason, graphChanged: meta.graphChanged, v: state.graphVersion });
    });

    const loadRes = appState.loadSample('basicCycle');
    assertEqual(loadRes.ok, true);
    assertEqual(appState.getState().activeSampleId, 'basicCycle');
    assertEqual(appState.getState().graph.getSummary().nodeCount, 6);
    assertEqual(events.length, 1);
    assertEqual(events[0].graphChanged, true);

    const missing = appState.loadSample('nonExistent');
    assertEqual(missing.ok, false);

    unsubscribe();
    appState.setLayout('circle');
    assertEqual(events.length, 1, 'unsubscribed listener should not fire');
  });

  test('addTransactionFromForm syncs valid input and leaves state untouched on error/warning', () => {
    const appState = new AppState();
    appState.loadSample('basicCycle');
    const beforeText = appState.getState().rawText;
    const beforeCount = appState.getState().graph.getSummary().transactionCount;

    // Cảnh báo tự chuyển KHÔNG được làm thay đổi state
    const selfRes = appState.addTransactionFromForm({
      from: 'T00001',
      to: 'T00001',
      money: '500',
      timePoint: '10:00:00',
      atm: 'ATM01',
    });
    assertEqual(selfRes.ok, false);
    assertEqual(selfRes.severity, 'warning');
    assertEqual(appState.getState().rawText, beforeText);

    // Lỗi định dạng giờ KHÔNG được làm thay đổi state
    const badTime = appState.addTransactionFromForm({
      from: 'T00001',
      to: 'T00007',
      money: '500',
      timePoint: '29:00:00',
      atm: 'ATM01',
    });
    assertEqual(badTime.ok, false);
    assertEqual(badTime.severity, 'error');
    assertEqual(badTime.issue.field, 'timePoint');
    assertEqual(appState.getState().rawText, beforeText);

    // Chặn khoảng trắng nội bộ hoặc tiền tố # kèm đúng thông tin trường lỗi
    const spaceInFrom = appState.addTransactionFromForm({
      from: 'ACC 1',
      to: 'T00007',
      money: '500',
      timePoint: '10:00:00',
      atm: 'ATM01',
    });
    assertEqual(spaceInFrom.ok, false);
    assertEqual(spaceInFrom.issue.field, 'from');
    assertEqual(appState.getState().rawText, beforeText);

    const hashPrefix = appState.addTransactionFromForm({
      from: '#T00001',
      to: 'T00007',
      money: '500',
      timePoint: '10:00:00',
      atm: 'ATM01',
    });
    assertEqual(hashPrefix.ok, false);
    assertEqual(hashPrefix.issue.field, 'from');
    assertEqual(appState.getState().rawText, beforeText);

    const atmKeywordInMoney = appState.addTransactionFromForm({
      from: 'T00001',
      to: 'T00007',
      money: 'ATM',
      timePoint: '10:00:00',
      atm: 'ATM01',
    });
    assertEqual(atmKeywordInMoney.ok, false);
    assertEqual(atmKeywordInMoney.issue.field, 'money');
    assertEqual(appState.getState().rawText, beforeText);

    // Giao dịch hợp lệ được nối vào rawText, dựng lại đồ thị và xóa activeSampleId
    const okRes = appState.addTransactionFromForm({
      from: 'T00001',
      to: 'T00007',
      money: '750',
      timePoint: '10:00:00',
      atm: 'ATM09',
    });
    assertEqual(okRes.ok, true);
    assertEqual(appState.getState().activeSampleId, null);
    assertEqual(appState.getState().graph.getSummary().transactionCount, beforeCount + 1);
    assertTruthy(appState.getState().graph.hasAccount('T00007'));
    assertTruthy(appState.getState().rawText.endsWith('T00001 T00007 750 10:00:00 ATM09'));
  });

  test('prunes stale selection and ATM filter when loading a different graph', () => {
    const appState = new AppState();
    appState.loadSample('multiCluster12');
    appState.selectAccount('T00012');
    appState.setAtmFilter('ATM06');
    assertEqual(appState.getState().selectedAccount, 'T00012');
    assertEqual(appState.getState().activeAtm, 'ATM06');

    appState.loadSample('basicCycle');
    assertEqual(appState.getState().selectedAccount, null);
    assertEqual(appState.getState().activeAtm, '');
  });

  test('toggleSort, selectEdge, clearSelection, and tab/layout setters behave cleanly', () => {
    const appState = new AppState();
    appState.loadSample('basicCycle');

    assertEqual(appState.getState().sortBy, 'totalVolume');
    assertEqual(appState.getState().sortOrder, 'desc');

    appState.toggleSort('totalVolume');
    assertEqual(appState.getState().sortOrder, 'asc');

    appState.toggleSort('accountId');
    assertEqual(appState.getState().sortBy, 'accountId');
    assertEqual(appState.getState().sortOrder, 'asc');

    appState.selectEdge('T00001', 'T00002');
    assertDeepEqual(appState.getState().selectedEdge, { from: 'T00001', to: 'T00002' });
    assertEqual(appState.getState().selectedAccount, null);

    appState.setAtmFilter('ATM01');
    appState.clearSelection();
    assertEqual(appState.getState().selectedAccount, null);
    assertEqual(appState.getState().selectedEdge, null);
    assertEqual(appState.getState().activeAtm, '');

    appState.setActiveInputTab('paste');
    assertEqual(appState.getState().activeInputTab, 'paste');
    appState.setActiveInputTab('invalid');
    assertEqual(appState.getState().activeInputTab, 'paste');

    appState.setActiveFeatureTab('cycles');
    assertEqual(appState.getState().activeFeatureTab, 'cycles');

    appState.setLayout('circle');
    assertEqual(appState.getState().layoutName, 'circle');
    appState.setLayout('breadthfirst');
    assertEqual(appState.getState().layoutName, 'cose');
  });

  test('loadRawText, clearData, addTransactionFromForm on empty/CRLF, and clearDetail work cleanly', () => {
    const appState = new AppState();
    const events = [];
    appState.subscribe((_, meta) => events.push(meta));

    // Thêm giao dịch đầu tiên khi rawText rỗng (không có dòng trống đầu)
    const first = appState.addTransactionFromForm({
      from: 'A',
      to: 'B',
      money: '100',
      timePoint: '08:00:00',
      atm: 'ATM01',
    });
    assertEqual(first.ok, true);
    assertEqual(appState.getState().rawText, 'A B 100 08:00:00 ATM01');

    // Khoảng trắng CRLF ở cuối không được để lại dòng trống thừa
    appState.loadRawText('A B 100 08:00:00 ATM01\r\n   \r\n');
    const second = appState.addTransactionFromForm({
      from: 'B',
      to: 'C',
      money: '200',
      timePoint: '08:10:00',
      atm: 'ATM02',
    });
    assertEqual(second.ok, true);
    assertEqual(appState.getState().rawText, 'A B 100 08:00:00 ATM01\nB C 200 08:10:00 ATM02');

    // Giữ lại cạnh & ATM hợp lệ khi phân tích lại dữ liệu hỗn hợp; tự gỡ khi bị xóa
    appState.selectEdge('A', 'B');
    appState.setAtmFilter('ATM01');
    const mixed = appState.loadRawText('A B 500 08:00:00 ATM01\nA A 10 08:01:00 ATM01\nBAD');
    assertEqual(mixed.parseResult.errors.length, 1);
    assertEqual(mixed.parseResult.warnings.length, 1);
    assertDeepEqual(appState.getState().selectedEdge, { from: 'A', to: 'B' });
    assertEqual(appState.getState().activeAtm, 'ATM01');

    // clearDetail chỉ bỏ chọn cạnh mà không xóa bộ lọc ATM đang bật
    appState.clearDetail();
    assertEqual(appState.getState().selectedEdge, null);
    assertEqual(appState.getState().activeAtm, 'ATM01');

    appState.loadRawText('X Y 50 09:00:00 ATM99');
    assertEqual(appState.getState().activeAtm, '');

    // Kiểm tra bảo vệ tham số cho setSort và setAccountSearch
    appState.setSort('invalidField', 'invalidOrder');
    assertEqual(appState.getState().sortBy, 'totalVolume');
    assertEqual(appState.getState().sortOrder, 'desc');
    appState.setAccountSearch('X');
    assertEqual(appState.getState().accountSearch, 'X');
    appState.setAccountSearch(123);
    assertEqual(appState.getState().accountSearch, '');

    // clearData đặt lại toàn bộ trạng thái về rỗng
    appState.clearData();
    assertEqual(appState.getState().rawText, '');
    assertEqual(appState.getState().graph.getSummary().nodeCount, 0);
    assertDeepEqual(events[events.length - 1], { reason: 'data', graphChanged: true });
  });
});
