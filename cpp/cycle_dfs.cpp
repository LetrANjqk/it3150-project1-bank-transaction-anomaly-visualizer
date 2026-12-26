#include "cycle_dfs.hpp"
#include "parser.hpp"

#include <algorithm>
#include <sstream>
#include <unordered_set>

namespace bank {

namespace {

std::string formatNumberClean(double value) {
    if (value == 0.0) return "0";
    std::ostringstream oss;
    oss.precision(15);
    oss << value;
    return oss.str();
}

std::string joinStrings(const std::vector<std::string>& items, const std::string& sep) {
    std::string out;
    for (std::size_t i = 0; i < items.size(); ++i) {
        if (i > 0) out += sep;
        out += items[i];
    }
    return out;
}

// Chon giao dich co thoi diem nho nhat tren canh gop thoa man timeSeconds >= minTimeSeconds
const Transaction* pickEarliestValidTx(const MergedEdge& edge, bool hasMinTime, int minTimeSeconds) {
    const Transaction* best = nullptr;
    for (const Transaction& tx : edge.transactions) {
        if (tx.timeSeconds < 0) continue;
        if (hasMinTime && tx.timeSeconds < minTimeSeconds) continue;
        if (!best || tx.timeSeconds < best->timeSeconds) {
            best = &tx;
        }
    }
    return best;
}

CycleEdgeInfo buildEdgeInfo(const MergedEdge& edge, const Transaction* chosenTx) {
    CycleEdgeInfo info;
    info.from = edge.from;
    info.to = edge.to;
    info.totalMoney = edge.totalMoney;
    info.count = edge.count;
    if (chosenTx) {
        if (!chosenTx->timePoint.empty()) {
            info.hasTimePoint = true;
            info.timePoint = chosenTx->timePoint;
        }
        if (chosenTx->timeSeconds >= 0) {
            info.hasTimeSeconds = true;
            info.timeSeconds = chosenTx->timeSeconds;
        }
        info.hasTxMoney = true;
        info.txMoney = chosenTx->money;
        if (!chosenTx->atm.empty()) {
            info.hasAtm = true;
            info.atm = chosenTx->atm;
        }
    }
    return info;
}

} // namespace

CycleSearchResult findSimpleCycles(const TransactionGraph& graph, const CycleSearchOptions& options) {
    CycleSearchResult result;
    std::string startAccount = trimWhitespace(options.startAccount);
    int k = options.k;
    bool requireIncreasingTime = options.requireIncreasingTime;
    bool stopOnFirst = options.stopOnFirst;
    int effectiveMaxCycles = (options.maxCycles > 0) ? options.maxCycles : 50;
    int effectiveMaxSteps = (options.maxSteps > 0) ? options.maxSteps : 5000;

    result.startAccount = startAccount;
    result.k = k;
    result.requireIncreasingTime = requireIncreasingTime;

    if (startAccount.empty() || !graph.hasAccount(startAccount)) {
        result.ok = false;
        result.error = "Tài khoản xuất phát không tồn tại trong đồ thị.";
        return result;
    }

    if (k < 2) {
        result.ok = false;
        result.error = "Độ dài chu trình k phải là số nguyên >= 2.";
        return result;
    }

    std::vector<std::string> path = {startAccount};
    std::unordered_set<std::string> visited = {startAccount};
    std::vector<CycleEdgeInfo> edgePath;

    auto recordStep = [&](const std::string& type,
                          const std::string& currentNode,
                          const CycleActiveEdge& activeEdge,
                          bool hasCycle,
                          const CycleItem& cycle,
                          const std::string& message) {
        if (static_cast<int>(result.steps.size()) < effectiveMaxSteps) {
            CycleStep step;
            step.index = static_cast<int>(result.steps.size());
            step.type = type;
            step.currentNode = currentNode;
            step.path = path;
            step.activeEdge = activeEdge;
            step.foundCyclesCount = static_cast<int>(result.cycles.size());
            step.hasCycle = hasCycle;
            step.cycle = cycle;
            step.message = message;
            result.steps.push_back(std::move(step));
        } else {
            result.stepsTruncated = true;
        }
    };

    auto makeSimpleEdge = [](const std::string& from, const std::string& to) {
        CycleActiveEdge ae;
        ae.present = true;
        ae.detailed = false;
        ae.info.from = from;
        ae.info.to = to;
        return ae;
    };

    auto makeDetailedEdge = [](const CycleEdgeInfo& info) {
        CycleActiveEdge ae;
        ae.present = true;
        ae.detailed = true;
        ae.info = info;
        return ae;
    };

    CycleActiveEdge noEdge;
    CycleItem emptyCycle;

    recordStep(
        "init",
        startAccount,
        noEdge,
        false,
        emptyCycle,
        "Bắt đầu tìm chu trình đơn độ dài k = " + std::to_string(k) +
            " từ tài khoản " + startAccount +
            (requireIncreasingTime ? " (ràng buộc thời gian không giảm t1 <= ... <= tk)" : "") + "."
    );

    // DFS quay lui voi trang thai path, visited, edgePath
    auto dfs = [&](auto& self, const std::string& currentNode, bool hasPrevTime, int prevTimeSeconds) -> void {
        if (result.stoppedEarly) return;

        // Da du k dinh -> kiem tra canh quay ve startAccount de khep kin chu trinh
        if (static_cast<int>(path.size()) == k) {
            const MergedEdge* closingEdge = graph.getEdge(currentNode, startAccount);
            if (!closingEdge) return;

            const Transaction* chosenTx = requireIncreasingTime
                ? pickEarliestValidTx(*closingEdge, hasPrevTime, prevTimeSeconds)
                : (closingEdge->transactions.empty() ? nullptr : &closingEdge->transactions[0]);

            if (requireIncreasingTime && !chosenTx) {
                recordStep(
                    "skip-time",
                    currentNode,
                    makeSimpleEdge(currentNode, startAccount),
                    false,
                    emptyCycle,
                    "Bỏ qua cạnh đóng chu trình " + currentNode + " -> " + startAccount +
                        " vì không có giao dịch nào có thời điểm >= bước trước."
                );
                return;
            }

            CycleEdgeInfo closingInfo = buildEdgeInfo(*closingEdge, chosenTx);
            CycleItem cycle;
            cycle.nodes = path;
            cycle.nodes.push_back(startAccount);
            cycle.edges = edgePath;
            cycle.edges.push_back(closingInfo);
            cycle.totalMoney = 0.0;
            for (const CycleEdgeInfo& e : cycle.edges) {
                cycle.totalMoney += e.totalMoney;
            }

            result.cycles.push_back(cycle);
            recordStep(
                "cycle-found",
                currentNode,
                makeDetailedEdge(closingInfo),
                true,
                cycle,
                "Tìm thấy chu trình #" + std::to_string(result.cycles.size()) + ": " +
                    joinStrings(cycle.nodes, " -> ") + " (tổng tiền cạnh: " +
                    formatNumberClean(cycle.totalMoney) + ")."
            );

            if (stopOnFirst || static_cast<int>(result.cycles.size()) >= effectiveMaxCycles) {
                result.stoppedEarly = true;
            }
            return;
        }

        // Duyet truc tiep con tro canh ke (khong copy vector<Transaction>) va sap xep theo `to`
        auto adjIt = graph.adjacency.find(currentNode);
        if (adjIt == graph.adjacency.end()) {
            return;
        }
        std::vector<const MergedEdge*> neighbors;
        neighbors.reserve(adjIt->second.size());
        for (const auto& pair : adjIt->second) {
            neighbors.push_back(&pair.second);
        }
        std::sort(neighbors.begin(), neighbors.end(), [](const MergedEdge* a, const MergedEdge* b) {
            return a->to < b->to;
        });

        for (const MergedEdge* edgePtr : neighbors) {
            const MergedEdge& edge = *edgePtr;
            if (result.stoppedEarly) break;
            if (visited.find(edge.to) != visited.end()) continue;

            const Transaction* chosenTx = requireIncreasingTime
                ? pickEarliestValidTx(edge, hasPrevTime, prevTimeSeconds)
                : (edge.transactions.empty() ? nullptr : &edge.transactions[0]);

            if (requireIncreasingTime && !chosenTx) {
                recordStep(
                    "skip-time",
                    currentNode,
                    makeSimpleEdge(edge.from, edge.to),
                    false,
                    emptyCycle,
                    "Cắt tỉa nhánh " + edge.from + " -> " + edge.to +
                        " vì không có giao dịch thỏa thời gian không giảm."
                );
                continue;
            }

            CycleEdgeInfo edgeInfo = buildEdgeInfo(edge, chosenTx);
            bool nextHasTime = requireIncreasingTime && chosenTx && chosenTx->timeSeconds >= 0;
            int nextTimeSeconds = nextHasTime ? chosenTx->timeSeconds : 0;

            path.push_back(edge.to);
            visited.insert(edge.to);
            edgePath.push_back(edgeInfo);

            recordStep(
                "visit",
                edge.to,
                makeDetailedEdge(edgeInfo),
                false,
                emptyCycle,
                "Đi tới " + edge.to + " qua cạnh " + edge.from + " -> " + edge.to +
                    ((requireIncreasingTime && edgeInfo.hasTimePoint) ? (" (lúc " + edgeInfo.timePoint + ")") : "") +
                    ". Đường đi hiện tại: " + joinStrings(path, " -> ") + "."
            );

            self(self, edge.to, nextHasTime, nextTimeSeconds);

            edgePath.pop_back();
            visited.erase(edge.to);
            path.pop_back();

            if (!result.stoppedEarly) {
                recordStep(
                    "backtrack",
                    currentNode,
                    makeSimpleEdge(edge.from, edge.to),
                    false,
                    emptyCycle,
                    "Quay lui từ " + edge.to + " về " + currentNode + "."
                );
            }
        }
    };

    dfs(dfs, startAccount, false, 0);

    recordStep(
        "done",
        startAccount,
        noEdge,
        false,
        emptyCycle,
        "Kết thúc tìm kiếm: tìm được " + std::to_string(result.cycles.size()) +
            " chu trình đơn độ dài k = " + std::to_string(k) +
            (result.stoppedEarly ? " (đã dừng sớm theo giới hạn)" : "") +
            (result.stepsTruncated ? " (danh sách bước bị cắt gọn do đạt trần maxSteps)" : "") + "."
    );

    result.ok = true;
    result.cycleCount = static_cast<int>(result.cycles.size());
    result.stepCount = static_cast<int>(result.steps.size());
    return result;
}

} // namespace bank
