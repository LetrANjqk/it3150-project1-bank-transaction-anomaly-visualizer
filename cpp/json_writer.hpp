#ifndef BANK_ANOMALY_JSON_WRITER_HPP
#define BANK_ANOMALY_JSON_WRITER_HPP

#include "graph.hpp"
#include "types.hpp"
#include <cmath>
#include <cstdio>
#include <iomanip>
#include <locale>
#include <sstream>
#include <string>
#include <vector>

namespace bank {
namespace json {

inline std::string escapeString(const std::string& input) {
    std::string out;
    out.reserve(input.size() + 2);
    out.push_back('"');
    for (unsigned char c : input) {
        switch (c) {
            case '"':  out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[7];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                    out += buf;
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
    out.push_back('"');
    return out;
}

inline std::string formatNumber(double value) {
    if (!std::isfinite(value)) return "null";
    if (value == 0.0) return "0";
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::setprecision(15) << value;
    return oss.str();
}

inline std::string formatBool(bool value) {
    return value ? "true" : "false";
}

inline std::string stringArray(const std::vector<std::string>& items) {
    std::string out = "[";
    for (std::size_t i = 0; i < items.size(); ++i) {
        if (i > 0) out += ",";
        out += escapeString(items[i]);
    }
    out += "]";
    return out;
}

inline std::string transactionToJson(const Transaction& tx) {
    std::string out = "{";
    out += "\"id\":" + std::to_string(tx.id);
    out += ",\"lineNumber\":" + (tx.lineNumber > 0 ? std::to_string(tx.lineNumber) : "null");
    out += ",\"from\":" + escapeString(tx.from);
    out += ",\"to\":" + escapeString(tx.to);
    out += ",\"money\":" + formatNumber(tx.money);
    out += ",\"timePoint\":" + escapeString(tx.timePoint);
    out += ",\"timeSeconds\":" + std::to_string(tx.timeSeconds);
    out += ",\"atm\":" + escapeString(tx.atm);
    out += "}";
    return out;
}

inline std::string transactionArray(const std::vector<Transaction>& txs) {
    std::string out = "[";
    for (std::size_t i = 0; i < txs.size(); ++i) {
        if (i > 0) out += ",";
        out += transactionToJson(txs[i]);
    }
    out += "]";
    return out;
}

inline std::string issueToJson(const ValidationIssue& issue) {
    std::string out = "{";
    out += "\"lineNumber\":" + (issue.lineNumber > 0 ? std::to_string(issue.lineNumber) : "null");
    out += ",\"raw\":" + escapeString(issue.raw);
    if (!issue.field.empty()) {
        out += ",\"field\":" + escapeString(issue.field);
    }
    out += ",\"message\":" + escapeString(issue.message);
    out += "}";
    return out;
}

inline std::string issueArray(const std::vector<ValidationIssue>& issues) {
    std::string out = "[";
    for (std::size_t i = 0; i < issues.size(); ++i) {
        if (i > 0) out += ",";
        out += issueToJson(issues[i]);
    }
    out += "]";
    return out;
}

inline std::string validationResultToJson(const ValidationResult& res) {
    if (res.ok) {
        return "{\"ok\":true,\"transaction\":" + transactionToJson(res.transaction) + "}";
    }
    return "{\"ok\":false,\"severity\":" + escapeString(res.severity) +
           ",\"issue\":" + issueToJson(res.issue) + "}";
}

inline std::string parseResultToJson(const ParseResult& res) {
    std::string out = "{";
    out += "\"transactions\":" + transactionArray(res.transactions);
    out += ",\"errors\":" + issueArray(res.errors);
    out += ",\"warnings\":" + issueArray(res.warnings);
    out += ",\"summary\":{";
    out += "\"totalLines\":" + std::to_string(res.summary.totalLines);
    out += ",\"validCount\":" + std::to_string(res.summary.validCount);
    out += ",\"errorCount\":" + std::to_string(res.summary.errorCount);
    out += ",\"warningCount\":" + std::to_string(res.summary.warningCount);
    out += "}}";
    return out;
}

inline std::string mergedEdgeToJson(const MergedEdge& edge) {
    std::string out = "{";
    out += "\"from\":" + escapeString(edge.from);
    out += ",\"to\":" + escapeString(edge.to);
    out += ",\"totalMoney\":" + formatNumber(edge.totalMoney);
    out += ",\"count\":" + std::to_string(edge.count);
    out += ",\"transactions\":" + transactionArray(edge.transactions);
    out += "}";
    return out;
}

inline std::string accountSnapshotToJson(const AccountSnapshot& s) {
    std::string out = "{";
    out += "\"accountId\":" + escapeString(s.accountId);
    out += ",\"totalSent\":" + formatNumber(s.totalSent);
    out += ",\"totalReceived\":" + formatNumber(s.totalReceived);
    out += ",\"totalVolume\":" + formatNumber(s.totalVolume);
    out += ",\"netFlow\":" + formatNumber(s.netFlow);
    out += ",\"sentCount\":" + std::to_string(s.sentCount);
    out += ",\"receivedCount\":" + std::to_string(s.receivedCount);
    out += ",\"txCount\":" + std::to_string(s.txCount);
    out += "}";
    return out;
}

inline std::string accountSnapshotArray(const std::vector<AccountSnapshot>& rows) {
    std::string out = "[";
    for (std::size_t i = 0; i < rows.size(); ++i) {
        if (i > 0) out += ",";
        out += accountSnapshotToJson(rows[i]);
    }
    out += "]";
    return out;
}

inline std::string accountDetailToJson(const AccountSnapshot& snap, const std::vector<Transaction>& txs) {
    std::string out = "{";
    out += "\"accountId\":" + escapeString(snap.accountId);
    out += ",\"totalSent\":" + formatNumber(snap.totalSent);
    out += ",\"totalReceived\":" + formatNumber(snap.totalReceived);
    out += ",\"totalVolume\":" + formatNumber(snap.totalVolume);
    out += ",\"netFlow\":" + formatNumber(snap.netFlow);
    out += ",\"sentCount\":" + std::to_string(snap.sentCount);
    out += ",\"receivedCount\":" + std::to_string(snap.receivedCount);
    out += ",\"txCount\":" + std::to_string(snap.txCount);
    out += ",\"transactions\":" + transactionArray(txs);
    out += "}";
    return out;
}

inline std::string graphSummaryToJson(const GraphSummary& s) {
    std::string out = "{";
    out += "\"nodeCount\":" + std::to_string(s.nodeCount);
    out += ",\"edgeCount\":" + std::to_string(s.edgeCount);
    out += ",\"transactionCount\":" + std::to_string(s.transactionCount);
    out += ",\"totalMoney\":" + formatNumber(s.totalMoney);
    out += ",\"atmCount\":" + std::to_string(s.atmCount);
    out += "}";
    return out;
}

inline std::string atmFilterResultToJson(const AtmFilterResult& r) {
    std::string out = "{";
    out += "\"atm\":" + (r.atm.empty() ? "null" : escapeString(r.atm));
    out += ",\"transactions\":" + transactionArray(r.transactions);
    out += ",\"transactionCount\":" + std::to_string(r.transactionCount);
    out += ",\"totalMoney\":" + formatNumber(r.totalMoney);
    out += ",\"accounts\":" + stringArray(r.accounts);
    out += "}";
    return out;
}

inline std::string residualEdgeToJson(const ResidualEdge& e) {
    std::string out = "{";
    out += "\"from\":" + escapeString(e.from);
    out += ",\"to\":" + escapeString(e.to);
    out += ",\"capacity\":" + formatNumber(e.capacity);
    out += ",\"flow\":" + formatNumber(e.flow);
    out += ",\"isOriginal\":" + formatBool(e.isOriginal);
    out += ",\"rev\":" + std::to_string(e.rev);
    out += "}";
    return out;
}

inline std::string residualEdgeArray(const std::vector<ResidualEdge>& edges) {
    std::string out = "[";
    for (std::size_t i = 0; i < edges.size(); ++i) {
        if (i > 0) out += ",";
        out += residualEdgeToJson(edges[i]);
    }
    out += "]";
    return out;
}

inline std::string cycleEdgeInfoToJson(const CycleEdgeInfo& e) {
    std::string out = "{";
    out += "\"from\":" + escapeString(e.from);
    out += ",\"to\":" + escapeString(e.to);
    out += ",\"totalMoney\":" + formatNumber(e.totalMoney);
    out += ",\"count\":" + std::to_string(e.count);
    out += ",\"timePoint\":" + (e.hasTimePoint ? escapeString(e.timePoint) : "null");
    out += ",\"timeSeconds\":" + (e.hasTimeSeconds ? std::to_string(e.timeSeconds) : "null");
    out += ",\"txMoney\":" + (e.hasTxMoney ? formatNumber(e.txMoney) : "null");
    out += ",\"atm\":" + (e.hasAtm ? escapeString(e.atm) : "null");
    out += "}";
    return out;
}

inline std::string cycleItemToJson(const CycleItem& c) {
    std::string out = "{";
    out += "\"nodes\":" + stringArray(c.nodes);
    out += ",\"edges\":[";
    for (std::size_t i = 0; i < c.edges.size(); ++i) {
        if (i > 0) out += ",";
        out += cycleEdgeInfoToJson(c.edges[i]);
    }
    out += "]";
    out += ",\"totalMoney\":" + formatNumber(c.totalMoney);
    out += "}";
    return out;
}

inline std::string cycleSearchResultToJson(const CycleSearchResult& r) {
    if (!r.ok) {
        return "{\"ok\":false,\"error\":" + escapeString(r.error) +
               ",\"cycles\":[],\"steps\":[],\"stepsTruncated\":false,\"stoppedEarly\":false}";
    }
    std::string out = "{";
    out += "\"ok\":true";
    out += ",\"startAccount\":" + escapeString(r.startAccount);
    out += ",\"k\":" + std::to_string(r.k);
    out += ",\"requireIncreasingTime\":" + formatBool(r.requireIncreasingTime);
    out += ",\"cycles\":[";
    for (std::size_t i = 0; i < r.cycles.size(); ++i) {
        if (i > 0) out += ",";
        out += cycleItemToJson(r.cycles[i]);
    }
    out += "]";
    out += ",\"steps\":[";
    for (std::size_t i = 0; i < r.steps.size(); ++i) {
        const CycleStep& s = r.steps[i];
        if (i > 0) out += ",";
        out += "{";
        out += "\"index\":" + std::to_string(s.index);
        out += ",\"type\":" + escapeString(s.type);
        out += ",\"currentNode\":" + escapeString(s.currentNode);
        out += ",\"path\":" + stringArray(s.path);
        if (!s.activeEdge.present) {
            out += ",\"activeEdge\":null";
        } else if (!s.activeEdge.detailed) {
            out += ",\"activeEdge\":{\"from\":" + escapeString(s.activeEdge.info.from) +
                   ",\"to\":" + escapeString(s.activeEdge.info.to) + "}";
        } else {
            out += ",\"activeEdge\":" + cycleEdgeInfoToJson(s.activeEdge.info);
        }
        out += ",\"foundCyclesCount\":" + std::to_string(s.foundCyclesCount);
        out += ",\"cycle\":" + (s.hasCycle ? cycleItemToJson(s.cycle) : "null");
        out += ",\"message\":" + escapeString(s.message);
        out += "}";
    }
    out += "]";
    out += ",\"stepsTruncated\":" + formatBool(r.stepsTruncated);
    out += ",\"stoppedEarly\":" + formatBool(r.stoppedEarly);
    out += ",\"summary\":{\"cycleCount\":" + std::to_string(r.cycleCount) +
           ",\"stepCount\":" + std::to_string(r.stepCount) + "}";
    out += "}";
    return out;
}

inline std::string flowEdgeArray(const std::vector<FlowEdgeSnapshot>& edges) {
    std::string out = "[";
    for (std::size_t i = 0; i < edges.size(); ++i) {
        if (i > 0) out += ",";
        out += "{\"from\":" + escapeString(edges[i].from) +
               ",\"to\":" + escapeString(edges[i].to) +
               ",\"flow\":" + formatNumber(edges[i].flow) +
               ",\"capacity\":" + formatNumber(edges[i].capacity) + "}";
    }
    out += "]";
    return out;
}

inline std::string augmentingEdgeArray(const std::vector<AugmentingPathEdge>& edges) {
    std::string out = "[";
    for (std::size_t i = 0; i < edges.size(); ++i) {
        if (i > 0) out += ",";
        out += "{\"from\":" + escapeString(edges[i].from) +
               ",\"to\":" + escapeString(edges[i].to) +
               ",\"isReverse\":" + formatBool(edges[i].isReverse) +
               ",\"residualBefore\":" + formatNumber(edges[i].residualBefore) + "}";
    }
    out += "]";
    return out;
}

inline std::string minCutToJson(const MinCutResult& mc) {
    std::string out = "{";
    out += "\"reachable\":" + stringArray(mc.reachable);
    out += ",\"unreachable\":" + stringArray(mc.unreachable);
    out += ",\"edges\":[";
    for (std::size_t i = 0; i < mc.edges.size(); ++i) {
        if (i > 0) out += ",";
        out += "{\"from\":" + escapeString(mc.edges[i].from) +
               ",\"to\":" + escapeString(mc.edges[i].to) +
               ",\"capacity\":" + formatNumber(mc.edges[i].capacity) +
               ",\"flow\":" + formatNumber(mc.edges[i].flow) + "}";
    }
    out += "]";
    out += ",\"totalCapacity\":" + formatNumber(mc.totalCapacity);
    out += "}";
    return out;
}

inline std::string maxFlowResultToJson(const MaxFlowResult& r) {
    std::string out = "{";
    out += "\"ok\":" + formatBool(r.ok);
    if (!r.ok) {
        out += ",\"error\":" + escapeString(r.error);
    }
    out += ",\"source\":" + escapeString(r.source);
    out += ",\"sink\":" + escapeString(r.sink);
    out += ",\"maxFlow\":" + formatNumber(r.maxFlow);
    out += ",\"augmentingPaths\":[";
    for (std::size_t i = 0; i < r.augmentingPaths.size(); ++i) {
        const AugmentingPathItem& p = r.augmentingPaths[i];
        if (i > 0) out += ",";
        out += "{\"nodes\":" + stringArray(p.nodes) +
               ",\"edges\":" + augmentingEdgeArray(p.edges) +
               ",\"bottleneck\":" + formatNumber(p.bottleneck) + "}";
    }
    out += "]";
    out += ",\"edgeFlows\":" + flowEdgeArray(r.edgeFlows);
    out += ",\"minCut\":" + minCutToJson(r.minCut);
    out += ",\"steps\":[";
    for (std::size_t i = 0; i < r.steps.size(); ++i) {
        const MaxFlowStep& s = r.steps[i];
        if (i > 0) out += ",";
        out += "{";
        out += "\"index\":" + std::to_string(s.index);
        out += ",\"type\":" + escapeString(s.type);
        out += ",\"iteration\":" + std::to_string(s.iteration);
        out += ",\"pathNodes\":" + stringArray(s.pathNodes);
        out += ",\"pathEdges\":" + augmentingEdgeArray(s.pathEdges);
        out += ",\"bottleneck\":" + formatNumber(s.bottleneck);
        out += ",\"totalFlow\":" + formatNumber(s.totalFlow);
        out += ",\"edgeFlows\":" + flowEdgeArray(s.edgeFlows);
        out += ",\"minCut\":" + (s.hasMinCut ? minCutToJson(s.minCut) : "null");
        out += ",\"message\":" + escapeString(s.message);
        out += "}";
    }
    out += "]";
    out += "}";
    return out;
}

inline std::string graphSnapshotToJson(const TransactionGraph& graph) {
    std::string out = "{";
    out += "\"summary\":" + graphSummaryToJson(graph.getSummary());
    out += ",\"accounts\":" + stringArray(graph.getAccounts());
    out += ",\"edges\":[";
    std::vector<MergedEdge> edges = graph.getAllEdges();
    for (std::size_t i = 0; i < edges.size(); ++i) {
        if (i > 0) out += ",";
        out += mergedEdgeToJson(edges[i]);
    }
    out += "]";
    out += ",\"accountStats\":{";
    bool first = true;
    for (const auto& pair : graph.accountStats) {
        if (!first) out += ",";
        first = false;
        const AccountStats& s = pair.second;
        AccountSnapshot snap;
        snap.accountId = s.accountId;
        snap.totalSent = s.totalSent;
        snap.totalReceived = s.totalReceived;
        snap.totalVolume = s.totalSent + s.totalReceived;
        snap.netFlow = s.netFlow;
        snap.sentCount = s.sentCount;
        snap.receivedCount = s.receivedCount;
        snap.txCount = s.txCount;
        out += escapeString(pair.first) + ":" + accountDetailToJson(snap, s.transactions);
    }
    out += "}";
    out += ",\"atms\":" + stringArray(std::vector<std::string>(graph.atms.begin(), graph.atms.end()));
    out += ",\"transactions\":" + transactionArray(graph.transactions);
    out += "}";
    return out;
}

} // namespace json
} // namespace bank

#endif
