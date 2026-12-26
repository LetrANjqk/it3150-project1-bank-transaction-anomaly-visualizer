#ifndef BANK_ANOMALY_CYCLE_DFS_HPP
#define BANK_ANOMALY_CYCLE_DFS_HPP

#include "graph.hpp"
#include "types.hpp"

namespace bank {

// Tim chu trinh don co huong do dai dung `k` bat dau va ket thuc tai `startAccount`
// bang DFS quay lui, ghi truoc mang `steps[]` tu chua de phuc vu mo phong tung buoc.
CycleSearchResult findSimpleCycles(const TransactionGraph& graph, const CycleSearchOptions& options);

} // namespace bank

#endif
