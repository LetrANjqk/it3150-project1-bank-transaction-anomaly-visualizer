const suites = [];
let currentSuite = null;

export function describe(name, fn) {
  const suite = { name, tests: [] };
  suites.push(suite);
  const prevSuite = currentSuite;
  currentSuite = suite;
  try {
    fn();
  } finally {
    currentSuite = prevSuite;
  }
}

export function test(name, fn) {
  if (!currentSuite) {
    throw new Error(`test("${name}") must be called inside describe().`);
  }
  currentSuite.tests.push({ name, fn });
}

export function assertEqual(actual, expected, message = '') {
  if (!Object.is(actual, expected)) {
    const prefix = message ? `${message}: ` : '';
    throw new Error(`${prefix}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function assertDeepEqual(actual, expected, message = '') {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    const prefix = message ? `${message}: ` : '';
    throw new Error(`${prefix}expected ${expectedJson}, got ${actualJson}`);
  }
}

export function assertTruthy(value, message = '') {
  if (!value) {
    const prefix = message ? `${message}: ` : '';
    throw new Error(`${prefix}expected truthy value, got ${JSON.stringify(value)}`);
  }
}

export function assertThrows(fn, expectedErrorClass = null, message = '') {
  let threw = false;
  let caught = null;
  try {
    fn();
  } catch (err) {
    threw = true;
    caught = err;
  }

  const prefix = message ? `${message}: ` : '';
  if (!threw) {
    throw new Error(`${prefix}expected function to throw`);
  }
  if (expectedErrorClass && !(caught instanceof expectedErrorClass)) {
    throw new Error(
      `${prefix}expected error instance of ${expectedErrorClass.name}, got ${caught?.constructor?.name ?? typeof caught}`,
    );
  }
}

export async function runTests() {
  const results = [];
  let passed = 0;
  let failed = 0;

  for (const suite of suites) {
    const suiteResult = { name: suite.name, cases: [] };
    for (const t of suite.tests) {
      try {
        await t.fn();
        passed += 1;
        suiteResult.cases.push({ name: t.name, ok: true });
      } catch (err) {
        failed += 1;
        suiteResult.cases.push({ name: t.name, ok: false, error: err?.message ?? String(err) });
      }
    }
    results.push(suiteResult);
  }

  return { passed, failed, total: passed + failed, suites: results };
}
