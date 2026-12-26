import {
  describe,
  test,
  assertEqual,
  assertDeepEqual,
  assertTruthy,
  assertThrows,
} from './runner.js';
import { TransactionGraph, parseTransactions } from '../src/wasm/engine.js';
import { SAMPLES } from '../src/data/samples.js';

describe('graph.js — TransactionGraph', () => {
  test('merges parallel same-direction edges and preserves individual transactions', () => {
    const graph = new TransactionGraph();
    const t1 = { id: 1, from: 'A', to: 'B', money: 1000, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' };
    const t2 = { id: 2, from: 'A', to: 'B', money: 500, timePoint: '08:10:00', timeSeconds: 29400, atm: 'ATM02' };
    const t3 = { id: 3, from: 'B', to: 'A', money: 300, timePoint: '08:20:00', timeSeconds: 30000, atm: 'ATM01' };

    assertEqual(graph.addTransaction(t1), true);
    assertEqual(graph.addTransaction(t2), true);
    assertEqual(graph.addTransaction(t3), true);

    const ab = graph.getEdge('A', 'B');
    const ba = graph.getEdge('B', 'A');
    assertTruthy(ab);
    assertTruthy(ba);

    assertEqual(ab.totalMoney, 1500);
    assertEqual(ab.count, 2);
    assertEqual(ab.transactions.length, 2);
    assertEqual(ab.transactions[0].atm, 'ATM01');
    assertEqual(ab.transactions[1].atm, 'ATM02');

    assertEqual(ba.totalMoney, 300);
    assertEqual(ba.count, 1);

    assertDeepEqual(graph.getSummary(), {
      nodeCount: 2,
      edgeCount: 2,
      transactionCount: 3,
      totalMoney: 1800,
      atmCount: 2,
    });
  });

  test('computes O(1) account statistics accurately', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const stats1 = graph.getAccountStats('T00001');
    assertTruthy(stats1);
    assertEqual(stats1.totalSent, 2900); // 1500 + 500 + 900
    assertEqual(stats1.totalReceived, 1600);
    assertEqual(stats1.netFlow, -1300);
    assertEqual(stats1.sentCount, 3);
    assertEqual(stats1.receivedCount, 1);
    assertEqual(stats1.txCount, 4);
    assertEqual(stats1.transactions.length, 4);

    assertEqual(graph.getAccountStats('NON_EXISTENT'), null);
    assertEqual(graph.hasAccount('T00001'), true);
    assertEqual(graph.hasAccount('T99999'), false);
    assertDeepEqual(graph.getNeighbors('T99999'), []);
  });

  test('defensively ignores invalid, whitespace-only, type-mismatched, self-transfers, and non-positive amounts', () => {
    const graph = new TransactionGraph([
      { from: 'A', to: 'A', money: 100 },
      { from: 'A', to: 'B', money: 0 },
      { from: 'A', to: 'B', money: -50 },
      { from: 'A', to: 'B', money: NaN },
      { from: 'A', to: 'B', money: Infinity },
      { from: '', to: 'B', money: 100 },
      { from: '   ', to: 'B', money: 100 },
      { from: 123, to: '123', money: 100 },
      null,
    ]);

    assertDeepEqual(graph.getSummary(), {
      nodeCount: 0,
      edgeCount: 0,
      transactionCount: 0,
      totalMoney: 0,
      atmCount: 0,
    });
  });

  test('preserves netFlow conservation and handles prototype-like account IDs safely', () => {
    const parsed = parseTransactions(SAMPLES.maxFlowBottleneck.data);
    const graph = new TransactionGraph(parsed.transactions);
    const summary = graph.getSummary();

    let sumSent = 0;
    let sumReceived = 0;
    let sumNetFlow = 0;
    for (const acc of graph.getAccounts()) {
      const s = graph.getAccountStats(acc);
      sumSent += s.totalSent;
      sumReceived += s.totalReceived;
      sumNetFlow += s.netFlow;
      assertEqual(s.txCount, s.sentCount + s.receivedCount);
      assertEqual(s.transactions.length, s.txCount);
    }

    assertEqual(sumSent, summary.totalMoney);
    assertEqual(sumReceived, summary.totalMoney);
    assertEqual(sumNetFlow, 0);
    assertEqual(graph.getEdge('T00008', 'T00001'), null);

    const protoGraph = new TransactionGraph([
      { from: '__proto__', to: 'constructor', money: 100, atm: 'toString' },
    ]);
    assertEqual(protoGraph.hasAccount('__proto__'), true);
    assertEqual(protoGraph.hasAccount('constructor'), true);
    assertEqual(protoGraph.getEdge('__proto__', 'constructor').totalMoney, 100);
  });

  test('getAllEdges and getNeighbors return expected merged edges', () => {
    const graph = new TransactionGraph([
      { from: 'A', to: 'B', money: 100, atm: 'ATM01' },
      { from: 'A', to: 'C', money: 200, atm: 'ATM02' },
      { from: 'B', to: 'C', money: 300, atm: 'ATM01' },
    ]);

    assertEqual(graph.getNeighbors('A').length, 2);
    assertEqual(graph.getNeighbors('C').length, 0);
    assertEqual(graph.getAllEdges().length, 3);
  });

  test('trims ATM codes before storing in transactions and atms set', () => {
    const graph = new TransactionGraph([
      { from: 'A', to: 'B', money: 100, atm: '  ATM01  ' },
      { from: 'B', to: 'C', money: 200, atm: '   ' },
    ]);

    assertDeepEqual(Array.from(graph.atms), ['ATM01']);
    assertEqual(graph.transactions[0].atm, 'ATM01');
    assertEqual(graph.transactions[1].atm, '');
  });
});

