export const VALID_SORT_FIELDS = new Set([
  'accountId',
  'totalSent',
  'totalReceived',
  'totalVolume',
  'netFlow',
  'txCount',
]);

function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function buildAccountSnapshot(stats) {
  return {
    accountId: stats.accountId,
    totalSent: stats.totalSent,
    totalReceived: stats.totalReceived,
    totalVolume: stats.totalSent + stats.totalReceived,
    netFlow: stats.netFlow,
    sentCount: stats.sentCount,
    receivedCount: stats.receivedCount,
    txCount: stats.txCount,
  };
}

/**
 * Return a sorted snapshot list of all accounts in the graph without mutating internal state.
 * Complexity: O(V log V).
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @param {{ sortBy?: 'accountId' | 'totalSent' | 'totalReceived' | 'totalVolume' | 'netFlow' | 'txCount', order?: 'asc' | 'desc' }} [options]
 * @returns {Array<{ accountId: string, totalSent: number, totalReceived: number, totalVolume: number, netFlow: number, sentCount: number, receivedCount: number, txCount: number }>}
 */
export function getSortedAccounts(graph, options = {}) {
  const sortBy = VALID_SORT_FIELDS.has(options?.sortBy) ? options.sortBy : 'accountId';
  const order = options?.order === 'desc' ? 'desc' : 'asc';
  const dir = order === 'desc' ? -1 : 1;

  const rows = [];
  for (const accountId of graph.getAccounts()) {
    const stats = graph.getAccountStats(accountId);
    if (stats) {
      rows.push(buildAccountSnapshot(stats));
    }
  }

  rows.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'accountId') {
      cmp = compareStrings(a.accountId, b.accountId) * dir;
    } else {
      cmp = (a[sortBy] - b[sortBy]) * dir;
      if (cmp === 0) {
        cmp = compareStrings(a.accountId, b.accountId);
      }
    }
    return cmp;
  });

  return rows;
}

/**
 * Query detailed stats and a shallow-copied transaction list for one account.
 * Returns null if the account does not exist in the graph.
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @param {string} accountId
 * @returns {{ accountId: string, totalSent: number, totalReceived: number, totalVolume: number, netFlow: number, sentCount: number, receivedCount: number, txCount: number, transactions: Array<object> } | null}
 */
export function getAccountDetail(graph, accountId) {
  if (typeof accountId !== 'string') {
    return null;
  }

  const normalizedId = accountId.trim();
  if (!normalizedId) {
    return null;
  }

  const stats = graph.getAccountStats(normalizedId);
  if (!stats) {
    return null;
  }

  return {
    ...buildAccountSnapshot(stats),
    transactions: [...stats.transactions],
  };
}

/**
 * Filter graph transactions by ATM code.
 * Passing an empty string or omitting `atmCode` returns all transactions.
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @param {string} [atmCode='']
 * @returns {{ atm: string | null, transactions: Array<object>, transactionCount: number, totalMoney: number, accounts: Array<string> }}
 */
export function filterByAtm(graph, atmCode = '') {
  const atm = typeof atmCode === 'string' ? atmCode.trim() : '';
  const transactions =
    atm === '' ? [...graph.transactions] : graph.transactions.filter((tx) => tx.atm === atm);

  let totalMoney = 0;
  const accountSet = new Set();

  for (const tx of transactions) {
    totalMoney += tx.money;
    accountSet.add(tx.from);
    accountSet.add(tx.to);
  }

  return {
    atm: atm || null,
    transactions,
    transactionCount: transactions.length,
    totalMoney,
    accounts: Array.from(accountSet).sort(compareStrings),
  };
}

/**
 * Return all ATM codes present in the graph, sorted ascending.
 *
 * @param {import('./graph.js').TransactionGraph} graph
 * @returns {Array<string>}
 */
export function getAtmList(graph) {
  return Array.from(graph.atms).sort(compareStrings);
}
