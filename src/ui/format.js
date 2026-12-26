const MONEY_FORMATTER = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function normalizeMoneyValue(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  // Làm tròn độ lớn đối xứng để khử sai số IEEE 754 như 0.30000000000000004
  const sign = value < 0 ? -1 : 1;
  const rounded = (sign * Math.round((Math.abs(value) + Number.EPSILON * Math.max(1, Math.abs(value))) * 100)) / 100;
  return Object.is(rounded, -0) || Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

/**
 * Định dạng số tiền theo chuẩn phân cách tiếng Việt (vi-VN).
 * Số nguyên lược bỏ phần thập phân dư; số lẻ hiển thị tối đa 2 chữ số thập phân.
 *
 * @param {number} amount
 * @returns {string}
 */
export function formatMoney(amount) {
  return MONEY_FORMATTER.format(normalizeMoneyValue(amount));
}

/**
 * Định dạng số tiền có dấu (ví dụ dòng tiền ròng) kèm ký hiệu + hoặc -.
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
 * Xuất giao dịch đã kiểm tra hợp lệ về đúng định dạng chuẩn 5 trường trên một dòng.
 *
 * @param {{ from: string, to: string, money: number, timePoint: string, atm: string }} tx
 * @returns {string}
 */
export function formatTransactionLine(tx) {
  return `${tx.from} ${tx.to} ${tx.money} ${tx.timePoint} ${tx.atm}`;
}
