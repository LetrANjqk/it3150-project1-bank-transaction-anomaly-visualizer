import { describe, test, assertEqual, assertDeepEqual, assertTruthy } from './runner.js';
import { TransactionGraph } from '../src/core/graph.js';
import { parseTransactions } from '../src/core/parser.js';
import { SAMPLES } from '../src/data/samples.js';
import { findSimpleCycles } from '../src/core/cycle-dfs.js';

describe('cycle-dfs.js — Simple cycle DFS of length k', () => {
  test('validates k >= 2 integer and existing startAccount', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    assertEqual(findSimpleCycles(graph, { startAccount: 'T00001', k: 1 }).ok, false);
    assertEqual(findSimpleCycles(graph, { startAccount: 'T00001', k: 0 }).ok, false);
    assertEqual(findSimpleCycles(graph, { startAccount: 'T00001', k: 2.5 }).ok, false);
    assertEqual(findSimpleCycles(graph, { startAccount: 'UNKNOWN', k: 3 }).ok, false);
    assertEqual(findSimpleCycles(graph, { startAccount: '   ', k: 3 }).ok, false);
  });

  test('finds k = 2 cycle on bidirectional edges', () => {
    const graph = new TransactionGraph([
      { id: 1, from: 'A', to: 'B', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' },
      { id: 2, from: 'B', to: 'A', money: 150, timePoint: '08:05:00', timeSeconds: 29100, atm: 'ATM01' },
    ]);

    const res = findSimpleCycles(graph, { startAccount: 'A', k: 2, requireIncreasingTime: true });
    assertEqual(res.ok, true);
    assertEqual(res.cycles.length, 1);
    assertDeepEqual(res.cycles[0].nodes, ['A', 'B', 'A']);
    assertEqual(res.cycles[0].totalMoney, 250);
  });

  test('finds k = 3 cycle in SAMPLES.basicCycle', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const res = findSimpleCycles(graph, { startAccount: 'T00001', k: 3 });
    assertEqual(res.ok, true);
    assertEqual(res.cycles.length, 1);
    assertDeepEqual(res.cycles[0].nodes, ['T00001', 'T00002', 'T00003', 'T00001']);
    assertEqual(res.cycles[0].totalMoney, 5400); // (1500+500) + 1800 + 1600
  });

  test('enforces non-decreasing time constraint across parallel edges and equal timestamps', () => {
    // Parallel edge A -> B has early (08:00) and late (10:00) tx
    const parallelGraph = new TransactionGraph([
      { id: 1, from: 'A', to: 'B', money: 100, timePoint: '10:00:00', timeSeconds: 36000, atm: 'ATM01' },
      { id: 2, from: 'A', to: 'B', money: 200, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM02' },
      { id: 3, from: 'B', to: 'C', money: 300, timePoint: '08:30:00', timeSeconds: 30600, atm: 'ATM02' },
      { id: 4, from: 'C', to: 'A', money: 400, timePoint: '08:30:00', timeSeconds: 30600, atm: 'ATM03' },
    ]);

    const incRes = findSimpleCycles(parallelGraph, {
      startAccount: 'A',
      k: 3,
      requireIncreasingTime: true,
    });
    assertEqual(incRes.ok, true);
    assertEqual(incRes.cycles.length, 1);
    assertEqual(incRes.cycles[0].edges[0].timePoint, '08:00:00');
    assertEqual(incRes.cycles[0].edges[2].timePoint, '08:30:00'); // t2 === t3 allowed

    // Decreasing time graph: allowed without constraint, pruned with constraint
    const decGraph = new TransactionGraph([
      { id: 1, from: 'A', to: 'B', money: 100, timePoint: '09:00:00', timeSeconds: 32400, atm: 'ATM01' },
      { id: 2, from: 'B', to: 'C', money: 100, timePoint: '08:30:00', timeSeconds: 30600, atm: 'ATM01' },
      { id: 3, from: 'C', to: 'A', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' },
    ]);

    assertEqual(findSimpleCycles(decGraph, { startAccount: 'A', k: 3, requireIncreasingTime: false }).cycles.length, 1);
    const pruned = findSimpleCycles(decGraph, { startAccount: 'A', k: 3, requireIncreasingTime: true });
    assertEqual(pruned.cycles.length, 0);
    assertTruthy(pruned.steps.some((s) => s.type === 'skip-time'));
  });

  test('supports stopOnFirst, maxCycles, maxSteps truncation, and immutable step paths', () => {
    // Two distinct k = 3 cycles starting at A: A->B->D->A and A->C->D->A
    const graph = new TransactionGraph([
      { id: 1, from: 'A', to: 'B', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' },
      { id: 2, from: 'A', to: 'C', money: 100, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' },
      { id: 3, from: 'B', to: 'D', money: 100, timePoint: '08:10:00', timeSeconds: 29400, atm: 'ATM01' },
      { id: 4, from: 'C', to: 'D', money: 100, timePoint: '08:10:00', timeSeconds: 29400, atm: 'ATM01' },
      { id: 5, from: 'D', to: 'A', money: 100, timePoint: '08:20:00', timeSeconds: 30000, atm: 'ATM01' },
    ]);

    const allRes = findSimpleCycles(graph, { startAccount: 'A', k: 3 });
    assertEqual(allRes.cycles.length, 2);
    assertEqual(allRes.stoppedEarly, false);
    assertEqual(allRes.steps[0].type, 'init');
    assertEqual(allRes.steps[allRes.steps.length - 1].type, 'done');

    // Mutating one step's path must not affect other steps
    const pathRef0 = allRes.steps[0].path;
    const visitStep = allRes.steps.find((s) => s.type === 'visit');
    assertTruthy(visitStep);
    const savedLen = visitStep.path.length;
    pathRef0.push('MUTATED');
    assertEqual(visitStep.path.length, savedLen);

    const firstRes = findSimpleCycles(graph, { startAccount: 'A', k: 3, stopOnFirst: true });
    assertEqual(firstRes.cycles.length, 1);
    assertEqual(firstRes.stoppedEarly, true);
    assertDeepEqual(firstRes.cycles[0].nodes, ['A', 'B', 'D', 'A']);

    const cappedRes = findSimpleCycles(graph, { startAccount: 'A', k: 3, maxCycles: 1 });
    assertEqual(cappedRes.cycles.length, 1);
    assertEqual(cappedRes.stoppedEarly, true);

    const truncRes = findSimpleCycles(graph, { startAccount: 'A', k: 3, maxSteps: 2 });
    assertEqual(truncRes.stepsTruncated, true);
    assertEqual(truncRes.steps.length, 2);
    assertEqual(truncRes.cycles.length, 2);
  });

  test('handles k > nodeCount, closing-edge time pruning, and k = 2 decreasing time', () => {
    const graph = new TransactionGraph([
      { id: 1, from: 'A', to: 'B', money: 100, timePoint: '10:00:00', timeSeconds: 36000, atm: 'ATM01' },
      { id: 2, from: 'B', to: 'A', money: 100, timePoint: '09:00:00', timeSeconds: 32400, atm: 'ATM01' },
      { id: 3, from: 'B', to: 'C', money: 100, timePoint: '10:30:00', timeSeconds: 37800, atm: 'ATM01' },
      { id: 4, from: 'C', to: 'A', money: 100, timePoint: '09:30:00', timeSeconds: 34200, atm: 'ATM01' },
    ]);

    assertEqual(findSimpleCycles(graph, { startAccount: 'A', k: 5 }).cycles.length, 0);
    assertEqual(
      findSimpleCycles(graph, { startAccount: 'A', k: 2, requireIncreasingTime: true }).cycles.length,
      0,
    );

    const closingPruned = findSimpleCycles(graph, {
      startAccount: 'A',
      k: 3,
      requireIncreasingTime: true,
    });
    assertEqual(closingPruned.cycles.length, 0);
    assertTruthy(
      closingPruned.steps.some(
        (s) => s.type === 'skip-time' && s.activeEdge?.from === 'C' && s.activeEdge?.to === 'A',
      ),
    );
  });
});
