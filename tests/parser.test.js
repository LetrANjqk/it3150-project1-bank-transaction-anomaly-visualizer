import {
  describe,
  test,
  assertEqual,
  assertTruthy,
} from './runner.js';
import {
  parseTimeToSeconds,
  validateTransactionFields,
  parseTransactions,
} from '../src/wasm/engine.js';
import { SAMPLES } from '../src/data/samples.js';

describe('parser.js — parseTimeToSeconds', () => {
  test('parses valid boundary times accurately', () => {
    assertEqual(parseTimeToSeconds('00:00:00'), 0);
    assertEqual(parseTimeToSeconds('08:15:30'), 8 * 3600 + 15 * 60 + 30);
    assertEqual(parseTimeToSeconds('23:59:59'), 86399);
    assertEqual(parseTimeToSeconds(' 01:02:03 '), 3723);
  });

  test('rejects invalid hours, minutes, seconds, non-strings, and formats', () => {
    assertEqual(parseTimeToSeconds('24:00:00'), null);
    assertEqual(parseTimeToSeconds('25:10:00'), null);
    assertEqual(parseTimeToSeconds('12:60:00'), null);
    assertEqual(parseTimeToSeconds('12:00:60'), null);
    assertEqual(parseTimeToSeconds('8:15:00'), null);
    assertEqual(parseTimeToSeconds('08:15'), null);
    assertEqual(parseTimeToSeconds('08:00:00Z'), null);
    assertEqual(parseTimeToSeconds('08:00:00.000'), null);
    assertEqual(parseTimeToSeconds('invalid'), null);
    assertEqual(parseTimeToSeconds(undefined), null);
    assertEqual(parseTimeToSeconds(12345), null);
    assertEqual(parseTimeToSeconds(null), null);
  });
});

describe('parser.js — validateTransactionFields', () => {
  test('accepts valid fields and converts money and timeSeconds', () => {
    const res = validateTransactionFields(
      {
        from: ' T00001 ',
        to: 'T00002',
        money: '1500.5',
        timePoint: '08:15:00',
        atm: 'ATM01',
      },
      3,
      'raw line',
    );
    assertEqual(res.ok, true);
    assertEqual(res.transaction.from, 'T00001');
    assertEqual(res.transaction.to, 'T00002');
    assertEqual(res.transaction.money, 1500.5);
    assertEqual(res.transaction.timeSeconds, 29700);
    assertEqual(res.transaction.atm, 'ATM01');
    assertEqual(res.transaction.lineNumber, 3);
  });

  test('returns warning for self-transfer (from == to)', () => {
    const res = validateTransactionFields({
      from: 'A',
      to: 'A',
      money: '500',
      timePoint: '09:00:00',
      atm: 'ATM01',
    });
    assertEqual(res.ok, false);
    assertEqual(res.severity, 'warning');
  });

  test('returns warning for money <= 0', () => {
    for (const val of ['0', '-100', 0, -50]) {
      const res = validateTransactionFields({
        from: 'A',
        to: 'B',
        money: val,
        timePoint: '09:00:00',
        atm: 'ATM01',
      });
      assertEqual(res.ok, false);
      assertEqual(res.severity, 'warning');
    }
  });

  test('returns error for empty, NaN, Infinity, non-decimal, or wrong-type money', () => {
    for (const val of ['', '   ', 'abc', 'Infinity', '0x10', '0b101', '0o10', '1e5', '1,000', NaN, null, true, false, [], [500], {}]) {
      const res = validateTransactionFields({
        from: 'A',
        to: 'B',
        money: val,
        timePoint: '09:00:00',
        atm: 'ATM01',
      });
      assertEqual(res.ok, false);
      assertEqual(res.severity, 'error');
    }
  });

  test('returns warning for negative zero money and error for null fields or Infinity', () => {
    const nullFields = validateTransactionFields(null);
    assertEqual(nullFields.ok, false);
    assertEqual(nullFields.severity, 'error');

    const negZeroStr = validateTransactionFields({
      from: 'A',
      to: 'B',
      money: '-0',
      timePoint: '09:00:00',
      atm: 'ATM01',
    });
    assertEqual(negZeroStr.ok, false);
    assertEqual(negZeroStr.severity, 'warning');

    const negZeroNum = validateTransactionFields({
      from: 'A',
      to: 'B',
      money: -0,
      timePoint: '09:00:00',
      atm: 'ATM01',
    });
    assertEqual(negZeroNum.ok, false);
    assertEqual(negZeroNum.severity, 'warning');

    for (const bad of [Infinity, -Infinity]) {
      const infRes = validateTransactionFields({
        from: 'A',
        to: 'B',
        money: bad,
        timePoint: '09:00:00',
        atm: 'ATM01',
      });
      assertEqual(infRes.ok, false);
      assertEqual(infRes.severity, 'error');
    }

    // Cho phép chạy qua các ký tự đặc biệt và tiếng Việt UTF-8 qua bộ xuất JSON của C++
    const special = parseTransactions('Tài"Khoản\\A B\t100\t08:00:00\tATM\x01việt');
    assertEqual(special.errors.length, 0);
    assertEqual(special.transactions[0].from, 'Tài"Khoản\\A');
    assertEqual(special.transactions[0].atm, 'ATM\x01việt');
  });

  test('returns error for missing required fields', () => {
    const missingFrom = validateTransactionFields({
      from: '',
      to: 'B',
      money: '100',
      timePoint: '09:00:00',
      atm: 'ATM01',
    });
    assertEqual(missingFrom.ok, false);
    assertEqual(missingFrom.severity, 'error');

    const missingTo = validateTransactionFields({
      from: 'A',
      to: ' ',
      money: '100',
      timePoint: '09:00:00',
      atm: 'ATM01',
    });
    assertEqual(missingTo.ok, false);
    assertEqual(missingTo.severity, 'error');

    const missingAtm = validateTransactionFields({
      from: 'A',
      to: 'B',
      money: '100',
      timePoint: '09:00:00',
      atm: '',
    });
    assertEqual(missingAtm.ok, false);
    assertEqual(missingAtm.severity, 'error');
  });
});

