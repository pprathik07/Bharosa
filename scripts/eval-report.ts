/**
 * @name eval-report.ts
 * @functionality `npm run eval`: runs the eval set through the real engine and writes docs/eval-report.md.
 * @layer scripts
 * @see docs/eval-set.md, docs/decisions.md D57
 */
import { writeFileSync } from 'node:fs';
import evalSet from '../tests/fixtures/eval/eval-set.json';
import { runEvalSet } from '../src/testcases/eval';
import { renderEvalReport } from '../src/testcases/evalReport';

const REPORT = 'docs/eval-report.md';

const { set, outcomes } = runEvalSet(evalSet);
writeFileSync(REPORT, renderEvalReport(set, outcomes), 'utf8');
const passed = outcomes.filter((o) => o.pass).length;
console.info(`eval: ${String(passed)} / ${String(outcomes.length)} passed; report written to ${REPORT}`);