describe('graph.js — ResidualGraph', () => {
  test('handles opposing edges (A -> B and B -> A) independently via paired reverse index', () => {
    const graph = new TransactionGraph([
      { from: 'A', to: 'B', money: 400, atm: 'ATM01' },
      { from: 'B', to: 'A', money: 300, atm: 'ATM02' },
    ]);
    const residual = graph.buildResidualGraph();

    const originalEdges = residual.getOriginalEdges();
    assertEqual(originalEdges.length, 2);

    const abFwd = residual.getEdges('A').find((e) => e.to === 'B' && e.isOriginal);
    const baFwd = residual.getEdges('B').find((e) => e.to === 'A' && e.isOriginal);
    assertTruthy(abFwd);
    assertTruthy(baFwd);
    assertEqual(abFwd.capacity, 400);
    assertEqual(baFwd.capacity, 300);

    // Tăng luồng A -> B thêm 250
    residual.augment(abFwd, 250);
    assertEqual(abFwd.flow, 250);
    assertEqual(residual.residualCapacity(abFwd), 150);

    const abRev = residual.getEdges('B')[abFwd.rev];
    assertEqual(abRev.isOriginal, false);
    assertEqual(abRev.flow, -250);
    assertEqual(residual.residualCapacity(abRev), 250);

    // Cạnh gốc đối chiều B -> A phải giữ nguyên không bị ghi đè
    assertEqual(baFwd.flow, 0);
    assertEqual(residual.residualCapacity(baFwd), 300);

    // Đẩy ngược lại 100 dọc theo cạnh ngược của A -> B
    residual.augment(abRev, 100);
    assertEqual(abFwd.flow, 150);
    assertEqual(residual.residualCapacity(abFwd), 250);
    assertEqual(abRev.flow, -150);
    assertEqual(residual.residualCapacity(abRev), 150);
    assertEqual(baFwd.flow, 0);
  });

  test('throws RangeError when augmenting with invalid delta', () => {
    const graph = new TransactionGraph([
      { from: 'S', to: 'T', money: 500, atm: 'ATM01' },
    ]);
    const residual = graph.buildResidualGraph();
    const st = residual.getOriginalEdges()[0];

    assertThrows(() => residual.augment(st, 0), RangeError);
    assertThrows(() => residual.augment(st, -10), RangeError);
    assertThrows(() => residual.augment(st, NaN), RangeError);
    assertThrows(() => residual.augment(st, 501), RangeError);

    residual.augment(st, 500);
    assertEqual(residual.residualCapacity(st), 0);
    assertThrows(() => residual.augment(st, 1), RangeError);
    assertThrows(() => residual.augment(st, 1e-12), RangeError);
  });

  test('builds residual graph cleanly for maxFlowBottleneck sample', () => {
    const parsed = parseTransactions(SAMPLES.maxFlowBottleneck.data);
    const graph = new TransactionGraph(parsed.transactions);
    const residual = graph.buildResidualGraph();

    assertEqual(residual.nodes.size, 8);
    assertEqual(residual.getOriginalEdges().length, 11);
    assertEqual(residual.getEdges('UNKNOWN').length, 0);
  });

  test('handles empty graph, sink nodes, decimal floating-point augmentation, and snapshot isolation', () => {
    const emptyResidual = new TransactionGraph().buildResidualGraph();
    assertEqual(emptyResidual.nodes.size, 0);
    assertEqual(emptyResidual.getOriginalEdges().length, 0);
    assertDeepEqual(emptyResidual.getEdges('A'), []);

    const graph = new TransactionGraph([{ from: 'S', to: 'T', money: 0.3, atm: 'ATM01' }]);
    const residual = graph.buildResidualGraph();
    const st = residual.getOriginalEdges()[0];
    const tEdges = residual.getEdges('T');

    assertEqual(tEdges.length, 1);
    assertEqual(tEdges[0].isOriginal, false);
    assertThrows(() => residual.augment(tEdges[0], 1), RangeError);
    assertThrows(() => residual.augment(st, Infinity), RangeError);
    assertThrows(() => residual.augment(st, -Infinity), RangeError);

    // 0.1 + 0.2 phải thành công gọn trên sức chứa 0.3 dù có sai số số thực IEEE 754
    residual.augment(st, 0.1);
    residual.augment(st, 0.2);
    assertTruthy(Math.abs(residual.residualCapacity(st)) < 1e-9);

    // Đảm bảo bản chụp mạng thặng dư độc lập khi đồ thị gốc bị sửa sau đó
    graph.addTransaction({ from: 'S', to: 'T', money: 500, atm: 'ATM02' });
    graph.addTransaction({ from: 'T', to: 'U', money: 100, atm: 'ATM02' });
    assertEqual(st.capacity, 0.3);
    assertEqual(residual.nodes.size, 2);

    // Cạnh ngoại lai (không thuộc mạng thặng dư) phải ném RangeError
    assertThrows(() => residual.augment({ from: 'S', to: 'T', capacity: 1, flow: 0, rev: 0 }, 0.1), RangeError);

    // dispose() gọi nhiều lần vẫn an toàn và mọi lời gọi Wasm sau dispose() phải báo lỗi rõ
    residual.dispose();
    residual.dispose();
    assertThrows(() => residual.augment(st, 0.1), Error);

    graph.dispose();
    graph.dispose();
    assertThrows(() => graph.addTransaction({ from: 'A', to: 'B', money: 10 }), Error);
  });
});
