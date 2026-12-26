import { initEngine } from '../src/wasm/engine.js';
import { runTests } from './runner.js';
import './parser.test.js';
import './graph.test.js';
import './stats.test.js';
import './cycle-dfs.test.js';
import './max-flow.test.js';
import './ui-helpers.test.js';
import './playback.test.js';

await initEngine();
const summary = await runTests();

for (const suite of summary.suites) {
  console.log(`\n${suite.name}`);
  for (const c of suite.cases) {
    if (c.ok) {
      console.log(`  PASS  ${c.name}`);
    } else {
      console.error(`  FAIL  ${c.name}`);
      console.error(`        ${c.error}`);
    }
  }
}

console.log(`\nSummary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed.`);
if (summary.failed > 0) {
  process.exitCode = 1;
}