describe('parser.js — parseTransactions', () => {
  test('handles empty and non-string input safely', () => {
    const empty = parseTransactions('');
    assertEqual(empty.transactions.length, 0);
    assertEqual(empty.errors.length, 0);
    assertEqual(empty.warnings.length, 0);
    assertEqual(empty.summary.totalLines, 0);

    const nonString = parseTransactions(null);
    assertEqual(nonString.transactions.length, 0);
    assertEqual(nonString.summary.validCount, 0);
  });

  test('skips blank and comment lines while preserving exact line numbers', () => {
    const raw = [
      '# header comment',
      '',
      'T00001 T00002 1000 08:00:00 ATM01',
      'T00001 T00002 1000',
      'T00002 T00002 200 08:05:00 ATM01',
      '   # indented comment',
      'T00002 T00003 500 25:00:00 ATM02',
      'T00002 T00003 -10 09:00:00 ATM02',
      'T00002 T00003 700 09:10:00 ATM02 extra',
    ].join('\n');

    const res = parseTransactions(raw);
    assertEqual(res.transactions.length, 1);
    assertEqual(res.transactions[0].id, 1);
    assertEqual(res.transactions[0].lineNumber, 3);

    assertEqual(res.errors.length, 3);
    assertEqual(res.errors[0].lineNumber, 4);
    assertEqual(res.errors[1].lineNumber, 7);
    assertEqual(res.errors[2].lineNumber, 9);

    assertEqual(res.warnings.length, 2);
    assertEqual(res.warnings[0].lineNumber, 5);
    assertEqual(res.warnings[1].lineNumber, 8);

    assertEqual(res.summary.totalLines, 9);
    assertEqual(res.summary.validCount, 1);
    assertEqual(res.summary.errorCount, 3);
    assertEqual(res.summary.warningCount, 2);
  });

  test('handles CRLF line endings and multiple whitespace separators', () => {
    const raw = 'T00001\tT00002   1200  08:10:00\tATM01\r\nT00002 T00003 800 08:20:00 ATM02';
    const res = parseTransactions(raw);
    assertEqual(res.errors.length, 0);
    assertEqual(res.warnings.length, 0);
    assertEqual(res.transactions.length, 2);
    assertEqual(res.transactions[0].id, 1);
    assertEqual(res.transactions[1].id, 2);
    assertEqual(res.transactions[1].lineNumber, 2);
  });

  test('rejects inline comments and handles BOM/NBSP whitespace', () => {
    const inlineComment = parseTransactions('T00001 T00002 500 08:00:00 ATM01 # note');
    assertEqual(inlineComment.errors.length, 1);

    const unicodeWs = parseTransactions('\uFEFF# bom\nA\u00A0B\u00A0500\u00A008:00:00\u00A0ATM01');
    assertEqual(unicodeWs.errors.length, 0);
    assertEqual(unicodeWs.transactions.length, 1);
  });

  test('parses all built-in samples as expected', () => {
    const basic = parseTransactions(SAMPLES.basicCycle.data);
    assertEqual(basic.errors.length, 0);
    assertEqual(basic.warnings.length, 0);
    assertEqual(basic.transactions.length, 8);

    const maxFlow = parseTransactions(SAMPLES.maxFlowBottleneck.data);
    assertEqual(maxFlow.errors.length, 0);
    assertEqual(maxFlow.warnings.length, 0);
    assertEqual(maxFlow.transactions.length, 11);

    const edge = parseTransactions(SAMPLES.edgeCasesSample.data);
    assertEqual(edge.transactions.length, 3);
    assertEqual(edge.warnings.length, 3);
    assertEqual(edge.errors.length, 1);
    assertTruthy(edge.errors[0].message.includes('HH:MM:SS'));
  });
});
