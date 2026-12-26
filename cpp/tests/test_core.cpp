#include "cycle_dfs.hpp"
#include "graph.hpp"
#include "json_writer.hpp"
#include "max_flow.hpp"
#include "parser.hpp"
#include "stats.hpp"

#include <cmath>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using namespace bank;

namespace {

int g_passed = 0;
int g_failed = 0;

void check(bool condition, const std::string& name, const std::string& detail = "") {
    if (condition) {
        g_passed += 1;
        std::cout << "  PASS  " << name << "\n";
    } else {
        g_failed += 1;
        std::cerr << "  FAIL  " << name << (detail.empty() ? "" : (": " + detail)) << "\n";
    }
}

bool approxEq(double a, double b, double eps = 1e-9) {
    return std::fabs(a - b) <= eps;
}

const char* BASIC_CYCLE_SAMPLE =
    "# Chu trinh 3 dinh theo thoi gian tang dan + gop canh\n"
    "T00001 T00002 1500 08:15:00 ATM01\n"
    "T00001 T00002 500 08:18:00 ATM02\n"
    "T00002 T00003 1800 08:25:30 ATM02\n"
    "T00003 T00001 1600 08:40:10 ATM01\n"
    "T00001 T00004 900 09:00:00 ATM03\n"
    "T00004 T00005 700 09:15:00 ATM03\n"
    "T00005 T00006 650 09:30:00 ATM04\n"
    "T00006 T00002 400 09:45:00 ATM04";

const char* MAX_FLOW_SAMPLE =
    "# Mang luong tu T00001 den T00008 co canh 2 chieu\n"
    "T00001 T00002 1000 08:00:00 ATM01\n"
    "T00001 T00003 800 08:05:00 ATM01\n"
    "T00002 T00004 600 08:10:00 ATM02\n"
    "T00002 T00005 500 08:12:00 ATM02\n"
    "T00003 T00004 400 08:15:00 ATM03\n"
    "T00004 T00003 300 08:20:00 ATM03\n"
    "T00003 T00006 700 08:25:00 ATM04\n"
    "T00004 T00007 500 08:30:00 ATM04\n"
    "T00005 T00007 600 08:35:00 ATM05\n"
    "T00006 T00008 650 08:40:00 ATM05\n"
    "T00007 T00008 900 08:45:00 ATM06";

const char* MULTI_CLUSTER_12_SAMPLE =
    "# Cum 1\n"
    "T00001 T00002 2500 08:00:00 ATM01\n"
    "T00001 T00002 1000 08:05:00 ATM02\n"
    "T00002 T00003 3000 08:15:00 ATM02\n"
    "T00003 T00001 2800 08:30:00 ATM01\n"
    "T00003 T00004 1400 08:40:00 ATM03\n"
    "T00004 T00003 900 08:45:00 ATM03\n"
    "T00004 T00005 2000 08:55:00 ATM03\n"
    "T00005 T00006 1800 09:00:00 ATM04\n"
    "T00006 T00007 1600 09:20:00 ATM04\n"
    "T00007 T00008 1500 09:35:00 ATM05\n"
    "T00008 T00005 1400 09:50:00 ATM05\n"
    "T00008 T00007 500 10:00:00 ATM05\n"
    "T00005 T00009 2200 10:15:00 ATM04\n"
    "T00005 T00009 800 10:18:00 ATM06\n"
    "T00009 T00010 1700 10:30:00 ATM06\n"
    "T00009 T00011 1200 10:40:00 ATM01\n"
    "T00010 T00012 1300 10:55:00 ATM06\n"
    "T00011 T00012 1100 11:10:00 ATM02";

void testParser() {
    std::cout << "\n[C++ Parser]\n";
    check(parseTimeToSeconds("00:00:00") == 0, "parses midnight");
    check(parseTimeToSeconds("23:59:59") == 86399, "parses end of day");
    check(parseTimeToSeconds("24:00:00") == -1, "rejects hour 24");
    check(parseTimeToSeconds("12:60:00") == -1, "rejects minute 60");
    check(parseTimeToSeconds("8:05:00") == -1, "rejects non-padded hour");

    auto selfTx = validateTransactionFields("A", "A", "500", "08:00:00", "ATM1");
    check(!selfTx.ok && selfTx.severity == "warning" && selfTx.issue.field == "to", "warns on self-transfer");

    auto negZero = validateTransactionFields("A", "B", "-0.0", "08:00:00", "ATM1");
    check(!negZero.ok && negZero.severity == "warning" && negZero.issue.field == "money", "warns on -0.0");

    auto badMoney = validateTransactionFields("A", "B", "1e5", "08:00:00", "ATM1");
    check(!badMoney.ok && badMoney.severity == "error" && badMoney.issue.field == "money", "rejects scientific notation");

    auto spaceFrom = validateTransactionFields("ACC 1", "B", "500", "08:00:00", "ATM1");
    check(!spaceFrom.ok && spaceFrom.issue.field == "from", "rejects internal whitespace in from");

    auto hashFrom = validateTransactionFields("#T1", "B", "500", "08:00:00", "ATM1");
    check(!hashFrom.ok && hashFrom.issue.field == "from", "rejects leading # in from");

    auto bomNbsp = parseTransactions("\xEF\xBB\xBF# bom\r\nA\xC2\xA0""B\xC2\xA0""500\xC2\xA0""08:00:00\xC2\xA0""ATM01\r\n");
    check(bomNbsp.errors.empty() && bomNbsp.transactions.size() == 1, "handles BOM, CRLF, and NBSP");

    auto inlineComment = parseTransactions("A B 500 08:00:00 ATM01 # note");
    check(inlineComment.errors.size() == 1, "rejects inline comments");

    auto multi = parseTransactions(MULTI_CLUSTER_12_SAMPLE);
    check(multi.errors.empty() && multi.warnings.empty() && multi.transactions.size() == 18, "parses multiCluster12 cleanly");
}

void testGraphAndResidual() {
    std::cout << "\n[C++ TransactionGraph & ResidualGraph]\n";
    auto parsed = parseTransactions(BASIC_CYCLE_SAMPLE);
    TransactionGraph g(parsed.transactions);
    auto summary = g.getSummary();
    check(summary.nodeCount == 6 && summary.edgeCount == 7 && summary.transactionCount == 8 && summary.atmCount == 4,
          "computes basicCycle summary accurately");

    const MergedEdge* e12 = g.getEdge("T00001", "T00002");
    check(e12 != nullptr && e12->count == 2 && approxEq(e12->totalMoney, 2000.0),
          "merges parallel same-direction edges preserving records");

    double netSum = 0.0;
    for (const auto& pair : g.accountStats) {
        netSum += pair.second.netFlow;
    }
    check(approxEq(netSum, 0.0), "conserves total netFlow = 0");

    Transaction bad;
    bad.from = "A"; bad.to = "A"; bad.money = 100;
    check(!g.addTransaction(bad), "ignores self-transfer defensively");

    // Đồ thị thặng dư với 2 cạnh đối chiều (A -> B và B -> A)
    TransactionGraph bi;
    bi.addTransaction({1, 1, "A", "B", 10.0, "08:00:00", 28800, "ATM1"});
    bi.addTransaction({2, 2, "B", "A", 7.0, "08:01:00", 28860, "ATM1"});
    ResidualGraph rg = bi.buildResidualGraph();
    check(rg.getEdges("A").size() == 2 && rg.getEdges("B").size() == 2, "keeps opposing edges separate");

    // Tăng luồng với số tiền thập phân
    TransactionGraph dec;
    dec.addTransaction({1, 1, "A", "B", 0.3, "08:00:00", 28800, "ATM1"});
    ResidualGraph drg = dec.buildResidualGraph();
    drg.augmentByIndex("A", 0, 0.1);
    drg.augmentByIndex("A", 0, 0.2);
    check(approxEq(drg.residualCapacity(drg.getEdges("A")[0]), 0.0), "handles decimal augmentation without IEEE 754 error");

    bool threw = false;
    try {
        drg.augmentByIndex("A", 0, 0.1);
    } catch (const std::out_of_range&) {
        threw = true;
    }
    check(threw, "throws out_of_range when augmenting saturated edge");

    // Thử tăng luồng trên cạnh hỏng có rev = -1 và đỉnh đích không tồn tại (phải báo lỗi an toàn, không UB)
    ResidualEdge brokenEdge{"X", "NO_SUCH", 10.0, 0.0, true, -1};
    std::string brokenErr;
    check(!drg.tryAugment(brokenEdge, 1.0, brokenErr) && brokenEdge.flow == 0.0 && !brokenErr.empty(),
          "tryAugment rejects invalid reverse edge without mutating flow");
}

void testStats() {
    std::cout << "\n[C++ Stats]\n";
    auto parsed = parseTransactions(BASIC_CYCLE_SAMPLE);
    TransactionGraph g(parsed.transactions);

    auto sorted = getSortedAccounts(g, "totalSent", "desc");
    check(!sorted.empty() && sorted[0].accountId == "T00001" && approxEq(sorted[0].totalSent, 2900.0),
          "sorts accounts by totalSent desc");

    AccountSnapshot snap;
    std::vector<Transaction> txs;
    check(getAccountDetail(g, "  T00001  ", snap, txs) && txs.size() == 4, "getAccountDetail trims id and returns txs");
    check(!getAccountDetail(g, "MISSING", snap, txs), "getAccountDetail returns false when missing");

    auto atmRes = filterByAtm(g, "ATM04");
    check(atmRes.transactionCount == 2 && approxEq(atmRes.totalMoney, 1050.0) && atmRes.accounts.size() == 3,
          "filterByAtm filters accurately");

    auto atms = getAtmList(g);
    check(atms.size() == 4 && atms.front() == "ATM01" && atms.back() == "ATM04", "getAtmList sorts ascending");
}

void testCycleDfs() {
    std::cout << "\n[C++ Cycle DFS]\n";
    auto parsed = parseTransactions(BASIC_CYCLE_SAMPLE);
    TransactionGraph g(parsed.transactions);

    CycleSearchOptions badK;
    badK.startAccount = "T00001";
    badK.k = 1;
    check(!findSimpleCycles(g, badK).ok, "blocks k < 2");

    CycleSearchOptions opt3;
    opt3.startAccount = "T00001";
    opt3.k = 3;
    opt3.requireIncreasingTime = true;
    opt3.stopOnFirst = true;
    auto res3 = findSimpleCycles(g, opt3);
    check(res3.ok && res3.cycleCount == 1 && res3.cycles[0].nodes.size() == 4 &&
          res3.cycles[0].nodes[0] == "T00001" && res3.cycles[0].nodes[1] == "T00002" &&
          res3.cycles[0].nodes[2] == "T00003" && res3.cycles[0].nodes[3] == "T00001",
          "finds k=3 time-increasing cycle in basicCycle");

    // Chu trình k=4 theo thời gian tăng dần trên mẫu đa cụm
    TransactionGraph mg(parseTransactions(MULTI_CLUSTER_12_SAMPLE).transactions);
    CycleSearchOptions opt4;
    opt4.startAccount = "T00005";
    opt4.k = 4;
    opt4.requireIncreasingTime = true;
    opt4.stopOnFirst = true;
    auto res4 = findSimpleCycles(mg, opt4);
    check(res4.ok && res4.cycleCount == 1 && res4.cycles[0].nodes.size() == 5,
          "finds k=4 time-increasing cycle in multiCluster12");

    // Kiểm tra cắt gọn danh sách bước theo maxSteps
    CycleSearchOptions trunc;
    trunc.startAccount = "T00001";
    trunc.k = 3;
    trunc.maxSteps = 2;
    auto resTrunc = findSimpleCycles(g, trunc);
    check(resTrunc.ok && resTrunc.stepsTruncated && resTrunc.stepCount == 2,
          "truncates steps at maxSteps");
}

void testMaxFlow() {
    std::cout << "\n[C++ Edmonds-Karp & Min-Cut]\n";
    TransactionGraph g(parseTransactions(MAX_FLOW_SAMPLE).transactions);

    check(!computeMaxFlow(g, "T00001", "T00001").ok, "blocks S == T");
    check(!computeMaxFlow(g, "MISSING", "T00008").ok, "blocks missing source");

    auto res = computeMaxFlow(g, "T00001", "T00008");
    check(res.ok && approxEq(res.maxFlow, res.minCut.totalCapacity) && res.maxFlow > 0.0,
          "satisfies Max-Flow Min-Cut theorem on maxFlowBottleneck");
    check(res.steps.size() >= 2 && res.steps.back().type == "min-cut" && res.steps.back().hasMinCut,
          "records self-contained steps ending with min-cut");

    // Đồ thị bắt buộc hoàn trả qua cạnh ngược: chạy S->A->B->T (3 cạnh) trước, sau đó S->C->B->A->D->T (5 cạnh)
    TransactionGraph rev;
    rev.addTransaction({1, 1, "S", "A", 1.0, "08:00:00", 28800, "ATM1"});
    rev.addTransaction({2, 2, "A", "B", 1.0, "08:01:00", 28860, "ATM1"});
    rev.addTransaction({3, 3, "B", "T", 1.0, "08:02:00", 28920, "ATM1"});
    rev.addTransaction({4, 4, "S", "C", 1.0, "08:03:00", 28980, "ATM1"});
    rev.addTransaction({5, 5, "C", "B", 1.0, "08:04:00", 29040, "ATM1"});
    rev.addTransaction({6, 6, "A", "D", 1.0, "08:05:00", 29100, "ATM1"});
    rev.addTransaction({7, 7, "D", "T", 1.0, "08:06:00", 29160, "ATM1"});
    auto rres = computeMaxFlow(rev, "S", "T");
    bool usedReverse = false;
    for (const auto& p : rres.augmentingPaths) {
        for (const auto& e : p.edges) {
            if (e.isReverse) usedReverse = true;
        }
    }
    check(rres.ok && approxEq(rres.maxFlow, 2.0) && approxEq(rres.minCut.totalCapacity, 2.0) && usedReverse,
          "uses reverse residual edge to cancel suboptimal augmenting path");

    // Kiểm tra sức chứa thập phân trong computeMaxFlow
    TransactionGraph decFlow;
    decFlow.addTransaction({1, 1, "S", "A", 0.1, "08:00:00", 28800, "ATM1"});
    decFlow.addTransaction({2, 2, "S", "B", 0.2, "08:01:00", 28860, "ATM1"});
    decFlow.addTransaction({3, 3, "A", "T", 0.3, "08:02:00", 28920, "ATM1"});
    decFlow.addTransaction({4, 4, "B", "A", 0.2, "08:03:00", 28980, "ATM1"});
    auto decRes = computeMaxFlow(decFlow, "S", "T");
    check(decRes.ok && approxEq(decRes.maxFlow, 0.3) && approxEq(decRes.minCut.totalCapacity, 0.3),
          "handles decimal capacities in computeMaxFlow");

    // Đỉnh đích không thể đi tới từ nguồn
    TransactionGraph disc;
    disc.addTransaction({1, 1, "S", "A", 10.0, "08:00:00", 28800, "ATM1"});
    disc.addTransaction({2, 2, "B", "T", 10.0, "08:01:00", 28801, "ATM1"});
    auto dres = computeMaxFlow(disc, "S", "T");
    check(dres.ok && approxEq(dres.maxFlow, 0.0) && dres.minCut.edges.empty(),
          "returns 0 flow and empty min-cut when disconnected");

    // Kiểm tra escape ký tự đặc biệt JSON và định dạng số an toàn
    std::string escaped = json::escapeString("A\"B\\C\b\f\r\n\t\x01việt");
    check(escaped == "\"A\\\"B\\\\C\\b\\f\\r\\n\\t\\u0001việt\"", "escapes JSON control chars and keeps UTF-8");
    check(json::formatNumber(-0.0) == "0" && json::formatNumber(std::nan("")) == "null",
          "formats -0 and NaN safely in JSON");
}

} // namespace

int main() {
    testParser();
    testGraphAndResidual();
    testStats();
    testCycleDfs();
    testMaxFlow();

    std::cout << "\nC++ Summary: " << g_passed << "/" << (g_passed + g_failed)
              << " passed, " << g_failed << " failed.\n";
    return g_failed == 0 ? 0 : 1;
}
