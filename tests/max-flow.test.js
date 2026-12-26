import { describe, test, assertEqual, assertDeepEqual, assertTruthy } from './runner.js';
import {
  TransactionGraph,
  FLOAT_EPS,
  parseTransactions,
  computeMaxFlow,
} from '../src/wasm/engine.js';
import { SAMPLES } from '../src/data/samples.js';

describe('max-flow.js — Edmonds-Karp & Min-Cut', () => {
  test('blocks S === T and missing source or sink accounts', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'T', money: 100, atm: 'ATM01' },
    ]);

    assertEqual(computeMaxFlow(graph, { source: 'S', sink: 'S' }).ok, false);
    assertEqual(computeMaxFlow(graph, { source: '  S  ', sink: 'S' }).ok, false);
    assertEqual(computeMaxFlow(graph, { source: 'MISSING', sink: 'T' }).ok, false);
    assertEqual(computeMaxFlow(graph, { source: 'S', sink: 'MISSING' }).ok, false);
  });

  test('returns maxFlow = 0 and empty min-cut when S cannot reach T', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'A', money: 100, atm: 'ATM01' },
      { from: 'B', to: 'T', money: 100, atm: 'ATM01' },
    ]);

    const res = computeMaxFlow(graph, { source: 'S', sink: 'T' });
    assertEqual(res.ok, true);
    assertEqual(res.maxFlow, 0);
    assertEqual(res.augmentingPaths.length, 0);
    assertEqual(res.minCut.edges.length, 0);
    assertEqual(res.minCut.totalCapacity, 0);
    assertDeepEqual(res.minCut.reachable, ['A', 'S']);
    assertDeepEqual(res.minCut.unreachable, ['B', 'T']);
  });

  test('uses reverse residual edge to cancel suboptimal augmenting path', () => {
    // Đường ngắn nhất 1 (3 cạnh): S -> A -> B -> T (luồng 1) làm bão hòa A -> B.
    // Đường kế tiếp phải hoàn trả luồng A -> B qua cạnh ngược B -> A: S -> C -> B -> A -> D -> T (5 cạnh).
    const cancelGraph = new TransactionGraph([
      { from: 'S', to: 'A', money: 1, atm: 'ATM01' },
      { from: 'A', to: 'B', money: 1, atm: 'ATM01' },
      { from: 'B', to: 'T', money: 1, atm: 'ATM01' },
      { from: 'S', to: 'C', money: 1, atm: 'ATM01' },
      { from: 'C', to: 'B', money: 1, atm: 'ATM01' },
      { from: 'A', to: 'D', money: 1, atm: 'ATM01' },
      { from: 'D', to: 'T', money: 1, atm: 'ATM01' },
    ]);

    const res = computeMaxFlow(cancelGraph, { source: 'S', sink: 'T' });
    assertEqual(res.ok, true);
    assertEqual(res.maxFlow, 2);
    assertEqual(res.minCut.totalCapacity, 2);
    assertTruthy(
      res.augmentingPaths.some((p) => p.edges.some((e) => e.isReverse)),
      'expected at least one augmenting path to traverse a reverse edge',
    );
  });

  test('satisfies Max-Flow Min-Cut theorem and flow conservation on SAMPLES.maxFlowBottleneck', () => {
    const parsed = parseTransactions(SAMPLES.maxFlowBottleneck.data);
    const graph = new TransactionGraph(parsed.transactions);

    const res = computeMaxFlow(graph, { source: 'T00001', sink: 'T00008' });
    assertEqual(res.ok, true);
    assertEqual(res.maxFlow, 1550); // T00006->T00008 (650) + T00007->T00008 (900)
    assertTruthy(Math.abs(res.maxFlow - res.minCut.totalCapacity) < FLOAT_EPS);
    assertDeepEqual(
      res.minCut.edges.map((e) => `${e.from}->${e.to}`),
      ['T00006->T00008', 'T00007->T00008'],
    );

    // Kiểm tra ràng buộc sức chứa và bảo toàn luồng tại mọi đỉnh trung gian
    const inFlow = new Map();
    const outFlow = new Map();
    for (const edge of res.edgeFlows) {
      assertTruthy(edge.flow >= -FLOAT_EPS && edge.flow <= edge.capacity + FLOAT_EPS);
      outFlow.set(edge.from, (outFlow.get(edge.from) ?? 0) + edge.flow);
      inFlow.set(edge.to, (inFlow.get(edge.to) ?? 0) + edge.flow);
    }

    for (const acc of graph.getAccounts()) {
      if (acc === 'T00001' || acc === 'T00008') continue;
      const diff = (inFlow.get(acc) ?? 0) - (outFlow.get(acc) ?? 0);
      assertTruthy(Math.abs(diff) < FLOAT_EPS, `flow conservation violated at ${acc}`);
    }

    // Kiểm tra chuỗi bước chứa đầy đủ các loại bước mong đợi
    assertEqual(res.steps[0].type, 'init');
    assertTruthy(res.steps.some((s) => s.type === 'augment-path'));
    assertTruthy(res.steps.some((s) => s.type === 'flow-updated'));
    assertEqual(res.steps[res.steps.length - 1].type, 'min-cut');
  });

  test('handles decimal capacities cleanly without floating-point errors', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'A', money: 0.1, atm: 'ATM01' },
      { from: 'S', to: 'B', money: 0.2, atm: 'ATM01' },
      { from: 'A', to: 'T', money: 0.3, atm: 'ATM01' },
      { from: 'B', to: 'A', money: 0.2, atm: 'ATM01' },
    ]);

    const res = computeMaxFlow(graph, { source: 'S', sink: 'T' });
    assertEqual(res.ok, true);
    assertTruthy(Math.abs(res.maxFlow - 0.3) < FLOAT_EPS);
    assertTruthy(Math.abs(res.minCut.totalCapacity - 0.3) < FLOAT_EPS);

    // Kiểm tra bản chụp edgeFlows ở các bước đầu độc lập với kết quả cuối cùng
    assertEqual(res.steps[0].edgeFlows[0].flow, 0);
    assertTruthy(res.edgeFlows.some((e) => e.flow > 0));
  });
});
