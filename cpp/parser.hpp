#ifndef BANK_ANOMALY_PARSER_HPP
#define BANK_ANOMALY_PARSER_HPP

#include "types.hpp"
#include <string>

namespace bank {

std::string trimWhitespace(const std::string& input);
bool containsWhitespace(const std::string& input);

// Chuyen HH:MM:SS (00:00:00..23:59:59) thanh so giay trong ngay (0..86399).
// Tra ve -1 neu sai dinh dang.
int parseTimeToSeconds(const std::string& timeStr);

ValidationResult validateTransactionFields(
    const std::string& rawFrom,
    const std::string& rawTo,
    const std::string& rawMoney,
    const std::string& rawTimePoint,
    const std::string& rawAtm,
    int lineNumber = 0,
    const std::string& rawLine = ""
);

ParseResult parseTransactions(const std::string& rawText);

} // namespace bank

#endif
