#ifndef BANK_ANOMALY_STATS_HPP
#define BANK_ANOMALY_STATS_HPP

#include "graph.hpp"
#include "types.hpp"
#include <string>
#include <vector>

namespace bank {

std::vector<AccountSnapshot> getSortedAccounts(
    const TransactionGraph& graph,
    const std::string& sortBy = "accountId",
    const std::string& order = "asc"
);

// Tra ve true neu tim thay tai khoan, ghi ket qua vao `outDetail`
bool getAccountDetail(
    const TransactionGraph& graph,
    const std::string& accountId,
    AccountSnapshot& outSnapshot,
    std::vector<Transaction>& outTransactions
);

AtmFilterResult filterByAtm(const TransactionGraph& graph, const std::string& atmCode = "");
std::vector<std::string> getAtmList(const TransactionGraph& graph);

} // namespace bank

#endif
