#ifdef __EMSCRIPTEN__

#include "cycle_dfs.hpp"
#include "graph.hpp"
#include "json_writer.hpp"
#include "max_flow.hpp"
#include "parser.hpp"
#include "stats.hpp"

#include <emscripten/bind.h>
#include <stdexcept>
#include <string>

using namespace emscripten;

namespace {

int wasmParseTimeToSeconds(const std::string& timeStr) {
    return bank::parseTimeToSeconds(timeStr);
}

std::string wasmValidateTransactionFieldsJson(
    const std::string& from,
    const std::string& to,
    const std::string& moneyStr,
    const std::string& timePoint,
    const std::string& atm,
    int lineNumber,
    const std::string& rawLine
) {
    bank::ValidationResult res = bank::validateTransactionFields(
        from, to, moneyStr, timePoint, atm, lineNumber, rawLine
    );
    return bank::json::validationResultToJson(res);
}

std::string wasmParseTransactionsJson(const std::string& rawText) {
    bank::ParseResult res = bank::parseTransactions(rawText);
    return bank::json::parseResultToJson(res);
}

class WasmResidualGraph {
public:
    explicit WasmResidualGraph(const bank::TransactionGraph& graph) : residual_(graph) {}

    std::string getNodesJson() const {
        std::vector<std::string> nodes(residual_.nodes.begin(), residual_.nodes.end());
        return bank::json::stringArray(nodes);
    }

    std::string getEdgesJson(const std::string& u) const {
        return bank::json::residualEdgeArray(residual_.getEdges(u));
    }

    std::string getOriginalEdgesJson() const {
        return bank::json::residualEdgeArray(residual_.getOriginalEdges());
    }

    // Tra ve chuoi rong neu thanh cong, hoac thong diep loi de JS nem RangeError
    std::string augment(const std::string& from, int edgeIndex, double delta) {
        if (edgeIndex < 0) {
            return "Chỉ số cạnh không hợp lệ trong mạng thặng dư.";
        }
        std::string err;
        residual_.tryAugmentByIndex(from, static_cast<std::size_t>(edgeIndex), delta, err);
        return err;
    }

private:
    bank::ResidualGraph residual_;
};

class BankAnalyzer {
public:
    BankAnalyzer() = default;

    std::string loadRawText(const std::string& rawText) {
        bank::ParseResult parsed = bank::parseTransactions(rawText);
        graph_ = bank::TransactionGraph(parsed.transactions);

        std::string out = "{";
        out += "\"parseResult\":" + bank::json::parseResultToJson(parsed);
        out += ",\"snapshot\":" + bank::json::graphSnapshotToJson(graph_);
        out += "}";
        return out;
    }

    bool addTransaction(
        int id,
        int lineNumber,
        const std::string& from,
        const std::string& to,
        double money,
        const std::string& timePoint,
        int timeSeconds,
        const std::string& atm
    ) {
        bank::Transaction tx{id, lineNumber, from, to, money, timePoint, timeSeconds, atm};
        return graph_.addTransaction(tx);
    }

    std::string getSnapshotJson() const {
        return bank::json::graphSnapshotToJson(graph_);
    }

    std::string getSortedAccountsJson(const std::string& sortBy, const std::string& order) const {
        return bank::json::accountSnapshotArray(bank::getSortedAccounts(graph_, sortBy, order));
    }

    std::string getAccountDetailJson(const std::string& accountId) const {
        bank::AccountSnapshot snap;
        std::vector<bank::Transaction> txs;
        if (!bank::getAccountDetail(graph_, accountId, snap, txs)) {
            return "null";
        }
        return bank::json::accountDetailToJson(snap, txs);
    }

    std::string getEdgeDetailJson(const std::string& from, const std::string& to) const {
        const bank::MergedEdge* edge = graph_.getEdge(from, to);
        if (!edge) return "null";
        return bank::json::mergedEdgeToJson(*edge);
    }

    std::string filterByAtmJson(const std::string& atmCode) const {
        return bank::json::atmFilterResultToJson(bank::filterByAtm(graph_, atmCode));
    }

    std::string getAtmListJson() const {
        return bank::json::stringArray(bank::getAtmList(graph_));
    }

    std::string findSimpleCyclesJson(
        const std::string& startAccount,
        int k,
        bool requireIncreasingTime,
        bool stopOnFirst,
        int maxCycles,
        int maxSteps
    ) const {
        bank::CycleSearchOptions opts;
        opts.startAccount = startAccount;
        opts.k = k;
        opts.requireIncreasingTime = requireIncreasingTime;
        opts.stopOnFirst = stopOnFirst;
        opts.maxCycles = maxCycles;
        opts.maxSteps = maxSteps;
        return bank::json::cycleSearchResultToJson(bank::findSimpleCycles(graph_, opts));
    }

    std::string computeMaxFlowJson(const std::string& source, const std::string& sink) const {
        return bank::json::maxFlowResultToJson(bank::computeMaxFlow(graph_, source, sink));
    }

    WasmResidualGraph* buildResidualGraph() const {
        return new WasmResidualGraph(graph_);
    }

private:
    bank::TransactionGraph graph_;
};

} // namespace

EMSCRIPTEN_BINDINGS(bank_algo) {
    function("parseTimeToSeconds", &wasmParseTimeToSeconds);
    function("validateTransactionFieldsJson", &wasmValidateTransactionFieldsJson);
    function("parseTransactionsJson", &wasmParseTransactionsJson);

    class_<WasmResidualGraph>("WasmResidualGraph")
        .function("getNodesJson", &WasmResidualGraph::getNodesJson)
        .function("getEdgesJson", &WasmResidualGraph::getEdgesJson)
        .function("getOriginalEdgesJson", &WasmResidualGraph::getOriginalEdgesJson)
        .function("augment", &WasmResidualGraph::augment);

    class_<BankAnalyzer>("BankAnalyzer")
        .constructor<>()
        .function("loadRawText", &BankAnalyzer::loadRawText)
        .function("addTransaction", &BankAnalyzer::addTransaction)
        .function("getSnapshotJson", &BankAnalyzer::getSnapshotJson)
        .function("getSortedAccountsJson", &BankAnalyzer::getSortedAccountsJson)
        .function("getAccountDetailJson", &BankAnalyzer::getAccountDetailJson)
        .function("getEdgeDetailJson", &BankAnalyzer::getEdgeDetailJson)
        .function("filterByAtmJson", &BankAnalyzer::filterByAtmJson)
        .function("getAtmListJson", &BankAnalyzer::getAtmListJson)
        .function("findSimpleCyclesJson", &BankAnalyzer::findSimpleCyclesJson)
        .function("computeMaxFlowJson", &BankAnalyzer::computeMaxFlowJson)
        // Tra con tro raw sang JS: wrapper src/wasm/engine.js bat buoc goi .delete() qua dispose() de tranh leak heap Wasm
        .function("buildResidualGraph", &BankAnalyzer::buildResidualGraph, allow_raw_pointers());
}

#endif
