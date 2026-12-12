/**
 * @name reopen.test.ts
 * @functionality Say again / change a fact, Indian digit grouping, what counts as a correction.
 * @layer tests
 * @see D33
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/conversation/machine';
import { spokenKeys, machineContext, play, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;
const ctx = machineContext();

describe('REOPEN_FACT ("Say again" / tap a fact to change it)', () => {
  it('mid-call: asks that question now, then carries on with the rest', () => {
    const atChildren = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus).state;
    const reopened = reduce(atChildren, { type: 'REOPEN_FACT', fact: 'age' }, ctx);
    expect([reopened.state.state, reopened.state.currentFact]).toEqual(['CONFIRM_FACT', 'age']);
    expect(reopened.state.factQueue).toEqual(['age', 'children', 'landAcres', 'monthlyIncome', 'rationCard']);
    expect(spokenKeys(reopened.effects)).toEqual(['ask_age']);
    expect(reopened.state.facts.age).toMatchObject({ status: 'confirmed', value: 35 });
    const next = reduce(reopened.state, typed('40'), ctx);
    expect(next.state.facts.age.value).toBe(40);
    expect(next.state.currentFact).toBe('children');
  });

  it('after results: re-asks, then re-evaluates with the new answer', () => {
    const offering = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;
    expect(offering.results?.[0]?.outcome).toBe('QUALIFIES');
    const run = play([{ type: 'REOPEN_FACT', fact: 'monthlyIncome' }, typed(A.monthlyIncomeHigh)], offering);
    expect(run.state.results?.[0]).toMatchObject({ outcome: 'DOES_NOT_QUALIFY', failedRuleIds: ['R3'] });
    expect(run.state.state).toBe('SMS_OFFER');
  });

  it('is ignored before the call, after it ends, and for a fact no rule uses', () => {
    const describing = startedWith().state;
    expect(reduce(describing, { type: 'REOPEN_FACT', fact: 'age' }, ctx).effects).toEqual([]);
    const confirming = startedWith(caseInputs.sampleSentence).state;
    expect(reduce(confirming, { type: 'REOPEN_FACT', fact: 'occupation' }, ctx).effects).toEqual([]);
    const closed = startedWith('stop').state;
    expect(reduce(closed, { type: 'REOPEN_FACT', fact: 'age' }, ctx).effects).toEqual([]);
  });

  it('shows income with Indian digit grouping', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, '150000');
    const rows = run.turns.flat().flatMap((e) => (e.type === 'SHOW_FACTS' ? e.rows : []));
    expect(rows.filter((r) => r.fact === 'monthlyIncome').at(-1)?.confirmed).toBe('₹1,50,000 a month');
  });
});

describe('what counts as a correction', () => {
  it('adding ages to a heard count is not a correction; changing the count is', () => {
    const same = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children);
    expect(same.turns.flat().some((e) => e.type === 'LOG' && e.event.type === 'fact_overridden')).toBe(false);
    const rows = same.turns.flat().flatMap((e) => (e.type === 'SHOW_FACTS' ? e.rows : []));
    expect(rows.filter((r) => r.fact === 'children').at(-1)?.overridden).toBe(false);
    const changed = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.childrenCorrected);
    expect(changed.turns.flat()).toContainEqual({ type: 'LOG', event: { type: 'fact_overridden', fact: 'children' } });
  });
});
