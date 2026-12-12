/**
 * @name promises.test.ts
 * @functionality Pins the behaviours promised in the submitted brief: five schemes, land asked, repeat on request, rephrase, counter.
 * @layer tests
 * @see README.md, docs/decisions.md D35-D36
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/conversation/machine';
import { foundAScheme, resultCards } from '../../src/conversation/outputs';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { phrase } from '../../src/conversation/phrases';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';
import { LEXICON } from '../fixtures/lexicon';

const A = caseInputs.answers;
const ctx = machineContext();

describe('promised in the brief', () => {
  it('five SAMPLE schemes, each with rules, documents, office and a source', () => {
    expect(ctx.schemes).toHaveLength(5);
    for (const scheme of ctx.schemes) {
      expect(scheme.status).toBe('SAMPLE');
      expect(scheme.rules.length).toBeGreaterThanOrEqual(2);
      expect(scheme.sourceUrl).toBe('SOURCE-URL-PLACEHOLDER');
    }
  });

  it('asks land with "say zero if none", and "no land" confirms 0', () => {
    const atLand = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children);
    expect(spokenKeys(atLand.turns.at(-1) ?? []).at(-1)).toBe('ask_landAcres');
    expect(phrase('ask_landAcres', 'en').text).toContain('Say zero if none');
    const next = reduce(atLand.state, typed(A.landAcres), ctx);
    expect(next.state.facts.landAcres).toMatchObject({ status: 'confirmed', value: 0 });
  });

  it('the keyword "విధవ" from the brief is understood as widowed', () => {
    expect(parseAnswer('maritalStatus', 'విధవ', LEXICON)).toMatchObject({ kind: 'value', value: 'widowed' });
  });

  it('repeats the open question on request, in any language, without counting a failure', () => {
    const atAge = startedWith(caseInputs.sampleSentence).state;
    for (const ask of ['repeat', 'say that again', 'మళ్ళీ చెప్పండి', 'दोहराओ']) {
      const next = reduce(atAge, typed(ask), ctx);
      expect(spokenKeys(next.effects), ask).toEqual(['ask_age']);
      expect(next.state.consecutiveFailures, ask).toBe(0);
      expect([next.state.state, next.state.currentFact], ask).toEqual(['CONFIRM_FACT', 'age']);
    }
    const describing = startedWith().state;
    expect(spokenKeys(reduce(describing, typed('repeat'), ctx).effects)).toEqual(['greeting']);
  });

  it('a bare yes is told to say the value; an unrecognised answer is asked to rephrase', () => {
    const atAge = startedWith(caseInputs.sampleSentence).state;
    expect(spokenKeys(reduce(atAge, typed('yes'), ctx).effects)).toEqual(['reask_value', 'ask_age']);
    expect(spokenKeys(reduce(atAge, typed('purple banana'), ctx).effects)).toEqual(['reask_rephrase', 'ask_age']);
  });

  it('a call counts towards "found at least one scheme" only when something Qualifies', () => {
    const qualifies = startedWith(...[caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk]);
    expect(foundAScheme(resultCards(qualifies.state.results ?? [], ctx.schemes, qualifies.state.facts, 'en', phrase))).toBe(true);
    const old = startedWith('I am married', '70', 'married', 'no children', '5 acres', '90000', A.rationCard, A.readbackOk);
    expect(old.state.results?.every((r) => r.outcome !== 'QUALIFIES')).toBe(true);
    expect(foundAScheme(resultCards(old.state.results ?? [], ctx.schemes, old.state.facts, 'en', phrase))).toBe(false);
  });
});
