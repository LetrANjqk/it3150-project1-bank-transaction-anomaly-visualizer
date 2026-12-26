#ifndef BANK_ANOMALY_MAX_FLOW_HPP
#define BANK_ANOMALY_MAX_FLOW_HPP

#include "graph.hpp"
#include "types.hpp"
#include <string>

namespace bank {

// Tinh luong cuc dai tu `source` (S) den `sink` (T) bang thuat toan Edmonds-Karp
// (BFS tim duong tang luong ngan nhat) va xac dinh lat cat nho nhat (Min-Cut).
MaxFlowResult computeMaxFlow(
    const TransactionGraph& graph,
    const std::string& rawSource,
    const std::string& rawSink
);

} // namespace bank

#endif
