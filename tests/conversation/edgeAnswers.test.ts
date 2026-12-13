/**
 * @name edgeAnswers.test.ts
 * @functionality Messy real answers to every question: one child, ages one at a time, daily or yearly income, "no income", ration card phrasing.
 * @layer tests
 * @see docs/decisions.md D42
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { reduce } from '../../src/conversation/machine';
import type { FactKey } from '../../src/domain/types';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import { LEXICON } from '../fixtures/lexicon';

const ctx = machineContext();
const parse = (fact: FactKey, text: string): ReturnType<typeof parseAnswer> => parseAnswer(fact, text, LEXICON);

function afterChildrenQuestion(...answers: string[]): { keys: string[][]; children: unknown } {
  // 55, not 35: these runs test the count-then-ages flow, and a child of 30 for a mother of 35 is asked again (D86).
  let s = startedWith("My husband passed away last year, I work in people's homes", '55', 'widowed').state;
  const keys: string[][] = [];
  for (const a of answers) {
    const next = reduce(s, typed(a), ctx);
    keys.push(spokenKeys(next.effects));
    s = next.state;
  }
  return { keys, children: s.facts.children };
}

describe('children: the count first, then the ages', () => {
  it.each([['20'], ['20 years'], ['twelve']])('one child, then a bare age %s is the age, not 20 children', (age) => {
    const run = afterChildrenQuestion('1', age);
    expect(run.keys[0]).toEqual(['reask_child_age_one']);
    expect(run.keys[1]).toEqual(['ask_landAcres']);
    expect(run.children).toMatchObject({ status: 'confirmed', value: { count: 1 } });
  });

  it('ages given one at a time are collected', () => {
    const run = afterChildrenQuestion('2', '10', '7');
    expect(run.keys).toEqual([['reask_child_ages'], ['reask_child_ages_rest'], ['ask_landAcres']]);
    expect(run.children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [10, 7] } });
  });

  it('owner run: grown children, a repeated count and a garbled answer all keep asking only for the ages', () => {
    const grown = afterChildrenQuestion('I have two children', 'first child is 25 years old and the second child is 30 years old');
    expect(grown.keys[0]).toEqual(['reask_child_ages']);
    expect(grown.children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [25, 30] } });
    expect(afterChildrenQuestion('2', '20, 30').children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [20, 30] } });
    const repeated = afterChildrenQuestion('I have two children', 'I have two children', 'purple banana', '20 and 18');
    // D99: the same count said again gets the example line instead of the same line twice.
    expect(repeated.keys.slice(0, 3)).toEqual([['reask_child_ages'], ['reask_child_ages_example'], ['reask_rephrase', 'reask_child_ages']]);
    expect(repeated.children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [20, 18] } });
  });

  it('"a son aged 8" is one child aged 8', () => {
    expect(parse('children', 'a son aged 8')).toEqual({ kind: 'value', fact: 'children', value: { count: 1, ages: [8] } });
    expect(parse('children', 'एक बेटा, 12 साल')).toMatchObject({ kind: 'value', value: { count: 1, ages: [12] } });
  });
});

describe('income: monthly only, and "no income" is zero', () => {
  it.each(['200 per day', '300 a day', '72000 a year', 'రోజుకు 300', 'रोज़ 300 रुपये'])('%s is asked again as a monthly figure, never converted', (text) => {
    expect(parse('monthlyIncome', text)).toEqual({ kind: 'invalid', reason: 'notMonthly' });
  });

  it('the reply asks for the month', () => {
    const atIncome = startedWith("My husband passed away, I work in people's homes", '35', 'widowed', 'no children', 'no land').state;
    expect(atIncome.currentFact).toBe('monthlyIncome');
    expect(spokenKeys(reduce(atIncome, typed('200 per day'), ctx).effects)).toEqual(['reask_monthly', 'ask_monthlyIncome']);
  });

  it.each(['no income', 'nothing', 'कोई आमदनी नहीं', 'ఆదాయం లేదు'])('%s is 0', (text) => {
    expect(parse('monthlyIncome', text)).toEqual({ kind: 'value', fact: 'monthlyIncome', value: 0 });
  });

  it.each(['6000', '₹6,000 per month', 'about 6000 a month', 'నెలకు 6000', 'महीने के 8000'])('%s is still a monthly figure', (text) => {
    expect(parse('monthlyIncome', text).kind).toBe('value');
  });
});

describe('land and ration card phrasing', () => {
  it('"I do not own any land" is 0 acres', () => {
    expect(parse('landAcres', 'I do not own any land')).toEqual({ kind: 'value', fact: 'landAcres', value: 0 });
  });

  it.each([
    ['yes I have', true],
    ['no I do not', false],
    ['हाँ है', true],
    ['नहीं है', false],
  ] as const)('ration card: %s', (text, has) => {
    expect(parse('rationCard', text)).toEqual({ kind: 'value', fact: 'rationCard', value: has });
  });

  it('"I have two children" in a description never counts as having a ration card', () => {
    const run = startedWith('My husband passed away last year, I have two children');
    expect(run.state.facts.rationCard.status).toBe('missing');
  });
});
