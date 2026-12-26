const TIME_PATTERN = /^(\d{2}):(\d{2}):(\d{2})$/;
const DECIMAL_MONEY_PATTERN = /^[+-]?\d+(\.\d+)?$/;

/**
 * Parse a strict HH:MM:SS timestamp into total seconds from midnight (0..86399).
 * Returns null if the input is not a valid 24-hour clock time.
 *
 * @param {string} timeStr
 * @returns {number | null}
 */
export function parseTimeToSeconds(timeStr) {
  if (typeof timeStr !== 'string') {
    return null;
  }

  const trimmed = timeStr.trim();
  const match = TIME_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);

  if (hours > 23 || minutes > 59 || seconds > 59) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Validate the five fields of a single bank transaction.
 * Reusable by both line-based text parsing and the UI input form.
 *
 * @param {{ from: unknown, to: unknown, money: unknown, timePoint: unknown, atm: unknown }} fields
 * @param {number | null} [lineNumber=null]
 * @param {string} [raw='']
 * @returns {
 *   | { ok: true, transaction: { lineNumber: number | null, from: string, to: string, money: number, timePoint: string, timeSeconds: number, atm: string } }
 *   | { ok: false, severity: 'error' | 'warning', issue: { lineNumber: number | null, raw: string, message: string } }
 * }
 */
export function validateTransactionFields(fields, lineNumber = null, raw = '') {
  const from = typeof fields?.from === 'string' ? fields.from.trim() : '';
  const to = typeof fields?.to === 'string' ? fields.to.trim() : '';
  const timePoint = typeof fields?.timePoint === 'string' ? fields.timePoint.trim() : '';
  const atm = typeof fields?.atm === 'string' ? fields.atm.trim() : '';

  if (!from) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'from', message: 'Thiếu mã tài khoản nguồn (from_account).' },
    };
  }

  if (/\s/.test(from)) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'from', message: 'Mã tài khoản nguồn không được chứa khoảng trắng.' },
    };
  }

  if (from.startsWith('#')) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'from', message: 'Mã tài khoản nguồn không được bắt đầu bằng dấu #.' },
    };
  }

  if (!to) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'to', message: 'Thiếu mã tài khoản đích (to_account).' },
    };
  }

  if (/\s/.test(to)) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'to', message: 'Mã tài khoản đích không được chứa khoảng trắng.' },
    };
  }

  if (!atm) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'atm', message: 'Thiếu mã ATM.' },
    };
  }

  if (/\s/.test(atm)) {
    return {
      ok: false,
      severity: 'error',
      issue: { lineNumber, raw, field: 'atm', message: 'Mã ATM không được chứa khoảng trắng.' },
    };
  }

  if (from === to) {
    return {
      ok: false,
      severity: 'warning',
      issue: {
        lineNumber,
        raw,
        field: 'to',
        message: `Bỏ qua giao dịch tự chuyển cho chính mình (${from} -> ${to}).`,
      },
    };
  }

  const rawMoney = fields?.money;
  let money = NaN;
  if (typeof rawMoney === 'number') {
    money = rawMoney;
  } else if (typeof rawMoney === 'string') {
    const trimmedMoney = rawMoney.trim();
    if (DECIMAL_MONEY_PATTERN.test(trimmedMoney)) {
      money = Number(trimmedMoney);
    }
  }

  if (!Number.isFinite(money)) {
    return {
      ok: false,
      severity: 'error',
      issue: {
        lineNumber,
        raw,
        field: 'money',
        message: `Số tiền không hợp lệ: "${String(rawMoney ?? '')}".`,
      },
    };
  }

  if (money <= 0) {
    return {
      ok: false,
      severity: 'warning',
      issue: {
        lineNumber,
        raw,
        field: 'money',
        message: `Bỏ qua giao dịch có số tiền <= 0 (${money}).`,
      },
    };
  }

  const timeSeconds = parseTimeToSeconds(timePoint);
  if (timeSeconds === null) {
    return {
      ok: false,
      severity: 'error',
      issue: {
        lineNumber,
        raw,
        field: 'timePoint',
        message: `Thời điểm không đúng định dạng HH:MM:SS (00:00:00–23:59:59): "${timePoint}".`,
      },
    };
  }

  return {
    ok: true,
    transaction: {
      lineNumber,
      from,
      to,
      money,
      timePoint,
      timeSeconds,
      atm,
    },
  };
}

/**
 * Parse raw multi-line transaction text into validated transactions, errors, and warnings.
 * Expected format per line: <from_account> <to_account> <money> <time_point> <atm>
 *
 * @param {string} rawText
 * @returns {{
 *   transactions: Array<{ id: number, lineNumber: number | null, from: string, to: string, money: number, timePoint: string, timeSeconds: number, atm: string }>,
 *   errors: Array<{ lineNumber: number | null, raw: string, message: string }>,
 *   warnings: Array<{ lineNumber: number | null, raw: string, message: string }>,
 *   summary: { totalLines: number, validCount: number, errorCount: number, warningCount: number }
 * }}
 */
export function parseTransactions(rawText) {
  const transactions = [];
  const errors = [];
  const warnings = [];

  if (typeof rawText !== 'string' || rawText.length === 0) {
    return {
      transactions,
      errors,
      warnings,
      summary: { totalLines: 0, validCount: 0, errorCount: 0, warningCount: 0 },
    };
  }

  const lines = rawText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const lineNumber = i + 1;
    const trimmed = raw.trim();

    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    const tokens = trimmed.split(/\s+/);
    if (tokens.length !== 5) {
      errors.push({
        lineNumber,
        raw,
        message: `Sai định dạng: cần đúng 5 trường (<from> <to> <money> <HH:MM:SS> <atm>), nhận được ${tokens.length}.`,
      });
      continue;
    }

    const [from, to, money, timePoint, atm] = tokens;
    const result = validateTransactionFields(
      { from, to, money, timePoint, atm },
      lineNumber,
      raw,
    );

    if (result.ok) {
      transactions.push({
        id: transactions.length + 1,
        ...result.transaction,
      });
    } else if (result.severity === 'error') {
      errors.push(result.issue);
    } else {
      warnings.push(result.issue);
    }
  }

  return {
    transactions,
    errors,
    warnings,
    summary: {
      totalLines: lines.length,
      validCount: transactions.length,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
  };
}
