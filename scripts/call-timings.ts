/**
 * @name call-timings.ts
 * @functionality CLI: `npm run call:timings -- <saved log file>` prints her turns to the verdict, time to the verdict and the agent's median timings.
 * @layer scripts
 * @see scripts/callTimingStats.ts, docs/voice-call.md (Timing), docs/decisions.md D87
 */
import { readFileSync } from 'node:fs';
import { readTimingLines } from './callTimingStats';

const file = process.argv[2];
if (file === undefined) {
  console.error('usage: npm run call:timings -- <saved turn-service and agent log file>');
  process.exit(1);
}
const stats = readTimingLines(readFileSync(file, 'utf8').split(/\r?\n/));
const show = (value: number | null, unit: string): string => (value === null ? 'n/a' : `${String(Math.round(value * 10) / 10)}${unit}`);
console.info(`calls with a verdict: ${String(stats.calls.length)}`);
console.info(`median turns to verdict: ${show(stats.medianTurns, '')}`);
console.info(`median time to verdict: ${stats.calls.length > 0 && stats.medianSeconds === null ? 'n/a (lines carry no time; see docs/voice-call.md)' : show(stats.medianSeconds, ' s')}`);
for (const [name, value] of Object.entries(stats.agentMedians)) console.info(`agent ${name} median: ${show(value, ' ms')}`);
