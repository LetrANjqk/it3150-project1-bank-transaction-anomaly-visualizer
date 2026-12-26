#include "parser.hpp"

#include <cctype>
#include <cerrno>
#include <cmath>
#include <cstdlib>
#include <sstream>

namespace bank {

namespace {

// Kiem tra khoang trang ASCII hoac UTF-8 NBSP (0xC2 0xA0)
bool isSpaceAt(const std::string& s, std::size_t i, std::size_t& step) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    if (c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f') {
        step = 1;
        return true;
    }
    if (c == 0xC2 && i + 1 < s.size() && static_cast<unsigned char>(s[i + 1]) == 0xA0) {
        step = 2;
        return true;
    }
    step = 1;
    return false;
}

std::vector<std::string> splitByWhitespace(const std::string& line) {
    std::vector<std::string> tokens;
    std::size_t i = 0;
    const std::size_t n = line.size();

    while (i < n) {
        std::size_t step = 1;
        while (i < n && isSpaceAt(line, i, step)) {
            i += step;
        }
        if (i >= n) break;

        std::size_t start = i;
        while (i < n && !isSpaceAt(line, i, step)) {
            i += 1;
        }
        tokens.push_back(line.substr(start, i - start));
    }
    return tokens;
}

// Kiem tra chuoi thap phan chat: ^[+-]?[0-9]+(\.[0-9]+)?$
bool isStrictDecimal(const std::string& s) {
    if (s.empty()) return false;
    std::size_t i = 0;
    if (s[i] == '+' || s[i] == '-') {
        i += 1;
    }
    if (i >= s.size() || !std::isdigit(static_cast<unsigned char>(s[i]))) {
        return false;
    }
    while (i < s.size() && std::isdigit(static_cast<unsigned char>(s[i]))) {
        i += 1;
    }
    if (i < s.size()) {
        if (s[i] != '.') return false;
        i += 1;
        if (i >= s.size() || !std::isdigit(static_cast<unsigned char>(s[i]))) {
            return false;
        }
        while (i < s.size() && std::isdigit(static_cast<unsigned char>(s[i]))) {
            i += 1;
        }
    }
    return i == s.size();
}

std::string formatMoneyForMessage(double value) {
    if (value == 0.0) {
        return "0";
    }
    std::ostringstream oss;
    oss.precision(15);
    oss << value;
    return oss.str();
}

std::string stripBom(const std::string& text) {
    if (text.size() >= 3 &&
        static_cast<unsigned char>(text[0]) == 0xEF &&
        static_cast<unsigned char>(text[1]) == 0xBB &&
        static_cast<unsigned char>(text[2]) == 0xBF) {
        return text.substr(3);
    }
    return text;
}

} // namespace

std::string trimWhitespace(const std::string& input) {
    const std::size_t n = input.size();
    std::size_t left = 0;
    while (left < n) {
        std::size_t step = 1;
        if (!isSpaceAt(input, left, step)) break;
        left += step;
    }
    std::size_t right = n;
    while (right > left) {
        unsigned char last = static_cast<unsigned char>(input[right - 1]);
        if (last == ' ' || last == '\t' || last == '\r' || last == '\n' || last == '\v' || last == '\f') {
            right -= 1;
            continue;
        }
        if (right - left >= 2 &&
            static_cast<unsigned char>(input[right - 2]) == 0xC2 &&
            last == 0xA0) {
            right -= 2;
            continue;
        }
        break;
    }
    return input.substr(left, right - left);
}

bool containsWhitespace(const std::string& input) {
    std::size_t step = 1;
    for (std::size_t i = 0; i < input.size(); i += step) {
        if (isSpaceAt(input, i, step)) {
            return true;
        }
    }
    return false;
}

int parseTimeToSeconds(const std::string& timeStr) {
    std::string trimmed = trimWhitespace(timeStr);
    if (trimmed.size() != 8 || trimmed[2] != ':' || trimmed[5] != ':') {
        return -1;
    }
    const int digitPositions[6] = {0, 1, 3, 4, 6, 7};
    for (int pos : digitPositions) {
        if (!std::isdigit(static_cast<unsigned char>(trimmed[pos]))) {
            return -1;
        }
    }

    int hours = (trimmed[0] - '0') * 10 + (trimmed[1] - '0');
    int minutes = (trimmed[3] - '0') * 10 + (trimmed[4] - '0');
    int seconds = (trimmed[6] - '0') * 10 + (trimmed[7] - '0');

    if (hours > 23 || minutes > 59 || seconds > 59) {
        return -1;
    }
    return hours * 3600 + minutes * 60 + seconds;
}

