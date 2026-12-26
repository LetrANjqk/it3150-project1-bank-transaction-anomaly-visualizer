#include "stats.hpp"
#include "parser.hpp"

#include <algorithm>
#include <unordered_set>

namespace bank {

namespace {

bool isValidSortField(const std::string& field) {
    return field == "accountId" ||
           field == "totalSent" ||
           field == "totalReceived" ||
           field == "totalVolume" ||
           field == "netFlow" ||
           field == "txCount";
}

AccountSnapshot makeSnapshot(const AccountStats& stats) {
    AccountSnapshot snap;
    snap.accountId = stats.accountId;
    snap.totalSent = stats.totalSent;
    snap.totalReceived = stats.totalReceived;
    snap.totalVolume = stats.totalSent + stats.totalReceived;
    snap.netFlow = stats.netFlow;
    snap.sentCount = stats.sentCount;
    snap.receivedCount = stats.receivedCount;
    snap.txCount = stats.txCount;
    return snap;
}

double numericValue(const AccountSnapshot& s, const std::string& field) {
    if (field == "totalSent") return s.totalSent;
    if (field == "totalReceived") return s.totalReceived;
    if (field == "totalVolume") return s.totalVolume;
    if (field == "netFlow") return s.netFlow;
    return static_cast<double>(s.txCount);
}

} // namespace

std::vector<AccountSnapshot> getSortedAccounts(
    const TransactionGraph& graph,
    const std::string& sortBy,
    const std::string& order
) {
    std::string field = isValidSortField(sortBy) ? sortBy : "accountId";
    bool descending = (order == "desc");

    std::vector<AccountSnapshot> rows;
    rows.reserve(graph.accounts.size());
    for (const auto& pair : graph.accountStats) {
        rows.push_back(makeSnapshot(pair.second));
    }

    std::sort(rows.begin(), rows.end(), [&](const AccountSnapshot& a, const AccountSnapshot& b) {
        if (field == "accountId") {
            return descending ? (a.accountId > b.accountId) : (a.accountId < b.accountId);
        }
        double va = numericValue(a, field);
        double vb = numericValue(b, field);
        if (va != vb) {
            return descending ? (va > vb) : (va < vb);
        }
        return a.accountId < b.accountId;
    });

    return rows;
}

bool getAccountDetail(
    const TransactionGraph& graph,
    const std::string& accountId,
    AccountSnapshot& outSnapshot,
    std::vector<Transaction>& outTransactions
) {
    std::string trimmed = trimWhitespace(accountId);
    if (trimmed.empty()) return false;

    const AccountStats* stats = graph.getAccountStats(trimmed);
    if (!stats) return false;

    outSnapshot = makeSnapshot(*stats);
    outTransactions = stats->transactions;
    return true;
}

AtmFilterResult filterByAtm(const TransactionGraph& graph, const std::string& atmCode) {
    AtmFilterResult result;
    result.atm = trimWhitespace(atmCode);

    std::unordered_set<std::string> accountSet;
    for (const Transaction& tx : graph.transactions) {
        if (result.atm.empty() || tx.atm == result.atm) {
            result.transactions.push_back(tx);
            result.totalMoney += tx.money;
            accountSet.insert(tx.from);
            accountSet.insert(tx.to);
        }
    }

    result.transactionCount = static_cast<int>(result.transactions.size());
    result.accounts.assign(accountSet.begin(), accountSet.end());
    std::sort(result.accounts.begin(), result.accounts.end());
    return result;
}

std::vector<std::string> getAtmList(const TransactionGraph& graph) {
    std::vector<std::string> list(graph.atms.begin(), graph.atms.end());
    std::sort(list.begin(), list.end());
    return list;
}

} // namespace bank
