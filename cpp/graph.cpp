#include "graph.hpp"
#include "parser.hpp"

#include <algorithm>
#include <cmath>
#include <stdexcept>

namespace bank {

const std::vector<ResidualEdge> ResidualGraph::kEmptyEdges{};

TransactionGraph::TransactionGraph(const std::vector<Transaction>& txs) {
    for (const Transaction& tx : txs) {
        addTransaction(tx);
    }
}

void TransactionGraph::ensureAccount(const std::string& accountId) {
    if (accounts.find(accountId) != accounts.end()) {
        return;
    }
    accounts.insert(accountId);
    adjacency[accountId] = {};
    AccountStats stats;
    stats.accountId = accountId;
    accountStats[accountId] = std::move(stats);
}

bool TransactionGraph::addTransaction(const Transaction& tx) {
    std::string from = trimWhitespace(tx.from);
    std::string to = trimWhitespace(tx.to);

    if (from.empty() || to.empty() || from == to || !std::isfinite(tx.money) || tx.money <= 0.0) {
        return false;
    }

    Transaction norm = tx;
    norm.from = from;
    norm.to = to;
    norm.atm = trimWhitespace(tx.atm);
    if (norm.id == 0) {
        norm.id = static_cast<int>(transactions.size()) + 1;
    }

    ensureAccount(from);
    ensureAccount(to);

    auto& outEdges = adjacency[from];
    auto it = outEdges.find(to);
    if (it == outEdges.end()) {
        MergedEdge edge;
        edge.from = from;
        edge.to = to;
        it = outEdges.emplace(to, std::move(edge)).first;
    }

    it->second.totalMoney += norm.money;
    it->second.count += 1;
    it->second.transactions.push_back(norm);

    AccountStats& sender = accountStats[from];
    sender.totalSent += norm.money;
    sender.sentCount += 1;
    sender.txCount += 1;
    sender.netFlow = sender.totalReceived - sender.totalSent;
    sender.transactions.push_back(norm);

    AccountStats& receiver = accountStats[to];
    receiver.totalReceived += norm.money;
    receiver.receivedCount += 1;
    receiver.txCount += 1;
    receiver.netFlow = receiver.totalReceived - receiver.totalSent;
    receiver.transactions.push_back(norm);

    if (!norm.atm.empty()) {
        atms.insert(norm.atm);
    }

    transactions.push_back(norm);
    return true;
}

std::vector<std::string> TransactionGraph::getAccounts() const {
    return std::vector<std::string>(accounts.begin(), accounts.end());
}

bool TransactionGraph::hasAccount(const std::string& accountId) const {
    return accounts.find(accountId) != accounts.end();
}

const MergedEdge* TransactionGraph::getEdge(const std::string& from, const std::string& to) const {
    auto outIt = adjacency.find(from);
    if (outIt == adjacency.end()) return nullptr;
    auto edgeIt = outIt->second.find(to);
    if (edgeIt == outIt->second.end()) return nullptr;
    return &edgeIt->second;
}

std::vector<MergedEdge> TransactionGraph::getNeighbors(const std::string& accountId) const {
    std::vector<MergedEdge> list;
    auto outIt = adjacency.find(accountId);
    if (outIt == adjacency.end()) return list;
    list.reserve(outIt->second.size());
    for (const auto& pair : outIt->second) {
        list.push_back(pair.second);
    }
    return list;
}

std::vector<MergedEdge> TransactionGraph::getAllEdges() const {
    std::vector<MergedEdge> list;
    for (const auto& outPair : adjacency) {
        for (const auto& edgePair : outPair.second) {
            list.push_back(edgePair.second);
        }
    }
    // Sap xep deterministically theo (from, to) de thu tu BFS/Edmonds-Karp on dinh
    std::sort(list.begin(), list.end(), [](const MergedEdge& a, const MergedEdge& b) {
        if (a.from != b.from) return a.from < b.from;
        return a.to < b.to;
    });
    return list;
}

const AccountStats* TransactionGraph::getAccountStats(const std::string& accountId) const {
    auto it = accountStats.find(accountId);
    if (it == accountStats.end()) return nullptr;
    return &it->second;
}

GraphSummary TransactionGraph::getSummary() const {
    GraphSummary s;
    s.nodeCount = static_cast<int>(accounts.size());
    s.transactionCount = static_cast<int>(transactions.size());
    s.atmCount = static_cast<int>(atms.size());

    for (const auto& outPair : adjacency) {
        s.edgeCount += static_cast<int>(outPair.second.size());
        for (const auto& edgePair : outPair.second) {
            s.totalMoney += edgePair.second.totalMoney;
        }
    }
    return s;
}

ResidualGraph TransactionGraph::buildResidualGraph() const {
    return ResidualGraph(*this);
}

// ---------------- ResidualGraph ----------------

ResidualGraph::ResidualGraph(const TransactionGraph& graph) {
    for (const std::string& node : graph.accounts) {
        nodes.insert(node);
        adj[node] = {};
    }

    for (const MergedEdge& edge : graph.getAllEdges()) {
        if (edge.from == edge.to) {
            continue;
        }
        auto& fwdList = adj[edge.from];
        auto& revList = adj[edge.to];
        int fwdIndex = static_cast<int>(fwdList.size());
        int revIndex = static_cast<int>(revList.size());

        fwdList.push_back({edge.from, edge.to, edge.totalMoney, 0.0, true, revIndex});
        revList.push_back({edge.to, edge.from, 0.0, 0.0, false, fwdIndex});
    }
}

std::vector<ResidualEdge>& ResidualGraph::getEdgesMutable(const std::string& u) {
    auto it = adj.find(u);
    if (it == adj.end()) {
        throw std::out_of_range("Đỉnh không tồn tại trong mạng thặng dư: " + u);
    }
    return it->second;
}

const std::vector<ResidualEdge>& ResidualGraph::getEdges(const std::string& u) const {
    auto it = adj.find(u);
    if (it == adj.end()) return kEmptyEdges;
    return it->second;
}

double ResidualGraph::residualCapacity(const ResidualEdge& edge) const {
    return edge.capacity - edge.flow;
}

bool ResidualGraph::tryAugment(ResidualEdge& edge, double delta, std::string& outError) {
    if (!std::isfinite(delta) || delta <= 0.0) {
        outError = "Lưu lượng tăng thêm phải > 0.";
        return false;
    }

    double remaining = residualCapacity(edge);
    if (delta > remaining + FLOAT_EPS) {
        outError =
            "Lưu lượng tăng thêm vượt quá sức chứa còn lại trên cạnh " + edge.from + " -> " + edge.to + ".";
        return false;
    }

    double appliedDelta = (delta > remaining) ? remaining : delta;
    if (appliedDelta <= 0.0) {
        outError =
            "Cạnh " + edge.from + " -> " + edge.to + " không còn sức chứa thặng dư để tăng luồng.";
        return false;
    }

    auto revIt = adj.find(edge.to);
    if (revIt == adj.end() || edge.rev < 0 || static_cast<std::size_t>(edge.rev) >= revIt->second.size()) {
        outError = "Không tìm thấy cạnh ngược hợp lệ cho cạnh " + edge.from + " -> " + edge.to + ".";
        return false;
    }

    edge.flow += appliedDelta;
    ResidualEdge& revEdge = revIt->second[static_cast<std::size_t>(edge.rev)];
    revEdge.flow -= appliedDelta;
    outError.clear();
    return true;
}

bool ResidualGraph::tryAugmentByIndex(
    const std::string& from,
    std::size_t edgeIndex,
    double delta,
    std::string& outError
) {
    auto it = adj.find(from);
    if (it == adj.end()) {
        outError = "Đỉnh không tồn tại trong mạng thặng dư: " + from;
        return false;
    }
    if (edgeIndex >= it->second.size()) {
        outError = "Chỉ số cạnh không hợp lệ trong mạng thặng dư.";
        return false;
    }
    return tryAugment(it->second[edgeIndex], delta, outError);
}

void ResidualGraph::augment(ResidualEdge& edge, double delta) {
    std::string err;
    if (!tryAugment(edge, delta, err)) {
        throw std::out_of_range(err);
    }
}

void ResidualGraph::augmentByIndex(const std::string& from, std::size_t edgeIndex, double delta) {
    std::string err;
    if (!tryAugmentByIndex(from, edgeIndex, delta, err)) {
        throw std::out_of_range(err);
    }
}

std::vector<ResidualEdge> ResidualGraph::getOriginalEdges() const {
    std::vector<ResidualEdge> original;
    for (const auto& pair : adj) {
        for (const ResidualEdge& edge : pair.second) {
            if (edge.isOriginal) {
                original.push_back(edge);
            }
        }
    }
    return original;
}

} // namespace bank