ValidationResult validateTransactionFields(
    const std::string& rawFrom,
    const std::string& rawTo,
    const std::string& rawMoney,
    const std::string& rawTimePoint,
    const std::string& rawAtm,
    int lineNumber,
    const std::string& rawLine
) {
    ValidationResult res;
    std::string from = trimWhitespace(rawFrom);
    std::string to = trimWhitespace(rawTo);
    std::string moneyStr = trimWhitespace(rawMoney);
    std::string timePoint = trimWhitespace(rawTimePoint);
    std::string atm = trimWhitespace(rawAtm);

    auto makeFail = [&](const std::string& severity, const std::string& field, const std::string& message) {
        res.ok = false;
        res.severity = severity;
        res.issue = {lineNumber, rawLine, field, message};
        return res;
    };

    if (from.empty()) {
        return makeFail("error", "from", "Thiếu mã tài khoản nguồn (from_account).");
    }
    if (containsWhitespace(from)) {
        return makeFail("error", "from", "Mã tài khoản nguồn không được chứa khoảng trắng.");
    }
    if (from[0] == '#') {
        return makeFail("error", "from", "Mã tài khoản nguồn không được bắt đầu bằng dấu #.");
    }

    if (to.empty()) {
        return makeFail("error", "to", "Thiếu mã tài khoản đích (to_account).");
    }
    if (containsWhitespace(to)) {
        return makeFail("error", "to", "Mã tài khoản đích không được chứa khoảng trắng.");
    }

    if (atm.empty()) {
        return makeFail("error", "atm", "Thiếu mã ATM.");
    }
    if (containsWhitespace(atm)) {
        return makeFail("error", "atm", "Mã ATM không được chứa khoảng trắng.");
    }

    if (from == to) {
        return makeFail("warning", "to", "Bỏ qua giao dịch tự chuyển cho chính mình (" + from + " -> " + to + ").");
    }

    double money = 0.0;
    if (!isStrictDecimal(moneyStr)) {
        return makeFail("error", "money", "Số tiền không hợp lệ: \"" + rawMoney + "\".");
    }

    char* endPtr = nullptr;
    errno = 0;
    money = std::strtod(moneyStr.c_str(), &endPtr);
    if (endPtr == moneyStr.c_str() || errno == ERANGE || !std::isfinite(money)) {
        return makeFail("error", "money", "Số tiền không hợp lệ: \"" + rawMoney + "\".");
    }

    if (money <= 0.0) {
        return makeFail("warning", "money", "Bỏ qua giao dịch có số tiền <= 0 (" + formatMoneyForMessage(money) + ").");
    }

    int timeSeconds = parseTimeToSeconds(timePoint);
    if (timeSeconds < 0) {
        return makeFail(
            "error",
            "timePoint",
            "Thời điểm không đúng định dạng HH:MM:SS (00:00:00–23:59:59): \"" + timePoint + "\"."
        );
    }

    res.ok = true;
    res.transaction = {0, lineNumber, from, to, money, timePoint, timeSeconds, atm};
    return res;
}

ParseResult parseTransactions(const std::string& rawText) {
    ParseResult result;
    if (rawText.empty()) {
        return result;
    }

    std::string content = stripBom(rawText);
    std::vector<std::string> lines;
    std::size_t start = 0;

    while (start <= content.size()) {
        std::size_t pos = content.find('\n', start);
        if (pos == std::string::npos) {
            std::string line = content.substr(start);
            if (!line.empty() && line.back() == '\r') {
                line.pop_back();
            }
            lines.push_back(line);
            break;
        }
        std::string line = content.substr(start, pos - start);
        if (!line.empty() && line.back() == '\r') {
            line.pop_back();
        }
        lines.push_back(line);
        start = pos + 1;
    }

    result.summary.totalLines = static_cast<int>(lines.size());

    for (std::size_t i = 0; i < lines.size(); ++i) {
        const std::string& raw = lines[i];
        int lineNumber = static_cast<int>(i) + 1;
        std::string trimmed = trimWhitespace(raw);

        if (trimmed.empty() || trimmed[0] == '#') {
            continue;
        }

        std::vector<std::string> tokens = splitByWhitespace(trimmed);
        if (tokens.size() != 5) {
            result.errors.push_back({
                lineNumber,
                raw,
                "",
                "Sai định dạng: cần đúng 5 trường (<from> <to> <money> <HH:MM:SS> <atm>), nhận được " +
                    std::to_string(tokens.size()) + "."
            });
            continue;
        }

        ValidationResult check = validateTransactionFields(
            tokens[0], tokens[1], tokens[2], tokens[3], tokens[4], lineNumber, raw
        );

        if (check.ok) {
            check.transaction.id = static_cast<int>(result.transactions.size()) + 1;
            result.transactions.push_back(check.transaction);
        } else if (check.severity == "error") {
            result.errors.push_back(check.issue);
        } else {
            result.warnings.push_back(check.issue);
        }
    }

    result.summary.validCount = static_cast<int>(result.transactions.size());
    result.summary.errorCount = static_cast<int>(result.errors.size());
    result.summary.warningCount = static_cast<int>(result.warnings.size());
    return result;
}

} // namespace bank
