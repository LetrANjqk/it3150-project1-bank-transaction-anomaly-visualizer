const MONEY_FORMATTER = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function normalizeMoneyValue(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  // Round magnitude symmetrically to remove IEEE 754 noise like 0.30000000000000004
  const sign = value < 0 ? -1 : 1;
  const rounded = (sign * Math.round((Math.abs(value) + Number.EPSILON * Math.max(1, Math.abs(value))) * 100)) / 100;
  return Object.is(rounded, -0) || Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

/**
 * Format a transaction amount using Vietnamese locale separators.
 * Integers omit trailing decimal zeros; fractions display up to 2 digits.
 *
 * @param {number} amount
 * @returns {string}
 */
export function formatMoney(amount) {
  return MONEY_FORMATTER.format(normalizeMoneyValue(amount));
}

/**
 * Format a signed amount (e.g. net flow) with an explicit + or - sign.
 *
 * @param {number} amount
 * @returns {string}
 */
export function formatSignedMoney(amount) {
  const normalized = normalizeMoneyValue(amount);
  if (normalized > 0) {
    return `+${MONEY_FORMATTER.format(normalized)}`;
  }
  if (normalized < 0) {
    return `-${MONEY_FORMATTER.format(Math.abs(normalized))}`;
  }
  return '0';
}

/**
 * Serialize a validated transaction back into the canonical 5-field line format.
 *
 * @param {{ from: string, to: string, money: number, timePoint: string, atm: string }} tx
 * @returns {string}
 */
export function formatTransactionLine(tx) {
  return `${tx.from} ${tx.to} ${tx.money} ${tx.timePoint} ${tx.atm}`;
}
