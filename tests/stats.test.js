import { describe, test, assertEqual, assertDeepEqual, assertTruthy } from './runner.js';
import { TransactionGraph } from '../src/core/graph.js';
import { parseTransactions } from '../src/core/parser.js';
import { SAMPLES } from '../src/data/samples.js';
import {
  getSortedAccounts,
  getAccountDetail,
  filterByAtm,
  getAtmList,
} from '../src/core/stats.js';

describe('stats.js — Account stats, sorting & ATM filtering', () => {
  test('sorts accounts by multiple criteria with deterministic accountId tie-breaker', () => {
    const graph = new TransactionGraph([
      { id: 1, from: 'C', to: 'A', money: 500, timePoint: '08:00:00', timeSeconds: 28800, atm: 'ATM01' },
      { id: 2, from: 'B', to: 'A', money: 500, timePoint: '08:05:00', timeSeconds: 29100, atm: 'ATM02' },
    ]);

    assertDeepEqual(
      getSortedAccounts(graph).map((a) => a.accountId),
      ['A', 'B', 'C'],
    );
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'accountId', order: 'desc' }).map((a) => a.accountId),
      ['C', 'B', 'A'],
    );
    // B and C both sent 500 -> tie-breaker keeps B before C
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'totalSent', order: 'desc' }).map((a) => a.accountId),
      ['B', 'C', 'A'],
    );
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'totalReceived', order: 'desc' }).map((a) => a.accountId),
      ['A', 'B', 'C'],
    );
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'totalVolume', order: 'desc' }).map((a) => a.accountId),
      ['A', 'B', 'C'],
    );
    // netFlow: A = +1000, B = -500, C = -500
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'netFlow', order: 'asc' }).map((a) => a.accountId),
      ['B', 'C', 'A'],
    );
    // txCount: A = 2, B = 1, C = 1
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'txCount', order: 'desc' }).map((a) => a.accountId),
      ['A', 'B', 'C'],
    );
    // Invalid sortBy/order fall back to accountId asc
    assertDeepEqual(
      getSortedAccounts(graph, { sortBy: 'unknown', order: 'sideways' }).map((a) => a.accountId),
      ['A', 'B', 'C'],
    );
  });

  test('does not mutate graph internal state when caller mutates returned data', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const rows = getSortedAccounts(graph, { sortBy: 'totalSent', order: 'desc' });
    rows[0].totalSent = 99999999;
    assertEqual(graph.getAccountStats(rows[0].accountId).totalSent === 99999999, false);

    const detail = getAccountDetail(graph, 'T00001');
    assertTruthy(detail);
    const originalLen = detail.transactions.length;
    detail.transactions.push({ fake: true });
    assertEqual(graph.getAccountStats('T00001').transactions.length, originalLen);
  });

  test('getAccountDetail trims id, computes totalVolume, and returns null when missing', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    const detail = getAccountDetail(graph, '  T00001  ');
    assertTruthy(detail);
    assertEqual(detail.accountId, 'T00001');
    assertEqual(detail.totalSent, 2900);
    assertEqual(detail.totalReceived, 1600);
    assertEqual(detail.totalVolume, 4500);
    assertEqual(detail.netFlow, -1300);
    assertEqual(detail.txCount, 4);
    assertEqual(detail.transactions.length, 4);

    assertEqual(getAccountDetail(graph, 'MISSING'), null);
    assertEqual(getAccountDetail(graph, '   '), null);
    assertEqual(getAccountDetail(graph, 123), null);
  });

  test('filterByAtm filters accurately, handles empty and unknown ATM, and getAtmList sorts ascending', () => {
    const parsed = parseTransactions(SAMPLES.basicCycle.data);
    const graph = new TransactionGraph(parsed.transactions);

    assertDeepEqual(getAtmList(graph), ['ATM01', 'ATM02', 'ATM03', 'ATM04']);

    const atm01 = filterByAtm(graph, '  ATM01  ');
    assertEqual(atm01.atm, 'ATM01');
    assertEqual(atm01.transactionCount, 2);
    assertEqual(atm01.totalMoney, 3100); // 1500 + 1600
    assertDeepEqual(atm01.accounts, ['T00001', 'T00002', 'T00003']);

    const unknown = filterByAtm(graph, 'ATM99');
    assertEqual(unknown.atm, 'ATM99');
    assertEqual(unknown.transactionCount, 0);
    assertEqual(unknown.totalMoney, 0);
    assertDeepEqual(unknown.accounts, []);

    const all = filterByAtm(graph, '');
    assertEqual(all.atm, null);
    assertEqual(all.transactionCount, parsed.transactions.length);

    // Mutating returned transactions must not affect graph
    all.transactions.push({ fake: true });
    assertEqual(graph.transactions.length, parsed.transactions.length);

    // Empty graph and null options
    const emptyGraph = new TransactionGraph();
    assertDeepEqual(getSortedAccounts(emptyGraph, null), []);
    assertDeepEqual(getAtmList(emptyGraph), []);
    assertEqual(filterByAtm(emptyGraph, null).transactionCount, 0);
  });
});
