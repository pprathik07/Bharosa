/**
 * @name channels.test.ts
 * @functionality The channel flag changes words only: all ten required cases pass on web and call with identical facts and SchemeResult[] at every step; the call never speaks a rule ID or a placeholder.
 * @layer tests
 * @see docs/decisions.md D56, D61, D64
 */
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '../../src/conversation/events';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { initialState } from '../../src/conversation/state';
import { REQUIRED_CASES } from '../../src/testcases/cases';
import { runSafely } from '../../src/testcases/check';
import { machineContext, SessionKit, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;

function run(channel: 'web' | 'call', answers: readonly string[]): { state: SessionState; spoken: string[] } {
  const ctx = machineContext(channel);
  let state = initialState('en');
  const spoken: string[] = [];
  const events: SessionEvent[] = [{ type: 'SESSION_START' }, ...answers.map(typed)];
  for (const event of events) {
    const next = reduce(state, event, ctx);
    state = next.state;
    for (const effect of next.effects) if (effect.type === 'SPEAK') spoken.push(effect.line.text);
  }
  return { state, spoken };
}

const SCRIPTS: readonly (readonly string[])[] = [
  [caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk],
  [caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncomeHigh, A.rationCard, A.readbackOk],
  ['I am married', '70', 'married', 'no children', '5 acres', '90000', 'no ration card', A.readbackOk],
  [caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.dontKnow, A.rationCard, A.readbackOk],
];

describe('the ten required cases on both channels (D64)', () => {
  it('covers all ten cases', () => {
    expect(REQUIRED_CASES).toHaveLength(10);
  });

  it.each(REQUIRED_CASES.map((c) => [c.id, c] as const))('%s: passes on each channel, with identical facts and SchemeResult[] at every step', (_id, testCase) => {
    const web = new SessionKit('web');
    const call = new SessionKit('call');
    const webOutcome = runSafely(testCase, web);
    const callOutcome = runSafely(testCase, call);
    expect(webOutcome.checks.filter((c) => !c.passed)).toEqual([]);
    expect(callOutcome.checks.filter((c) => !c.passed)).toEqual([]);
    expect(call.reached.length).toBe(web.reached.length);
    expect(call.reached.map((s) => s.results)).toEqual(web.reached.map((s) => s.results));
    expect(call.reached.map((s) => s.facts)).toEqual(web.reached.map((s) => s.facts));
  });

  it('the cases that reach a verdict really compare one', () => {
    const verdicts = REQUIRED_CASES.filter((testCase) => {
      const kit = new SessionKit('call');
      runSafely(testCase, kit);
      return kit.reached.some((s) => s.results !== null);
    }).map((testCase) => testCase.id);
    expect(verdicts).toEqual(['widow_qualifies', 'income_missing_may_qualify', 'income_fails_rule', 'opt_out_closes_at_once', 'typed_equals_voice']);
  });
});

describe('web and call channels', () => {
  it.each(SCRIPTS.map((s, i) => [i, s] as const))('script %i: the same facts give identical SchemeResult[]', (_i, script) => {
    const web = run('web', script);
    const call = run('call', script);
    expect(web.state.results).not.toBeNull();
    expect(call.state.results).toEqual(web.state.results);
    expect(call.state.facts).toEqual(web.state.facts);
  });

  it.each(SCRIPTS.map((s, i) => [i, s] as const))('script %i: the call never speaks a rule ID or a placeholder', (_i, script) => {
    const { spoken } = run('call', [...script, 'what documents', 'why']);
    const all = spoken.join('\n');
    expect(all).not.toMatch(/PLACEHOLDER|SAMPLE document/);
    expect(all).not.toMatch(/\bR\d+\b/);
  });

  it('after two unclear answers the call offers typing without a placeholder number', () => {
    const { spoken } = run('call', ['purple banana', 'what is the weather']);
    expect(spoken.join('\n')).not.toMatch(/PLACEHOLDER/);
  });

  it('the web keeps its rule IDs on the spoken "why" (screen channel)', () => {
    const { spoken } = run('web', [...(SCRIPTS[2] ?? []), 'why']);
    expect(spoken.join('\n')).toMatch(/\bR\d+\b/);
  });
});
