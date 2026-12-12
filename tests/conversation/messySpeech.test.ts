/**
 * @name messySpeech.test.ts
 * @functionality Fillers, self-corrections, Hinglish/Tenglish and voice revisions.
 * @layer tests
 * @see D34
 */
import { describe, expect, it } from 'vitest';
import type { ParseResult } from '../../src/conversation/confirmAnswer';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { reduce } from '../../src/conversation/machine';
import type { FactKey } from '../../src/domain/types';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';
import { LEXICON } from '../fixtures/lexicon';

const A = caseInputs.answers;
const parse = (fact: FactKey, text: string): ParseResult => parseAnswer(fact, text, LEXICON);
const value = (fact: FactKey, text: string): unknown => {
  const r = parse(fact, text);
  return r.kind === 'value' ? r.value : r.kind;
};

describe('filler sounds are ignored', () => {
  it.each([
    ['age', 'thirty umm five', 35],
    ['age', 'uh, 35', 35],
    ['monthlyIncome', 'umm six thousand', 6000],
    ['monthlyIncome', 'six uh thousand', 6000],
  ] as const)('%s: %s', (fact, text, expected) => {
    expect(value(fact, text)).toEqual(expected);
  });

  it('a filler cannot hide a bare yes', () => {
    expect(parse('rationCard', 'umm yes')).toEqual({ kind: 'invalid' });
    expect(parse('age', 'uh ok')).toEqual({ kind: 'invalid' });
  });
});

describe('self-corrections: the value after the correction wins', () => {
  it.each([
    ['age', '35, actually 40', 40],
    ['age', '35 no wait 40', 40],
    ['age', 'thirty five, sorry, forty', 40],
    ['children', 'two, no wait, three children, 12, 9 and 4', { count: 3, ages: [12, 9, 4] }],
    ['monthlyIncome', '6000, i mean 8000', 8000],
    ['children', 'ఇద్దరు కాదు, ముగ్గురు, 12, 9, 4', { count: 3, ages: [12, 9, 4] }],
    ['monthlyIncome', 'ఆరు వేలు అంటే ఎనిమిది వేలు', 8000],
    ['age', '35 नहीं नहीं 40', 40],
    ['maritalStatus', 'married, sorry, widowed', 'widowed'],
  ] as const)('%s: %s', (fact, text, expected) => {
    expect(value(fact, text)).toEqual(expected);
  });

  it.each([
    ['maritalStatus', 'I am not married', 'single'],
    ['maritalStatus', 'వివాహిత కాదు', 'single'],
    ['rationCard', "No, I don't have one", false],
    ['rationCard', 'राशन कार्ड नहीं है', false],
    ['monthlyIncome', 'I do not earn anything', 0],
    ['age', "I'd rather not say", 'invalid'],
  ] as const)('a correction word that is part of the answer does no harm — %s: %s', (fact, text, expected) => {
    expect(value(fact, text)).toEqual(expected);
  });

  it('in a description, the corrected count wins', () => {
    const facts = new RuleBasedExtractor(LEXICON).extract('My husband passed away, I have two, sorry, three children', 'en').facts;
    expect(facts).toMatchObject({ maritalStatus: 'widowed', children: { count: 3, ages: [] } });
  });
});

describe('code-switching in romanized Hindi and Telugu', () => {
  it.each([
    ['monthlyIncome', 'aath hazaar', 8000],
    ['monthlyIncome', 'mera kamai aath hazaar rupaye hai', 8000],
    ['rationCard', 'haan, ration card hai', true],
    ['rationCard', 'mere paas ration card nahi hai', false],
    ['maritalStatus', 'vidhwa', 'widowed'],
    ['children', 'do bachche, 5 aur 3', { count: 2, ages: [5, 3] }],
    ['age', 'meri umar 35 saal hai', 35],
    ['monthlyIncome', 'pata nahi', 'skip'],
    ['maritalStatus', 'vitantuvu', 'widowed'],
    ['monthlyIncome', 'aaru velu', 6000],
    ['rationCard', 'naa daggara ration card undi', true],
    ['children', 'mugguru, 12, 9, 4', { count: 3, ages: [12, 9, 4] }],
    ['monthlyIncome', 'teliyadu', 'skip'],
  ] as const)('%s: %s', (fact, text, expected) => {
    expect(value(fact, text)).toEqual(expected);
  });

  it('English "do not" is never read as the Hindi number two', () => {
    expect(parse('monthlyIncome', 'I do not have any income')).toEqual({ kind: 'value', fact: 'monthlyIncome', value: 0 });
    expect(value('children', 'I do not have children, none')).toEqual({ count: 0, ages: [] });
  });

  it('romanized descriptions are understood', () => {
    const extractor = new RuleBasedExtractor(LEXICON);
    expect(extractor.extract('mere pati nahi rahe, do bachche hain, aath hazaar kamati hoon', 'en').facts).toEqual({
      maritalStatus: 'widowed',
      children: { count: 2, ages: [] },
      monthlyIncome: 8000,
    });
    expect(extractor.extract('maa aayana chanipoyaru, iddaru pillalu, illalo pani chestanu', 'en').facts).toEqual({
      maritalStatus: 'widowed',
      children: { count: 2, ages: [] },
      occupation: 'domestic_work',
    });
  });
});

describe('revising an earlier answer by voice', () => {
  const ctx = machineContext();
  const atIncome = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres).state;

  it('"actually, change my age to 40" updates age and asks the open question again', () => {
    const next = reduce(atIncome, typed('actually, change my age to 40'), ctx);
    expect(next.state.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
    expect([next.state.state, next.state.currentFact]).toEqual(['CONFIRM_FACT', 'monthlyIncome']);
    expect(spokenKeys(next.effects)).toEqual(['revised_ack', 'ask_monthlyIncome']);
    expect(next.state.consecutiveFailures).toBe(0);
  });

  it('works in Telugu and in Hinglish', () => {
    expect(reduce(atIncome, typed('వయసు తప్పు, 40'), ctx).state.facts.age.value).toBe(40);
    expect(reduce(atIncome, typed('umar galat hai, 40 saal'), ctx).state.facts.age.value).toBe(40);
  });

  it('a fact still to come is not asked again once revised', () => {
    const atAge = startedWith(caseInputs.sampleSentence).state;
    const next = reduce(atAge, typed('actually my income is 8000'), ctx);
    expect(next.state.facts.monthlyIncome).toMatchObject({ status: 'confirmed', value: 8000 });
    expect(next.state.factQueue).not.toContain('monthlyIncome');
    expect(next.state.currentFact).toBe('age');
  });

  it('after the results, a revision re-checks every scheme', () => {
    const offering = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;
    const next = reduce(offering, typed('actually, my income is 12000'), ctx);
    expect(next.state.results?.[0]).toMatchObject({ schemeId: 'widow_pension', outcome: 'DOES_NOT_QUALIFY', failedRuleIds: ['R3'] });
    expect(spokenKeys(next.effects)[0]).toBe('revised_ack');
    expect(next.state.state).toBe('SMS_OFFER');
  });

  it('is not triggered by an ordinary answer, or a cue with no value', () => {
    const atChildren = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus).state;
    const own = reduce(atChildren, typed('actually two children, 10 and 7'), ctx);
    expect(own.state.facts.children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [10, 7] } });
    const vague = reduce(atIncome, typed('change my age'), ctx);
    expect(spokenKeys(vague.effects)).toEqual(['reask_rephrase', 'ask_monthlyIncome']);
    expect(vague.state.facts.age.value).toBe(35);
  });
});
