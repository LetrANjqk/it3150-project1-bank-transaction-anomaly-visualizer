#ifndef BANK_ANOMALY_GRAPH_HPP
#define BANK_ANOMALY_GRAPH_HPP

#include "types.hpp"
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace bank {

class ResidualGraph;

// Do thi co huong co trong so bang Danh sach ke (unordered_map).
// Cac giao dich song song cung chieu (from -> to) duoc gop tong tien thanh 1 canh
// nhung van luu day du danh sach giao dich chi tiet.
class TransactionGraph {
public:
    std::unordered_set<std::string> accounts;
    std::unordered_map<std::string, std::unordered_map<std::string, MergedEdge>> adjacency;
    std::unordered_map<std::string, AccountStats> accountStats;
    std::unordered_set<std::string> atms;
    std::vector<Transaction> transactions;

    TransactionGraph() = default;
    explicit TransactionGraph(const std::vector<Transaction>& txs);

    bool addTransaction(const Transaction& tx);

    std::vector<std::string> getAccounts() const;
    bool hasAccount(const std::string& accountId) const;
    const MergedEdge* getEdge(const std::string& from, const std::string& to) const;
    std::vector<MergedEdge> getNeighbors(const std::string& accountId) const;
    std::vector<MergedEdge> getAllEdges() const;
    const AccountStats* getAccountStats(const std::string& accountId) const;
    GraphSummary getSummary() const;
    ResidualGraph buildResidualGraph() const;

private:
    void ensureAccount(const std::string& accountId);
};

// Mang thang du voi cap canh doi xung (xuoi/nguoc) lien ket qua chi so `rev`.
// Xu ly chinh xac do thi co ca 2 chieu nguoc nhau A <-> B.
class ResidualGraph {
public:
    std::unordered_set<std::string> nodes;
    std::unordered_map<std::string, std::vector<ResidualEdge>> adj;

    ResidualGraph() = default;
    explicit ResidualGraph(const TransactionGraph& graph);

    std::vector<ResidualEdge>& getEdgesMutable(const std::string& u);
    const std::vector<ResidualEdge>& getEdges(const std::string& u) const;
    double residualCapacity(const ResidualEdge& edge) const;
    // Khong nem exception (an toan cho Wasm khong bat -fexceptions).
    // Tra ve true neu thanh cong; false + ghi thong diep vao `outError`.
    bool tryAugment(ResidualEdge& edge, double delta, std::string& outError);
    bool tryAugmentByIndex(const std::string& from, std::size_t edgeIndex, double delta, std::string& outError);
    void augment(ResidualEdge& edge, double delta);
    void augmentByIndex(const std::string& from, std::size_t edgeIndex, double delta);
    std::vector<ResidualEdge> getOriginalEdges() const;

private:
    static const std::vector<ResidualEdge> kEmptyEdges;
};

} // namespace bank

#endif
