#include "max_flow.hpp"
#include "parser.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <queue>
#include <sstream>
#include <unordered_map>
#include <unordered_set>

namespace bank {

namespace {

struct EdgeRef {
    std::string from;
    std::size_t index = 0;
};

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

std::vector<FlowEdgeSnapshot> snapshotOriginalEdges(const ResidualGraph& residual) {
    std::vector<FlowEdgeSnapshot> out;
    for (const ResidualEdge& e : residual.getOriginalEdges()) {
        out.push_back({e.from, e.to, e.flow, e.capacity});
    }
    std::sort(out.begin(), out.end(), [](const FlowEdgeSnapshot& a, const FlowEdgeSnapshot& b) {
        if (a.from != b.from) return a.from < b.from;
        return a.to < b.to;
    });
    return out;
}

// BFS tim duong tang luong it canh nhat tren mang thang du
std::vector<EdgeRef> findShortestAugmentingPath(
    const ResidualGraph& residual,
    const std::string& source,
    const std::string& sink
) {
    std::queue<std::string> q;
    q.push(source);

    std::unordered_map<std::string, EdgeRef> parent;
    std::unordered_set<std::string> visited;
    visited.insert(source);

    while (!q.empty()) {
        std::string u = q.front();
        q.pop();

        const auto& edges = residual.getEdges(u);
        for (std::size_t idx = 0; idx < edges.size(); ++idx) {
            const ResidualEdge& e = edges[idx];
            if (visited.find(e.to) == visited.end() && residual.residualCapacity(e) > FLOAT_EPS) {
                visited.insert(e.to);
                parent[e.to] = {u, idx};

                if (e.to == sink) {
                    std::vector<EdgeRef> path;
                    std::string curr = sink;
                    while (curr != source) {
                        EdgeRef ref = parent[curr];
                        path.push_back(ref);
                        curr = ref.from;
                    }
                    std::reverse(path.begin(), path.end());
                    return path;
                }
                q.push(e.to);
            }
        }
    }
    return {};
}

// BFS tim tap dinh R con di toi duoc tu source S tren mang thang du cuoi cung
std::unordered_set<std::string> findReachableNodes(const ResidualGraph& residual, const std::string& source) {
    std::unordered_set<std::string> visited;
    std::queue<std::string> q;
    visited.insert(source);
    q.push(source);

    while (!q.empty()) {
        std::string u = q.front();
        q.pop();

        for (const ResidualEdge& e : residual.getEdges(u)) {
            if (visited.find(e.to) == visited.end() && residual.residualCapacity(e) > FLOAT_EPS) {
                visited.insert(e.to);
                q.push(e.to);
            }
        }
    }
    return visited;
}

} // namespace

MaxFlowResult computeMaxFlow(
    const TransactionGraph& graph,
    const std::string& rawSource,
    const std::string& rawSink
) {
    MaxFlowResult result;
    std::string source = trimWhitespace(rawSource);
    std::string sink = trimWhitespace(rawSink);
    result.source = source;
    result.sink = sink;

    if (source.empty() || !graph.hasAccount(source)) {
        result.ok = false;
        result.error = "Tài khoản nguồn (S) không tồn tại trong đồ thị.";
        return result;
    }

    if (sink.empty() || !graph.hasAccount(sink)) {
        result.ok = false;
        result.error = "Tài khoản đích (T) không tồn tại trong đồ thị.";
        return result;
    }

    if (source == sink) {
        result.ok = false;
        result.error = "Tài khoản nguồn (S) và đích (T) phải khác nhau.";
        return result;
    }

    ResidualGraph residual = graph.buildResidualGraph();
    int iteration = 0;

    // Buoc khoi tao
    {
        MaxFlowStep step;
        step.index = 0;
        step.type = "init";
        step.iteration = 0;
        step.totalFlow = 0.0;
        step.edgeFlows = snapshotOriginalEdges(residual);
        step.message = "Khởi tạo đồ thị thặng dư để tìm luồng cực đại từ " + source + " đến " + sink + " (Edmonds-Karp).";
        result.steps.push_back(std::move(step));
    }

    // Vong lap Edmonds-Karp
    while (true) {
        std::vector<EdgeRef> pathRefs = findShortestAugmentingPath(residual, source, sink);
        if (pathRefs.empty()) {
            break;
        }

        double bottleneck = std::numeric_limits<double>::infinity();
        for (const EdgeRef& ref : pathRefs) {
            const ResidualEdge& e = residual.getEdges(ref.from)[ref.index];
            double rem = residual.residualCapacity(e);
            if (rem < bottleneck) {
                bottleneck = rem;
            }
        }

        if (!std::isfinite(bottleneck) || bottleneck <= FLOAT_EPS) {
            break;
        }

        iteration += 1;
        std::vector<std::string> pathNodes = {source};
        std::vector<AugmentingPathEdge> pathEdges;
        bool hasReverseEdge = false;

        for (const EdgeRef& ref : pathRefs) {
            const ResidualEdge& e = residual.getEdges(ref.from)[ref.index];
            pathNodes.push_back(e.to);
            bool isRev = !e.isOriginal;
            if (isRev) hasReverseEdge = true;
            pathEdges.push_back({e.from, e.to, isRev, residual.residualCapacity(e)});
        }

        {
            MaxFlowStep step;
            step.index = static_cast<int>(result.steps.size());
            step.type = "augment-path";
            step.iteration = iteration;
            step.pathNodes = pathNodes;
            step.pathEdges = pathEdges;
            step.bottleneck = bottleneck;
            step.totalFlow = result.maxFlow;
            step.edgeFlows = snapshotOriginalEdges(residual);
            step.message = "Lần " + std::to_string(iteration) + ": BFS tìm thấy đường tăng luồng " +
                joinStrings(pathNodes, " -> ") + " với bottleneck = " + formatNumberClean(bottleneck) +
                (hasReverseEdge ? " (có đi qua cạnh ngược để hoàn trả luồng)" : "") + ".";
            result.steps.push_back(std::move(step));
        }

        // Tang luong tren tat ca canh cua duong di (ke ca canh nguoc) bang tryAugment (khong nem exception)
        for (const EdgeRef& ref : pathRefs) {
            std::string augmentErr;
            if (!residual.tryAugmentByIndex(ref.from, ref.index, bottleneck, augmentErr)) {
                result.ok = false;
                result.error = augmentErr;
                return result;
            }
        }
        result.maxFlow += bottleneck;

        result.augmentingPaths.push_back({pathNodes, pathEdges, bottleneck});

        {
            MaxFlowStep step;
            step.index = static_cast<int>(result.steps.size());
            step.type = "flow-updated";
            step.iteration = iteration;
            step.pathNodes = pathNodes;
            step.pathEdges = pathEdges;
            step.bottleneck = bottleneck;
            step.totalFlow = result.maxFlow;
            step.edgeFlows = snapshotOriginalEdges(residual);
            step.message = "Cập nhật luồng +" + formatNumberClean(bottleneck) + " dọc theo " +
                joinStrings(pathNodes, " -> ") + ". Tổng luồng hiện tại: " + formatNumberClean(result.maxFlow) + ".";
            result.steps.push_back(std::move(step));
        }
    }

    // Xac dinh lat cat nho nhat (Min-Cut) tren mang thang du cuoi cung
    std::unordered_set<std::string> reachableSet = findReachableNodes(residual, source);
    for (const std::string& node : residual.nodes) {
        if (reachableSet.find(node) != reachableSet.end()) {
            result.minCut.reachable.push_back(node);
        } else {
            result.minCut.unreachable.push_back(node);
        }
    }
    std::sort(result.minCut.reachable.begin(), result.minCut.reachable.end());
    std::sort(result.minCut.unreachable.begin(), result.minCut.unreachable.end());

    for (const ResidualEdge& e : residual.getOriginalEdges()) {
        if (reachableSet.find(e.from) != reachableSet.end() &&
            reachableSet.find(e.to) == reachableSet.end()) {
            result.minCut.edges.push_back({e.from, e.to, e.capacity, e.flow});
            result.minCut.totalCapacity += e.capacity;
        }
    }
    std::sort(result.minCut.edges.begin(), result.minCut.edges.end(),
              [](const MinCutEdge& a, const MinCutEdge& b) {
                  if (a.from != b.from) return a.from < b.from;
                  return a.to < b.to;
              });

    result.edgeFlows = snapshotOriginalEdges(residual);

    {
        MaxFlowStep step;
        step.index = static_cast<int>(result.steps.size());
        step.type = "min-cut";
        step.iteration = iteration;
        step.totalFlow = result.maxFlow;
        step.edgeFlows = result.edgeFlows;
        step.hasMinCut = true;
        step.minCut = result.minCut;
        step.message = "Không còn đường tăng luồng. Max-Flow = " + formatNumberClean(result.maxFlow) +
            "; Min-Cut gồm " + std::to_string(result.minCut.edges.size()) +
            " cạnh với tổng sức chứa = " + formatNumberClean(result.minCut.totalCapacity) + ".";
        result.steps.push_back(std::move(step));
    }

    result.ok = true;
    return result;
}

} // namespace bank
