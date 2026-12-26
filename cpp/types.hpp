#ifndef BANK_ANOMALY_TYPES_HPP
#define BANK_ANOMALY_TYPES_HPP

#include <string>
#include <vector>

namespace bank {

// Sai so nho de so sanh so thuc (tranh loi IEEE 754 nhu 0.3 - 0.1 < 0.2)
constexpr double FLOAT_EPS = 1e-9;

struct Transaction {
    int id = 0;
    int lineNumber = 0;  // 0 nghia la khong co so dong (vi du nhap tu form)
    std::string from;
    std::string to;
    double money = 0.0;
    std::string timePoint;
    int timeSeconds = -1;
    std::string atm;
};

struct ValidationIssue {
    int lineNumber = 0;
    std::string raw;
    std::string field;    // "from", "to", "atm", "money", "timePoint"
    std::string message;
};

struct ValidationResult {
    bool ok = false;
    std::string severity; // "error" | "warning" (chi dung khi ok == false)
    ValidationIssue issue;
    Transaction transaction;
};

struct ParseSummary {
    int totalLines = 0;
    int validCount = 0;
    int errorCount = 0;
    int warningCount = 0;
};

struct ParseResult {
    std::vector<Transaction> transactions;
    std::vector<ValidationIssue> errors;
    std::vector<ValidationIssue> warnings;
    ParseSummary summary;
};

// Canh gop giua 2 tai khoan (tu A -> B) kem danh sach giao dich goc
struct MergedEdge {
    std::string from;
    std::string to;
    double totalMoney = 0.0;
    int count = 0;
    std::vector<Transaction> transactions;
};

struct AccountStats {
    std::string accountId;
    double totalSent = 0.0;
    double totalReceived = 0.0;
    double netFlow = 0.0;
    int sentCount = 0;
    int receivedCount = 0;
    int txCount = 0;
    std::vector<Transaction> transactions;
};

struct AccountSnapshot {
    std::string accountId;
    double totalSent = 0.0;
    double totalReceived = 0.0;
    double totalVolume = 0.0;
    double netFlow = 0.0;
    int sentCount = 0;
    int receivedCount = 0;
    int txCount = 0;
};

struct GraphSummary {
    int nodeCount = 0;
    int edgeCount = 0;
    int transactionCount = 0;
    double totalMoney = 0.0;
    int atmCount = 0;
};

struct AtmFilterResult {
    std::string atm;      // rong nghia la null / tat ca ATM
    std::vector<Transaction> transactions;
    int transactionCount = 0;
    double totalMoney = 0.0;
    std::vector<std::string> accounts;
};

// Canh trong mang thang du (cap canh xuoi/nguoc noi nhau qua chi so rev)
struct ResidualEdge {
    std::string from;
    std::string to;
    double capacity = 0.0;
    double flow = 0.0;
    bool isOriginal = true;
    int rev = -1;
};

// --- Chuc nang 2: Chu trinh don do dai k (DFS) ---
struct CycleEdgeInfo {
    std::string from;
    std::string to;
    double totalMoney = 0.0;
    int count = 0;
    bool hasTimePoint = false;
    std::string timePoint;
    bool hasTimeSeconds = false;
    int timeSeconds = 0;
    bool hasTxMoney = false;
    double txMoney = 0.0;
    bool hasAtm = false;
    std::string atm;
};

struct CycleItem {
    std::vector<std::string> nodes;
    std::vector<CycleEdgeInfo> edges;
    double totalMoney = 0.0;
};

struct CycleActiveEdge {
    bool present = false;
    bool detailed = false; // false: chi {from, to}; true: day du thong tin CycleEdgeInfo
    CycleEdgeInfo info;
};

struct CycleStep {
    int index = 0;
    std::string type;      // "init" | "visit" | "skip-time" | "cycle-found" | "backtrack" | "done"
    std::string currentNode;
    std::vector<std::string> path;
    CycleActiveEdge activeEdge;
    int foundCyclesCount = 0;
    bool hasCycle = false;
    CycleItem cycle;
    std::string message;
};

struct CycleSearchOptions {
    std::string startAccount;
    int k = 0;
    bool requireIncreasingTime = false;
    bool stopOnFirst = false;
    int maxCycles = 50;
    int maxSteps = 5000;
};

struct CycleSearchResult {
    bool ok = false;
    std::string error;
    std::string startAccount;
    int k = 0;
    bool requireIncreasingTime = false;
    std::vector<CycleItem> cycles;
    std::vector<CycleStep> steps;
    bool stepsTruncated = false;
    bool stoppedEarly = false;
    int cycleCount = 0;
    int stepCount = 0;
};

// --- Chuc nang 3: Edmonds-Karp & Min-Cut ---
struct FlowEdgeSnapshot {
    std::string from;
    std::string to;
    double flow = 0.0;
    double capacity = 0.0;
};

struct AugmentingPathEdge {
    std::string from;
    std::string to;
    bool isReverse = false;
    double residualBefore = 0.0;
};

struct AugmentingPathItem {
    std::vector<std::string> nodes;
    std::vector<AugmentingPathEdge> edges;
    double bottleneck = 0.0;
};

struct MinCutEdge {
    std::string from;
    std::string to;
    double capacity = 0.0;
    double flow = 0.0;
};

struct MinCutResult {
    std::vector<std::string> reachable;
    std::vector<std::string> unreachable;
    std::vector<MinCutEdge> edges;
    double totalCapacity = 0.0;
};

struct MaxFlowStep {
    int index = 0;
    std::string type; // "init" | "augment-path" | "flow-updated" | "min-cut"
    int iteration = 0;
    std::vector<std::string> pathNodes;
    std::vector<AugmentingPathEdge> pathEdges;
    double bottleneck = 0.0;
    double totalFlow = 0.0;
    std::vector<FlowEdgeSnapshot> edgeFlows;
    bool hasMinCut = false;
    MinCutResult minCut;
    std::string message;
};

struct MaxFlowResult {
    bool ok = false;
    std::string error;
    std::string source;
    std::string sink;
    double maxFlow = 0.0;
    std::vector<AugmentingPathItem> augmentingPaths;
    std::vector<FlowEdgeSnapshot> edgeFlows;
    MinCutResult minCut;
    std::vector<MaxFlowStep> steps;
};

} // namespace bank

#endif
