/**
 * @name clarify.test.ts
 * @functionality After the results: documents, why and repeat answer from scheme data; on a call the summary, then a verdict only for schemes she qualifies or may qualify for (D123).
 * @layer tests
 * @see docs/decisions.md D56, D123, docs/conversation-flow.md §6
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;
const ctx = machineContext();
const offering = (): SessionState =>
  startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;

describe('CLARIFY after the results', () => {
  it('"what documents" answers for each scheme she meets or may meet, then offers the SMS again', () => {
    const before = offering();
    const next = reduce(before, typed('what documents do I need'), ctx);
    const keys = spokenKeys(next.effects);
    const open = (before.results ?? []).filter((r) => r.outcome !== 'DOES_NOT_QUALIFY').length;
    // Every scheme is SAMPLE, so each gets the fixed "not in the sample data yet" line (D60).
    expect(keys.filter((k) => k === 'clarify_docs_sample')).toHaveLength(open);
    expect(keys[keys.length - 1]).toBe('sms_offer');
    expect(next.state.state).toBe('SMS_OFFER');
  });

  it('a placeholder is never read aloud; a VERIFIED scheme reads its real documents and office (D60)', () => {
    const before = offering();
    const spokenText = (effects: ReturnType<typeof reduce>['effects']): string =>
      effects.flatMap((e) => (e.type === 'SPEAK' ? [e.line.text] : [])).join(' ');
    expect(spokenText(reduce(before, typed('documents'), ctx).effects)).not.toMatch(/PLACEHOLDER|SAMPLE document/);
    const verified = ctx.schemes.map((s) => ({ ...s, status: 'VERIFIED' as const, documents: { en: ['Aadhaar card'] }, office: { en: 'Mandal office' } }));
    const keys = spokenKeys(reduce(before, typed('documents'), { ...ctx, schemes: verified }).effects);
    expect(keys).toContain('clarify_docs');
    expect(keys).not.toContain('clarify_docs_sample');
  });

  it('"why" speaks the verdict line of each scheme that is not Qualifies', () => {
    const before = offering();
    const next = reduce(before, typed('why'), ctx);
    const notMet = (before.results ?? []).filter((r) => r.outcome !== 'QUALIFIES').length;
    const verdicts = spokenKeys(next.effects).filter((k) => k.startsWith('result_'));
    expect(verdicts).toHaveLength(notMet > 0 ? notMet : (before.results ?? []).length);
    expect(next.state.state).toBe('SMS_OFFER');
  });

  it('when nothing is met, "documents" says there is nothing to list', () => {
    const run = startedWith('I am married', '70', 'married', 'no children', '5 acres', '90000', A.rationCard, A.readbackOk);
    expect(run.state.results?.every((r) => r.outcome === 'DOES_NOT_QUALIFY')).toBe(true);
    expect(spokenKeys(reduce(run.state, typed('documents'), ctx).effects)).toContain('clarify_none');
  });

  it('clarifying is not a failed turn and confirms nothing', () => {
    const before = offering();
    const next = reduce(before, typed('documents'), ctx);
    expect(next.state.consecutiveFailures).toBe(0);
    expect(next.state.facts).toEqual(before.facts);
  });
});

describe('spoken results on a call (D61, D123)', () => {
  it('says the summary first, then a verdict only for schemes she qualifies or may qualify for', () => {
    const before = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard).state;
    const effects = reduce(before, typed(A.readbackOk), machineContext('call')).effects;
    const cards = effects.flatMap((e) => (e.type === 'SHOW_RESULTS' ? e.cards : []));
    const open = cards.filter((card) => card.outcome !== 'DOES_NOT_QUALIFY').length;
    const call = spokenKeys(effects);
    expect(cards).toHaveLength(5);
    expect(call[0]).toBe('results_summary');
    expect(call.filter((k) => k.startsWith('call_result_'))).toHaveLength(open);
    expect(call).not.toContain('call_result_not');
    expect(call.filter((k) => k.startsWith('result_'))).toHaveLength(0);
    expect(call).not.toContain('sample_notice');
    const browser = spokenKeys(reduce(before, typed(A.readbackOk), ctx).effects);
    expect(browser).toContain('results_summary');
  });
});
